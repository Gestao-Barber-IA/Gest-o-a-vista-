-- Pacote na comanda: o serviço coberto pela sessão do pacote fica a R$ 0 ("pago no pacote") e guarda o valor da
-- sessão (preço do pacote ÷ sessões) em pac_valor, que é a base da comissão do profissional (opção A).
-- Aplicar depois de cadastros.sql e parametros.sql.

-- Preço dos itens: além dos preços do cadastro, aceita o serviço a R$ 0 quando uma sessão do pacote foi usada
-- NESTE horário e o pac_valor bate com o pacote vendido.
create or replace function public.ag_precos_ok(p_novo jsonb, p_velho jsonb, p_company uuid, p_tipo text, p_ag uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from jsonb_array_elements(coalesce(p_novo, '[]'::jsonb)) n
    where not exists (select 1 from jsonb_array_elements(coalesce(p_velho, '[]'::jsonb)) v where v->>'id' = n->>'id' and (v->>'preco')::numeric = (n->>'preco')::numeric
        and coalesce(v->>'pacote', '') = coalesce(n->>'pacote', '') and coalesce(v->>'pac_valor', '') = coalesce(n->>'pac_valor', ''))
      and not (coalesce(n->>'pacote', '') = '' and p_tipo = 'sv' and exists (select 1 from ag_servicos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric))
      and not (coalesce(n->>'pacote', '') = '' and p_tipo = 'pr' and exists (select 1 from ag_produtos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric))
      and not (p_tipo = 'sv' and p_ag is not null and coalesce(n->>'pacote', '') <> '' and coalesce((n->>'preco')::numeric, -1) = 0
        and exists (select 1 from ag_pacote_usos u join ag_pacote_vendas pv on pv.id = u.venda_id
          where u.company_id = p_company and u.agendamento_id = p_ag and u.venda_id::text = n->>'pacote'
            and round(pv.preco / pv.sessoes, 2) = coalesce((n->>'pac_valor')::numeric, -1))));
$$;
revoke all on function public.ag_precos_ok(jsonb, jsonb, uuid, text, uuid) from public, anon, authenticated;

-- ag_salvar: igual ao anterior, só passa o id do horário para a conferência de preços.
CREATE OR REPLACE FUNCTION public.ag_salvar(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); dono boolean;
  o ag_agendamentos; n ag_agendamentos; novo boolean; cl record; s text; tirados numeric; pct numeric; antes_atend boolean; det text := '';
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  dono := coalesce((m->>'dono')::boolean, false);
  novo := nullif(p->>'id', '') is null;
  if novo then
    n.id := gen_random_uuid(); n.company_id := cid; n.status := 'agendado'; n.origem := 'equipe'; n.servicos := '[]'; n.produtos := '[]';
    n.desconto := 0; n.credito_usado := 0; n.desconto_manual := 0; n.pagamento := '{}'; n.obs := ''; n.cliente_nome := ''; n.cliente_fone := '';
    n.barber_id := p->>'barber_id';
    if not exists (select 1 from barbers b where b.id = n.barber_id and b.company_id = cid) then raise exception 'profissional_invalido'; end if;
    if n.barber_id = bid then perform public.perm_exigir(m, 'criar', 'marcar horário');
    else perform public.perm_exigir(m, 'criar_outros', 'marcar na agenda de outro profissional'); end if;
  else
    select * into o from ag_agendamentos where id = (p->>'id')::uuid and company_id = cid for update;
    if not found then raise exception 'horario_nao_encontrado'; end if;
    if not dono and o.barber_id is distinct from bid and not public.perm_b(m, 'ver_todos') then raise exception 'perm_negada: horário de outro profissional' using errcode = '42501'; end if;
    if not dono and o.status = 'finalizado' then raise exception 'perm_negada: comanda finalizada só o dono reabre ou cancela' using errcode = '42501'; end if;
    n := o;
    if p ? 'barber_id' then n.barber_id := p->>'barber_id';
      if not exists (select 1 from barbers b where b.id = n.barber_id and b.company_id = cid) then raise exception 'profissional_invalido'; end if; end if;
  end if;
  antes_atend := novo or o.status in ('agendado', 'confirmado');

  -- Cliente: cadastrado (dados vêm do cadastro) ou só o nome. Quem não vê telefone não escreve telefone.
  if p ? 'cliente_id' then
    if nullif(p->>'cliente_id', '') is not null then
      select * into cl from ag_clientes where id = (p->>'cliente_id')::uuid and company_id = cid;
      if not found then raise exception 'cliente_nao_encontrado'; end if;
      n.cliente_id := cl.id; n.cliente_nome := trim(cl.nome || ' ' || coalesce(cl.sobrenome, '')); n.cliente_fone := cl.fone;
    else
      n.cliente_id := null; n.cliente_nome := left(trim(coalesce(p->>'cliente_nome', '')), 100);
      n.cliente_fone := case when coalesce((m->>'fone')::boolean, false) then left(regexp_replace(coalesce(p->>'cliente_fone', ''), '\D', '', 'g'), 13)
                             when not novo and n.cliente_nome = o.cliente_nome then o.cliente_fone else '' end;
    end if;
  end if;

  if p ? 'inicio' then n.inicio := (p->>'inicio')::timestamptz; n.fim := (p->>'fim')::timestamptz; end if;
  if not novo and not dono and (n.inicio, n.fim, n.barber_id) is distinct from (o.inicio, o.fim, o.barber_id) then
    perform public.perm_exigir(m, 'remarcar', 'remarcar horário');
    if n.barber_id is distinct from o.barber_id and n.barber_id is distinct from bid then perform public.perm_exigir(m, 'criar_outros', 'passar o horário para outro profissional'); end if;
  end if;

  -- Itens: preço sempre o do catálogo (ou o que já estava); tirar item depois que o cliente chegou só com permissão.
  if p ? 'servicos' then n.servicos := coalesce(p->'servicos', '[]'::jsonb); end if;
  if p ? 'produtos' then n.produtos := coalesce(p->'produtos', '[]'::jsonb); end if;
  if not dono and (p ? 'servicos' or p ? 'produtos') then
    if not public.ag_precos_ok(n.servicos, case when novo then '[]'::jsonb else o.servicos end, cid, 'sv', n.id)
       or not public.ag_precos_ok(n.produtos, case when novo then '[]'::jsonb else o.produtos end, cid, 'pr') then
      raise exception 'perm_negada: alterar o preço de um item é só com o dono' using errcode = '42501';
    end if;
    if not antes_atend then
      tirados := public.ag_itens_tirados(o.servicos, n.servicos) + public.ag_itens_tirados(o.produtos, n.produtos);
      if tirados > 0 then perform public.perm_exigir(m, 'cm_remover', 'tirar itens da comanda'); det := det || ' · tirou ' || tirados || ' item(ns)'; end if;
      if public.ag_itens_tirados(n.servicos, o.servicos) + public.ag_itens_tirados(n.produtos, o.produtos) > 0 then perform public.perm_exigir(m, 'cm_lancar', 'lançar itens na comanda'); end if;
    end if;
  end if;
  if p ? 'desconto_manual' then n.desconto_manual := greatest(0, round(coalesce((p->>'desconto_manual')::numeric, 0), 2)); end if;
  if p ? 'servicos' or p ? 'produtos' or p ? 'desconto_manual' then
    n.subtotal := round(coalesce((select sum(coalesce((x->>'preco')::numeric, 0)) from jsonb_array_elements(n.servicos) x), 0)
      + coalesce((select sum(coalesce((x->>'preco')::numeric, 0) * coalesce((x->>'qtd')::numeric, 1)) from jsonb_array_elements(n.produtos) x), 0), 2);
    n.valor := greatest(0, round(n.subtotal - coalesce(n.desconto, 0) - coalesce(n.credito_usado, 0) - coalesce(n.desconto_manual, 0), 2));
  end if;
  if coalesce(n.desconto_manual, 0) > coalesce(o.desconto_manual, 0) then
    pct := case when coalesce(n.subtotal, 0) > 0 then n.desconto_manual / n.subtotal * 100 else 100 end;
    if not dono and pct > coalesce((m->>'cm_desc')::numeric, 0) + 0.01
       and not exists (select 1 from ag_autorizacoes z where z.agendamento_id = n.id and z.ate > now() and z.desconto >= n.desconto_manual) then
      raise exception 'perm_desconto: %', coalesce((m->>'cm_desc')::numeric, 0) using errcode = '42501';
    end if;
    det := det || ' · desconto R$ ' || n.desconto_manual;
  end if;

  if p ? 'obs' and public.perm_b(m, 'cl_obs') then n.obs := left(coalesce(p->>'obs', ''), 300); end if;

  s := coalesce(nullif(p->>'status', ''), n.status);
  if s not in ('agendado', 'confirmado', 'chegou', 'finalizado', 'faltou', 'cancelado') then raise exception 'status_invalido'; end if;
  if not novo and s is distinct from o.status then
    if not dono then
      if s = 'cancelado' then perform public.perm_exigir(m, 'cancelar', 'cancelar horário');
      elsif s = 'faltou' then perform public.perm_exigir(m, 'falta', 'marcar falta');
      elsif s = 'finalizado' then perform public.perm_exigir(m, 'cm_finalizar', 'finalizar a comanda (receber o pagamento)');
        -- Quem não é da recepção nem do nível Gestor: só a própria comanda e só com a recepção ausente
        -- (folga, almoço, bloqueio) ou fora do horário oficial da barbearia (hora extra). Regra em fluxo-caixa.sql.
        if coalesce(m->>'tipo', '') not in ('recepcao', 'gestor') then
          if n.barber_id is distinct from bid then raise exception 'perm_negada: finalizar a comanda de outro profissional' using errcode = '42501'; end if;
          if not public.cx_recepcao_ausente(cid) then raise exception 'perm_recepcao' using errcode = '42501'; end if;
        end if;
      elsif s = 'agendado' and o.status in ('cancelado', 'faltou') then perform public.perm_exigir(m, 'cancelar', 'reativar horário');
      end if;
    end if;
    if s = 'cancelado' then n.obs := concat_ws(' · ', nullif(n.obs, ''), 'Cancelado pela equipe'); end if;
    if s = 'finalizado' then
      n.pagamento := public.ag_pag_norm(p->'pagamento', n.valor); n.pago_em := now();
    end if;
    det := det || ' · status ' || coalesce(o.status, '') || ' → ' || s;
  end if;
  n.status := s; n.atualizado_em := now();
  -- Profissional que não finaliza: "Enviar para a recepção" põe a comanda na fila Aguardando pagamento.
  if coalesce((p->>'enviar')::boolean, false) and s in ('agendado', 'confirmado', 'chegou') then
    n.cmd_enviada := now(); if n.status in ('agendado', 'confirmado') then n.status := 'chegou'; end if;
    det := det || ' · enviou para a recepção';
  end if;

  if novo then
    insert into ag_agendamentos (id, company_id, barber_id, cliente_id, cliente_nome, cliente_fone, inicio, fim, servicos, produtos, subtotal, valor, desconto_manual, status, origem, obs)
    values (n.id, cid, n.barber_id, n.cliente_id, n.cliente_nome, n.cliente_fone, n.inicio, n.fim, n.servicos, n.produtos, coalesce(n.subtotal, 0), coalesce(n.valor, 0), coalesce(n.desconto_manual, 0), 'agendado', 'equipe', n.obs);
    perform public.ag_log_add(cid, n.barber_id, n.id, 'marcou', n.cliente_nome || ' · ' || to_char(n.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'));
  else
    update ag_agendamentos set barber_id = n.barber_id, cliente_id = n.cliente_id, cliente_nome = n.cliente_nome, cliente_fone = n.cliente_fone,
      inicio = n.inicio, fim = n.fim, servicos = n.servicos, produtos = n.produtos, subtotal = n.subtotal, valor = n.valor,
      desconto_manual = n.desconto_manual, status = n.status, obs = n.obs, pagamento = n.pagamento, pago_em = n.pago_em, cmd_enviada = n.cmd_enviada, atualizado_em = now()
    where id = n.id;
    if (n.inicio, n.barber_id) is distinct from (o.inicio, o.barber_id) then
      det := ' · ' || to_char(o.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' → ' || to_char(n.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI')
        || case when n.barber_id is distinct from o.barber_id then ' (' || coalesce((select name from barbers where id = n.barber_id), '') || ')' else '' end || det;
    end if;
    perform public.ag_log_add(cid, n.barber_id, n.id,
      case when n.status is distinct from o.status then case n.status when 'finalizado' then 'fechou a comanda' when 'cancelado' then 'cancelou' when 'faltou' then 'marcou falta' else 'mudou o status' end
           when (n.inicio, n.barber_id) is distinct from (o.inicio, o.barber_id) then 'remarcou' else 'alterou' end,
      n.cliente_nome || case when n.status = 'finalizado' and o.status <> 'finalizado' then ' · R$ ' || n.valor || ' (' || coalesce(n.pagamento->>'forma', '') || ')' else '' end || det);
  end if;
  return jsonb_build_object('id', n.id);
end $function$;

-- Pacotes do cliente na ficha/comanda: + preço (para o valor da sessão) e o id do uso neste horário (para desfazer).
create or replace function public.pac_cliente(p_cliente uuid, p_ag uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company();
begin
  if cid is null or p_cliente is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'nome', v.nome, 'sessoes', v.sessoes, 'usadas', v.usadas, 'validade', v.validade, 'servicos', v.servicos,
      'preco', v.preco, 'valor_sessao', round(v.preco / v.sessoes, 2),
      'uso_id', (select u.id from ag_pacote_usos u where p_ag is not null and u.venda_id = v.id and u.agendamento_id = p_ag limit 1),
      'sessao_n', (select (select count(*) from ag_pacote_usos u2 where u2.venda_id = v.id and u2.em <= u.em) from ag_pacote_usos u where p_ag is not null and u.venda_id = v.id and u.agendamento_id = p_ag limit 1),
      'usado_neste', p_ag is not null and exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag)) order by v.vendido_em)
    from ag_pacote_vendas v where v.company_id = cid and v.cliente_id = p_cliente and v.status = 'ativo'
      and ((v.usadas < v.sessoes and (v.validade is null or v.validade >= (now() at time zone 'America/Sao_Paulo')::date))
        or (p_ag is not null and exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag)))), '[]'::jsonb);
end $$;

-- Desfazer: a equipe (dono, gestor, recepção) ou o próprio profissional, no mesmo dia, numa sessão do atendimento dele.
create or replace function public.pac_desfazer(p_uso uuid) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); u ag_pacote_usos;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  select * into u from ag_pacote_usos where id = p_uso and company_id = cid;
  if not found then return; end if;
  if not (public.pac_equipe() or (u.barber_id is not null and u.barber_id = public.my_barber()
      and (u.em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date)) then
    raise exception 'perm_negada: desfazer sessão' using errcode = '42501';
  end if;
  delete from ag_pacote_usos where id = u.id;
  update ag_pacote_vendas set usadas = greatest(0, usadas - 1) where id = u.venda_id;
  perform public.ag_log_add(cid, u.barber_id, u.agendamento_id, 'desfez sessão do pacote', (select nome || ' · ' || cliente_nome from ag_pacote_vendas where id = u.venda_id));
end $$;
