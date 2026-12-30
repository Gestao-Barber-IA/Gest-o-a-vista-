-- Meta geral da loja: faturamento do período somando todas as unidades da barbearia (unidade principal + as ligadas por
-- settings.unidadeDe), de todos os profissionais (inclusive dono, recepção e cadastros antigos de quem mudou de unidade).
create or replace function public.meta_loja_fat(desde date, ate date) returns numeric language sql stable security definer set search_path = public as $$
  with eu as (select c.id, coalesce(nullif(c.settings->>'unidadeDe', ''), c.id::text) raiz from companies c where c.id = public.my_company()),
  us as (select c.id from companies c, eu where c.id::text = eu.raiz or c.settings->>'unidadeDe' = eu.raiz)
  select coalesce(sum((e.data->>'fat')::numeric), 0) from entries e join barbers b on b.id = e.barber_id
  where b.company_id in (select id from us) and e.date between desde and ate and e.data ? 'fat';
$$;
revoke all on function public.meta_loja_fat(date, date) from public, anon;
grant execute on function public.meta_loja_fat(date, date) to authenticated;
