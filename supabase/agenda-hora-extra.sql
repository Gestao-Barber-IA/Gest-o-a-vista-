-- Horário só de um dia (hora extra ou dia diferente): ag_profissionais.horarios_dia = { "AAAA-MM-DD": [["08:00","21:00"]] }.
-- Vale só naquele dia e vence o horário da semana; a recepção, o nível Gestor e o dono ajustam pela agenda.
alter table ag_profissionais add column if not exists horarios_dia jsonb not null default '{}'::jsonb;

-- Quem recebe o aviso quando o próprio profissional muda o horário do dia (números separados por vírgula).
alter table integrations add column if not exists hx_avisar text not null default '';

-- Horário normal do profissional num dia da semana (o da agenda dele ou, sem ele, o da casa).
create or replace function public.ag_faixas_normais(p_bid text, p_cid uuid, p_dia date)
returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select extract(dow from p_dia)::int dw, (select horarios from ag_profissionais where barber_id = p_bid and company_id = p_cid) h,
                    (select settings->'ocup' from companies where id = p_cid) o)
  select case
    when jsonb_typeof(h->(dw::text)) = 'array' then h->(dw::text)
    when coalesce(o->'closed', '[0]'::jsonb) @> to_jsonb(dw) then '[]'::jsonb
    when jsonb_typeof(o->'dias'->(dw::text)) = 'array' then jsonb_build_array(o->'dias'->(dw::text))
    else jsonb_build_array(jsonb_build_array(coalesce(o->>'open', '09:00'), coalesce(o->>'close', '20:00'))) end from x
$$;

create or replace function public.ag_hora_extra(p_bid text, p_dia date, p_faixas jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); atual jsonb; f jsonb; nor jsonb; n int; i int;
  proprio boolean := false; envia uuid; it record; nome text; un text; txt text; fone text; antes text; lista text;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not coalesce((m->>'dono')::boolean, false) and coalesce(m->>'tipo', '') not in ('recepcao', 'gestor') then
    -- O próprio profissional: só esticar o expediente (começar antes e/ou sair depois), a partir de hoje.
    if p_bid is distinct from public.my_barber() then raise exception 'perm_negada: ajustar o horário do dia é da recepção' using errcode = '42501'; end if;
    proprio := true;
  end if;
  if not exists (select 1 from barbers where id = p_bid and company_id = cid) then raise exception 'profissional_invalido'; end if;
  if p_faixas is not null then
    if jsonb_typeof(p_faixas) <> 'array' then raise exception 'faixas_invalidas'; end if;
    for f in select * from jsonb_array_elements(p_faixas) loop
      if jsonb_typeof(f) <> 'array' or jsonb_array_length(f) <> 2 or not (f->>0 ~ '^\d{2}:\d{2}$' and f->>1 ~ '^\d{2}:\d{2}$' and f->>0 < f->>1) then raise exception 'faixas_invalidas'; end if;
    end loop;
  end if;
  if proprio and p_faixas is not null then
    if p_dia < (now() at time zone 'America/Sao_Paulo')::date then raise exception 'hx_passado'; end if;
    -- Dia fechado pela gestão (feriado, folga dada pela recepção): o profissional não reabre sozinho.
    if (select horarios_dia->to_char(p_dia, 'YYYY-MM-DD') from ag_profissionais where barber_id = p_bid and company_id = cid) = '[]'::jsonb then raise exception 'hx_fechado'; end if;
    nor := public.ag_faixas_normais(p_bid, cid, p_dia); n := jsonb_array_length(nor);
    -- Dia de folga: o profissional pode abrir a agenda dele; no domingo, só entre 09:00 e 14:00.
    if n = 0 then
      if jsonb_array_length(p_faixas) = 0 then raise exception 'hx_folga'; end if;
      if extract(dow from p_dia) = 0 and exists (select 1 from jsonb_array_elements(p_faixas) x where x->>0 < '09:00' or x->>1 > '14:00') then raise exception 'hx_domingo'; end if;
    else
    if jsonb_array_length(p_faixas) <> n then raise exception 'hx_so_estender'; end if;
    for i in 0 .. n - 1 loop
      if (i > 0 and p_faixas->i->>0 <> nor->i->>0) or (i = 0 and p_faixas->0->>0 > nor->0->>0)
         or (i < n - 1 and p_faixas->i->>1 <> nor->i->>1) or (i = n - 1 and p_faixas->i->>1 < nor->i->>1) then raise exception 'hx_so_estender'; end if;
    end loop;
    end if;
  end if;
  insert into ag_profissionais (barber_id, company_id, ativo, online, servicos, horarios, horarios_dia, atualizado)
    values (p_bid, cid, true, true, '{}', '{}'::jsonb, '{}'::jsonb, now()) on conflict do nothing;
  select coalesce(horarios_dia, '{}'::jsonb) into atual from ag_profissionais where barber_id = p_bid and company_id = cid;
  antes := (select string_agg((x->>0) || '-' || (x->>1), ', ') from jsonb_array_elements(coalesce(atual->to_char(p_dia, 'YYYY-MM-DD'), public.ag_faixas_normais(p_bid, cid, p_dia))) x);
  -- tira os dias que já passaram há mais de 7 dias
  atual := coalesce((select jsonb_object_agg(k, v) from jsonb_each(atual) e(k, v) where k >= to_char(current_date - 7, 'YYYY-MM-DD')), '{}'::jsonb);
  atual := case when p_faixas is null then atual - to_char(p_dia, 'YYYY-MM-DD') else atual || jsonb_build_object(to_char(p_dia, 'YYYY-MM-DD'), p_faixas) end;
  update ag_profissionais set horarios_dia = atual, atualizado = now() where barber_id = p_bid and company_id = cid;
  txt := coalesce((select string_agg((x->>0) || '-' || (x->>1), ', ') from jsonb_array_elements(p_faixas) x), case when p_faixas is null then 'voltou ao normal' else 'folga' end);
  perform public.ag_log_add(cid, p_bid, null, 'horário do dia', to_char(p_dia, 'DD/MM') || ': ' || txt || case when proprio then ' (pelo próprio profissional)' else '' end);

  -- Aviso no WhatsApp quando foi o próprio profissional (pela unidade; se ela estiver fora do ar ou restrita, pela unidade irmã).
  if proprio then
    select * into it from integrations where company_id = cid;
    -- Quem recebe: os números de hx_avisar + recepção e gestores com telefone no cadastro + o dono (telefone do perfil).
    lista := (select string_agg(distinct right(d, 11), ',') from (
        select regexp_replace(trim(x), '\D', '', 'g') d from unnest(string_to_array(coalesce(it.hx_avisar, ''), ',')) x
        union all select regexp_replace(coalesce(b.fone, ''), '\D', '', 'g') from barbers b
          where b.company_id = cid and coalesce(b.active, true) and public.perm_tipo_de(b.id) in ('recepcao', 'gestor')
        union all select regexp_replace(coalesce(pf.phone, ''), '\D', '', 'g') from company_members cm join profiles pf on pf.id = cm.user_id
          where cm.company_id = cid and cm.role = 'gestor' and cm.status = 'ativo') q where length(d) >= 10);
    if it.company_id is not null and coalesce(lista, '') <> '' then
      envia := cid;
      if it.ws_seen_at is null or it.ws_seen_at < now() - interval '2 minutes'
         or coalesce((it.wa_limites->>'restrito_ate')::timestamptz > now(), false)
         or (coalesce(it.wa_app_estado, 'conectado') <> 'conectado' and it.wa_proprio is not false) then
        select i2.company_id into envia from integrations i2
          where i2.company_id in (select cm2.company_id from company_members cm1 join company_members cm2 on cm2.user_id = cm1.user_id and cm2.role = 'gestor' and cm2.status = 'ativo'
                                  where cm1.company_id = cid and cm1.role = 'gestor' and cm1.status = 'ativo' and cm2.company_id <> cid)
            and i2.ws_seen_at > now() - interval '2 minutes' and coalesce(i2.wa_app_estado, 'conectado') in ('conectado', 'desligado')
            and not coalesce((i2.wa_limites->>'restrito_ate')::timestamptz > now(), false)
          limit 1;
        envia := coalesce(envia, cid); -- ninguém no ar: fica na fila da própria unidade
      end if;
      select b.name into nome from barbers b where b.id = p_bid;
      un := coalesce(nullif((select settings->>'unidadeNome' from companies where id = cid), ''), (select name from companies where id = cid));
      for fone in select x from unnest(string_to_array(lista, ',')) x loop
        continue when length(fone) < 10;
        insert into wa_saida (company_id, fone, texto, origem) values (envia, fone,
          '⏰ *Hora extra* · ' || un || E'\n' || coalesce(nome, 'Profissional') || ' ' || case when n = 0 then 'abriu a agenda no dia de folga' else 'mudou o próprio horário de' end || ' ' || to_char(p_dia, 'DD/MM') || ' (' ||
          (array['domingo','segunda','terça','quarta','quinta','sexta','sábado'])[extract(dow from p_dia)::int + 1] || E'):\n' ||
          'Era: ' || coalesce(antes, 'folga') || E'\nAgora: ' || txt || E'\n(Só neste dia; os outros não mudam.)', 'equipe');
      end loop;
    end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.ag_hora_extra(text, date, jsonb) to authenticated;
