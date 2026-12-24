-- Troféu "primeira vez": clientes da base da AppBarber (ou que já vieram na unidade irmã) não são clientes novos.
create or replace function public.ag_cliente_irma_antigo(p_company uuid, p_fone text, p_antes timestamptz) returns boolean
 language sql stable security definer set search_path to 'public' as $$
  with irm as (select distinct o.company_id from company_members d join company_members o on o.user_id = d.user_id and o.role = 'gestor' and o.status = 'ativo'
                where d.company_id = p_company and d.role = 'gestor' and d.status = 'ativo' and o.company_id <> p_company),
       k as (select right(regexp_replace(coalesce(p_fone, ''), '\D', '', 'g'), 8) k)
  select length((select k from k)) = 8 and exists (
    select 1 from ag_clientes x, k where x.company_id in (select company_id from irm) and right(regexp_replace(x.fone, '\D', '', 'g'), 8) = k.k
      and (coalesce(x.historico->>'origem', '') in ('appbarber', 'appbarber_unidade') or coalesce((x.historico->>'visitas')::int, 0) > 0
        or exists (select 1 from ag_agendamentos g where g.cliente_id = x.id and g.company_id = x.company_id and g.inicio < p_antes and g.status not in ('cancelado', 'faltou'))))
$$;

CREATE OR REPLACE FUNCTION public.ag_vis(a ag_agendamentos, m jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select (case when coalesce((m->>'fone')::boolean, false) then to_jsonb(a) else to_jsonb(a) - 'cliente_fone' || jsonb_build_object('cliente_fone', '') end)
    || jsonb_build_object('cliente_fone4', right(coalesce(a.cliente_fone, ''), 4))
    || case when public.perm_b(m, 'cl_obs') then '{}'::jsonb else jsonb_build_object('obs', '') end
    || coalesce((select jsonb_build_object('cliente_aniv', coalesce(to_char(c.nascimento, 'MM-DD') = to_char(a.inicio at time zone 'America/Sao_Paulo', 'MM-DD'), false), 'cliente_nc', c.nao_conversar,
         'cliente_tags', to_jsonb(coalesce(c.tags, '{}')),
         'cliente_1a', coalesce((c.historico->>'visitas')::int, 0) = 0 and coalesce((c.historico->>'agendamentos')::int, 0) = 0
           and coalesce(c.historico->'visitas_unidades', '{}'::jsonb) = '{}'::jsonb
           -- Veio do cadastro de clientes da AppBarber (base antiga da barbearia): não é cliente novo.
           and coalesce(c.historico->>'origem', '') not in ('appbarber', 'appbarber_unidade')
           -- Já era cliente da unidade irmã (cadastro antigo ou atendimento anterior lá): não é primeira vez na casa.
           and not public.ag_cliente_irma_antigo(a.company_id, c.fone, a.inicio)
           and not exists (select 1 from ag_agendamentos o where o.cliente_id = a.cliente_id and o.company_id = a.company_id and o.id <> a.id
             and o.inicio < a.inicio and o.status not in ('cancelado', 'faltou')))
       from ag_clientes c where c.id = a.cliente_id and c.company_id = a.company_id), '{}'::jsonb);
$function$;
