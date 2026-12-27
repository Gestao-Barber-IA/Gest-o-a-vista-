-- Mensagem de venda do plano mensal: mostra sessões feitas, restantes e validade; vendido numa comanda aberta, sai ao fechá-la.
alter table ag_pacote_vendas add column if not exists msg_venda_ag uuid;
CREATE OR REPLACE FUNCTION public.pac_vender(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); pk ag_pacotes; cli ag_clientes; bid text := nullif(p->>'barber_id', ''); vid uuid; mov bigint;
  r jsonb; sv uuid[]; rot uuid[]; quem text; tit text; preco numeric; tr jsonb; i int; ag jsonb; abid text; srv ag_servicos; ini timestamptz; n int := 0; dias int[]; p2 text; p2i int; val date; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not public.pac_equipe() then raise exception 'perm_negada: vender plano mensal' using errcode = '42501'; end if;
  select * into pk from ag_pacotes where id = (p->>'pacote_id')::uuid and company_id = cid and ativo;
  if not found then raise exception 'pacote_invalido'; end if;
  select * into cli from ag_clientes where id = (p->>'cliente_id')::uuid and company_id = cid;
  if not found then raise exception 'cliente_invalido'; end if;
  if bid is not null and not exists (select 1 from barbers where id = bid and company_id = cid) then raise exception 'profissional_invalido'; end if;
  r := coalesce(pk.regras, '{}'::jsonb); sv := coalesce(pk.servicos, '{}'); preco := pk.preco;
  select coalesce(array_agg(nullif(x, '')::uuid order by o), '{}') into rot from jsonb_array_elements_text(coalesce(r->'roteiro', '[]'::jsonb)) with ordinality t(x, o);
  -- trocas de serviço
  for i in select (jsonb_array_elements_text(coalesce(p->'trocas', '[]'::jsonb)))::int loop
    tr := r->'trocas'->i; if tr is null then raise exception 'troca_invalida'; end if;
    sv := array_replace(sv, (tr->>'de')::uuid, (tr->>'para')::uuid); rot := array_replace(rot, (tr->>'de')::uuid, (tr->>'para')::uuid);
    if not ((tr->>'para')::uuid = any(sv)) then sv := sv || (tr->>'para')::uuid; end if;
    preco := preco + coalesce((tr->>'acrescimo')::numeric, 0);
  end loop;
  val := public.pac_validade(hoje, pk.validade_dias, coalesce(r->'dias', pk.regras->'dias'));
  -- outra pessoa (pacote dividido): nome e, se a regra pedir, idade dentro do limite
  p2 := case when coalesce((r->>'compartilhar')::boolean, false) then nullif(left(trim(coalesce(p->'pessoa2'->>'nome', '')), 60), '') end;
  if p2 is not null then
    p2i := nullif(trim(coalesce(p->'pessoa2'->>'idade', '')), '')::int;
    if nullif(r->>'comp_idade', '') is not null and (p2i is null or p2i < 0 or p2i > (r->>'comp_idade')::int) then raise exception 'pacote_idade: %', r->>'comp_idade'; end if;
    r := r || jsonb_build_object('pessoa2', jsonb_build_object('nome', p2, 'idade', p2i));
  end if;
  insert into ag_pacote_vendas (company_id, pacote_id, nome, servicos, cliente_id, cliente_nome, sessoes, preco, forma, barber_id, validade, obs, por, regras, trocas)
    values (cid, pk.id, pk.nome, sv, cli.id, trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')), pk.sessoes, preco, nullif(p->>'forma', ''), bid, val, left(coalesce(p->>'obs', ''), 200), public.cx_quem(),
      r || jsonb_build_object('roteiro', to_jsonb(rot)), coalesce(p->'trocas', '[]'::jsonb))
    returning id into vid;
  -- caixa
  if nullif(p->>'forma', '') is not null then
    if p->>'forma' not in ('dinheiro', 'pix', 'debito', 'credito') then raise exception 'lancamento_invalido'; end if;
    if preco > 0 then
      insert into cx_movimentos (company_id, caixa_id, tipo, categoria, forma, valor, descricao, por, user_id)
        values (cid, (select id from cx_caixas where company_id = cid and status = 'aberto'), 'entrada', 'pacote', p->>'forma', preco,
          left('Plano mensal: ' || pk.nome || ' · ' || trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')), 200), public.cx_quem(), auth.uid()) returning id into mov;
      update ag_pacote_vendas set cx_mov_id = mov where id = vid;
    end if;
  end if;
  -- sessões na agenda
  ag := p->'agenda';
  if ag is not null and jsonb_array_length(coalesce(ag->'sessoes', '[]'::jsonb)) > 0 then
    abid := coalesce(nullif(ag->>'barber_id', ''), bid);
    if abid is null or not exists (select 1 from barbers where id = abid and company_id = cid) then raise exception 'profissional_invalido'; end if;

    if jsonb_array_length(ag->'sessoes') > pk.sessoes then raise exception 'pacote_sessoes'; end if;
    select array_agg(x::int) into dias from jsonb_array_elements_text(coalesce(r->'dias', '[]'::jsonb)) x;
    for ini in select (jsonb_array_elements_text(ag->'sessoes'))::timestamptz loop
      n := n + 1;
      -- serviço escolhido na venda para esta sessão (só entre os que o pacote cobre), senão o do roteiro
      select * into srv from ag_servicos where company_id = cid and id = coalesce(
        case when nullif(ag->'servicos'->>(n - 1), '')::uuid = any(sv) then (ag->'servicos'->>(n - 1))::uuid end, rot[n], nullif(ag->>'servico_id', '')::uuid, sv[1]);
      if not found then raise exception 'pacote_servico'; end if;
      if ini < now() - interval '1 hour' then raise exception 'pacote_passado: %', n; end if;
      if val is not null and (ini at time zone 'America/Sao_Paulo')::date > val then raise exception 'pacote_prazo: %', n; end if;
      if coalesce(array_length(dias, 1), 0) > 0 and not (extract(dow from ini at time zone 'America/Sao_Paulo')::int = any(dias)) then raise exception 'pacote_dia: %', n; end if;
      if exists (select 1 from ag_bloqueios b where b.company_id = cid and b.barber_id = abid and tstzrange(b.inicio, b.fim) && tstzrange(ini, ini + make_interval(mins => greatest(srv.duracao, 5)))) then raise exception 'pacote_bloqueio: %', n; end if;
      -- pacote dividido (ex.: pai e filho): a sessão pode ser de outra pessoa; o pacote segue no cadastro do responsável
      tit := trim(cli.nome || ' ' || coalesce(cli.sobrenome, ''));
      quem := case when p2 is not null and nullif(trim(coalesce(ag->'nomes'->>(n - 1), '')), '') is not null then p2 end;
      begin
        insert into ag_agendamentos (company_id, barber_id, cliente_id, cliente_nome, cliente_fone, inicio, fim, servicos, subtotal, valor, status, origem, obs, pacote_venda_id, pacote_sessao)
          values (cid, abid, cli.id, coalesce(quem, tit), cli.fone, ini, ini + make_interval(mins => greatest(srv.duracao, 5)),
            jsonb_build_array(jsonb_build_object('id', srv.id, 'nome', srv.nome, 'preco', srv.preco, 'duracao', srv.duracao)), srv.preco, srv.preco, 'agendado', 'equipe',
            'Plano ' || pk.nome || ' · sessão ' || n || ' de ' || pk.sessoes || case when quem is not null then ' · responsável: ' || tit else '' end, vid, n);
      exception when exclusion_violation then raise exception 'pacote_conflito: %', n;
      end;
    end loop;
  end if;
  perform public.ag_log_add(cid, bid, null, 'vendeu plano mensal', pk.nome || ' · ' || trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')) || case when n > 0 then ' · ' || n || ' sessões agendadas' else '' end);
  -- Vendido dentro de uma comanda ainda aberta: a mensagem de venda sai quando a comanda for fechada, já com as sessões usadas nela.
  if nullif(p->>'agendamento_id', '') is not null and exists (select 1 from ag_agendamentos x where x.id = (p->>'agendamento_id')::uuid and x.company_id = cid
      and x.status in ('agendado', 'confirmado', 'chegou')) then
    update ag_pacote_vendas set msg_venda_ag = (p->>'agendamento_id')::uuid where id = vid;
  else
    perform public.pac_msg_enviar(vid, 'venda');
  end if;
  return jsonb_build_object('id', vid, 'agendadas', n);
end $function$;

CREATE OR REPLACE FUNCTION public.pac_status_trg()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v ag_pacote_vendas; vid uuid; conta boolean := false; r jsonb; enviados uuid[] := '{}';
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.pacote_venda_id is not null then
    select * into v from ag_pacote_vendas where id = new.pacote_venda_id for update;
    if found and v.status = 'ativo' and not exists (select 1 from ag_pacote_usos where agendamento_id = new.id and venda_id = v.id) then
      r := coalesce(v.regras, '{}'::jsonb);
      if new.status = 'finalizado' then conta := true;
      elsif new.status = 'faltou' then conta := coalesce((r->>'falta_conta')::boolean, false);
      elsif new.status = 'cancelado' then conta := coalesce((r->>'falta_conta')::boolean, false) and now() > new.inicio - make_interval(hours => coalesce((r->>'aviso_horas')::int, 24));
      end if;
      if conta and v.usadas < v.sessoes then
        update ag_pacote_vendas set usadas = usadas + 1 where id = v.id;
        insert into ag_pacote_usos (company_id, venda_id, barber_id, agendamento_id, por)
          values (new.company_id, v.id, new.barber_id, new.id, case when new.status = 'finalizado' then public.cx_quem() else 'Automático: ' || case new.status when 'faltou' then 'falta' else 'desmarcou sem aviso' end end);
      end if;
    end if;
  end if;
  -- Plano vendido nesta comanda: ao fechar (ou cancelar/faltar) sai a mensagem de venda, já com as sessões usadas e a validade
  -- (no lugar da mensagem de sessão, para o cliente não receber duas).
  if new.status in ('finalizado', 'cancelado', 'faltou') then
    for vid in select x.id from ag_pacote_vendas x where x.msg_venda_ag = new.id loop
      update ag_pacote_vendas set msg_venda_ag = null where id = vid;
      perform public.pac_msg_enviar(vid, 'venda'); enviados := enviados || vid;
    end loop;
  end if;
  if new.status = 'finalizado' and old.status <> 'finalizado' then
    for vid in select distinct u.venda_id from ag_pacote_usos u where u.agendamento_id = new.id loop
      if vid = any(enviados) then continue; end if;
      select * into v from ag_pacote_vendas where id = vid;
      perform public.pac_msg_enviar(vid, case when v.usadas >= v.sessoes then 'fim' else 'sessao' end);
    end loop;
  end if;
  return new;
end $function$;
