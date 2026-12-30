-- Resumo do fechamento do caixa no WhatsApp com o detalhe para conferir: o dinheiro das comandas separado das
-- entradas e saídas do caixa, cada comanda em dinheiro (horário, cliente, profissional, valor, troco) e cada movimento.
create or replace function public.cx_brl(n numeric) returns text language sql immutable as $$
  select translate(to_char(coalesce(n, 0), 'FM999G990D00'), ',.', '.,')
$$;

CREATE OR REPLACE FUNCTION public.cx_fechar(p_contado numeric, p_obs text, p_troco numeric DEFAULT NULL::numeric, p_motivo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); v cx_caixas; t jsonb; v_esp numeric; v_dif numeric; v_tr numeric := round(p_troco, 2);
  v_cont numeric := round(coalesce(p_contado, 0), 2); lim numeric; it record; un text; fone text; quem text := public.cx_quem(); txt text;
  mot text := nullif(trim(coalesce(p_motivo, '')), '');
  c_din numeric; c_pix numeric; c_deb numeric; c_cre numeric; n_din int; l_din text; m_ent numeric; m_sai numeric; l_ent text; l_sai text;

begin
  if not public.cx_pode() then raise exception 'perm_negada: fechar o caixa' using errcode = '42501'; end if;
  -- Recepção que só ajuda nesta unidade (cadastro da outra unidade): agenda e lança, mas não fecha o caixa daqui.
  if not public.is_gestor() and coalesce((public.perm_minhas()->>'cx_fechar')::boolean, true) is false then
    raise exception 'perm_negada: fechar o caixa desta unidade (só a recepção da unidade ou o gestor)' using errcode = '42501'; end if;
  if v_tr is not null and (v_tr < 0 or v_tr > v_cont) then raise exception 'troco_invalido'; end if;
  select * into v from cx_caixas where company_id = cid and status = 'aberto' for update;
  if not found then raise exception 'caixa_nao_aberto'; end if;
  t := public.cx_totais(cid, v.aberto_em, now() + interval '1 second');
  v_esp := round(v.valor_inicial + (t->>'dinheiro')::numeric, 2);
  v_dif := round(v_cont - v_esp, 2);
  select * into it from integrations where company_id = cid;
  lim := coalesce(it.cx_dif_limite, 0);
  if abs(v_dif) > lim and (mot is null or length(mot) < 5) then
    -- não fecha: pede recontar ou explicar (sem mostrar o valor esperado)
    update cx_caixas set recontagens = recontagens + 1 where id = v.id;
    perform public.ag_log_add(cid, null, null, 'contagem do caixa não bateu', 'contado R$ ' || v_cont || ' por ' || coalesce(quem, '?'));
    return jsonb_build_object('fechado', false, 'precisa_motivo', true);
  end if;
  update cx_caixas set status = 'fechado', fechado_em = now(), fechado_por = quem, esperado = t || jsonb_build_object('gaveta', v_esp),
    contado = v_cont, diferenca = v_dif, troco_prox = v_tr, motivo_dif = case when v_dif <> 0 then left(mot, 300) end,
    obs = concat_ws(' · ', nullif(obs, ''), nullif(left(coalesce(p_obs, ''), 200), '')) where id = v.id;
  perform public.ag_log_add(cid, null, null, 'fechou o caixa', 'gaveta esperada R$ ' || v_esp || ', contado R$ ' || v_cont
    || case when v_dif = 0 then ' (bateu)' when v_dif > 0 then ' (sobrou R$ ' || v_dif || ')' else ' (faltou R$ ' || -v_dif || ')' end
    || case when v_dif <> 0 and mot is not null then ' · motivo: ' || left(mot, 200) else '' end
    || case when v_tr is not null then ' · troco para o próximo dia R$ ' || v_tr else '' end);

  -- Resumo no WhatsApp
  if coalesce(it.cx_resumo, '') <> '' then
    un := coalesce(nullif((select settings->>'unidadeNome' from companies where id = cid), ''), (select name from companies where id = cid));
    -- Detalhe para conferir: comandas pagas em dinheiro (horário, cliente, profissional) e cada entrada/saída do caixa.
    with a as (select x.inicio, x.cliente_nome, x.barber_id, x.pagamento, x.valor, p.forma, p.valor pv
               from ag_agendamentos x cross join lateral (select coalesce(nullif(e->>'forma', ''), 'sem') forma, coalesce((e->>'valor')::numeric, 0) valor
                 from jsonb_array_elements(public.ag_pag_partes(x.pagamento, x.valor)) e) p
               where x.company_id = cid and x.status = 'finalizado' and coalesce(x.pago_em, x.fim) >= v.aberto_em and coalesce(x.pago_em, x.fim) < now() + interval '1 second')
    select coalesce(sum(pv) filter (where forma = 'dinheiro'), 0), coalesce(sum(pv) filter (where forma = 'pix'), 0),
           coalesce(sum(pv) filter (where forma = 'debito'), 0), coalesce(sum(pv) filter (where forma = 'credito'), 0),
           count(*) filter (where forma = 'dinheiro' and pv > 0),
           string_agg('• ' || to_char(inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' · ' || coalesce(nullif(trim(cliente_nome), ''), 'Cliente')
             || ' · ' || coalesce((select name from barbers where id = a.barber_id), '?') || ' · R$ ' || public.cx_brl(pv)
             || case when (pagamento->>'recebido') is not null and (pagamento->>'troco') is not null and (pagamento->>'troco')::numeric > 0
                     then ' (recebeu R$ ' || public.cx_brl((pagamento->>'recebido')::numeric) || ', troco R$ ' || public.cx_brl((pagamento->>'troco')::numeric) || ')' else '' end,
             E'\n' order by inicio) filter (where forma = 'dinheiro' and pv > 0)
      into c_din, c_pix, c_deb, c_cre, n_din, l_din from a;
    select coalesce(sum(valor) filter (where tipo = 'entrada' and forma = 'dinheiro'), 0), coalesce(sum(valor) filter (where tipo = 'saida' and forma = 'dinheiro'), 0),
           string_agg('• ' || to_char(em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' · ' || coalesce(nullif(trim(descricao), ''), categoria) || ' · ' || coalesce(por, '?')
             || ' · R$ ' || public.cx_brl(valor) || case when forma <> 'dinheiro' then ' (' || forma || ', fora da gaveta)' else '' end, E'\n' order by em) filter (where tipo = 'entrada'),
           string_agg('• ' || to_char(em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' · ' || coalesce(nullif(trim(descricao), ''), categoria) || ' · ' || coalesce(por, '?')
             || ' · R$ ' || public.cx_brl(valor) || case when forma <> 'dinheiro' then ' (' || forma || ', fora da gaveta)' else '' end, E'\n' order by em) filter (where tipo = 'saida')
      into m_ent, m_sai, l_ent, l_sai
      from cx_movimentos where company_id = cid and not excluido and em >= v.aberto_em and em < now() + interval '1 second';
    txt := '💰 *Caixa fechado* · ' || un || E'\n' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' por ' || coalesce(quem, '?')
      || ' (aberto ' || to_char(v.aberto_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' por ' || coalesce(v.aberto_por, '?') || E')\n\n'
      || 'Comandas: ' || coalesce(t->>'n_comandas', '0') || ' · R$ ' || public.cx_brl((t->>'comandas')::numeric) || E'\n'
      || 'Pix R$ ' || public.cx_brl(c_pix) || ' · Débito R$ ' || public.cx_brl(c_deb) || ' · Crédito R$ ' || public.cx_brl(c_cre) || E'\n\n'
      || '💵 *Dinheiro das comandas: R$ ' || public.cx_brl(c_din) || '* (' || n_din || ')' || coalesce(E'\n' || l_din, '') || E'\n'
      || case when l_ent is not null then E'\n➕ *Entradas no caixa*' || E'\n' || l_ent || E'\n' else '' end
      || case when l_sai is not null then E'\n➖ *Saídas do caixa*' || E'\n' || l_sai || E'\n' else '' end
      || E'\n*Gaveta*: troco inicial R$ ' || public.cx_brl(v.valor_inicial) || ' + comandas R$ ' || public.cx_brl(c_din)
      || case when m_ent > 0 then ' + entradas R$ ' || public.cx_brl(m_ent) else '' end
      || case when m_sai > 0 then ' − saídas R$ ' || public.cx_brl(m_sai) else '' end || E'\n'
      || 'Esperado R$ ' || public.cx_brl(v_esp) || ' · contado R$ ' || public.cx_brl(v_cont) || E'\n'
      || case when v_dif = 0 then '✅ Bateu' when v_dif > 0 then '⚠️ Sobrou R$ ' || public.cx_brl(v_dif) else '🔴 Faltou R$ ' || public.cx_brl(-v_dif) end
      || case when v_dif <> 0 and mot is not null then E'\nMotivo: ' || left(mot, 200) else '' end
      || case when v.recontagens > 0 then E'\n(Contagem não bateu ' || v.recontagens || 'x antes de fechar)' else '' end
      || case when v_tr is not null then E'\nTroco p/ amanhã R$ ' || public.cx_brl(v_tr) || ' · retirado R$ ' || public.cx_brl(v_cont - v_tr) else '' end;
    for fone in select regexp_replace(trim(x), '\D', '', 'g') from unnest(string_to_array(it.cx_resumo, ',')) x loop
      continue when length(fone) < 10;
      insert into wa_saida (company_id, fone, texto, origem) values (public.wa_remetente(cid), fone, txt, 'equipe');
    end loop;
  end if;
  return jsonb_build_object('fechado', true, 'esperado', v_esp, 'diferenca', v_dif, 'troco', v_tr);
end $function$;
