-- Preço por dia da semana e por profissional (agenda própria): ag_servicos.precos = {"dias": {"1": 45}, "prof": {"<barber_id>": 70}}.
alter table public.ag_servicos add column if not exists precos jsonb not null default '{}'::jsonb;

drop function if exists public.ag_preco_valido(uuid, uuid, numeric);
-- Um valor de serviço vale se for o preço normal ou um dos preços por dia/profissional cadastrados.
create or replace function public.ag_preco_valido(p_serv text, p_company uuid, p_valor numeric) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from ag_servicos s where s.id::text = p_serv and s.company_id = p_company and (s.preco = p_valor
    or exists (select 1 from jsonb_each_text(coalesce(s.precos->'dias', '{}')) d where d.value ~ '^[0-9.]+$' and d.value::numeric = p_valor)
    or exists (select 1 from jsonb_each_text(coalesce(s.precos->'prof', '{}')) d where d.value ~ '^[0-9.]+$' and d.value::numeric = p_valor)))
$$;

CREATE OR REPLACE FUNCTION public.ag_precos_ok(p_novo jsonb, p_velho jsonb, p_company uuid, p_tipo text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not exists (
    select 1 from jsonb_array_elements(coalesce(p_novo, '[]'::jsonb)) n
    where not exists (select 1 from jsonb_array_elements(coalesce(p_velho, '[]'::jsonb)) v where v->>'id' = n->>'id' and (v->>'preco')::numeric = (n->>'preco')::numeric)
      and not (p_tipo = 'sv' and ag_preco_valido(n->>'id', p_company, (n->>'preco')::numeric))
      and not (p_tipo = 'pr' and exists (select 1 from ag_produtos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric)));
$function$;

CREATE OR REPLACE FUNCTION public.ag_precos_ok(p_novo jsonb, p_velho jsonb, p_company uuid, p_tipo text, p_ag uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select not exists (
    select 1 from jsonb_array_elements(coalesce(p_novo, '[]'::jsonb)) n
    where not exists (select 1 from jsonb_array_elements(coalesce(p_velho, '[]'::jsonb)) v where v->>'id' = n->>'id' and (v->>'preco')::numeric = (n->>'preco')::numeric
        and coalesce(v->>'pacote', '') = coalesce(n->>'pacote', '') and coalesce(v->>'pac_valor', '') = coalesce(n->>'pac_valor', ''))
      and not (coalesce(n->>'pacote', '') = '' and p_tipo = 'sv' and ag_preco_valido(n->>'id', p_company, (n->>'preco')::numeric))
      and not (coalesce(n->>'pacote', '') = '' and p_tipo = 'pr' and exists (select 1 from ag_produtos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric))
      and not (p_tipo = 'sv' and p_ag is not null and coalesce(n->>'pacote', '') <> '' and coalesce((n->>'preco')::numeric, -1) = 0
        and exists (select 1 from ag_pacote_vendas pv where pv.company_id = p_company and pv.id::text = n->>'pacote'
          and round(pv.preco / pv.sessoes, 2) = coalesce((n->>'pac_valor')::numeric, -1)
          and (exists (select 1 from ag_pacote_usos u where u.venda_id = pv.id and u.agendamento_id = p_ag)
            or exists (select 1 from ag_agendamentos a where a.id = p_ag and a.pacote_venda_id = pv.id))))
      and not (p_tipo = 'pr' and p_ag is not null and coalesce(n->>'pac_desc', '') <> ''
        and exists (select 1 from ag_produtos s join ag_agendamentos a on a.id = p_ag and a.company_id = p_company
            join ag_pacote_vendas pv on pv.company_id = p_company and pv.cliente_id = a.cliente_id and pv.status = 'ativo'
              and coalesce((pv.regras->>'desc_produtos')::numeric, 0) > 0 and coalesce((pv.regras->>'desc_produtos')::numeric, 0) = (n->>'pac_desc')::numeric
          where s.company_id = p_company and s.id::text = n->>'id' and round(s.preco * (1 - (n->>'pac_desc')::numeric / 100), 2) = (n->>'preco')::numeric)));
$function$;

