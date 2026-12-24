-- Serviço pago no plano (tem "pacote"): na comparação "tirou item?" vale o preço de tabela (preco_tab), não o R$ 0.
create or replace function public.ag_itens_valor(l jsonb) returns numeric language sql immutable set search_path = public as $$
  select coalesce(sum(case when x ? 'pacote' and coalesce(x->>'preco_tab', '') ~ '^-?[0-9.]+$' then (x->>'preco_tab')::numeric
                           when coalesce(x->>'preco', '') ~ '^-?[0-9.]+$' then (x->>'preco')::numeric else 0 end
    * case when coalesce(x->>'qtd', '') ~ '^[0-9]+$' then (x->>'qtd')::numeric else 1 end), 0)
  from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) x
$$;
