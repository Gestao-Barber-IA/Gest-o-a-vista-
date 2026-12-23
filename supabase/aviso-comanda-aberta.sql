-- Comanda esquecida aberta quando não tinha recepção: 20 min depois do fim do horário, o profissional recebe no WhatsApp
-- um lembrete para finalizar (ou marcar falta). Uma vez por horário, só no mesmo dia. Chamado pelo sync-servidor.
alter table ag_agendamentos add column if not exists fin_aviso_em timestamptz;
-- Só nas empresas que ligarem (integrations.fin_aviso).
alter table integrations add column if not exists fin_aviso boolean not null default false;

-- Recepção ausente num momento qualquer (mesma regra de cx_recepcao_ausente, que passa a usar esta com now()).
create or replace function public.cx_recepcao_ausente_em(p_company uuid, p_ts timestamptz) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare agora timestamp := p_ts at time zone 'America/Sao_Paulo'; dow int := extract(dow from agora)::int; hm text := to_char(agora, 'HH24:MI');
  oc jsonb; r record; f jsonb; presente boolean := false; dentro boolean;
begin
  select coalesce(settings->'ocup', '{}'::jsonb) into oc from companies where id = p_company;
  if coalesce(oc->'closed', '[0]'::jsonb) @> to_jsonb(dow) or hm < coalesce(oc->>'open', '09:00') or hm >= coalesce(oc->>'close', '20:00') then return true; end if;
  for r in select b.id, p.horarios, p.horarios_dia from barbers b left join ag_profissionais p on p.barber_id = b.id
           where b.company_id = p_company and b.active is not false and b.role ilike '%recep%' loop
    if r.horarios_dia is not null and r.horarios_dia ? to_char(agora, 'YYYY-MM-DD') then
      dentro := false;
      for f in select * from jsonb_array_elements(r.horarios_dia->to_char(agora, 'YYYY-MM-DD')) loop
        if hm >= f->>0 and hm < f->>1 then dentro := true; end if;
      end loop;
    elsif r.horarios is not null and r.horarios ? dow::text then
      dentro := false;
      for f in select * from jsonb_array_elements(r.horarios->dow::text) loop
        if hm >= f->>0 and hm < f->>1 then dentro := true; end if;
      end loop;
    elsif r.horarios is not null and r.horarios <> '{}'::jsonb then dentro := false; -- tem horário cadastrado e nesse dia é folga
    else dentro := true; end if;
    if dentro and exists (select 1 from ag_bloqueios x where x.company_id = p_company and x.barber_id = r.id and x.inicio <= p_ts and x.fim > p_ts) then dentro := false; end if;
    if dentro then presente := true; end if;
  end loop;
  return not presente;
end $$;
create or replace function public.cx_recepcao_ausente(p_company uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.cx_recepcao_ausente_em(p_company, now()) $$;
revoke all on function public.cx_recepcao_ausente_em(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.cx_recepcao_ausente(uuid) from public, anon, authenticated;

-- Por qual unidade mandar o WhatsApp: a própria; se ela estiver fora do ar ou restrita, uma unidade irmã (mesmo dono) no ar.
create or replace function public.wa_remetente(cid uuid) returns uuid language plpgsql stable security definer set search_path = public as $$
declare it record; envia uuid;
begin
  select * into it from integrations where company_id = cid;
  if it.company_id is not null and it.ws_seen_at > now() - interval '2 minutes'
     and not coalesce((it.wa_limites->>'restrito_ate')::timestamptz > now(), false)
     and (coalesce(it.wa_app_estado, 'conectado') = 'conectado' or it.wa_proprio is false) then return cid; end if;
  select i2.company_id into envia from integrations i2
    where i2.company_id in (select cm2.company_id from company_members cm1 join company_members cm2 on cm2.user_id = cm1.user_id and cm2.role = 'gestor' and cm2.status = 'ativo'
                            where cm1.company_id = cid and cm1.role = 'gestor' and cm1.status = 'ativo' and cm2.company_id <> cid)
      and i2.ws_seen_at > now() - interval '2 minutes' and coalesce(i2.wa_app_estado, 'conectado') in ('conectado', 'desligado')
      and not coalesce((i2.wa_limites->>'restrito_ate')::timestamptz > now(), false)
    limit 1;
  return coalesce(envia, cid); -- ninguém no ar: fica na fila da própria unidade
end $$;
revoke all on function public.wa_remetente(uuid) from public, anon, authenticated;

-- Para o aviso: sem recepcionista cadastrada (profissional com função Recepção), a recepção segue o horário da casa;
-- o almoço dela fica em companies.settings.ocup.recep_almoco (todo dia ou por dia da semana).
create or replace function public.ag_sem_recepcao_em(p_company uuid, p_ts timestamptz) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare agora timestamp := p_ts at time zone 'America/Sao_Paulo'; dow int := extract(dow from agora)::int; hm text := to_char(agora, 'HH24:MI'); oc jsonb;
begin
  select coalesce(settings->'ocup', '{}'::jsonb) into oc from companies where id = p_company;
  if exists (select 1 from barbers b where b.company_id = p_company and b.active is not false and b.role ilike '%recep%') then
    return public.cx_recepcao_ausente_em(p_company, p_ts); end if;
  if coalesce(oc->'closed', '[0]'::jsonb) @> to_jsonb(dow) or hm < coalesce(oc->>'open', '09:00') or hm >= coalesce(oc->>'close', '20:00') then return true; end if;
  -- recep_folga: dias da semana em que a recepção não trabalha (0 = domingo … 6 = sábado)
  if coalesce(oc->'recep_folga', '[]'::jsonb) @> to_jsonb(dow) then return true; end if;
  -- recep_almoco: ["12:00","14:00"] (todo dia) ou por dia da semana {"2":["12:00","14:00"], "4":["13:00","15:00"]}
  if jsonb_typeof(oc->'recep_almoco') = 'array' and hm >= oc->'recep_almoco'->>0 and hm < oc->'recep_almoco'->>1 then return true; end if;
  if jsonb_typeof(oc->'recep_almoco'->(dow::text)) = 'array' and hm >= oc->'recep_almoco'->(dow::text)->>0 and hm < oc->'recep_almoco'->(dow::text)->>1 then return true; end if;
  return false;
end $$;
revoke all on function public.ag_sem_recepcao_em(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.ag_avisar_comandas_abertas(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; fone text; un text; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  for r in
    select a.id, a.company_id, a.barber_id, a.cliente_nome, a.inicio, a.fim, a.status, b.name bnome,
           regexp_replace(coalesce(nullif(b.fone, ''), (select p.phone from profiles p where p.barber_id = b.id and coalesce(p.phone, '') <> '' limit 1), ''), '\D', '', 'g') bfone
      from ag_agendamentos a join barbers b on b.id = a.barber_id
     where a.company_id = any(p_ids) and a.status in ('agendado', 'confirmado', 'chegou') and not a.venda and a.fin_aviso_em is null
       and a.fim < now() - interval '20 minutes' and (a.fim at time zone 'America/Sao_Paulo')::date = hoje
       and not exists (select 1 from integrations i where i.company_id = a.company_id and coalesce(i.est_code, '') <> '' and i.active is not false) -- agenda da AppBarber: não
       and exists (select 1 from integrations i where i.company_id = a.company_id and i.fin_aviso)
       and public.ag_sem_recepcao_em(a.company_id, a.fim - interval '1 minute')
     order by a.fim limit 30
  loop
    update ag_agendamentos set fin_aviso_em = now() where id = r.id;
    fone := r.bfone; continue when length(fone) < 10;
    if length(fone) <= 11 then fone := '55' || fone; end if;
    un := coalesce(nullif((select settings->>'unidadeNome' from companies where id = r.company_id), ''), (select name from companies where id = r.company_id));
    insert into wa_saida (company_id, fone, texto, origem) values (public.wa_remetente(r.company_id), fone,
      '🧾 *Comanda aberta* · ' || un || E'\n' || split_part(r.bnome, ' ', 1) || ', a comanda de *' || coalesce(nullif(r.cliente_nome, ''), 'cliente') || '* (' ||
      to_char(r.inicio at time zone 'America/Sao_Paulo', 'HH24:MI') || '–' || to_char(r.fim at time zone 'America/Sao_Paulo', 'HH24:MI') ||
      E') ainda não foi finalizada e a recepção não estava.\nAbra a sua agenda no Gestão Barber IA e finalize com a forma de pagamento' ||
      case when r.status = 'chegou' then '.' else E' (ou marque falta, se o cliente não veio).' end, 'equipe');
    perform public.ag_log_add(r.company_id, r.barber_id, r.id, 'aviso comanda aberta', 'WhatsApp para o profissional finalizar');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.ag_avisar_comandas_abertas(uuid[]) from public, anon, authenticated;
grant execute on function public.ag_avisar_comandas_abertas(uuid[]) to service_role;
