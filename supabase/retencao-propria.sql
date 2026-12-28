-- Fidelização (clientes novos) e retenção (clientes antigos) calculadas pelo próprio sistema, com a mesma regra que a
-- sincronização da AppBarber usava:
--   antigo = veio à barbearia (qualquer unidade, qualquer profissional) nos 180 dias antes da visita;
--   voltou = voltou com o MESMO profissional em até 45 dias; cliente novo que fecha plano conta como fidelizado;
--   cliente antigo assinante (plano no período) fica fora das duas taxas;
--   o resultado entra no dia em que fecham os 45 dias (fecha = visita + 45).
-- Visitas: histórico da AppBarber guardado (ag_historico_ext, até a virada) + comandas finalizadas da agenda (as duas unidades).
create table if not exists public.ret_pro_map (src text primary key, barber_id text not null, company_id uuid not null);
alter table public.ret_pro_map enable row level security;
insert into public.ret_pro_map (src, barber_id, company_id) values
  ('Izaque Macedo','b_3ffcbbaf9d','eaf7bc72-45db-494b-8a96-df866d9fb751'), ('Izaquias Macedo','b_3ffcbbaf9d','eaf7bc72-45db-494b-8a96-df866d9fb751'),
  ('Nicolas Antony','b_ef51e1176f','eaf7bc72-45db-494b-8a96-df866d9fb751'), ('Larissa Gomes','b_040eccdebf','eaf7bc72-45db-494b-8a96-df866d9fb751'),
  ('Felype Patrezzi','b_ef963862f3','eaf7bc72-45db-494b-8a96-df866d9fb751'),
  ('b_9kkee434wv','b_3ffcbbaf9d','eaf7bc72-45db-494b-8a96-df866d9fb751'), ('b_vexx0430bi','b_ef51e1176f','eaf7bc72-45db-494b-8a96-df866d9fb751'),
  ('b_c0brwmvlfk','b_040eccdebf','eaf7bc72-45db-494b-8a96-df866d9fb751'), ('b_spmmo2l8d7','b_ef963862f3','eaf7bc72-45db-494b-8a96-df866d9fb751'),
  ('Lucas Henrique','b_ooycuovzmi','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'), ('Igor Suracci','b_i8mxla3b8g','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'),
  ('Carlos Santos','b_qqhralxfqv','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'), ('Makenzo Prestes','b_z1yfkf6oie','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'),
  ('Tyler Salvatore','b_cqp2cbeuzm','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'), ('Nuno Santos','b_0cew5m3npm','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'),
  ('Well Salvogim','b_8hahczuef6','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'), ('Lucas Lavandosky','b_hlavandsky','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa'),
  ('João Victor','b_hjoaovict1','15c4cec0-3a23-4c05-ba00-4bfc2c86adaa')
on conflict (src) do update set barber_id = excluded.barber_id, company_id = excluded.company_id;

create or replace function public.ret_fone_key(f text) returns text language sql immutable as $$
  select case when length(d) = 11 then substr(d, 1, 2) || substr(d, 4) else d end
  from (select regexp_replace(regexp_replace(coalesce(f, ''), '\D', '', 'g'), '^55(?=\d{10,11}$)', '') d) x
$$;

-- Visitas das unidades do grupo: (dia, cliente, profissional, empresa do profissional, plano).
create or replace function public.ret_visitas(p_ini date, p_fim date)
returns table (dia date, cli text, bid text, cid uuid, pl boolean) language sql stable security definer set search_path = public as $$
  with grupo as (select unnest(array['15c4cec0-3a23-4c05-ba00-4bfc2c86adaa','eaf7bc72-45db-494b-8a96-df866d9fb751']::uuid[]) id),
  hx as (
    select (v->>0)::date dia, h.fone_key cli, v->>2 pro from ag_historico_ext h, jsonb_array_elements(h.visitas) v
    where h.company_id in (select id from grupo) and (v->>0)::date between p_ini and p_fim and length(h.fone_key) >= 10),
  ag as (
    select (a.inicio at time zone 'America/Sao_Paulo')::date dia,
           coalesce(nullif(public.ret_fone_key(a.cliente_fone), ''), a.cliente_id::text) cli, a.barber_id, a.company_id,
           exists (select 1 from jsonb_array_elements(coalesce(a.servicos, '[]'::jsonb)) s where s ? 'pacote')
             or exists (select 1 from ag_pacote_vendas pv where pv.agendamento_id = a.id and pv.status <> 'cancelado') pl
    from ag_agendamentos a
    where a.company_id in (select id from grupo) and a.status = 'finalizado'
      and (a.inicio at time zone 'America/Sao_Paulo')::date between p_ini and p_fim)
  select hx.dia, hx.cli, m.barber_id, m.company_id, false from hx left join ret_pro_map m on m.src = hx.pro
  union
  select ag.dia, ag.cli, coalesce(m.barber_id, ag.barber_id), coalesce(m.company_id, ag.company_id), ag.pl
  from ag left join ret_pro_map m on m.src = ag.barber_id where ag.cli is not null and ag.cli <> ''
$$;

-- Calcula e grava o resultado do dia de fechamento p_fecha (visitas de p_fecha - 45).
-- Grava em entries com source 'ret' (um registro por profissional e dia). Não grava onde a sincronização da AppBarber já deixou o resultado (entries com raB, source 'api').
create or replace function public.ret_auto_dia(p_fecha date) returns int language plpgsql security definer set search_path = public as $$
declare d0 date := p_fecha - 45; n int := 0; r record;
begin
  create temp table if not exists _rv (dia date, cli text, bid text, cid uuid, pl boolean) on commit drop;
  truncate _rv;
  insert into _rv select * from public.ret_visitas(d0 - 180, p_fecha);
  delete from entries e where e.source = 'ret' and e.date = p_fecha;
  for r in
    with base as (select distinct v.bid, v.cid, v.cli, bool_or(v.pl) pl from _rv v where v.dia = d0 and v.bid is not null group by 1, 2, 3),
    cls as (
      select b.*,
        exists (select 1 from _rv x where x.cli = b.cli and x.dia < d0 and x.dia >= d0 - 180) antigo,
        exists (select 1 from _rv x where x.cli = b.cli and x.pl and x.dia >= d0 - 180 and x.dia <= p_fecha) assinante,
        exists (select 1 from _rv x where x.cli = b.cli and x.bid = b.bid and x.dia > d0 and x.dia <= p_fecha) volta
      from base b)
    select bid, cid,
      count(*) filter (where antigo and not assinante) ab, count(*) filter (where antigo and not assinante and (volta or pl)) av,
      count(*) filter (where not antigo) nb, count(*) filter (where not antigo and (volta or pl)) nv
    from cls group by 1, 2
  loop
    if exists (select 1 from entries e left join ret_pro_map m on m.src = e.barber_id
               where coalesce(m.barber_id, e.barber_id) = r.bid and e.date = p_fecha and e.source = 'api' and e.data ? 'raB') then continue; end if;
    if r.ab + r.nb = 0 then continue; end if;
    insert into entries (id, company_id, barber_id, date, source, data, updated_at)
    values ('ret_' || r.bid || '_' || p_fecha, r.cid, r.bid, p_fecha, 'ret', jsonb_build_object('raB', r.ab, 'raV', r.av, 'fnB', r.nb, 'fnV', r.nv), now())
    on conflict (id) do update set data = excluded.data, company_id = excluded.company_id, updated_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.ret_auto_dia(date), public.ret_visitas(date, date) from public, anon, authenticated;

-- Todo dia: recalcula os últimos 7 fechamentos (comanda finalizada com atraso entra no recálculo).
create or replace function public.ret_auto_job() returns void language plpgsql security definer set search_path = public as $$
declare d date;
begin
  for d in select generate_series(current_date - 7, current_date, interval '1 day')::date loop perform public.ret_auto_dia(d); end loop;
end $$;
revoke all on function public.ret_auto_job() from public, anon, authenticated;
