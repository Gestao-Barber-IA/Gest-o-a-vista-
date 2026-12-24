-- Gorjeta para a barbearia (pagamento.gorjeta_casa): entra no caixa, separada da gorjeta do profissional.
CREATE OR REPLACE FUNCTION public.ag_pag_norm(pag jsonb, total numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare v_gor numeric := round(greatest(0, coalesce(nullif(pag->>'gorjeta', '')::numeric, 0)), 2); v_gc numeric := round(greatest(0, coalesce(nullif(pag->>'gorjeta_casa', '')::numeric, 0)), 2); v_partes jsonb := '[]'; x jsonb; v_soma numeric := 0; v_val numeric; v_f text; v_parc int;
  v_maq text; v_band text;
begin
  if v_gor > 5000 or v_gc > 5000 then raise exception 'gorjeta_invalida'; end if;
  for x in select * from jsonb_array_elements(public.ag_pag_partes(coalesce(pag, '{}') || jsonb_build_object('gorjeta', v_gor, 'gorjeta_casa', v_gc), total)) loop
    v_f := coalesce(x->>'forma', ''); v_val := round(coalesce(nullif(x->>'valor', '')::numeric, 0), 2);
    if v_f not in ('pix', 'dinheiro', 'debito', 'credito') then raise exception 'forma_pagamento'; end if;
    if v_val <= 0 then continue; end if;
    v_parc := case when v_f = 'credito' then least(12, greatest(1, coalesce(nullif(x->>'parcelas', '')::int, 1))) else 1 end;
    -- Maquininha (id do cadastro) e bandeira: só no cartão e no Pix.
    v_maq := case when v_f in ('debito', 'credito', 'pix') then nullif(left(btrim(coalesce(x->>'maq', '')), 40), '') end;
    v_band := case when v_f in ('debito', 'credito') then nullif(left(btrim(coalesce(x->>'band', '')), 30), '') end;
    v_partes := v_partes || jsonb_build_array(jsonb_build_object('forma', v_f, 'valor', v_val)
      || case when v_parc > 1 then jsonb_build_object('parcelas', v_parc) else '{}' end
      || case when v_maq is not null then jsonb_build_object('maq', v_maq) else '{}' end
      || case when v_band is not null then jsonb_build_object('band', v_band) else '{}' end);
    v_soma := v_soma + v_val;
  end loop;
  if jsonb_array_length(v_partes) = 0 then
    if coalesce(total, 0) + v_gor + v_gc = 0 and coalesce(pag->>'forma', '') in ('pix', 'dinheiro', 'debito', 'credito') then
      return jsonb_build_object('forma', pag->>'forma', 'partes', '[]'::jsonb, 'gorjeta', 0);
    end if;
    raise exception 'forma_pagamento';
  end if;
  if abs(v_soma - (coalesce(total, 0) + v_gor + v_gc)) > 0.05 then raise exception 'pagamento_soma: %', coalesce(total, 0) + v_gor + v_gc; end if;
  return jsonb_strip_nulls(jsonb_build_object('forma', case when jsonb_array_length(v_partes) > 1 then 'misto' else v_partes->0->>'forma' end, 'partes', v_partes, 'gorjeta', v_gor, 'gorjeta_casa', nullif(v_gc, 0),
    'recebido', nullif(round(coalesce(nullif(pag->>'recebido', '')::numeric, 0), 2), 0), 'troco', nullif(round(coalesce(nullif(pag->>'troco', '')::numeric, 0), 2), 0)));
end $function$

;

CREATE OR REPLACE FUNCTION public.ag_pag_partes(pag jsonb, total numeric)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when jsonb_typeof(pag->'partes') = 'array' and jsonb_array_length(pag->'partes') > 0 then pag->'partes'
              when coalesce(pag->>'forma', '') <> '' then jsonb_build_array(jsonb_build_object('forma', pag->>'forma', 'valor', coalesce(total, 0) + coalesce((pag->>'gorjeta')::numeric, 0) + coalesce((pag->>'gorjeta_casa')::numeric, 0)))
              else '[]'::jsonb end;
$function$

;

CREATE OR REPLACE FUNCTION public.cx_totais(p_company uuid, p_ini timestamp with time zone, p_fim timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (select pagamento, valor from ag_agendamentos
             where company_id = p_company and status = 'finalizado' and coalesce(pago_em, fim) >= p_ini and coalesce(pago_em, fim) < p_fim),
       c as (select coalesce(nullif(x->>'forma', ''), 'sem') forma, coalesce((x->>'valor')::numeric, 0) valor from a cross join lateral jsonb_array_elements(public.ag_pag_partes(a.pagamento, a.valor)) x),
       m as (select tipo, forma, valor from cx_movimentos where company_id = p_company and not excluido and em >= p_ini and em < p_fim)
  select jsonb_build_object(
    'comandas', coalesce((select sum(valor) from a), 0), 'n_comandas', (select count(*) from a),
    'gorjetas', coalesce((select sum(coalesce((pagamento->>'gorjeta')::numeric, 0)) from a), 0),
    'gorjetas_casa', coalesce((select sum(coalesce((pagamento->>'gorjeta_casa')::numeric, 0)) from a), 0),
    'entradas', coalesce((select sum(valor) from m where tipo = 'entrada'), 0), 'saidas', coalesce((select sum(valor) from m where tipo = 'saida'), 0),
    'dinheiro', coalesce((select sum(valor) from c where forma = 'dinheiro'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'dinheiro'), 0),
    'pix', coalesce((select sum(valor) from c where forma = 'pix'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'pix'), 0),
    'debito', coalesce((select sum(valor) from c where forma = 'debito'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'debito'), 0),
    'credito', coalesce((select sum(valor) from c where forma = 'credito'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'credito'), 0));
$function$

;
