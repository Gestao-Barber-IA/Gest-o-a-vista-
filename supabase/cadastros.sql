-- Cadastros: lista e edição de clientes, e pacotes de sessões (modelos, vendas e sessões usadas).

-- ---------- Clientes ----------
-- Lista paginada com busca por nome ou pelo final do telefone. O telefone sai só com os 4 últimos números.
create or replace function public.cad_clientes(p_q text, p_off int default 0) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); dg text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g'); ws text[];
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (coalesce((m->>'dono')::boolean, false) or public.perm_b(m, 'cl_cadastrar') or public.ag_equipe()) then
    raise exception 'perm_negada: ver os clientes' using errcode = '42501';
  end if;
  ws := array(select w from unnest(regexp_split_to_array(lower(public.ag_sem_acento(trim(coalesce(p_q, '')))), '\s+')) w where w <> '' and w !~ '^\d+$');
  return (with base as (
      select c.* from ag_clientes c where c.company_id = cid
        and (length(dg) < 3 or right(c.fone, least(length(dg), 4)) = right(dg, least(length(dg), 4)))
        and not exists (select 1 from unnest(ws) w where lower(public.ag_sem_acento(c.nome || ' ' || coalesce(c.sobrenome, ''))) not like '%' || w || '%')),
    pag as (select * from base order by lower(public.ag_sem_acento(nome)), sobrenome limit 30 offset greatest(0, coalesce(p_off, 0))),
    vis as (select a.cliente_id, count(*) n, max(a.inicio) ult from ag_agendamentos a where a.company_id = cid and a.status = 'finalizado' and a.cliente_id in (select id from pag) group by a.cliente_id)
    select jsonb_build_object('total', (select count(*) from base), 'itens', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'sobrenome', p.sobrenome, 'final', right(p.fone, 4),
        'email', p.email, 'nascimento', p.nascimento, 'obs', p.obs, 'criado_em', p.criado_em, 'verificado', p.verificado_em is not null, 'visitas', coalesce(v.n, 0), 'ultima', v.ult)
        order by lower(public.ag_sem_acento(p.nome)), p.sobrenome) from pag p left join vis v on v.cliente_id = p.id), '[]'::jsonb)));
end $$;

create or replace function public.cad_cliente_salvar(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); v_id uuid := (p->>'id')::uuid; n text := left(trim(coalesce(p->>'nome', '')), 40);
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  perform public.perm_exigir(m, 'cl_cadastrar', 'editar cliente');
  if length(n) < 2 then raise exception 'nome_invalido'; end if;
  update ag_clientes set nome = n, sobrenome = left(trim(coalesce(p->>'sobrenome', '')), 60), email = left(lower(trim(coalesce(p->>'email', ''))), 120),
    nascimento = nullif(p->>'nascimento', '')::date, obs = left(coalesce(p->>'obs', ''), 500)
  where id = v_id and company_id = cid;
  if not found then raise exception 'cliente_invalido'; end if;
end $$;
revoke all on function public.cad_clientes(text, int), public.cad_cliente_salvar(jsonb) from public, anon;
grant execute on function public.cad_clientes(text, int), public.cad_cliente_salvar(jsonb) to authenticated;

-- ---------- Pacotes ----------
create table if not exists public.ag_pacotes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null,
  servicos uuid[] not null default '{}',          -- serviços que a sessão cobre (vazio = qualquer um)
  sessoes integer not null check (sessoes between 1 and 100),
  preco numeric not null default 0 check (preco >= 0),
  validade_dias integer not null default 90 check (validade_dias between 0 and 730),  -- 0 = não vence
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create table if not exists public.ag_pacote_vendas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  pacote_id uuid references public.ag_pacotes(id) on delete set null,
  nome text not null,
  servicos uuid[] not null default '{}',
  cliente_id uuid references public.ag_clientes(id) on delete set null,
  cliente_nome text not null default '',
  sessoes integer not null,
  usadas integer not null default 0,
  preco numeric not null default 0,
  forma text,                                     -- forma de pagamento quando entrou no caixa
  cx_mov_id bigint,
  barber_id text references public.barbers(id) on delete set null,   -- quem vendeu
  vendido_em timestamptz not null default now(),
  validade date,
  status text not null default 'ativo' check (status in ('ativo', 'cancelado')),
  obs text not null default '',
  por text not null default '',
  check (usadas >= 0 and usadas <= sessoes)
);
create index if not exists ag_pac_vendas_emp on public.ag_pacote_vendas (company_id, status, vendido_em desc);
create index if not exists ag_pac_vendas_cli on public.ag_pacote_vendas (cliente_id);
create table if not exists public.ag_pacote_usos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  venda_id uuid not null references public.ag_pacote_vendas(id) on delete cascade,
  em timestamptz not null default now(),
  barber_id text references public.barbers(id) on delete set null,
  agendamento_id uuid references public.ag_agendamentos(id) on delete set null,
  por text not null default ''
);
create index if not exists ag_pac_usos_venda on public.ag_pacote_usos (venda_id, em desc);

alter table public.ag_pacotes enable row level security;
alter table public.ag_pacote_vendas enable row level security;
alter table public.ag_pacote_usos enable row level security;
grant select on public.ag_pacotes, public.ag_pacote_vendas, public.ag_pacote_usos to authenticated;
grant insert, update, delete on public.ag_pacotes to authenticated;
grant all on public.ag_pacotes, public.ag_pacote_vendas, public.ag_pacote_usos to service_role;
create or replace function public.pac_equipe() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_gestor() or public.ag_equipe() or public.cx_pode();
$$;
grant execute on function public.pac_equipe() to authenticated;
drop policy if exists ag_pacotes_ver on public.ag_pacotes;
create policy ag_pacotes_ver on public.ag_pacotes for select using (company_id = public.my_company());
drop policy if exists ag_pacotes_dono on public.ag_pacotes;
create policy ag_pacotes_dono on public.ag_pacotes for all using (company_id = public.my_company() and public.is_gestor()) with check (company_id = public.my_company() and public.is_gestor());
drop policy if exists ag_pac_vendas_ver on public.ag_pacote_vendas;
create policy ag_pac_vendas_ver on public.ag_pacote_vendas for select using (company_id = public.my_company() and public.pac_equipe());
drop policy if exists ag_pac_usos_ver on public.ag_pacote_usos;
create policy ag_pac_usos_ver on public.ag_pacote_usos for select using (company_id = public.my_company() and public.pac_equipe());

-- Vender: copia nome, sessões, preço e validade do modelo; com forma de pagamento, entra como entrada no caixa.
create or replace function public.pac_vender(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); pk ag_pacotes; cli ag_clientes; f text := nullif(p->>'forma', ''); bid text := nullif(p->>'barber_id', ''); mov bigint; novo uuid; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if cid is null or not public.pac_equipe() then raise exception 'perm_negada: vender pacote' using errcode = '42501'; end if;
  select * into pk from ag_pacotes where id = (p->>'pacote_id')::uuid and company_id = cid and ativo;
  if not found then raise exception 'pacote_invalido'; end if;
  select * into cli from ag_clientes where id = (p->>'cliente_id')::uuid and company_id = cid;
  if not found then raise exception 'cliente_invalido'; end if;
  if bid is not null and not exists (select 1 from barbers where id = bid and company_id = cid) then raise exception 'profissional_invalido'; end if;
  if f is not null then
    if f not in ('dinheiro', 'pix', 'debito', 'credito') then raise exception 'lancamento_invalido'; end if;
    if pk.preco > 0 then
      insert into cx_movimentos (company_id, caixa_id, tipo, categoria, forma, valor, descricao, por, user_id)
        values (cid, (select id from cx_caixas where company_id = cid and status = 'aberto'), 'entrada', 'pacote', f, pk.preco,
          left('Pacote: ' || pk.nome || ' · ' || trim(cli.nome || ' ' || cli.sobrenome), 200), public.cx_quem(), auth.uid()) returning id into mov;
    end if;
  end if;
  insert into ag_pacote_vendas (company_id, pacote_id, nome, servicos, cliente_id, cliente_nome, sessoes, preco, forma, cx_mov_id, barber_id, validade, obs, por)
    values (cid, pk.id, pk.nome, pk.servicos, cli.id, trim(cli.nome || ' ' || cli.sobrenome), pk.sessoes, pk.preco, f, mov, bid,
      case when pk.validade_dias > 0 then hoje + pk.validade_dias end, left(coalesce(p->>'obs', ''), 200), public.cx_quem()) returning id into novo;
  perform public.ag_log_add(cid, bid, null, 'vendeu pacote', pk.nome || ' · ' || trim(cli.nome || ' ' || cli.sobrenome) || ' · R$ ' || pk.preco);
  return jsonb_build_object('id', novo);
end $$;

-- Usar 1 sessão (pela tela de pacotes ou pela ficha do horário). O profissional pode usar no próprio atendimento.
create or replace function public.pac_usar(p_venda uuid, p_barber text, p_ag uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v ag_pacote_vendas; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (public.pac_equipe() or (p_barber is not null and p_barber = public.my_barber())) then raise exception 'perm_negada: usar sessão do pacote' using errcode = '42501'; end if;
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
end $$;

create or replace function public.pac_desfazer(p_uso uuid) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); u ag_pacote_usos;
begin
  if cid is null or not public.pac_equipe() then raise exception 'perm_negada: desfazer sessão' using errcode = '42501'; end if;
  select * into u from ag_pacote_usos where id = p_uso and company_id = cid;
  if not found then return; end if;
  delete from ag_pacote_usos where id = u.id;
  update ag_pacote_vendas set usadas = greatest(0, usadas - 1) where id = u.venda_id;
  perform public.ag_log_add(cid, u.barber_id, u.agendamento_id, 'desfez sessão do pacote', (select nome || ' · ' || cliente_nome from ag_pacote_vendas where id = u.venda_id));
end $$;

-- Cancelar a venda: só o dono. A entrada no caixa continua (devolução, se houver, é lançada no caixa).
create or replace function public.pac_cancelar(p_venda uuid) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company();
begin
  if not public.is_gestor() then raise exception 'perm_negada: cancelar pacote' using errcode = '42501'; end if;
  update ag_pacote_vendas set status = 'cancelado' where id = p_venda and company_id = cid;
  perform public.ag_log_add(cid, null, null, 'cancelou pacote', (select nome || ' · ' || cliente_nome from ag_pacote_vendas where id = p_venda));
end $$;

-- Pacotes ativos de um cliente (ficha do horário): qualquer pessoa da equipe vê, para usar a sessão no atendimento.
create or replace function public.pac_cliente(p_cliente uuid, p_ag uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company();
begin
  if cid is null or p_cliente is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'nome', v.nome, 'sessoes', v.sessoes, 'usadas', v.usadas, 'validade', v.validade, 'servicos', v.servicos,
      'usado_neste', p_ag is not null and exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag)) order by v.vendido_em)
    from ag_pacote_vendas v where v.company_id = cid and v.cliente_id = p_cliente and v.status = 'ativo'
      and (v.usadas < v.sessoes or (p_ag is not null and exists (select 1 from ag_pacote_usos u where u.venda_id = v.id and u.agendamento_id = p_ag)))
      and (v.validade is null or v.validade >= (now() at time zone 'America/Sao_Paulo')::date)), '[]'::jsonb);
end $$;
revoke all on function public.pac_vender(jsonb), public.pac_usar(uuid, text, uuid), public.pac_desfazer(uuid), public.pac_cancelar(uuid), public.pac_cliente(uuid, uuid) from public, anon;
grant execute on function public.pac_vender(jsonb), public.pac_usar(uuid, text, uuid), public.pac_desfazer(uuid), public.pac_cancelar(uuid), public.pac_cliente(uuid, uuid) to authenticated;
