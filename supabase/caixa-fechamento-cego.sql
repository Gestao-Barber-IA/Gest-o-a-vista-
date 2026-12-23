-- Fechamento cego: quem fecha digita o dinheiro contado sem ver o esperado. Se não bater (limite em
-- integrations.cx_dif_limite, 0 = qualquer diferença), o caixa só fecha com motivo; cada contagem que não bateu fica no
-- histórico. Ao fechar, o resumo vai no WhatsApp para integrations.cx_resumo (números separados por vírgula).
alter table integrations add column if not exists cx_resumo text not null default '';
alter table integrations add column if not exists cx_dif_limite numeric not null default 0;
alter table cx_caixas add column if not exists motivo_dif text;
alter table cx_caixas add column if not exists recontagens int not null default 0;

drop function if exists public.cx_fechar(numeric, text, numeric);
create or replace function public.cx_fechar(p_contado numeric, p_obs text, p_troco numeric default null, p_motivo text default null)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); v cx_caixas; t jsonb; v_esp numeric; v_dif numeric; v_tr numeric := round(p_troco, 2);
  v_cont numeric := round(coalesce(p_contado, 0), 2); lim numeric; it record; un text; fone text; quem text := public.cx_quem(); txt text;
  mot text := nullif(trim(coalesce(p_motivo, '')), '');

begin
  if not public.cx_pode() then raise exception 'perm_negada: fechar o caixa' using errcode = '42501'; end if;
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
    txt := '💰 *Caixa fechado* · ' || un || E'\n' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' por ' || coalesce(quem, '?')
      || ' (aberto ' || to_char(v.aberto_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' por ' || coalesce(v.aberto_por, '?') || E')\n\n'
      || 'Comandas: ' || coalesce(t->>'n_comandas', '0') || ' · R$ ' || translate(to_char(coalesce((t->>'comandas')::numeric, 0), 'FM999G990D00'), ',.', '.,') || E'\n'
      || 'Dinheiro R$ ' || translate(to_char(coalesce((t->>'dinheiro')::numeric, 0), 'FM999G990D00'), ',.', '.,') || ' · Pix R$ ' || translate(to_char(coalesce((t->>'pix')::numeric, 0), 'FM999G990D00'), ',.', '.,') || E'\n'
      || 'Débito R$ ' || translate(to_char(coalesce((t->>'debito')::numeric, 0), 'FM999G990D00'), ',.', '.,') || ' · Crédito R$ ' || translate(to_char(coalesce((t->>'credito')::numeric, 0), 'FM999G990D00'), ',.', '.,') || E'\n'
      || case when coalesce((t->>'entradas')::numeric, 0) > 0 then 'Outras entradas R$ ' || translate(to_char((t->>'entradas')::numeric, 'FM999G990D00'), ',.', '.,') || E'\n' else '' end
      || 'Saídas R$ ' || translate(to_char(coalesce((t->>'saidas')::numeric, 0), 'FM999G990D00'), ',.', '.,') || E'\n\n'
      || 'Gaveta: esperado R$ ' || translate(to_char(v_esp, 'FM999G990D00'), ',.', '.,') || ' · contado R$ ' || translate(to_char(v_cont, 'FM999G990D00'), ',.', '.,') || E'\n'
      || case when v_dif = 0 then '✅ Bateu' when v_dif > 0 then '⚠️ Sobrou R$ ' || translate(to_char(v_dif, 'FM999G990D00'), ',.', '.,') else '🔴 Faltou R$ ' || translate(to_char(-v_dif, 'FM999G990D00'), ',.', '.,') end
      || case when v_dif <> 0 and mot is not null then E'\nMotivo: ' || left(mot, 200) else '' end
      || case when v.recontagens > 0 then E'\n(Contagem não bateu ' || v.recontagens || 'x antes de fechar)' else '' end
      || case when v_tr is not null then E'\nTroco p/ amanhã R$ ' || translate(to_char(v_tr, 'FM999G990D00'), ',.', '.,') || ' · retirado R$ ' || translate(to_char(v_cont - v_tr, 'FM999G990D00'), ',.', '.,') else '' end;
    for fone in select regexp_replace(trim(x), '\D', '', 'g') from unnest(string_to_array(it.cx_resumo, ',')) x loop
      continue when length(fone) < 10;
      insert into wa_saida (company_id, fone, texto, origem) values (public.wa_remetente(cid), fone, txt, 'equipe');
    end loop;
  end if;
  return jsonb_build_object('fechado', true, 'esperado', v_esp, 'diferenca', v_dif, 'troco', v_tr);
end $function$;
revoke all on function public.cx_fechar(numeric, text, numeric, text) from public, anon;
grant execute on function public.cx_fechar(numeric, text, numeric, text) to authenticated;
