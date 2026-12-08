-- Fluxo de caixa e estoque (menu principal › Fluxo de caixa): a recepção abre e fecha o caixa, lança entradas,
-- despesas e sangrias, controla o estoque (entrada de compra, uso interno, perda, contagem) e recebe alertas na tela
-- (produto acabando, comanda esquecida sem finalizar, caixa sem abrir ou de ontem). Quem usa: dono, nível Gestor e
-- recepção (a mesma regra do caixa em Parâmetros). Tudo passa pelas funções cx_* / est_*, que registram cada ação.
-- Também aqui: o profissional com "finalizar comanda" liberado só finaliza a própria comanda quando a recepção não
-- está (folga, almoço ou bloqueio na agenda) ou fora do horário oficial da barbearia (hora extra).

-- ---------- Estoque nos produtos ----------
alter table public.ag_produtos add column if not exists estoque numeric not null default 0;
alter table public.ag_produtos add column if not exists estoque_min numeric not null default 0;
alter table public.ag_produtos add column if not exists custo numeric not null default 0;
alter table public.ag_produtos add column if not exists controla boolean not null default true;  -- controla estoque deste produto
alter table public.ag_produtos add column if not exists venda boolean not null default true;     -- false = uso interno (não aparece para vender)

-- Comanda enviada pelo profissional para a recepção receber (fila Aguardando pagamento).
alter table public.ag_agendamentos add column if not exists cmd_enviada timestamptz;

create table if not exists public.est_movimentos (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  produto_id uuid not null references public.ag_produtos(id) on delete cascade,
  em timestamptz not null default now(),
  tipo text not null,                 -- entrada (compra) | venda (comanda) | estorno (comanda reaberta) | uso (interno) | perda | ajuste (contagem)
  qtd numeric not null,               -- com sinal: + entra, − sai
  saldo numeric,                      -- estoque depois do movimento
  custo_unit numeric,
  agendamento_id uuid,
  por text not null default '',
  obs text not null default ''
);
create index if not exists est_mov_emp on public.est_movimentos (company_id, em desc);
create index if not exists est_mov_prod on public.est_movimentos (produto_id, em desc);
alter table public.est_movimentos enable row level security;
grant select on public.est_movimentos to authenticated;
grant all on public.est_movimentos to service_role;

-- ---------- Caixa ----------
create table if not exists public.cx_caixas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  aberto_em timestamptz not null default now(),
  aberto_por text not null default '',
  valor_inicial numeric not null default 0,      -- troco no início
  fechado_em timestamptz,
  fechado_por text,
  esperado jsonb,                                -- {dinheiro, pix, debito, credito, comandas, entradas, saidas}
  contado numeric,                               -- dinheiro contado na gaveta
  diferenca numeric,                             -- contado − esperado (dinheiro)
  obs text not null default '',
  status text not null default 'aberto'          -- aberto | fechado
);
create unique index if not exists cx_um_aberto on public.cx_caixas (company_id) where status = 'aberto';
create index if not exists cx_caixas_emp on public.cx_caixas (company_id, aberto_em desc);
alter table public.cx_caixas enable row level security;
grant select on public.cx_caixas to authenticated;
grant all on public.cx_caixas to service_role;

create table if not exists public.cx_movimentos (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  caixa_id uuid references public.cx_caixas(id) on delete set null,
  em timestamptz not null default now(),
  tipo text not null,                 -- entrada | saida
  categoria text not null,            -- sangria, suprimento, fornecedor, aluguel, contas, salarios, vale, limpeza, marketing, impostos, outras, venda_avulsa
  forma text not null default 'dinheiro', -- dinheiro | pix | debito | credito
  valor numeric not null check (valor > 0),
  descricao text not null default '',
  por text not null default '',
  user_id uuid,
  excluido boolean not null default false,
  excluido_por text
);
create index if not exists cx_mov_emp on public.cx_movimentos (company_id, em desc);
alter table public.cx_movimentos enable row level security;
grant select on public.cx_movimentos to authenticated;
grant all on public.cx_movimentos to service_role;

-- Quem mexe no caixa e no estoque: dono, nível Gestor e recepção.
create or replace function public.cx_pode() returns boolean language sql stable security definer set search_path = public as $$
  select public.perm_b(public.perm_minhas(), 'caixa');
$$;
grant execute on function public.cx_pode() to authenticated;
do $$ declare t text; begin
  foreach t in array array['est_movimentos', 'cx_caixas', 'cx_movimentos'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ver', t);
    execute format('create policy %I on public.%I for select using (company_id = public.my_company() and public.cx_pode())', t || '_ver', t);
  end loop;
end $$;

create or replace function public.cx_quem() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select b.name from barbers b where b.id = public.my_barber()), (select coalesce(nullif(p.name, ''), 'Dono') from profiles p where p.id = auth.uid()), 'Sistema');
$$;
revoke all on function public.cx_quem() from public, anon, authenticated;

-- ---------- Estoque: cada movimento ajusta o saldo do produto ----------
create or replace function public.est_mov_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update ag_produtos set estoque = round(estoque + new.qtd, 3) where id = new.produto_id returning estoque into new.saldo;
  return new;
end $$;
drop trigger if exists est_mov_saldo on public.est_movimentos;
create trigger est_mov_saldo before insert on public.est_movimentos for each row execute function public.est_mov_trg();

-- Comanda finalizada dá baixa nos produtos vendidos; reaberta ou cancelada pelo dono devolve.
create or replace function public.ag_estoque_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare x jsonb; quem text := coalesce(public.cx_quem(), 'Sistema');
begin
  if (old.status = 'finalizado') is not distinct from (new.status = 'finalizado') and old.produtos is not distinct from new.produtos then return null; end if;
  if old.status = 'finalizado' then
    for x in select * from jsonb_array_elements(coalesce(old.produtos, '[]'::jsonb)) loop
      if exists (select 1 from ag_produtos p where p.id::text = x->>'id' and p.company_id = new.company_id) then
        insert into est_movimentos (company_id, produto_id, tipo, qtd, agendamento_id, por, obs)
        values (new.company_id, (x->>'id')::uuid, 'estorno', coalesce((x->>'qtd')::numeric, 1), new.id, quem, 'Comanda reaberta: ' || coalesce(new.cliente_nome, ''));
      end if;
    end loop;
  end if;
  if new.status = 'finalizado' then
    for x in select * from jsonb_array_elements(coalesce(new.produtos, '[]'::jsonb)) loop
      if exists (select 1 from ag_produtos p where p.id::text = x->>'id' and p.company_id = new.company_id) then
        insert into est_movimentos (company_id, produto_id, tipo, qtd, agendamento_id, por, obs)
        values (new.company_id, (x->>'id')::uuid, 'venda', -coalesce((x->>'qtd')::numeric, 1), new.id, quem, 'Comanda: ' || coalesce(new.cliente_nome, ''));
      end if;
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists ag_estoque on public.ag_agendamentos;
create trigger ag_estoque after update on public.ag_agendamentos for each row execute function public.ag_estoque_trg();

-- Movimento manual: entrada (compra, com custo e, se quiser, o pagamento lançado no caixa), uso interno, perda.
create or replace function public.est_mov(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v_prod ag_produtos; v_tipo text := p->>'tipo'; v_qtd numeric := abs(coalesce((p->>'qtd')::numeric, 0));
  v_custo numeric := nullif(p->>'custo', '')::numeric; v_forma text := nullif(p->>'pagar_forma', ''); v_saldo numeric;
begin
  if not public.cx_pode() then raise exception 'perm_negada: mexer no estoque' using errcode = '42501'; end if;
  select * into v_prod from ag_produtos where id = (p->>'produto_id')::uuid and company_id = cid;
  if not found then raise exception 'produto_nao_encontrado'; end if;
  if v_tipo not in ('entrada', 'uso', 'perda') or v_qtd <= 0 then raise exception 'movimento_invalido'; end if;
  insert into est_movimentos (company_id, produto_id, tipo, qtd, custo_unit, por, obs)
    values (cid, v_prod.id, v_tipo, case when v_tipo = 'entrada' then v_qtd else -v_qtd end, v_custo, public.cx_quem(), left(coalesce(p->>'obs', ''), 200))
    returning saldo into v_saldo;
  if v_tipo = 'entrada' and coalesce(v_custo, 0) > 0 then
    update ag_produtos set custo = v_custo where id = v_prod.id;
    if v_forma in ('dinheiro', 'pix', 'debito', 'credito') then
      insert into cx_movimentos (company_id, caixa_id, tipo, categoria, forma, valor, descricao, por, user_id)
        values (cid, (select id from cx_caixas where company_id = cid and status = 'aberto'), 'saida', 'fornecedor', v_forma, round(v_qtd * v_custo, 2),
          'Compra: ' || v_qtd || 'x ' || v_prod.nome, public.cx_quem(), auth.uid());
    end if;
  end if;
  perform public.ag_log_add(cid, null, null, case v_tipo when 'entrada' then 'entrada no estoque' when 'uso' then 'uso interno do estoque' else 'perda no estoque' end,
    v_qtd || 'x ' || v_prod.nome || ' · fica ' || v_saldo);
  return jsonb_build_object('saldo', v_saldo);
end $$;

-- Contagem (inventário): a recepção digita o que tem na prateleira e o sistema ajusta a diferença.
create or replace function public.est_contagem(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); x jsonb; v_prod ag_produtos; v_cont numeric; n int := 0;
begin
  if not public.cx_pode() then raise exception 'perm_negada: mexer no estoque' using errcode = '42501'; end if;
  for x in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    select * into v_prod from ag_produtos where id = (x->>'produto_id')::uuid and company_id = cid;
    v_cont := nullif(x->>'contado', '')::numeric;
    if found and v_cont is not null and v_cont >= 0 and v_cont <> v_prod.estoque then
      insert into est_movimentos (company_id, produto_id, tipo, qtd, por, obs) values (cid, v_prod.id, 'ajuste', v_cont - v_prod.estoque, public.cx_quem(), 'Contagem: ' || v_cont);
      n := n + 1;
    end if;
  end loop;
  if n > 0 then perform public.ag_log_add(cid, null, null, 'contagem do estoque', n || ' produto(s) ajustado(s)'); end if;
  return jsonb_build_object('ajustados', n);
end $$;

-- Estoque mínimo, controle ligado/desligado e produto de uso interno (sem preço de venda). Preço de venda: só o dono.
create or replace function public.est_produto(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v_id uuid := nullif(p->>'id', '')::uuid;
begin
  if not public.cx_pode() then raise exception 'perm_negada: mexer no estoque' using errcode = '42501'; end if;
  if v_id is null then
    if coalesce(trim(p->>'nome'), '') = '' then raise exception 'nome_obrigatorio'; end if;
    insert into ag_produtos (company_id, nome, preco, ativo, online, venda, controla, estoque_min, ordem)
      values (cid, left(trim(p->>'nome'), 80), 0, true, false, false, true, greatest(0, coalesce((p->>'estoque_min')::numeric, 0)), 999) returning id into v_id;
    perform public.ag_log_add(cid, null, null, 'cadastrou produto de uso interno', left(trim(p->>'nome'), 80));
  else
    update ag_produtos set estoque_min = case when p ? 'estoque_min' then greatest(0, coalesce((p->>'estoque_min')::numeric, 0)) else estoque_min end,
      controla = case when p ? 'controla' then coalesce((p->>'controla')::boolean, true) else controla end
    where id = v_id and company_id = cid;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

-- ---------- Caixa: abrir, lançar, excluir lançamento, fechar ----------
create or replace function public.cx_abrir(p_inicial numeric, p_obs text) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v_id uuid;
begin
  if not public.cx_pode() then raise exception 'perm_negada: abrir o caixa' using errcode = '42501'; end if;
  if exists (select 1 from cx_caixas where company_id = cid and status = 'aberto') then raise exception 'caixa_ja_aberto'; end if;
  insert into cx_caixas (company_id, aberto_por, valor_inicial, obs) values (cid, public.cx_quem(), greatest(0, round(coalesce(p_inicial, 0), 2)), left(coalesce(p_obs, ''), 200)) returning id into v_id;
  perform public.ag_log_add(cid, null, null, 'abriu o caixa', 'troco R$ ' || round(coalesce(p_inicial, 0), 2));
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.cx_lancar(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v_tipo text := p->>'tipo'; v_cat text := p->>'categoria'; v_forma text := coalesce(nullif(p->>'forma', ''), 'dinheiro');
  v_valor numeric := round(coalesce((p->>'valor')::numeric, 0), 2); v_id bigint;
begin
  if not public.cx_pode() then raise exception 'perm_negada: lançar no caixa' using errcode = '42501'; end if;
  if v_tipo not in ('entrada', 'saida') or v_valor <= 0 or v_forma not in ('dinheiro', 'pix', 'debito', 'credito') then raise exception 'lancamento_invalido'; end if;
  if v_cat in ('sangria', 'suprimento') then v_forma := 'dinheiro'; end if;
  insert into cx_movimentos (company_id, caixa_id, em, tipo, categoria, forma, valor, descricao, por, user_id)
    values (cid, (select id from cx_caixas where company_id = cid and status = 'aberto'), coalesce(nullif(p->>'em', '')::timestamptz, now()), v_tipo,
      left(coalesce(v_cat, 'outras'), 30), v_forma, v_valor, left(coalesce(p->>'descricao', ''), 200), public.cx_quem(), auth.uid()) returning id into v_id;
  perform public.ag_log_add(cid, null, null, case when v_tipo = 'entrada' then 'lançou entrada no caixa' else 'lançou saída no caixa' end,
    v_cat || ' · R$ ' || v_valor || ' (' || v_forma || ')' || case when coalesce(p->>'descricao', '') <> '' then ' · ' || left(p->>'descricao', 80) else '' end);
  return jsonb_build_object('id', v_id);
end $$;

-- Lançamento errado: a recepção exclui só o que ela mesma lançou no caixa que ainda está aberto; o dono, qualquer um.
create or replace function public.cx_excluir(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v cx_movimentos;
begin
  if not public.cx_pode() then raise exception 'perm_negada: excluir lançamento' using errcode = '42501'; end if;
  select * into v from cx_movimentos where id = p_id and company_id = cid and not excluido;
  if not found then return; end if;
  if not public.is_gestor() and (v.user_id is distinct from auth.uid() or not exists (select 1 from cx_caixas c where c.id = v.caixa_id and c.status = 'aberto')) then
    raise exception 'perm_negada: excluir lançamento de outra pessoa ou de caixa já fechado (só o dono)' using errcode = '42501';
  end if;
  update cx_movimentos set excluido = true, excluido_por = public.cx_quem() where id = p_id;
  perform public.ag_log_add(cid, null, null, 'excluiu lançamento do caixa', v.categoria || ' · R$ ' || v.valor || ' · ' || v.descricao);
end $$;

-- Totais de um intervalo: comandas pagas (por forma), entradas e saídas manuais.
create or replace function public.cx_totais(p_company uuid, p_ini timestamptz, p_fim timestamptz) returns jsonb language sql stable security definer set search_path = public as $$
  with a as (select pagamento, valor from ag_agendamentos
             where company_id = p_company and status = 'finalizado' and coalesce(pago_em, fim) >= p_ini and coalesce(pago_em, fim) < p_fim),
       c as (select coalesce(nullif(x->>'forma', ''), 'sem') forma, coalesce((x->>'valor')::numeric, 0) valor from a cross join lateral jsonb_array_elements(public.ag_pag_partes(a.pagamento, a.valor)) x),
       m as (select tipo, forma, valor from cx_movimentos where company_id = p_company and not excluido and em >= p_ini and em < p_fim)
  select jsonb_build_object(
    'comandas', coalesce((select sum(valor) from a), 0), 'n_comandas', (select count(*) from a),
    'gorjetas', coalesce((select sum(coalesce((pagamento->>'gorjeta')::numeric, 0)) from a), 0),
    'entradas', coalesce((select sum(valor) from m where tipo = 'entrada'), 0), 'saidas', coalesce((select sum(valor) from m where tipo = 'saida'), 0),
    'dinheiro', coalesce((select sum(valor) from c where forma = 'dinheiro'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'dinheiro'), 0),
    'pix', coalesce((select sum(valor) from c where forma = 'pix'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'pix'), 0),
    'debito', coalesce((select sum(valor) from c where forma = 'debito'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'debito'), 0),
    'credito', coalesce((select sum(valor) from c where forma = 'credito'), 0) + coalesce((select sum(case when tipo = 'entrada' then valor else -valor end) from m where forma = 'credito'), 0));
$$;
revoke all on function public.cx_totais(uuid, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.cx_fechar(p_contado numeric, p_obs text) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v cx_caixas; t jsonb; v_esp numeric; v_dif numeric;
begin
  if not public.cx_pode() then raise exception 'perm_negada: fechar o caixa' using errcode = '42501'; end if;
  select * into v from cx_caixas where company_id = cid and status = 'aberto' for update;
  if not found then raise exception 'caixa_nao_aberto'; end if;
  t := public.cx_totais(cid, v.aberto_em, now() + interval '1 second');
  v_esp := round(v.valor_inicial + (t->>'dinheiro')::numeric, 2);
  v_dif := round(coalesce(p_contado, 0) - v_esp, 2);
  update cx_caixas set status = 'fechado', fechado_em = now(), fechado_por = public.cx_quem(), esperado = t || jsonb_build_object('gaveta', v_esp),
    contado = round(coalesce(p_contado, 0), 2), diferenca = v_dif, obs = concat_ws(' · ', nullif(obs, ''), nullif(left(coalesce(p_obs, ''), 200), '')) where id = v.id;
  perform public.ag_log_add(cid, null, null, 'fechou o caixa', 'gaveta esperada R$ ' || v_esp || ', contado R$ ' || round(coalesce(p_contado, 0), 2)
    || case when v_dif = 0 then ' (bateu)' when v_dif > 0 then ' (sobrou R$ ' || v_dif || ')' else ' (faltou R$ ' || -v_dif || ')' end);
  return jsonb_build_object('esperado', v_esp, 'diferenca', v_dif);
end $$;

-- Fluxo de um período (dias, no horário de Brasília): comandas pagas, lançamentos e caixas, para a tela montar os gráficos.
create or replace function public.cx_periodo(p_ini date, p_fim date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company(); a timestamptz := (p_ini::timestamp at time zone 'America/Sao_Paulo'); b timestamptz := ((p_fim + 1)::timestamp at time zone 'America/Sao_Paulo');
begin
  if not public.cx_pode() then raise exception 'perm_negada: ver o fluxo de caixa' using errcode = '42501'; end if;
  return jsonb_build_object(
    'comandas', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'barber_id', x.barber_id, 'cliente_nome', x.cliente_nome, 'valor', x.valor, 'forma', x.pagamento->>'forma', 'partes', public.ag_pag_partes(x.pagamento, x.valor), 'gorjeta', coalesce((x.pagamento->>'gorjeta')::numeric, 0),
        'em', coalesce(x.pago_em, x.fim), 'desconto', coalesce(x.desconto, 0) + coalesce(x.credito_usado, 0) + coalesce(x.desconto_manual, 0), 'produtos', x.produtos) order by coalesce(x.pago_em, x.fim))
      from ag_agendamentos x where x.company_id = cid and x.status = 'finalizado' and coalesce(x.pago_em, x.fim) >= a and coalesce(x.pago_em, x.fim) < b), '[]'::jsonb),
    'movs', coalesce((select jsonb_agg(to_jsonb(m) - 'user_id' || jsonb_build_object('meu', m.user_id = auth.uid()) order by m.em) from cx_movimentos m where m.company_id = cid and m.em >= a and m.em < b), '[]'::jsonb),
    'caixas', coalesce((select jsonb_agg(to_jsonb(c) order by c.aberto_em) from cx_caixas c where c.company_id = cid and c.aberto_em < b and coalesce(c.fechado_em, now()) >= a), '[]'::jsonb),
    'aberto', (select to_jsonb(c) || jsonb_build_object('totais', public.cx_totais(cid, c.aberto_em, now() + interval '1 second')) from cx_caixas c where c.company_id = cid and c.status = 'aberto'));
end $$;

-- ---------- Recepção ausente: folga, almoço, bloqueio na agenda ou fora do horário oficial ----------
-- Horário da recepção: o de cada recepcionista em Agenda › Configurar (o intervalo entre as faixas é o almoço);
-- sem horário cadastrado, vale o horário da barbearia. Fora do horário oficial da barbearia (hora extra), conta como ausente.
create or replace function public.cx_recepcao_ausente(p_company uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
declare agora timestamp := now() at time zone 'America/Sao_Paulo'; dow int := extract(dow from agora)::int; hm text := to_char(agora, 'HH24:MI');
  oc jsonb; r record; f jsonb; presente boolean := false; dentro boolean;
begin
  select coalesce(settings->'ocup', '{}'::jsonb) into oc from companies where id = p_company;
  if coalesce(oc->'closed', '[0]'::jsonb) @> to_jsonb(dow) or hm < coalesce(oc->>'open', '09:00') or hm >= coalesce(oc->>'close', '20:00') then return true; end if;
  for r in select b.id, p.horarios from barbers b left join ag_profissionais p on p.barber_id = b.id
           where b.company_id = p_company and b.active is not false and b.role ilike '%recep%' loop
    if r.horarios is not null and r.horarios ? dow::text then
      dentro := false;
      for f in select * from jsonb_array_elements(r.horarios->dow::text) loop
        if hm >= f->>0 and hm < f->>1 then dentro := true; end if;
      end loop;
    elsif r.horarios is not null and r.horarios <> '{}'::jsonb then dentro := false; -- tem horário cadastrado e hoje é folga
    else dentro := true; end if;
    if dentro and exists (select 1 from ag_bloqueios x where x.company_id = p_company and (x.barber_id = r.id) and x.inicio <= now() and x.fim > now()) then dentro := false; end if;
    if dentro then presente := true; end if;
  end loop;
  return not presente;
end $$;
revoke all on function public.cx_recepcao_ausente(uuid) from public, anon, authenticated;

-- Permissões de quem está logado + se a recepção está ausente agora (para o profissional saber se pode finalizar).
create or replace function public.perm_agora() returns jsonb language sql stable security definer set search_path = public as $$
  select public.perm_minhas() || jsonb_build_object('recepcao_ausente', public.cx_recepcao_ausente(public.my_company()));
$$;
revoke all on function public.perm_agora() from public, anon;
grant execute on function public.perm_agora() to authenticated;

-- ---------- Alertas na tela (recepção, nível Gestor e dono) ----------
create or replace function public.cx_alertas() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company(); agora timestamp := now() at time zone 'America/Sao_Paulo'; oc jsonb; v cx_caixas; aberto_hoje boolean;
begin
  if cid is null or not public.cx_pode() then return '{}'::jsonb; end if;
  select coalesce(settings->'ocup', '{}'::jsonb) into oc from companies where id = cid;
  select * into v from cx_caixas where company_id = cid and status = 'aberto';
  aberto_hoje := not (coalesce(oc->'closed', '[0]'::jsonb) @> to_jsonb(extract(dow from agora)::int))
    and to_char(agora, 'HH24:MI') >= coalesce(oc->>'open', '09:00') and to_char(agora, 'HH24:MI') < coalesce(oc->>'close', '20:00');
  return jsonb_build_object(
    'estoque', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'estoque', p.estoque, 'min', p.estoque_min) order by p.estoque - p.estoque_min, p.nome)
      from ag_produtos p where p.company_id = cid and p.ativo and p.controla and p.estoque_min > 0 and p.estoque <= p.estoque_min), '[]'::jsonb),
    'comandas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'inicio', a.inicio, 'barber_id', a.barber_id, 'cliente_nome', a.cliente_nome, 'status', a.status) order by a.inicio)
      from ag_agendamentos a where a.company_id = cid and a.status in ('agendado', 'confirmado', 'chegou') and a.cmd_enviada is null and a.fim < now() - interval '30 minutes' and a.inicio > now() - interval '7 days'), '[]'::jsonb),
    -- Fila da recepção: comandas que o profissional lançou e enviou para receber o pagamento.
    'aguardando', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'inicio', a.inicio, 'barber_id', a.barber_id, 'cliente_nome', a.cliente_nome, 'valor', a.valor, 'enviada', a.cmd_enviada) order by a.cmd_enviada)
      from ag_agendamentos a where a.company_id = cid and a.status in ('agendado', 'confirmado', 'chegou') and a.cmd_enviada is not null and a.inicio > now() - interval '3 days'), '[]'::jsonb),
    'caixa_aberto', v.id is not null,
    'caixa_antigo', v.id is not null and (v.aberto_em at time zone 'America/Sao_Paulo')::date < agora::date,
    'caixa_sem_abrir', v.id is null and aberto_hoje);
end $$;

-- Gorjetas do próprio profissional (hoje e no mês, no horário de Brasília), para a tela dele.
create or replace function public.ag_minhas_gorjetas() returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select (coalesce(pago_em, fim) at time zone 'America/Sao_Paulo') em, coalesce((pagamento->>'gorjeta')::numeric, 0) g from ag_agendamentos
             where company_id = public.my_company() and barber_id = public.my_barber() and status = 'finalizado'
               and coalesce(pago_em, fim) >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')
  select jsonb_build_object('hoje', coalesce((select sum(g) from x where em::date = (now() at time zone 'America/Sao_Paulo')::date), 0), 'mes', coalesce((select sum(g) from x), 0),
    'n_mes', (select count(*) from x where g > 0));
$$;
revoke all on function public.ag_minhas_gorjetas() from public, anon;
grant execute on function public.ag_minhas_gorjetas() to authenticated;

do $$ declare f text; begin
  foreach f in array array['est_mov(jsonb)', 'est_contagem(jsonb)', 'est_produto(jsonb)', 'cx_abrir(numeric, text)', 'cx_lancar(jsonb)', 'cx_excluir(bigint)',
    'cx_fechar(numeric, text)', 'cx_periodo(date, date)', 'cx_alertas()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
