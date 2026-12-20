-- Comanda/ficha: o que este cliente já comprou (produtos) e quais serviços já fez, com qualquer profissional da
-- unidade (últimos 2 anos, só comandas finalizadas), e os produtos mais vendidos da unidade nos últimos 90 dias.
-- Serve para o profissional ver o que já foi vendido, há quanto tempo, e o que ainda pode oferecer.
create or replace function public.ag_cli_vendas(p_cliente uuid, p_ag uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company(); f text; r jsonb;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if p_ag is not null then select nullif(cliente_fone, '') into f from ag_agendamentos where id = p_ag and company_id = cid; end if;
  if p_cliente is null and f is null then return jsonb_build_object('p', '[]'::jsonb, 's', '[]'::jsonb, 'top', '[]'::jsonb); end if;
  with ags as (
    select a.id, a.inicio, a.barber_id, a.produtos, a.servicos from ag_agendamentos a
    where a.company_id = cid and a.status = 'finalizado' and a.inicio >= now() - interval '730 days'
      and (a.cliente_id = p_cliente or (f is not null and a.cliente_fone = f)) and a.id is distinct from p_ag),
  pr as (select coalesce(x.v->>'id', lower(x.v->>'nome')) k, x.v->>'id' id, x.v->>'nome' nome, a.inicio, a.barber_id, a.id ag, greatest(1, coalesce((x.v->>'qtd')::numeric, 1)) q
    from ags a, jsonb_array_elements(case when jsonb_typeof(a.produtos) = 'array' then a.produtos else '[]'::jsonb end) x(v) where coalesce(x.v->>'nome', '') <> ''),
  sv as (select coalesce(x.v->>'id', lower(x.v->>'nome')) k, x.v->>'id' id, x.v->>'nome' nome, a.inicio, a.barber_id, a.id ag, coalesce((x.v->>'extra')::boolean, false) ex
    from ags a, jsonb_array_elements(case when jsonb_typeof(a.servicos) = 'array' then a.servicos else '[]'::jsonb end) x(v) where coalesce(x.v->>'nome', '') <> '')
  select jsonb_build_object(
    'p', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'ultima', ultima, 'vezes', vezes, 'qtd', qtd, 'barber_id', bid) order by ultima desc) from (
      select k, (array_agg(id order by inicio desc))[1] id, (array_agg(nome order by inicio desc))[1] nome, max(inicio) ultima, count(distinct ag) vezes, sum(q) qtd, (array_agg(barber_id order by inicio desc))[1] bid from pr group by k) t), '[]'::jsonb),
    's', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'ultima', ultima, 'vezes', vezes, 'extra', ex, 'barber_id', bid) order by ultima desc) from (
      select k, (array_agg(id order by inicio desc))[1] id, (array_agg(nome order by inicio desc))[1] nome, max(inicio) ultima, count(distinct ag) vezes, bool_or(ex) ex, (array_agg(barber_id order by inicio desc))[1] bid from sv group by k) t), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(id order by n desc) from (
      select x.v->>'id' id, count(*) n from ag_agendamentos a, jsonb_array_elements(case when jsonb_typeof(a.produtos) = 'array' then a.produtos else '[]'::jsonb end) x(v)
      where a.company_id = cid and a.status = 'finalizado' and a.inicio >= now() - interval '90 days' and x.v->>'id' is not null group by 1 order by 2 desc limit 15) t), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.ag_cli_vendas(uuid, uuid) from public, anon;
grant execute on function public.ag_cli_vendas(uuid, uuid) to authenticated;
