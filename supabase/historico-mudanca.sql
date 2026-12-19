-- Histórico de quem mudou de unidade: o cadastro antigo (inativo) numa unidade irmã (mesmo dono) com o mesmo nome de um
-- profissional ativo desta unidade. Só os dados desses profissionais, só para o ranking desta unidade (não entra no
-- caixa nem no faturamento). "mapa" = cadastro antigo -> cadastro ativo aqui.
create or replace function public.historico_mudanca(desde date, ate date) returns json
language sql stable security definer set search_path = public as $$
  with aqui as (select p.company_id from profiles p where p.id = auth.uid() and p.status = 'ativo'),
  donos as (select m.user_id from company_members m where m.company_id = (select company_id from aqui) and m.role = 'gestor' and m.status = 'ativo'),
  irmas as (select distinct m.company_id from company_members m where m.user_id in (select user_id from donos) and m.role = 'gestor' and m.status = 'ativo' and m.company_id <> (select company_id from aqui)),
  mapa as (select v.id de, a.id para from barbers v join barbers a on a.company_id = (select company_id from aqui) and a.active and lower(trim(a.name)) = lower(trim(v.name))
           where v.company_id in (select company_id from irmas) and v.active = false)
  select json_build_object(
    'mapa', (select coalesce(json_object_agg(de, para), '{}') from mapa),
    'entries', (select coalesce(json_agg(json_build_object('id', e.id, 'barber_id', e.barber_id, 'date', e.date, 'source', e.source, 'data', e.data)), '[]') from entries e where e.company_id in (select company_id from irmas) and e.barber_id in (select de from mapa) and e.date between desde - 120 and ate),
    'monthly', (select coalesce(json_agg(json_build_object('barber_id', x.barber_id, 'month', x.month, 'data', x.data)), '[]') from monthly x where x.company_id in (select company_id from irmas) and x.barber_id in (select de from mapa) and x.month between to_char(desde - 120, 'YYYY-MM') and to_char(ate, 'YYYY-MM')),
    'pop', (select coalesce(json_agg(json_build_object('barber_id', r.barber_id, 'day', r.day, 'data', r.data)), '[]') from pop_records r where r.company_id in (select company_id from irmas) and r.barber_id in (select de from mapa) and r.day between desde::text and ate::text)
  )
$$;
revoke execute on function public.historico_mudanca(date, date) from public, anon;
grant execute on function public.historico_mudanca(date, date) to authenticated;
