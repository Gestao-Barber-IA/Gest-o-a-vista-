-- Planos mensais: o que antes aparecia como "pacote" passa a ser "plano mensal" (textos, caixa, histórico e mensagens).
-- Só textos: nomes de tabelas, colunas e códigos de erro (pacote_*) continuam iguais.

CREATE OR REPLACE FUNCTION public.pac_msg_padrao(k text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case k
    when 'venda' then E'Olá, {nome}! 🎉 Seu plano mensal *{pacote}* na {empresa} está confirmado.\n\n📅 *Seus horários:*\n{horarios}\n\n{regras}\nQualquer dúvida, é só responder esta mensagem. 💈'
    when 'sessao' then E'Olá, {nome}! ✂️ Obrigado pela visita hoje na {empresa}.\n\n🗓️ *Seu plano mensal {pacote}*\n✅ Sessão de hoje: *{sessao} de {total}*\n🔁 Restam: *{restam}*{validade}\n\n{proximos}Se precisar remarcar, é só responder esta mensagem. Até lá! 💈'
    when 'fim' then E'Olá, {nome}! ✂️ Obrigado pela visita hoje na {empresa}.\n\n🎉 Hoje foi a *última sessão* do seu plano mensal *{pacote}* ({total} de {total}).\nQuer renovar e já deixar os próximos horários garantidos? Responda esta mensagem ou fale com a recepção. 💈'
  end;
$function$;

CREATE OR REPLACE FUNCTION public.pac_msg_enviar(p_venda uuid, p_tipo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v ag_pacote_vendas; cli ag_clientes; r jsonb; t text; emp text; slug text; hs text; restam int;
begin
  select * into v from ag_pacote_vendas where id = p_venda; if not found then return; end if;
  r := coalesce(v.regras, '{}'::jsonb);
  if p_tipo = 'venda' and coalesce((r->>'msg_venda_on')::boolean, true) is not true then return; end if;
  if p_tipo in ('sessao', 'fim') and coalesce((r->>'msg_sessao_on')::boolean, true) is not true then return; end if;
  select * into cli from ag_clientes where id = v.cliente_id;
  if not found or length(regexp_replace(coalesce(cli.fone, ''), '\D', '', 'g')) < 10 then return; end if;
  select name into emp from companies where id = v.company_id;
  select c.slug into slug from ag_config c where c.company_id = v.company_id;
  t := coalesce(nullif(trim(r->>('msg_' || p_tipo)), ''), public.pac_msg_padrao(p_tipo));
  restam := greatest(0, v.sessoes - v.usadas);
  hs := public.pac_horarios_txt(v.id, case when p_tipo = 'venda' then '-infinity'::timestamptz else now() end);
  t := replace(t, '{nome}', split_part(coalesce(cli.nome, ''), ' ', 1));
  t := replace(t, '{empresa}', coalesce(emp, ''));
  t := replace(t, '{pacote}', v.nome);
  t := replace(t, '{sessao}', v.usadas::text);
  t := replace(t, '{total}', v.sessoes::text);
  t := replace(t, '{restam}', restam::text || case when restam = 1 then ' sessão' else ' sessões' end);
  t := replace(t, '{validade}', case when v.validade is null then '' else E'\n📅 Válido até: *' || to_char(v.validade, 'DD/MM/YYYY') || '*' end);
  t := replace(t, '{horarios}', coalesce(hs, 'A combinar com a recepção.'));
  t := replace(t, '{proximos}', case when hs is null then '' else E'📅 *Seus próximos horários:*\n' || hs || E'\n\n' end);
  t := replace(t, '{regras}', case when coalesce(trim(r->>'texto'), '') = '' then '' else E'📌 *Regras do plano:*\n' || trim(r->>'texto') || E'\n' end);
  t := replace(t, '{link}', case when coalesce(slug, '') = '' then '' else 'https://gestaoperformance.vercel.app/agendar/' || slug end);
  t := regexp_replace(t, E'\n{3,}', E'\n\n', 'g');
  insert into wa_saida (company_id, fone, texto) values (v.company_id, cli.fone, trim(t));
end $function$;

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
  val := case when pk.validade_dias > 0 then hoje + pk.validade_dias else null end;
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
  perform public.pac_msg_enviar(vid, 'venda');
  return jsonb_build_object('id', vid, 'agendadas', n);
end $function$;

CREATE OR REPLACE FUNCTION public.pac_agendar(p_venda uuid, p_barber text, p_inicio timestamp with time zone, p_nome text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); v ag_pacote_vendas; srv ag_servicos; cli ag_clientes; n int; dias int[]; novo uuid; quem text;
begin
  if cid is null or not public.pac_equipe() then raise exception 'perm_negada: agendar sessão do plano' using errcode = '42501'; end if;
  select * into v from ag_pacote_vendas where id = p_venda and company_id = cid and status = 'ativo';
  if not found then raise exception 'pacote_invalido'; end if;
  if not exists (select 1 from barbers where id = p_barber and company_id = cid) then raise exception 'profissional_invalido'; end if;
  if v.usadas + (select count(*) from ag_agendamentos a where a.pacote_venda_id = v.id and a.status in ('agendado', 'confirmado', 'chegou')
      and not exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id)) >= v.sessoes then raise exception 'pacote_esgotado'; end if;
  if p_inicio < now() - interval '1 hour' then raise exception 'pacote_passado: 1'; end if;
  if v.validade is not null and (p_inicio at time zone 'America/Sao_Paulo')::date > v.validade then raise exception 'pacote_prazo: 1'; end if;
  select array_agg(x::int) into dias from jsonb_array_elements_text(coalesce(v.regras->'dias', '[]'::jsonb)) x;
  if coalesce(array_length(dias, 1), 0) > 0 and not (extract(dow from p_inicio at time zone 'America/Sao_Paulo')::int = any(dias)) then raise exception 'pacote_dia: 1'; end if;
  select * into cli from ag_clientes where id = v.cliente_id;
  -- a sessão que falta: o menor número sem horário ativo nem uso
  select min(g) into n from generate_series(1, v.sessoes) g where not exists (select 1 from ag_agendamentos a where a.pacote_venda_id = v.id and a.pacote_sessao = g
    and (a.status in ('agendado', 'confirmado', 'chegou', 'finalizado') or exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id)));
  n := coalesce(n, v.sessoes);
  select * into srv from ag_servicos where company_id = cid and id = coalesce(nullif(v.regras->'roteiro'->>(n - 1), '')::uuid, v.servicos[1]);
  if not found then select * into srv from ag_servicos where company_id = cid and ativo order by preco desc limit 1; end if;
  -- só o responsável ou a outra pessoa informada na venda
  quem := nullif(trim(coalesce(p_nome, '')), '');
  if quem is not null and lower(quem) = lower(v.cliente_nome) then quem := null; end if;
  if quem is not null then
    if lower(quem) <> lower(coalesce(v.regras->'pessoa2'->>'nome', '')) then raise exception 'pacote_pessoa'; end if;
    quem := v.regras->'pessoa2'->>'nome';
  end if;
  begin
    insert into ag_agendamentos (company_id, barber_id, cliente_id, cliente_nome, cliente_fone, inicio, fim, servicos, subtotal, valor, status, origem, obs, pacote_venda_id, pacote_sessao)
      values (cid, p_barber, v.cliente_id, coalesce(quem, v.cliente_nome), coalesce(cli.fone, ''), p_inicio, p_inicio + make_interval(mins => greatest(srv.duracao, 5)),
        jsonb_build_array(jsonb_build_object('id', srv.id, 'nome', srv.nome, 'preco', srv.preco, 'duracao', srv.duracao)), srv.preco, srv.preco, 'agendado', 'equipe',
        'Plano ' || v.nome || ' · sessão ' || n || ' de ' || v.sessoes || case when quem is not null then ' · responsável: ' || v.cliente_nome else '' end, v.id, n) returning ag_agendamentos.id into novo;
  exception when exclusion_violation then raise exception 'pacote_conflito: 1';
  end;
  perform public.ag_log_add(cid, p_barber, novo, 'agendou sessão do plano', v.nome || ' · ' || v.cliente_nome);
  return jsonb_build_object('id', novo);
end $function$;

CREATE OR REPLACE FUNCTION public.pac_cancelar(p_venda uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company();
begin
  if not public.is_gestor() then raise exception 'perm_negada: cancelar plano mensal' using errcode = '42501'; end if;
  update ag_pacote_vendas set status = 'cancelado' where id = p_venda and company_id = cid;
  perform public.ag_log_add(cid, null, null, 'cancelou plano mensal', (select nome || ' · ' || cliente_nome from ag_pacote_vendas where id = p_venda));
end $function$;

CREATE OR REPLACE FUNCTION public.pac_usar(p_venda uuid, p_barber text, p_ag uuid)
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
  if p_ag is not null and exists (select 1 from ag_pacote_usos where venda_id = v.id and agendamento_id = p_ag) then raise exception 'pacote_ja_usado'; end if;
  if p_barber is not null and not exists (select 1 from barbers where id = p_barber and company_id = cid) then raise exception 'profissional_invalido'; end if;
  update ag_pacote_vendas set usadas = usadas + 1 where id = v.id;
  insert into ag_pacote_usos (company_id, venda_id, barber_id, agendamento_id, por) values (cid, v.id, p_barber, p_ag, public.cx_quem());
  perform public.ag_log_add(cid, p_barber, p_ag, 'usou sessão do pacote', v.nome || ' · ' || v.cliente_nome || ' · ' || (v.usadas + 1) || ' de ' || v.sessoes);
  return jsonb_build_object('usadas', v.usadas + 1, 'sessoes', v.sessoes);
end $function$;

update ag_pacotes set regras = regras
  || case when regras ? 'msg_venda' then jsonb_build_object('msg_venda', replace(regras->>'msg_venda', 'Seu pacote *{pacote}*', 'Seu plano mensal *{pacote}*')) else '{}'::jsonb end
  || case when regras ? 'msg_sessao' then jsonb_build_object('msg_sessao', replace(regras->>'msg_sessao', '📦 *Seu pacote {pacote}*', '🗓️ *Seu plano mensal {pacote}*')) else '{}'::jsonb end
  || case when regras ? 'msg_fim' then jsonb_build_object('msg_fim', replace(regras->>'msg_fim', 'do seu pacote *{pacote}*', 'do seu plano mensal *{pacote}*')) else '{}'::jsonb end
where regras ?| array['msg_venda', 'msg_sessao', 'msg_fim'];
