-- Fechar o caixa com troco para o próximo dia: quanto do dinheiro contado fica na gaveta (o resto foi retirado).
-- A abertura seguinte já vem com esse valor.
alter table cx_caixas add column if not exists troco_prox numeric;
drop function if exists public.cx_fechar(numeric, text);
create or replace function public.cx_fechar(p_contado numeric, p_obs text, p_troco numeric default null)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); v cx_caixas; t jsonb; v_esp numeric; v_dif numeric; v_tr numeric := round(p_troco, 2);
begin
  if not public.cx_pode() then raise exception 'perm_negada: fechar o caixa' using errcode = '42501'; end if;
  if v_tr is not null and (v_tr < 0 or v_tr > coalesce(p_contado, 0)) then raise exception 'troco_invalido'; end if;
  select * into v from cx_caixas where company_id = cid and status = 'aberto' for update;
  if not found then raise exception 'caixa_nao_aberto'; end if;
  t := public.cx_totais(cid, v.aberto_em, now() + interval '1 second');
  v_esp := round(v.valor_inicial + (t->>'dinheiro')::numeric, 2);
  v_dif := round(coalesce(p_contado, 0) - v_esp, 2);
  update cx_caixas set status = 'fechado', fechado_em = now(), fechado_por = public.cx_quem(), esperado = t || jsonb_build_object('gaveta', v_esp),
    contado = round(coalesce(p_contado, 0), 2), diferenca = v_dif, troco_prox = v_tr,
    obs = concat_ws(' · ', nullif(obs, ''), nullif(left(coalesce(p_obs, ''), 200), '')) where id = v.id;
  perform public.ag_log_add(cid, null, null, 'fechou o caixa', 'gaveta esperada R$ ' || v_esp || ', contado R$ ' || round(coalesce(p_contado, 0), 2)
    || case when v_dif = 0 then ' (bateu)' when v_dif > 0 then ' (sobrou R$ ' || v_dif || ')' else ' (faltou R$ ' || -v_dif || ')' end
    || case when v_tr is not null then ' · troco para o próximo dia R$ ' || v_tr else '' end);
  return jsonb_build_object('esperado', v_esp, 'diferenca', v_dif, 'troco', v_tr);
end $function$;
revoke all on function public.cx_fechar(numeric, text, numeric) from public, anon;
grant execute on function public.cx_fechar(numeric, text, numeric) to authenticated;

CREATE OR REPLACE FUNCTION public.cx_periodo(p_ini date, p_fim date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); a timestamptz := (p_ini::timestamp at time zone 'America/Sao_Paulo'); b timestamptz := ((p_fim + 1)::timestamp at time zone 'America/Sao_Paulo');
begin
  if not public.cx_pode() then raise exception 'perm_negada: ver o fluxo de caixa' using errcode = '42501'; end if;
  return jsonb_build_object(
    'comandas', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'barber_id', x.barber_id, 'cliente_nome', x.cliente_nome, 'valor', x.valor, 'forma', x.pagamento->>'forma', 'partes', public.ag_pag_partes(x.pagamento, x.valor), 'gorjeta', coalesce((x.pagamento->>'gorjeta')::numeric, 0),
        'em', coalesce(x.pago_em, x.fim), 'desconto', coalesce(x.desconto, 0) + coalesce(x.credito_usado, 0) + coalesce(x.desconto_manual, 0), 'produtos', x.produtos) order by coalesce(x.pago_em, x.fim))
      from ag_agendamentos x where x.company_id = cid and x.status = 'finalizado' and coalesce(x.pago_em, x.fim) >= a and coalesce(x.pago_em, x.fim) < b), '[]'::jsonb),
    'movs', coalesce((select jsonb_agg(to_jsonb(m) - 'user_id' || jsonb_build_object('meu', m.user_id = auth.uid()) order by m.em) from cx_movimentos m where m.company_id = cid and m.em >= a and m.em < b), '[]'::jsonb),
    'troco_prox', (select c.troco_prox from cx_caixas c where c.company_id = cid and c.status = 'fechado' order by c.fechado_em desc limit 1),
    'caixas', coalesce((select jsonb_agg(to_jsonb(c) order by c.aberto_em) from cx_caixas c where c.company_id = cid and c.aberto_em < b and coalesce(c.fechado_em, now()) >= a), '[]'::jsonb),
    'aberto', (select to_jsonb(c) || jsonb_build_object('totais', public.cx_totais(cid, c.aberto_em, now() + interval '1 second')) from cx_caixas c where c.company_id = cid and c.status = 'aberto'));
end $function$
;
