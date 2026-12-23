-- Horário só de um dia (hora extra ou dia diferente): ag_profissionais.horarios_dia = { "AAAA-MM-DD": [["08:00","21:00"]] }.
-- Vale só naquele dia e vence o horário da semana; a recepção, o nível Gestor e o dono ajustam pela agenda.
alter table ag_profissionais add column if not exists horarios_dia jsonb not null default '{}'::jsonb;

create or replace function public.ag_hora_extra(p_bid text, p_dia date, p_faixas jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); atual jsonb; f jsonb;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not coalesce((m->>'dono')::boolean, false) and coalesce(m->>'tipo', '') not in ('recepcao', 'gestor') then
    raise exception 'perm_negada: ajustar o horário do dia é da recepção' using errcode = '42501'; end if;
  if not exists (select 1 from barbers where id = p_bid and company_id = cid) then raise exception 'profissional_invalido'; end if;
  if p_faixas is not null then
    if jsonb_typeof(p_faixas) <> 'array' then raise exception 'faixas_invalidas'; end if;
    for f in select * from jsonb_array_elements(p_faixas) loop
      if jsonb_typeof(f) <> 'array' or jsonb_array_length(f) <> 2 or not (f->>0 ~ '^\d{2}:\d{2}$' and f->>1 ~ '^\d{2}:\d{2}$' and f->>0 < f->>1) then raise exception 'faixas_invalidas'; end if;
    end loop;
  end if;
  insert into ag_profissionais (barber_id, company_id, ativo, online, servicos, horarios, horarios_dia, atualizado)
    values (p_bid, cid, true, true, '{}', '{}'::jsonb, '{}'::jsonb, now()) on conflict do nothing;
  select coalesce(horarios_dia, '{}'::jsonb) into atual from ag_profissionais where barber_id = p_bid and company_id = cid;
  -- tira os dias que já passaram há mais de 7 dias
  atual := coalesce((select jsonb_object_agg(k, v) from jsonb_each(atual) e(k, v) where k >= to_char(current_date - 7, 'YYYY-MM-DD')), '{}'::jsonb);
  atual := case when p_faixas is null then atual - to_char(p_dia, 'YYYY-MM-DD') else atual || jsonb_build_object(to_char(p_dia, 'YYYY-MM-DD'), p_faixas) end;
  update ag_profissionais set horarios_dia = atual, atualizado = now() where barber_id = p_bid and company_id = cid;
  perform public.ag_log_add(cid, p_bid, null, 'horário do dia', to_char(p_dia, 'DD/MM') || ': ' || coalesce((select string_agg((x->>0) || '-' || (x->>1), ', ') from jsonb_array_elements(p_faixas) x), 'voltou ao normal'));
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.ag_hora_extra(text, date, jsonb) to authenticated;
