-- pac_cliente: devolve também vendido_em e status (comanda mostra Desfazer venda do plano vendido hoje).
CREATE OR REPLACE FUNCTION public.pac_cliente(p_cliente uuid, p_ag uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); agv uuid; ags int;
begin
  if cid is null or p_cliente is null then return '[]'::jsonb; end if;
  if p_ag is not null then select pacote_venda_id, pacote_sessao into agv, ags from ag_agendamentos where id = p_ag and company_id = cid; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'nome', v.nome, 'vendido_em', v.vendido_em, 'status', v.status, 'sessoes', v.sessoes, 'usadas', v.usadas, 'validade', v.validade, 'servicos', v.servicos,
      'preco', v.preco, 'valor_sessao', case when coalesce((v.regras->>'sem_comissao')::boolean, false) then 0 else round(v.preco / v.sessoes, 2) end, 'regras', v.regras,
      'uso_id', (select u.id from ag_pacote_usos u where p_ag is not null and u.venda_id = v.id and u.agendamento_id = p_ag order by u.em limit 1),
      'sessao_n', coalesce((select (select count(*) from ag_pacote_usos u2 where u2.venda_id = v.id and u2.em <= u.em) from ag_pacote_usos u where p_ag is not null and u.venda_id = v.id and u.agendamento_id = p_ag order by u.em limit 1),
        case when v.id = agv then least(v.usadas + 1, v.sessoes) end),
      'agendado_neste', v.id = agv,
      'usos_neste', case when p_ag is null then 0 else (select count(*) from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag) end,
      'usado_neste', p_ag is not null and (v.id = agv or exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag))) order by v.vendido_em)
    from ag_pacote_vendas v where v.company_id = cid and v.cliente_id = p_cliente and v.status = 'ativo'
      and ((v.usadas < v.sessoes and (v.validade is null or v.validade >= (now() at time zone 'America/Sao_Paulo')::date))
        or v.id = agv
        or (p_ag is not null and exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag)))), '[]'::jsonb);
end $function$

;
