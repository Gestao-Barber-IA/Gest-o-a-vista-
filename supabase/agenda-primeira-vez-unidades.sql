-- "Primeira vez na casa" vale para a barbearia toda: quem já foi atendido em outra unidade (visitas enviadas pelo
-- servidor, do histórico da AppBarber da outra unidade) não ganha o troféu na agenda desta unidade.
create or replace function public.ag_visitas_unidade(p_para uuid, p_lista jsonb, p_fonte text) returns int
 language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with l as (select x->>0 k, (x->>1)::int n, x->>2 ult, x->>3 pri from jsonb_array_elements(p_lista) x
             where jsonb_typeof(x) = 'array' and (x->>0) ~ '^\d{10}$'),
  c as (select id, case when length(d) = 11 then left(d, 2) || substr(d, 4) else right(d, 10) end k
          from (select id, regexp_replace(regexp_replace(fone, '\D', '', 'g'), '^55(?=\d{10,11}$)', '') d from ag_clientes where company_id = p_para) z),
  m as (select c.id, l.n, l.ult, l.pri from c join l on l.k = c.k)
  update ag_clientes a set historico = jsonb_set(coalesce(a.historico, '{}'), '{visitas_unidades}',
      coalesce(a.historico->'visitas_unidades', '{}') || jsonb_build_object(left(p_fonte, 60), jsonb_build_object('visitas', m.n, 'ultima', m.ult, 'primeira', m.pri)))
    from m where a.id = m.id and a.company_id = p_para
      and (a.historico->'visitas_unidades'->left(p_fonte, 60)) is distinct from jsonb_build_object('visitas', m.n, 'ultima', m.ult, 'primeira', m.pri);
  get diagnostics n = row_count; return n;
end $$;
revoke execute on function public.ag_visitas_unidade(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.ag_visitas_unidade(uuid, jsonb, text) to service_role;

create or replace function public.ag_vis(a ag_agendamentos, m jsonb)
 returns jsonb language sql stable as $function$
  select (case when coalesce((m->>'fone')::boolean, false) then to_jsonb(a) else to_jsonb(a) - 'cliente_fone' || jsonb_build_object('cliente_fone', '') end)
    || jsonb_build_object('cliente_fone4', right(coalesce(a.cliente_fone, ''), 4))
    || case when public.perm_b(m, 'cl_obs') then '{}'::jsonb else jsonb_build_object('obs', '') end
    || coalesce((select jsonb_build_object('cliente_aniv', coalesce(to_char(c.nascimento, 'MM-DD') = to_char(a.inicio at time zone 'America/Sao_Paulo', 'MM-DD'), false), 'cliente_nc', c.nao_conversar,
         'cliente_tags', to_jsonb(coalesce(c.tags, '{}')),
         'cliente_1a', coalesce((c.historico->>'visitas')::int, 0) = 0 and coalesce((c.historico->>'agendamentos')::int, 0) = 0
           and coalesce(c.historico->'visitas_unidades', '{}'::jsonb) = '{}'::jsonb
           and not exists (select 1 from ag_agendamentos o where o.cliente_id = a.cliente_id and o.company_id = a.company_id and o.id <> a.id
             and o.inicio < a.inicio and o.status not in ('cancelado', 'faltou')))
       from ag_clientes c where c.id = a.cliente_id and c.company_id = a.company_id), '{}'::jsonb);
$function$;
