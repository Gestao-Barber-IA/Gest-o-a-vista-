-- Parâmetros (menu principal, só o dono): o que cada profissional pode fazer na agenda, nos clientes e na comanda.
-- As regras valem no banco: a equipe lê e mexe na agenda só pelas funções ag_* abaixo, que conferem as permissões,
-- escondem o telefone e os dados do cliente de quem não pode ver e registram cada ação. O dono continua com tudo.
-- Nunca liberado para a equipe (nem pelo dono): telefone/dados completos do cliente (só dono, nível Gestor e recepção),
-- reabrir ou cancelar comanda finalizada, alterar preço de item, editar serviços/produtos/preços, bloquear horário com
-- cliente marcado, exportar ou excluir cliente.

create table if not exists public.perm_profissionais (
  barber_id text primary key references public.barbers(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  perfil text not null default '',               -- barbeiro | senior | lider | recepcao | gestor | '' (pelo nível de acesso)
  p jsonb not null default '{}'::jsonb,          -- ajustes do dono por cima do perfil
  atualizado timestamptz not null default now()
);
alter table public.perm_profissionais enable row level security;
grant select, insert, update, delete on public.perm_profissionais to authenticated;
grant all on public.perm_profissionais to service_role;
drop policy if exists perm_prof_ver on public.perm_profissionais;
create policy perm_prof_ver on public.perm_profissionais for select using (company_id = public.my_company() and (public.is_gestor() or barber_id = public.my_barber()));
drop policy if exists perm_prof_mexer on public.perm_profissionais;
create policy perm_prof_mexer on public.perm_profissionais for all using (company_id = public.my_company() and public.is_gestor()) with check (company_id = public.my_company() and public.is_gestor());

-- Senha do gestor (desconto acima do limite). Só o hash; ninguém lê a tabela pelo app.
create table if not exists public.perm_config (
  company_id uuid primary key references public.companies(id) on delete cascade,
  pin_hash text,
  pin_falhas integer not null default 0,
  pin_bloqueado_ate timestamptz,
  atualizado timestamptz not null default now()
);
alter table public.perm_config enable row level security;
grant all on public.perm_config to service_role;

-- Registro de ações (quem marcou, remarcou, cancelou, deu desconto, fechou comanda, bloqueou…). Só o dono lê.
create table if not exists public.ag_log (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  em timestamptz not null default now(),
  user_id uuid,
  quem text not null default '',
  barber_id text,
  agendamento_id uuid,
  acao text not null,
  detalhe text not null default ''
);
create index if not exists ag_log_emp on public.ag_log (company_id, em desc);
alter table public.ag_log enable row level security;
grant select on public.ag_log to authenticated;
grant all on public.ag_log to service_role;
drop policy if exists ag_log_dono on public.ag_log;
create policy ag_log_dono on public.ag_log for select using (company_id = public.my_company() and public.is_gestor());

-- Pedidos de bloqueio do dia inteiro / vários dias (esperam a aprovação do dono ou do nível Gestor).
create table if not exists public.ag_bloq_pedidos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  barber_id text not null references public.barbers(id) on delete cascade,
  inicio timestamptz not null,
  fim timestamptz not null,
  motivo text not null default '',
  pedido_por text not null default '',
  status text not null default 'pendente',       -- pendente | aprovado | recusado
  decidido_por text,
  decidido_em timestamptz,
  criado_em timestamptz not null default now(),
  check (fim > inicio)
);
create index if not exists ag_bloq_pedidos_emp on public.ag_bloq_pedidos (company_id, status, inicio);
alter table public.ag_bloq_pedidos enable row level security;
grant all on public.ag_bloq_pedidos to service_role;

-- Desconto acima do limite liberado com a senha do gestor (vale 15 minutos para aquele horário).
create table if not exists public.ag_autorizacoes (
  agendamento_id uuid primary key references public.ag_agendamentos(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  desconto numeric not null default 0,
  ate timestamptz not null,
  por text not null default ''
);
alter table public.ag_autorizacoes enable row level security;
grant all on public.ag_autorizacoes to service_role;

-- ---------- Perfis prontos ----------
create or replace function public.perm_presets() returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'barbeiro', jsonb_build_object('ver_todos', false, 'criar', true, 'criar_outros', false, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', false, 'bl_dia', 'aprovar', 'bl_antec', 24,
      'cl_cadastrar', true, 'cl_historico', false, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', false, 'cm_desc', 0, 'cm_finalizar', false,
      'meu_horario', false, 'meus_servicos', false),
    'senior', jsonb_build_object('ver_todos', false, 'criar', true, 'criar_outros', false, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', false, 'bl_dia', 'aprovar', 'bl_antec', 12,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 10, 'cm_finalizar', false,
      'meu_horario', false, 'meus_servicos', false),
    'lider', jsonb_build_object('ver_todos', true, 'criar', true, 'criar_outros', true, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', true, 'bl_dia', 'aprovar', 'bl_antec', 0,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 10, 'cm_finalizar', false,
      'meu_horario', false, 'meus_servicos', false),
    'recepcao', jsonb_build_object('ver_todos', true, 'criar', true, 'criar_outros', true, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', true, 'bl_dia', 'sim', 'bl_antec', 0,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 10, 'cm_finalizar', true,
      'meu_horario', false, 'meus_servicos', false),
    'gestor', jsonb_build_object('ver_todos', true, 'criar', true, 'criar_outros', true, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', true, 'bl_dia', 'sim', 'bl_antec', 0,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 20, 'cm_finalizar', true,
      'meu_horario', true, 'meus_servicos', true));
$$;
grant execute on function public.perm_presets() to authenticated, service_role;

-- Tipo de quem está logado: dono | gestor (nível Gestor) | lider | recepcao (função com "recep") | barbeiro | nenhum.
create or replace function public.perm_tipo_de(p_barber text) returns text language sql stable security definer set search_path = public as $$
  select case
    when p_barber is null then 'nenhum'
    when exists (select 1 from barbers b where b.id = p_barber and b.role ilike '%recep%') then 'recepcao'
    else coalesce((select case c.settings->'org'->'access'->>p_barber when 'gestor' then 'gestor' when 'lider' then 'lider' end
                   from companies c join barbers b on b.company_id = c.id where b.id = p_barber), 'barbeiro') end;
$$;
revoke all on function public.perm_tipo_de(text) from public, anon, authenticated;

-- Permissões de quem está logado (o app usa para mostrar só o que a pessoa pode fazer; as funções ag_* conferem de novo).
create or replace function public.perm_minhas() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare bid text := public.my_barber(); tipo text; r record; perfil text;
begin
  if public.my_company() is null then return '{}'::jsonb; end if;
  if public.is_gestor() then
    return (public.perm_presets()->'gestor') || jsonb_build_object('tipo', 'dono', 'perfil', 'dono', 'dono', true, 'fone', true, 'caixa', true, 'aprovar', true,
      'bl_dia', 'sim', 'cm_desc', 100, 'barber', bid);
  end if;
  tipo := public.perm_tipo_de(bid);
  select * into r from perm_profissionais where barber_id = bid and company_id = public.my_company();
  perfil := coalesce(nullif(r.perfil, ''), case when tipo = 'nenhum' then 'barbeiro' else tipo end);
  return coalesce(public.perm_presets()->perfil, public.perm_presets()->'barbeiro') || coalesce(r.p, '{}'::jsonb)
    || jsonb_build_object('tipo', tipo, 'perfil', perfil, 'dono', false, 'fone', tipo in ('recepcao', 'gestor'), 'caixa', tipo in ('recepcao', 'gestor'),
       'aprovar', tipo = 'gestor', 'barber', bid);
end $$;
revoke all on function public.perm_minhas() from public, anon;
grant execute on function public.perm_minhas() to authenticated;

create or replace function public.perm_b(m jsonb, k text) returns boolean language sql immutable as $$
  select coalesce((m->>'dono')::boolean, false) or coalesce((m->>k)::boolean, false);
$$;
create or replace function public.perm_exigir(m jsonb, k text, msg text) returns void language plpgsql as $$
begin
  if not public.perm_b(m, k) then raise exception 'perm_negada: %', msg using errcode = '42501'; end if;
end $$;

-- A partir de agora a configuração da agenda (serviços, preços, produtos, cupons, horários, vitrine) é só do dono.
create or replace function public.ag_equipe() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_gestor();
$$;

-- Agendamentos, bloqueios e clientes: leitura e escrita direta só para o dono; a equipe usa as funções abaixo.
do $$ declare t text; begin
  foreach t in array array['ag_agendamentos', 'ag_bloqueios', 'ag_clientes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ver', t);
    execute format('create policy %I on public.%I for select using (company_id = public.my_company() and public.is_gestor())', t || '_ver', t);
  end loop;
end $$;

create or replace function public.ag_log_add(p_company uuid, p_barber text, p_ag uuid, p_acao text, p_detalhe text) returns void language sql security definer set search_path = public as $$
  insert into ag_log (company_id, user_id, quem, barber_id, agendamento_id, acao, detalhe)
  values (p_company, auth.uid(),
    coalesce((select b.name from barbers b where b.id = public.my_barber()), (select coalesce(nullif(p.name, ''), 'Dono') from profiles p where p.id = auth.uid()), 'Sistema'),
    p_barber, p_ag, p_acao, left(coalesce(p_detalhe, ''), 300));
$$;
revoke all on function public.ag_log_add(uuid, text, uuid, text, text) from public, anon, authenticated;

-- Horário como a equipe vê: sem o telefone para quem não pode ver (fica só o final), sem observações se não pode.
create or replace function public.ag_vis(a public.ag_agendamentos, m jsonb) returns jsonb language sql stable as $$
  select (case when coalesce((m->>'fone')::boolean, false) then to_jsonb(a) else to_jsonb(a) - 'cliente_fone' || jsonb_build_object('cliente_fone', '') end)
    || jsonb_build_object('cliente_fone4', right(coalesce(a.cliente_fone, ''), 4))
    || case when public.perm_b(m, 'cl_obs') then '{}'::jsonb else jsonb_build_object('obs', '') end;
$$;

create or replace function public.ag_dia(p_ini timestamptz, p_fim timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); todos boolean;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  todos := public.perm_b(m, 'ver_todos');
  return jsonb_build_object(
    'ags', coalesce((select jsonb_agg(public.ag_vis(a, m) order by a.inicio) from ag_agendamentos a
      where a.company_id = cid and a.inicio < p_fim and a.fim > p_ini and (todos or a.barber_id = bid)), '[]'::jsonb),
    'bloqs', coalesce((select jsonb_agg(to_jsonb(b) order by b.inicio) from ag_bloqueios b
      where b.company_id = cid and b.inicio < p_fim and b.fim > p_ini and (todos or b.barber_id is null or b.barber_id = bid)), '[]'::jsonb),
    'pedidos', coalesce((select jsonb_agg(to_jsonb(x) order by x.inicio) from ag_bloq_pedidos x
      where x.company_id = cid and x.status = 'pendente' and x.inicio < p_fim and x.fim > p_ini and (todos or x.barber_id = bid)), '[]'::jsonb));
end $$;

-- Itens da comanda: quantos saíram (comparando por id, com a quantidade) e se o preço é o do catálogo ou o que já estava.
create or replace function public.ag_itens_tirados(p_velho jsonb, p_novo jsonb) returns numeric language sql immutable as $$
  with v as (select x->>'id' id, sum(coalesce((x->>'qtd')::numeric, 1)) n from jsonb_array_elements(coalesce(p_velho, '[]'::jsonb)) x group by 1),
       n as (select x->>'id' id, sum(coalesce((x->>'qtd')::numeric, 1)) n from jsonb_array_elements(coalesce(p_novo, '[]'::jsonb)) x group by 1)
  select coalesce(sum(greatest(0, v.n - coalesce(n.n, 0))), 0) from v left join n on n.id is not distinct from v.id;
$$;
create or replace function public.ag_precos_ok(p_novo jsonb, p_velho jsonb, p_company uuid, p_tipo text) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from jsonb_array_elements(coalesce(p_novo, '[]'::jsonb)) n
    where not exists (select 1 from jsonb_array_elements(coalesce(p_velho, '[]'::jsonb)) v where v->>'id' = n->>'id' and (v->>'preco')::numeric = (n->>'preco')::numeric)
      and not (p_tipo = 'sv' and exists (select 1 from ag_servicos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric))
      and not (p_tipo = 'pr' and exists (select 1 from ag_produtos s where s.company_id = p_company and s.id::text = n->>'id' and s.preco = (n->>'preco')::numeric)));
$$;
revoke all on function public.ag_precos_ok(jsonb, jsonb, uuid, text) from public, anon, authenticated;

-- Marcar, remarcar, mudar status, fechar ou salvar a comanda.
-- Pagamento da comanda: uma ou mais partes (ex.: parte no Pix e parte no dinheiro) e a gorjeta do profissional.
-- {"forma": "pix|dinheiro|debito|credito|misto", "partes": [{"forma", "valor", "parcelas"}], "gorjeta": 0, "recebido": 0, "troco": 0}
-- A soma das partes = total da comanda + gorjeta. A gorjeta é do profissional: não entra no valor (faturamento nem meta).
create or replace function public.ag_pag_partes(pag jsonb, total numeric) returns jsonb language sql immutable set search_path = public as $$
  select case when jsonb_typeof(pag->'partes') = 'array' and jsonb_array_length(pag->'partes') > 0 then pag->'partes'
              when coalesce(pag->>'forma', '') <> '' then jsonb_build_array(jsonb_build_object('forma', pag->>'forma', 'valor', coalesce(total, 0) + coalesce((pag->>'gorjeta')::numeric, 0)))
              else '[]'::jsonb end;
$$;
create or replace function public.ag_pag_norm(pag jsonb, total numeric) returns jsonb language plpgsql immutable set search_path = public as $$
declare v_gor numeric := round(greatest(0, coalesce(nullif(pag->>'gorjeta', '')::numeric, 0)), 2); v_partes jsonb := '[]'; x jsonb; v_soma numeric := 0; v_val numeric; v_f text; v_parc int;
begin
  if v_gor > 5000 then raise exception 'gorjeta_invalida'; end if;
  for x in select * from jsonb_array_elements(public.ag_pag_partes(coalesce(pag, '{}') || jsonb_build_object('gorjeta', v_gor), total)) loop
    v_f := coalesce(x->>'forma', ''); v_val := round(coalesce(nullif(x->>'valor', '')::numeric, 0), 2);
    if v_f not in ('pix', 'dinheiro', 'debito', 'credito') then raise exception 'forma_pagamento'; end if;
    if v_val <= 0 then continue; end if;
    v_parc := case when v_f = 'credito' then least(12, greatest(1, coalesce(nullif(x->>'parcelas', '')::int, 1))) else 1 end;
    v_partes := v_partes || jsonb_build_array(jsonb_build_object('forma', v_f, 'valor', v_val) || case when v_parc > 1 then jsonb_build_object('parcelas', v_parc) else '{}' end);
    v_soma := v_soma + v_val;
  end loop;
  if jsonb_array_length(v_partes) = 0 then
    if coalesce(total, 0) + v_gor = 0 and coalesce(pag->>'forma', '') in ('pix', 'dinheiro', 'debito', 'credito') then
      return jsonb_build_object('forma', pag->>'forma', 'partes', '[]'::jsonb, 'gorjeta', 0);
    end if;
    raise exception 'forma_pagamento';
  end if;
  if abs(v_soma - (coalesce(total, 0) + v_gor)) > 0.05 then raise exception 'pagamento_soma: %', coalesce(total, 0) + v_gor; end if;
  return jsonb_strip_nulls(jsonb_build_object('forma', case when jsonb_array_length(v_partes) > 1 then 'misto' else v_partes->0->>'forma' end, 'partes', v_partes, 'gorjeta', v_gor,
    'recebido', nullif(round(coalesce(nullif(pag->>'recebido', '')::numeric, 0), 2), 0), 'troco', nullif(round(coalesce(nullif(pag->>'troco', '')::numeric, 0), 2), 0)));
end $$;

create or replace function public.ag_salvar(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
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
    if not public.ag_precos_ok(n.servicos, case when novo then '[]'::jsonb else o.servicos end, cid, 'sv')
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
end $$;

-- Bloqueios: própria agenda / dos outros, antecedência mínima, nunca em cima de cliente marcado, dia inteiro com aprovação.
create or replace function public.ag_bloq_salvar(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); dono boolean;
  alvo text := nullif(p->>'barber_id', ''); v_ini timestamptz := (p->>'inicio')::timestamptz; v_fim timestamptz := (p->>'fim')::timestamptz;
  mot text := left(coalesce(p->>'motivo', ''), 80); bd text; novo_id uuid; quem text;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if v_ini is null or v_fim is null or v_fim <= v_ini then raise exception 'horario_invalido'; end if;
  if alvo is not null and not exists (select 1 from barbers b where b.id = alvo and b.company_id = cid) then raise exception 'profissional_invalido'; end if;
  dono := coalesce((m->>'dono')::boolean, false);
  quem := coalesce((select name from barbers where id = alvo), 'Todos');
  if not dono then
    if alvo is not null and alvo = bid then perform public.perm_exigir(m, 'bl_proprio', 'bloquear horários da própria agenda');
    else perform public.perm_exigir(m, 'bl_outros', 'bloquear a agenda de outros profissionais'); end if;
    if v_ini < now() + make_interval(hours => coalesce((m->>'bl_antec')::int, 0)) then
      raise exception 'perm_antecedencia: %', coalesce((m->>'bl_antec')::int, 0) using errcode = '42501';
    end if;
    if exists (select 1 from ag_agendamentos a where a.company_id = cid and (alvo is null or a.barber_id = alvo) and a.status not in ('cancelado', 'faltou', 'finalizado')
               and a.inicio < v_fim and a.fim > v_ini) then
      raise exception 'bloq_cliente' using errcode = '42501';
    end if;
    if v_fim - v_ini > interval '4 hours' then
      bd := coalesce(m->>'bl_dia', 'nao');
      if bd = 'nao' then raise exception 'perm_negada: bloquear o dia inteiro ou vários dias' using errcode = '42501'; end if;
      if bd = 'aprovar' then
        if alvo is null then raise exception 'perm_negada: bloquear o dia inteiro de todos' using errcode = '42501'; end if;
        insert into ag_bloq_pedidos (company_id, barber_id, inicio, fim, motivo, pedido_por)
          values (cid, alvo, v_ini, v_fim, mot, coalesce((select name from barbers where id = bid), '')) returning id into novo_id;
        perform public.ag_log_add(cid, alvo, null, 'pediu bloqueio', quem || ' · ' || to_char(v_ini at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' → ' || to_char(v_fim at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || case when mot <> '' then ' · ' || mot else '' end);
        return jsonb_build_object('id', novo_id, 'pendente', true);
      end if;
    end if;
  end if;
  insert into ag_bloqueios (company_id, barber_id, inicio, fim, motivo) values (cid, alvo, v_ini, v_fim, mot) returning id into novo_id;
  perform public.ag_log_add(cid, alvo, null, 'bloqueou', quem || ' · ' || to_char(v_ini at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' → ' || to_char(v_fim at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || case when mot <> '' then ' · ' || mot else '' end);
  return jsonb_build_object('id', novo_id, 'pendente', false);
end $$;

create or replace function public.ag_bloq_tirar(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); b ag_bloqueios;
begin
  select * into b from ag_bloqueios where id = p_id and company_id = cid;
  if not found then return; end if;
  if b.barber_id is not null and b.barber_id = bid then perform public.perm_exigir(m, 'bl_proprio', 'tirar bloqueio da própria agenda');
  else perform public.perm_exigir(m, 'bl_outros', 'tirar bloqueio de outros profissionais'); end if;
  delete from ag_bloqueios where id = p_id;
  perform public.ag_log_add(cid, b.barber_id, null, 'tirou bloqueio', coalesce((select name from barbers where id = b.barber_id), 'Todos') || ' · '
    || to_char(b.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' → ' || to_char(b.fim at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'));
end $$;

create or replace function public.ag_bloq_lista(p_ini timestamptz, p_fim timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber();
begin
  return coalesce((select jsonb_agg(to_jsonb(b) order by b.inicio) from ag_bloqueios b where b.company_id = cid and b.inicio < p_fim and b.fim > p_ini
    and (public.perm_b(m, 'ver_todos') or b.barber_id is null or b.barber_id = bid)), '[]'::jsonb);
end $$;

-- Pedidos de bloqueio: quem aprova vê todos os pendentes; o profissional vê os dele.
create or replace function public.ag_bloq_pedidos_lista() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber();
begin
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.inicio) from ag_bloq_pedidos x where x.company_id = cid
    and (x.status = 'pendente' or x.decidido_em > now() - interval '7 days') and x.fim > now() - interval '1 day'
    and (public.perm_b(m, 'aprovar') or x.barber_id = bid)), '[]'::jsonb);
end $$;

create or replace function public.ag_bloq_decidir(p_id uuid, p_ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); x ag_bloq_pedidos; quem text;
begin
  perform public.perm_exigir(m, 'aprovar', 'aprovar pedidos de bloqueio');
  select * into x from ag_bloq_pedidos where id = p_id and company_id = cid and status = 'pendente' for update;
  if not found then raise exception 'pedido_nao_encontrado'; end if;
  quem := coalesce((select b.name from barbers b where b.id = public.my_barber()), 'Dono');
  update ag_bloq_pedidos set status = case when p_ok then 'aprovado' else 'recusado' end, decidido_por = quem, decidido_em = now() where id = p_id;
  if p_ok then insert into ag_bloqueios (company_id, barber_id, inicio, fim, motivo) values (cid, x.barber_id, x.inicio, x.fim, x.motivo); end if;
  perform public.ag_log_add(cid, x.barber_id, null, case when p_ok then 'aprovou bloqueio' else 'recusou bloqueio' end,
    coalesce((select name from barbers where id = x.barber_id), '') || ' · ' || to_char(x.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' → ' || to_char(x.fim at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'));
end $$;

-- Texto sem acento e minúsculo (para a busca por nome).
create or replace function public.ag_sem_acento(t text) returns text language sql immutable as $$
  select lower(translate(coalesce(t, ''), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'));
$$;

-- Clientes: busca e cadastro sem mostrar o telefone completo a quem não pode ver (busca por número só pelo final).
create or replace function public.ag_cli_vis(c public.ag_clientes, m jsonb) returns jsonb language sql stable as $$
  select jsonb_build_object('id', c.id, 'nome', c.nome, 'sobrenome', c.sobrenome, 'fone4', right(c.fone, 4),
    'fone', case when coalesce((m->>'fone')::boolean, false) then c.fone else '' end);
$$;
create or replace function public.ag_clientes_buscar(p_q text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); dg text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
  ws text[]; v_fone boolean;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  v_fone := coalesce((m->>'fone')::boolean, false);
  ws := array(select w from unnest(regexp_split_to_array(lower(public.ag_sem_acento(trim(coalesce(p_q, '')))), '\s+')) w where w <> '' and w !~ '^\d+$');
  return coalesce((select jsonb_agg(public.ag_cli_vis(c, m)) from (
    select * from ag_clientes c where c.company_id = cid and (
      (length(dg) >= 3 and (case when v_fone then c.fone like '%' || dg || '%' else length(dg) <= 4 and right(c.fone, length(dg)) = dg end))
      or (length(dg) < 3 and cardinality(ws) > 0 and not exists (select 1 from unnest(ws) w where lower(public.ag_sem_acento(c.nome || ' ' || coalesce(c.sobrenome, ''))) not like '%' || w || '%')))
    order by c.nome limit 8) c), '[]'::jsonb);
end $$;

create or replace function public.ag_cliente_novo(p_nome text, p_sobrenome text, p_fone text) returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); f text := regexp_replace(coalesce(p_fone, ''), '\D', '', 'g'); c ag_clientes;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  perform public.perm_exigir(m, 'cl_cadastrar', 'cadastrar cliente');
  if length(f) > 11 and left(f, 2) = '55' then f := substr(f, 3); end if;
  if length(f) not in (10, 11) then raise exception 'fone_invalido'; end if;
  select * into c from ag_clientes where company_id = cid and fone = f;
  if not found then
    insert into ag_clientes (company_id, nome, sobrenome, fone) values (cid, left(trim(p_nome), 40), left(trim(coalesce(p_sobrenome, '')), 60), f) returning * into c;
    perform public.ag_log_add(cid, null, null, 'cadastrou cliente', trim(c.nome || ' ' || c.sobrenome) || ' · final ' || right(f, 4));
  end if;
  return public.ag_cli_vis(c, m);
end $$;

-- Histórico do cliente: completo só com permissão; sem ela, só os atendimentos feitos pelo próprio profissional.
create or replace function public.ag_historico(p_cliente uuid, p_ag uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); f text;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if p_ag is not null then select nullif(cliente_fone, '') into f from ag_agendamentos where id = p_ag and company_id = cid; end if;
  if p_cliente is null and f is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'barber_id', a.barber_id, 'inicio', a.inicio, 'fim', a.fim, 'servicos', a.servicos, 'valor', a.valor, 'status', a.status) order by a.inicio desc)
    from (select * from ag_agendamentos a where a.company_id = cid and (a.cliente_id = p_cliente or (f is not null and a.cliente_fone = f))
      and (public.perm_b(m, 'cl_historico') or a.barber_id = bid) order by a.inicio desc limit 40) a), '[]'::jsonb);
end $$;

-- Busca de agendamentos (últimos 30 dias em diante) por nome ou número (quem não vê telefone: só pelo final).
create or replace function public.ag_buscar(p_q text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); dg text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
  ws text[]; v_fone boolean;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  v_fone := coalesce((m->>'fone')::boolean, false);
  ws := array(select w from unnest(regexp_split_to_array(lower(public.ag_sem_acento(trim(coalesce(p_q, '')))), '\s+')) w where w <> '' and w !~ '^\d+$');
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'barber_id', a.barber_id, 'inicio', a.inicio, 'cliente_nome', a.cliente_nome, 'status', a.status) order by a.inicio)
    from (select * from ag_agendamentos a where a.company_id = cid and a.inicio >= now() - interval '30 days'
      and (public.perm_b(m, 'ver_todos') or a.barber_id = bid) and (
        (length(dg) >= 3 and (case when v_fone then a.cliente_fone like '%' || dg || '%' else length(dg) <= 4 and right(a.cliente_fone, length(dg)) = dg end))
        or (length(dg) < 3 and cardinality(ws) > 0 and not exists (select 1 from unnest(ws) w where lower(public.ag_sem_acento(a.cliente_nome)) not like '%' || w || '%')))
      order by a.inicio limit 20) a), '[]'::jsonb);
end $$;

-- Senha do gestor: o dono define; a equipe digita na comanda para liberar um desconto acima do limite dela.
create or replace function public.perm_pin_definir(p_pin text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gestor() then raise exception 'perm_negada: só o dono define a senha' using errcode = '42501'; end if;
  if coalesce(p_pin, '') !~ '^\d{4,8}$' then raise exception 'pin_invalido'; end if;
  insert into perm_config (company_id, pin_hash, pin_falhas, pin_bloqueado_ate, atualizado) values (public.my_company(), extensions.crypt(p_pin, extensions.gen_salt('bf')), 0, null, now())
    on conflict (company_id) do update set pin_hash = excluded.pin_hash, pin_falhas = 0, pin_bloqueado_ate = null, atualizado = now();
  perform public.ag_log_add(public.my_company(), null, null, 'trocou a senha do gestor', '');
end $$;
create or replace function public.perm_pin_existe() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perm_config where company_id = public.my_company() and pin_hash is not null);
$$;
create or replace function public.ag_desconto_pin(p_ag uuid, p_desconto numeric, p_pin text) returns boolean language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); c perm_config; a ag_agendamentos;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  select * into a from ag_agendamentos where id = p_ag and company_id = cid;
  if not found then raise exception 'horario_nao_encontrado'; end if;
  select * into c from perm_config where company_id = cid for update;
  if not found or c.pin_hash is null then raise exception 'sem_pin'; end if;
  if c.pin_bloqueado_ate > now() then raise exception 'pin_bloqueado'; end if;
  if extensions.crypt(coalesce(p_pin, ''), c.pin_hash) = c.pin_hash then
    update perm_config set pin_falhas = 0 where company_id = cid;
    insert into ag_autorizacoes (agendamento_id, company_id, desconto, ate, por) values (p_ag, cid, round(coalesce(p_desconto, 0), 2), now() + interval '15 minutes',
      coalesce((select name from barbers where id = public.my_barber()), ''))
      on conflict (agendamento_id) do update set desconto = excluded.desconto, ate = excluded.ate, por = excluded.por;
    perform public.ag_log_add(cid, a.barber_id, p_ag, 'desconto liberado com a senha do gestor', a.cliente_nome || ' · R$ ' || round(coalesce(p_desconto, 0), 2));
    return true;
  end if;
  update perm_config set pin_falhas = case when pin_falhas + 1 >= 5 then 0 else pin_falhas + 1 end,
    pin_bloqueado_ate = case when pin_falhas + 1 >= 5 then now() + interval '15 minutes' else pin_bloqueado_ate end where company_id = cid;
  perform public.ag_log_add(cid, a.barber_id, p_ag, 'senha do gestor errada', a.cliente_nome);
  return false;
end $$;

-- Meu horário / meus serviços (só com a permissão): o profissional ajusta o próprio cadastro na agenda.
create or replace function public.ag_meu_horario(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber();
begin
  if cid is null or bid is null then raise exception 'sem_profissional'; end if;
  if p ? 'horarios' then perform public.perm_exigir(m, 'meu_horario', 'editar o próprio horário de trabalho'); end if;
  if p ? 'servicos' then perform public.perm_exigir(m, 'meus_servicos', 'editar os próprios serviços'); end if;
  insert into ag_profissionais (barber_id, company_id, horarios, servicos)
    values (bid, cid, coalesce(p->'horarios', '{}'::jsonb), coalesce(array(select jsonb_array_elements_text(p->'servicos'))::uuid[], '{}'))
  on conflict (barber_id) do update set
    horarios = case when p ? 'horarios' then excluded.horarios else ag_profissionais.horarios end,
    servicos = case when p ? 'servicos' then excluded.servicos else ag_profissionais.servicos end, atualizado = now();
  perform public.ag_log_add(cid, bid, null, 'ajustou o próprio cadastro na agenda', case when p ? 'horarios' then 'horário' else '' end || case when p ? 'servicos' then ' serviços' else '' end);
end $$;

do $$ declare f text; begin
  foreach f in array array['ag_dia(timestamptz, timestamptz)', 'ag_salvar(jsonb)', 'ag_bloq_salvar(jsonb)', 'ag_bloq_tirar(uuid)', 'ag_bloq_lista(timestamptz, timestamptz)',
    'ag_bloq_pedidos_lista()', 'ag_bloq_decidir(uuid, boolean)', 'ag_clientes_buscar(text)', 'ag_cliente_novo(text, text, text)', 'ag_historico(uuid, uuid)',
    'ag_buscar(text)', 'perm_pin_definir(text)', 'perm_pin_existe()', 'ag_desconto_pin(uuid, numeric, text)', 'ag_meu_horario(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
