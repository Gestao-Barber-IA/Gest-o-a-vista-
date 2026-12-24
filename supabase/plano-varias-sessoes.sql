-- Plano mensal: mais de uma sessão na mesma comanda (uma por serviço coberto).
drop function if exists public.pac_usar(uuid, text, uuid);
CREATE OR REPLACE FUNCTION public.pac_usar(p_venda uuid, p_barber text, p_ag uuid, p_max integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); v ag_pacote_vendas; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (public.pac_equipe() or (p_barber is not null and p_barber = public.my_barber())) then raise exception 'perm_negada: usar sessão do plano' using errcode = '42501'; end if;
  select * into v from ag_pacote_vendas where id = p_venda and company_id = cid for update;
  if not found or v.status <> 'ativo' then raise exception 'pacote_invalido'; end if;
  if v.validade is not null and v.validade < hoje then raise exception 'pacote_vencido'; end if;
  if v.usadas >= v.sessoes then raise exception 'pacote_esgotado'; end if;
  -- Uma sessão por serviço coberto na comanda (ex.: corte + barba + corte do filho): p_max = quantas este horário pode ter.
  if p_ag is not null and (select count(*) from ag_pacote_usos where venda_id = v.id and agendamento_id = p_ag) >= greatest(1, least(coalesce(p_max, 1), 10)) then raise exception 'pacote_ja_usado'; end if;
  if p_barber is not null and not exists (select 1 from barbers where id = p_barber and company_id = cid) then raise exception 'profissional_invalido'; end if;
  update ag_pacote_vendas set usadas = usadas + 1 where id = v.id;
  insert into ag_pacote_usos (company_id, venda_id, barber_id, agendamento_id, por) values (cid, v.id, p_barber, p_ag, public.cx_quem());
  perform public.ag_log_add(cid, p_barber, p_ag, 'usou sessão do pacote', v.nome || ' · ' || v.cliente_nome || ' · ' || (v.usadas + 1) || ' de ' || v.sessoes);
  return jsonb_build_object('usadas', v.usadas + 1, 'sessoes', v.sessoes);
end $function$

;
revoke all on function public.pac_usar(uuid, text, uuid, integer) from public, anon;
grant execute on function public.pac_usar(uuid, text, uuid, integer) to authenticated;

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
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'nome', v.nome, 'sessoes', v.sessoes, 'usadas', v.usadas, 'validade', v.validade, 'servicos', v.servicos,
      'preco', v.preco, 'valor_sessao', round(v.preco / v.sessoes, 2), 'regras', v.regras,
      'uso_id', (select u.id from ag_pacote_usos u where p_ag is not null and u.venda_id = v.id and u.agendamento_id = p_ag limit 1),
      'sessao_n', coalesce((select (select count(*) from ag_pacote_usos u2 where u2.venda_id = v.id and u2.em <= u.em) from ag_pacote_usos u where p_ag is not null and u.venda_id = v.id and u.agendamento_id = p_ag limit 1),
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
