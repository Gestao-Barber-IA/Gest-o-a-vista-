-- Pacote dividido (ex.: Pai e filho): regras.compartilhar = true permite marcar sessões para outra pessoa.
-- O horário fica com o nome de quem é atendido; o pacote, a cobrança e as mensagens seguem no cadastro do responsável.
-- regras.comp_idade (opcional): idade máxima da outra pessoa (ex.: filho até 12 anos). A outra pessoa (nome e idade)
-- é informada na venda e fica guardada em ag_pacote_vendas.regras->'pessoa2'; só ela pode usar as sessões além do responsável.
-- Aplicar depois de pacote-roteiro.sql.

create or replace function public.pac_vender(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); pk ag_pacotes; cli ag_clientes; bid text := nullif(p->>'barber_id', ''); vid uuid; mov bigint;
  r jsonb; sv uuid[]; rot uuid[]; quem text; tit text; preco numeric; tr jsonb; i int; ag jsonb; abid text; srv ag_servicos; ini timestamptz; n int := 0; dias int[]; p2 text; p2i int; val date; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not public.pac_equipe() then raise exception 'perm_negada: vender pacote' using errcode = '42501'; end if;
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
          left('Pacote: ' || pk.nome || ' · ' || trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')), 200), public.cx_quem(), auth.uid()) returning id into mov;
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
            'Pacote ' || pk.nome || ' · sessão ' || n || ' de ' || pk.sessoes || case when quem is not null then ' · responsável: ' || tit else '' end, vid, n);
      exception when exclusion_violation then raise exception 'pacote_conflito: %', n;
      end;
    end loop;
  end if;
  perform public.ag_log_add(cid, bid, null, 'vendeu pacote', pk.nome || ' · ' || trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')) || case when n > 0 then ' · ' || n || ' sessões agendadas' else '' end);
  perform public.pac_msg_enviar(vid, 'venda');
  return jsonb_build_object('id', vid, 'agendadas', n);
end $$;

-- Agendar uma sessão que ficou sem horário (ex.: desmarcada com aviso).
drop function if exists public.pac_agendar(uuid, text, timestamptz);
create or replace function public.pac_agendar(p_venda uuid, p_barber text, p_inicio timestamptz, p_nome text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v ag_pacote_vendas; srv ag_servicos; cli ag_clientes; n int; dias int[]; novo uuid; quem text;
begin
  if cid is null or not public.pac_equipe() then raise exception 'perm_negada: agendar sessão do pacote' using errcode = '42501'; end if;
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
        'Pacote ' || v.nome || ' · sessão ' || n || ' de ' || v.sessoes || case when quem is not null then ' · responsável: ' || v.cliente_nome else '' end, v.id, n) returning ag_agendamentos.id into novo;
  exception when exclusion_violation then raise exception 'pacote_conflito: 1';
  end;
  perform public.ag_log_add(cid, p_barber, novo, 'agendou sessão do pacote', v.nome || ' · ' || v.cliente_nome);
  return jsonb_build_object('id', novo);
end $$;


-- Sessões agendadas de cada venda (tela Pacotes): + o nome de quem é atendido (pacote dividido).
create or replace function public.pac_agenda(p_vendas uuid[]) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'venda', a.pacote_venda_id, 'n', a.pacote_sessao, 'inicio', a.inicio, 'barber_id', a.barber_id, 'status', a.status, 'nome', a.cliente_nome,
      'usada', exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id)) order by a.inicio), '[]'::jsonb)
  from ag_agendamentos a where a.company_id = public.my_company() and public.pac_equipe() and a.pacote_venda_id = any(p_vendas);
$$;
revoke all on function public.pac_agendar(uuid, text, timestamptz, text) from public, anon;
grant execute on function public.pac_agendar(uuid, text, timestamptz, text) to authenticated;

-- Mensagens: nas sessões de outra pessoa, o nome dela aparece na lista de horários (ex.: "… com Rafael · Pedro").
create or replace function public.pac_horarios_txt(p_venda uuid, p_depois timestamptz) returns text language sql stable security definer set search_path = public as $$
  select string_agg('• ' || coalesce(a.pacote_sessao::text || 'ª sessão: ', '') ||
      (array['dom','seg','ter','qua','qui','sex','sáb'])[extract(dow from a.inicio at time zone 'America/Sao_Paulo')::int + 1] || ', ' ||
      to_char(a.inicio at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || ' com ' || split_part(coalesce(b.name, ''), ' ', 1) ||
      case when a.cliente_nome <> v.cliente_nome then ' · ' || split_part(a.cliente_nome, ' ', 1) else '' end, E'\n' order by a.inicio)
  from ag_agendamentos a join ag_pacote_vendas v on v.id = a.pacote_venda_id left join barbers b on b.id = a.barber_id
  where a.pacote_venda_id = p_venda and a.status in ('agendado', 'confirmado', 'chegou') and a.inicio > p_depois;
$$;
revoke all on function public.pac_horarios_txt(uuid, timestamptz) from public, anon, authenticated;
