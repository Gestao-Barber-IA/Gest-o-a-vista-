-- Primeira vez: o horário é o primeiro agendamento do cliente (sem outro horário válido antes e sem histórico importado).
-- A agenda mostra um troféu no cartão.
create or replace function public.ag_vis(a ag_agendamentos, m jsonb)
 returns jsonb language sql stable as $function$
  select (case when coalesce((m->>'fone')::boolean, false) then to_jsonb(a) else to_jsonb(a) - 'cliente_fone' || jsonb_build_object('cliente_fone', '') end)
    || jsonb_build_object('cliente_fone4', right(coalesce(a.cliente_fone, ''), 4))
    || case when public.perm_b(m, 'cl_obs') then '{}'::jsonb else jsonb_build_object('obs', '') end
    || coalesce((select jsonb_build_object('cliente_aniv', coalesce(to_char(c.nascimento, 'MM-DD') = to_char(a.inicio at time zone 'America/Sao_Paulo', 'MM-DD'), false), 'cliente_nc', c.nao_conversar,
         'cliente_1a', coalesce((c.historico->>'visitas')::int, 0) = 0 and coalesce((c.historico->>'agendamentos')::int, 0) = 0
           and not exists (select 1 from ag_agendamentos o where o.cliente_id = a.cliente_id and o.company_id = a.company_id and o.id <> a.id
             and o.inicio < a.inicio and o.status not in ('cancelado', 'faltou')))
       from ag_clientes c where c.id = a.cliente_id and c.company_id = a.company_id), '{}'::jsonb);
$function$;
