-- Regras dos pacotes (cada empresa configura as suas, por pacote) e sessões agendadas na contratação.
-- regras (jsonb no pacote e copiado na venda):
--   agendar bool            agendar todas as sessões na venda (profissional, dia e horário fixos)
--   intervalo int           dias entre as sessões (7 = semanal)
--   dias int[]              dias da semana permitidos (0 = domingo … 6 = sábado); vazio = todos
--   falta_conta bool        falta (ou cancelamento sem aviso) conta como sessão feita
--   aviso_horas int         antecedência mínima para desmarcar sem perder a sessão
--   trocas [{de, para, acrescimo}]  troca de serviço na contratação, com acréscimo no preço do pacote
--   desc_produtos numeric   % de desconto nos produtos enquanto o pacote estiver ativo
--   brinde text             benefício para lembrar na comanda (ex.: 1 consumo da geladeira)
--   texto text              regras escritas (aparecem na venda e na mensagem de boas-vindas)
--   msg_venda_on / msg_venda, msg_sessao_on / msg_sessao, msg_fim   mensagens no WhatsApp da empresa
-- Aplicar depois de cadastros.sql e pacote-comanda.sql.

alter table public.ag_pacotes add column if not exists regras jsonb not null default '{}'::jsonb;
alter table public.ag_pacote_vendas add column if not exists regras jsonb not null default '{}'::jsonb;
alter table public.ag_pacote_vendas add column if not exists trocas jsonb not null default '[]'::jsonb;
alter table public.ag_agendamentos add column if not exists pacote_venda_id uuid references public.ag_pacote_vendas(id) on delete set null;
alter table public.ag_agendamentos add column if not exists pacote_sessao int;
create index if not exists ag_agend_pacote on public.ag_agendamentos (pacote_venda_id) where pacote_venda_id is not null;

-- Textos padrão das mensagens (o dono pode trocar em cada pacote).
create or replace function public.pac_msg_padrao(k text) returns text language sql immutable as $$
  select case k
    when 'venda' then E'Olá, {nome}! 🎉 Seu pacote *{pacote}* na {empresa} está confirmado.\n\n📅 *Seus horários:*\n{horarios}\n\n{regras}\nQualquer dúvida, é só responder esta mensagem. 💈'
    when 'sessao' then E'Olá, {nome}! ✂️ Obrigado pela visita hoje na {empresa}.\n\n📦 *Seu pacote {pacote}*\n✅ Sessão de hoje: *{sessao} de {total}*\n🔁 Restam: *{restam}*{validade}\n\n{proximos}Se precisar remarcar, é só responder esta mensagem. Até lá! 💈'
    when 'fim' then E'Olá, {nome}! ✂️ Obrigado pela visita hoje na {empresa}.\n\n🎉 Hoje foi a *última sessão* do seu pacote *{pacote}* ({total} de {total}).\nQuer renovar e já deixar os próximos horários garantidos? Responda esta mensagem ou fale com a recepção. 💈'
  end;
$$;

-- Lista "• 2ª sessão: sáb, 19/12 às 10:00 com Rafael" dos horários futuros de uma venda.
create or replace function public.pac_horarios_txt(p_venda uuid, p_depois timestamptz) returns text language sql stable security definer set search_path = public as $$
  select string_agg('• ' || coalesce(a.pacote_sessao::text || 'ª sessão: ', '') ||
      (array['dom','seg','ter','qua','qui','sex','sáb'])[extract(dow from a.inicio at time zone 'America/Sao_Paulo')::int + 1] || ', ' ||
      to_char(a.inicio at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || ' com ' || split_part(coalesce(b.name, ''), ' ', 1), E'\n' order by a.inicio)
  from ag_agendamentos a left join barbers b on b.id = a.barber_id
  where a.pacote_venda_id = p_venda and a.status in ('agendado', 'confirmado', 'chegou') and a.inicio > p_depois;
$$;

-- Monta e põe na fila do WhatsApp da empresa (wa_saida) a mensagem de um pacote.
create or replace function public.pac_msg_enviar(p_venda uuid, p_tipo text) returns void language plpgsql security definer set search_path = public as $$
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
  t := replace(t, '{regras}', case when coalesce(trim(r->>'texto'), '') = '' then '' else E'📌 *Regras do pacote:*\n' || trim(r->>'texto') || E'\n' end);
  t := replace(t, '{link}', case when coalesce(slug, '') = '' then '' else 'https://gestaoperformance.vercel.app/agendar/' || slug end);
  t := regexp_replace(t, E'\n{3,}', E'\n\n', 'g');
  insert into wa_saida (company_id, fone, texto) values (v.company_id, cli.fone, trim(t));
end $$;
revoke all on function public.pac_msg_enviar(uuid, text), public.pac_horarios_txt(uuid, timestamptz) from public, anon, authenticated;

-- Venda: + trocas escolhidas (índices de regras.trocas) e, com agenda, todas as sessões marcadas de uma vez.
-- p: {pacote_id, cliente_id, barber_id?, forma?, obs, trocas:[int], agenda:{barber_id, servico_id?, sessoes:[timestamptz]}}
drop function if exists public.pac_vender(jsonb);
create or replace function public.pac_vender(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); pk ag_pacotes; cli ag_clientes; bid text := nullif(p->>'barber_id', ''); vid uuid; mov bigint;
  r jsonb; sv uuid[]; preco numeric; tr jsonb; i int; ag jsonb; abid text; srv ag_servicos; ini timestamptz; n int := 0; dias int[]; val date; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not public.pac_equipe() then raise exception 'perm_negada: vender pacote' using errcode = '42501'; end if;
  select * into pk from ag_pacotes where id = (p->>'pacote_id')::uuid and company_id = cid and ativo;
  if not found then raise exception 'pacote_invalido'; end if;
  select * into cli from ag_clientes where id = (p->>'cliente_id')::uuid and company_id = cid;
  if not found then raise exception 'cliente_invalido'; end if;
  if bid is not null and not exists (select 1 from barbers where id = bid and company_id = cid) then raise exception 'profissional_invalido'; end if;
  r := coalesce(pk.regras, '{}'::jsonb); sv := coalesce(pk.servicos, '{}'); preco := pk.preco;
  -- trocas de serviço
  for i in select (jsonb_array_elements_text(coalesce(p->'trocas', '[]'::jsonb)))::int loop
    tr := r->'trocas'->i; if tr is null then raise exception 'troca_invalida'; end if;
    sv := array_replace(sv, (tr->>'de')::uuid, (tr->>'para')::uuid);
    if not ((tr->>'para')::uuid = any(sv)) then sv := sv || (tr->>'para')::uuid; end if;
    preco := preco + coalesce((tr->>'acrescimo')::numeric, 0);
  end loop;
  val := case when pk.validade_dias > 0 then hoje + pk.validade_dias else null end;
  insert into ag_pacote_vendas (company_id, pacote_id, nome, servicos, cliente_id, cliente_nome, sessoes, preco, forma, barber_id, validade, obs, por, regras, trocas)
    values (cid, pk.id, pk.nome, sv, cli.id, trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')), pk.sessoes, preco, nullif(p->>'forma', ''), bid, val, left(coalesce(p->>'obs', ''), 200), public.cx_quem(), r, coalesce(p->'trocas', '[]'::jsonb))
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
    select * into srv from ag_servicos where company_id = cid and id = coalesce(nullif(ag->>'servico_id', '')::uuid, sv[1]);
    if not found then raise exception 'pacote_servico'; end if;
    if jsonb_array_length(ag->'sessoes') > pk.sessoes then raise exception 'pacote_sessoes'; end if;
    select array_agg(x::int) into dias from jsonb_array_elements_text(coalesce(r->'dias', '[]'::jsonb)) x;
    for ini in select (jsonb_array_elements_text(ag->'sessoes'))::timestamptz loop
      n := n + 1;
      if ini < now() - interval '1 hour' then raise exception 'pacote_passado: %', n; end if;
      if val is not null and (ini at time zone 'America/Sao_Paulo')::date > val then raise exception 'pacote_prazo: %', n; end if;
      if coalesce(array_length(dias, 1), 0) > 0 and not (extract(dow from ini at time zone 'America/Sao_Paulo')::int = any(dias)) then raise exception 'pacote_dia: %', n; end if;
      if exists (select 1 from ag_bloqueios b where b.company_id = cid and b.barber_id = abid and tstzrange(b.inicio, b.fim) && tstzrange(ini, ini + make_interval(mins => greatest(srv.duracao, 5)))) then raise exception 'pacote_bloqueio: %', n; end if;
      begin
        insert into ag_agendamentos (company_id, barber_id, cliente_id, cliente_nome, cliente_fone, inicio, fim, servicos, subtotal, valor, status, origem, obs, pacote_venda_id, pacote_sessao)
          values (cid, abid, cli.id, trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')), cli.fone, ini, ini + make_interval(mins => greatest(srv.duracao, 5)),
            jsonb_build_array(jsonb_build_object('id', srv.id, 'nome', srv.nome, 'preco', srv.preco, 'duracao', srv.duracao)), srv.preco, srv.preco, 'agendado', 'equipe',
            'Pacote ' || pk.nome || ' · sessão ' || n || ' de ' || pk.sessoes, vid, n);
      exception when exclusion_violation then raise exception 'pacote_conflito: %', n;
      end;
    end loop;
  end if;
  perform public.ag_log_add(cid, bid, null, 'vendeu pacote', pk.nome || ' · ' || trim(cli.nome || ' ' || coalesce(cli.sobrenome, '')) || case when n > 0 then ' · ' || n || ' sessões agendadas' else '' end);
  perform public.pac_msg_enviar(vid, 'venda');
  return jsonb_build_object('id', vid, 'agendadas', n);
end $$;

-- Agendar uma sessão que ficou sem horário (ex.: desmarcada com aviso).
create or replace function public.pac_agendar(p_venda uuid, p_barber text, p_inicio timestamptz) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v ag_pacote_vendas; srv ag_servicos; cli ag_clientes; n int; dias int[]; id uuid;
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
  select * into srv from ag_servicos where company_id = cid and id = v.servicos[1];
  if not found then select * into srv from ag_servicos where company_id = cid and ativo order by preco desc limit 1; end if;
  select * into cli from ag_clientes where id = v.cliente_id;
  select coalesce(max(pacote_sessao), 0) + 1 into n from ag_agendamentos where pacote_venda_id = v.id;
  n := least(n, v.sessoes);
  begin
    insert into ag_agendamentos (company_id, barber_id, cliente_id, cliente_nome, cliente_fone, inicio, fim, servicos, subtotal, valor, status, origem, obs, pacote_venda_id, pacote_sessao)
      values (cid, p_barber, v.cliente_id, v.cliente_nome, coalesce(cli.fone, ''), p_inicio, p_inicio + make_interval(mins => greatest(srv.duracao, 5)),
        jsonb_build_array(jsonb_build_object('id', srv.id, 'nome', srv.nome, 'preco', srv.preco, 'duracao', srv.duracao)), srv.preco, srv.preco, 'agendado', 'equipe',
        'Pacote ' || v.nome || ' · sessão ' || n || ' de ' || v.sessoes, v.id, n) returning ag_agendamentos.id into id;
  exception when exclusion_violation then raise exception 'pacote_conflito: 1';
  end;
  perform public.ag_log_add(cid, p_barber, id, 'agendou sessão do pacote', v.nome || ' · ' || v.cliente_nome);
  return jsonb_build_object('id', id);
end $$;

-- Ao finalizar / faltar / cancelar um horário: conta a sessão do pacote e manda a mensagem.
create or replace function public.pac_status_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare v ag_pacote_vendas; vid uuid; conta boolean := false; r jsonb;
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
  if new.status = 'finalizado' and old.status <> 'finalizado' then
    for vid in select distinct u.venda_id from ag_pacote_usos u where u.agendamento_id = new.id loop
      select * into v from ag_pacote_vendas where id = vid;
      perform public.pac_msg_enviar(vid, case when v.usadas >= v.sessoes then 'fim' else 'sessao' end);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists ag_pacote_status on public.ag_agendamentos;
create trigger ag_pacote_status after update of status on public.ag_agendamentos for each row execute function public.pac_status_trg();

-- Preço dos itens na comanda: + sessão agendada pelo pacote (sem uso ainda) e desconto do pacote nos produtos.
create or replace function public.ag_precos_ok(p_novo jsonb, p_velho jsonb, p_company uuid, p_tipo text, p_ag uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from jsonb_array_elements(coalesce(p_novo, '[]'::jsonb)) n
    where not exists (select 1 from jsonb_array_elements(coalesce(p_velho, '[]'::jsonb)) v where v->>'id' = n->>'id' and (v->>'preco')::numeric = (n->>'preco')::numeric
        and coalesce(v->>'pacote', '') = coalesce(n->>'pacote', '') and coalesce(v->>'pac_valor', '') = coalesce(n->>'pac_valor', ''))
      and not (coalesce(n->>'pacote', '') = '' and p_tipo = 'sv' and exists (select 1 from ag_servicos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric))
      and not (coalesce(n->>'pacote', '') = '' and p_tipo = 'pr' and exists (select 1 from ag_produtos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric))
      and not (p_tipo = 'sv' and p_ag is not null and coalesce(n->>'pacote', '') <> '' and coalesce((n->>'preco')::numeric, -1) = 0
        and exists (select 1 from ag_pacote_vendas pv where pv.company_id = p_company and pv.id::text = n->>'pacote'
          and round(pv.preco / pv.sessoes, 2) = coalesce((n->>'pac_valor')::numeric, -1)
          and (exists (select 1 from ag_pacote_usos u where u.venda_id = pv.id and u.agendamento_id = p_ag)
            or exists (select 1 from ag_agendamentos a where a.id = p_ag and a.pacote_venda_id = pv.id))))
      and not (p_tipo = 'pr' and p_ag is not null and coalesce(n->>'pac_desc', '') <> ''
        and exists (select 1 from ag_produtos s join ag_agendamentos a on a.id = p_ag and a.company_id = p_company
            join ag_pacote_vendas pv on pv.company_id = p_company and pv.cliente_id = a.cliente_id and pv.status = 'ativo'
              and coalesce((pv.regras->>'desc_produtos')::numeric, 0) > 0 and coalesce((pv.regras->>'desc_produtos')::numeric, 0) = (n->>'pac_desc')::numeric
          where s.company_id = p_company and s.id::text = n->>'id' and round(s.preco * (1 - (n->>'pac_desc')::numeric / 100), 2) = (n->>'preco')::numeric)));
$$;
revoke all on function public.ag_precos_ok(jsonb, jsonb, uuid, text, uuid) from public, anon, authenticated;

-- Pacotes do cliente na ficha/comanda: + sessão agendada neste horário, regras (desconto, brinde) e sessões futuras.
create or replace function public.pac_cliente(p_cliente uuid, p_ag uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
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
      'usado_neste', p_ag is not null and (v.id = agv or exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag))) order by v.vendido_em)
    from ag_pacote_vendas v where v.company_id = cid and v.cliente_id = p_cliente and v.status = 'ativo'
      and ((v.usadas < v.sessoes and (v.validade is null or v.validade >= (now() at time zone 'America/Sao_Paulo')::date))
        or v.id = agv
        or (p_ag is not null and exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag)))), '[]'::jsonb);
end $$;

-- Sessões agendadas de cada venda (tela Pacotes).
create or replace function public.pac_agenda(p_vendas uuid[]) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'venda', a.pacote_venda_id, 'n', a.pacote_sessao, 'inicio', a.inicio, 'barber_id', a.barber_id, 'status', a.status,
      'usada', exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id)) order by a.inicio), '[]'::jsonb)
  from ag_agendamentos a where a.company_id = public.my_company() and public.pac_equipe() and a.pacote_venda_id = any(p_vendas);
$$;

revoke all on function public.pac_vender(jsonb), public.pac_agendar(uuid, text, timestamptz), public.pac_agenda(uuid[]), public.pac_cliente(uuid, uuid) from public, anon;
grant execute on function public.pac_vender(jsonb), public.pac_agendar(uuid, text, timestamptz), public.pac_agenda(uuid[]), public.pac_cliente(uuid, uuid) to authenticated;
