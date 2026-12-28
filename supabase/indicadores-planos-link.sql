-- Indicadores automáticos por profissional e dia (entries.source = 'auto'):
--   planos    = planos mensais fechados pela 1ª vez pelo cliente (a partir de 01/01/2027 e só nos dias sem lançamento da AppBarber:
--               em dezembro o indicador segue com o que veio da AppBarber, para não contar 2 vezes)
--   planosRen = renovações (o cliente já teve plano antes, em qualquer unidade, pelo cadastro ou pelo celular)
--   linkCli   = clientes que agendaram pelo link próprio do profissional: cada cliente 1 vez por mês, no dia do 1º agendamento
create or replace function public.ind_auto_dia(p_company uuid, p_barber text, p_dia date)
returns void language plpgsql security definer set search_path = public as $$
declare novos int := 0; ren int := 0; lk int := 0; api boolean; res jsonb;
begin
  if p_company is null or p_barber is null or p_dia is null then return; end if;
  if not exists (select 1 from barbers where id = p_barber) then return; end if;
  with v as (
    select v.id, v.vendido_em, v.cliente_id, nullif(right(regexp_replace(coalesce(c.fone, ''), '\D', '', 'g'), 11), '') fone
    from ag_pacote_vendas v left join ag_clientes c on c.id = v.cliente_id
    where v.company_id = p_company and v.barber_id = p_barber and coalesce(v.status, '') <> 'cancelado'
      and (v.vendido_em at time zone 'America/Sao_Paulo')::date = p_dia),
  k as (
    select v.id, exists (
      select 1 from ag_pacote_vendas w left join ag_clientes cw on cw.id = w.cliente_id
      where w.id <> v.id and coalesce(w.status, '') <> 'cancelado' and w.vendido_em < v.vendido_em
        and (w.cliente_id = v.cliente_id or (v.fone is not null and right(regexp_replace(coalesce(cw.fone, ''), '\D', '', 'g'), 11) = v.fone))) ja
    from v)
  select count(*) filter (where not ja), count(*) filter (where ja) into novos, ren from k;
  -- Cada cliente conta uma vez por mês: só no dia do 1º agendamento dele pelo link (no mês, com este profissional).
  with l as (
    select coalesce(a.cliente_id::text, nullif(right(regexp_replace(coalesce(a.cliente_fone, ''), '\D', '', 'g'), 11), ''), lower(a.cliente_nome)) cli,
           min((a.criado_em at time zone 'America/Sao_Paulo')::date) d1
    from ag_agendamentos a
    where a.company_id = p_company and a.link_prof = p_barber and a.origem = 'app' and a.status <> 'cancelado'
      and (a.criado_em at time zone 'America/Sao_Paulo')::date between date_trunc('month', p_dia)::date and p_dia
    group by 1)
  select count(*) into lk from l where d1 = p_dia;
  api := exists (select 1 from entries e where e.barber_id = p_barber and e.date = p_dia and e.source = 'api');
  res := jsonb_strip_nulls(jsonb_build_object('planos', case when novos > 0 and not api and p_dia >= date '2027-01-01' then novos end,
                                              'planosRen', nullif(ren, 0), 'linkCli', nullif(lk, 0)));
  if res = '{}'::jsonb then delete from entries where id = 'ind_' || p_barber || '_' || p_dia; return; end if;
  insert into entries (id, company_id, barber_id, date, data, source, updated_at)
    values ('ind_' || p_barber || '_' || p_dia, p_company, p_barber, p_dia, res, 'auto', now())
    on conflict (barber_id, date, source) do update set data = excluded.data, updated_at = now();
end $$;
revoke all on function public.ind_auto_dia(uuid, text, date) from public, anon, authenticated;

create or replace function public.ind_auto_pac_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.ind_auto_dia(old.company_id, old.barber_id, (old.vendido_em at time zone 'America/Sao_Paulo')::date); end if;
  if tg_op in ('INSERT', 'UPDATE') then perform public.ind_auto_dia(new.company_id, new.barber_id, (new.vendido_em at time zone 'America/Sao_Paulo')::date); end if;
  -- Uma venda nova/apagada muda se as vendas seguintes do mesmo cliente são 1ª vez ou renovação.
  return null;
end $$;
drop trigger if exists ind_auto_pac on ag_pacote_vendas;
create trigger ind_auto_pac after insert or delete or update of barber_id, vendido_em, status, cliente_id on ag_pacote_vendas
  for each row execute function public.ind_auto_pac_trg();

-- Recalcula os dias do mês (a partir de p_dia) com agendamento pelo link: cancelar o 1º passa a contar o seguinte.
create or replace function public.ind_auto_link_mes(p_company uuid, p_barber text, p_dia date)
returns void language plpgsql security definer set search_path = public as $$
declare d date;
begin
  for d in select distinct (a.criado_em at time zone 'America/Sao_Paulo')::date from ag_agendamentos a
           where a.company_id = p_company and a.link_prof = p_barber and a.origem = 'app'
             and (a.criado_em at time zone 'America/Sao_Paulo')::date between p_dia and (date_trunc('month', p_dia) + interval '1 month - 1 day')::date
  loop perform public.ind_auto_dia(p_company, p_barber, d); end loop;
  perform public.ind_auto_dia(p_company, p_barber, p_dia);
end $$;
revoke all on function public.ind_auto_link_mes(uuid, text, date) from public, anon, authenticated;

create or replace function public.ind_auto_link_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.link_prof is not null and old.origem = 'app' and (old.link_prof is distinct from new.link_prof or old.status is distinct from new.status) then
    perform public.ind_auto_link_mes(old.company_id, old.link_prof, (old.criado_em at time zone 'America/Sao_Paulo')::date); end if;
  if new.link_prof is not null and new.origem = 'app' and (tg_op = 'INSERT' or old.link_prof is distinct from new.link_prof or old.status is distinct from new.status) then
    perform public.ind_auto_link_mes(new.company_id, new.link_prof, (new.criado_em at time zone 'America/Sao_Paulo')::date); end if;
  return null;
end $$;
drop trigger if exists ind_auto_link on ag_agendamentos;
create trigger ind_auto_link after insert or update of status, link_prof on ag_agendamentos
  for each row execute function public.ind_auto_link_trg();

-- Dezembro/2026 em diante: preenche o que já existe.
select public.ind_auto_dia(x.company_id, x.barber_id, x.dia) from (
  select company_id, barber_id, (vendido_em at time zone 'America/Sao_Paulo')::date dia from ag_pacote_vendas where vendido_em >= '2026-12-01' and barber_id is not null
  union
  select company_id, link_prof, (criado_em at time zone 'America/Sao_Paulo')::date from ag_agendamentos where origem = 'app' and link_prof is not null and criado_em >= '2026-12-01') x;
