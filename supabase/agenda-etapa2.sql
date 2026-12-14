-- Agenda, 2ª etapa: Lista de espera, "Sem preferência", "Cliente não deseja conversar" e Aniversariante.

alter table ag_agendamentos add column if not exists sem_pref boolean not null default false;
alter table ag_clientes add column if not exists nao_conversar boolean not null default false;

-- Lista de espera: cliente que queria um horário que não tinha. Cada empresa só vê a sua.
create table if not exists ag_espera (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  cliente_id uuid references ag_clientes(id) on delete set null,
  cliente_nome text not null default '',
  cliente_fone text not null default '',
  servico text not null default '',
  barber_id text,
  dia date,
  periodo text not null default '',
  obs text not null default '',
  status text not null default 'aguardando',
  criado_por text,
  criado_em timestamptz not null default now()
);
create index if not exists ag_espera_emp on ag_espera (company_id, status, dia);
alter table ag_espera enable row level security;
drop policy if exists ag_espera_mexer on ag_espera;
create policy ag_espera_mexer on ag_espera for all using (company_id = my_company() and ag_equipe()) with check (company_id = my_company() and ag_equipe());

-- Cartão do horário: aniversário do cliente no dia e "não deseja conversar".
create or replace function public.ag_vis(a ag_agendamentos, m jsonb)
 returns jsonb language sql stable as $function$
  select (case when coalesce((m->>'fone')::boolean, false) then to_jsonb(a) else to_jsonb(a) - 'cliente_fone' || jsonb_build_object('cliente_fone', '') end)
    || jsonb_build_object('cliente_fone4', right(coalesce(a.cliente_fone, ''), 4))
    || case when public.perm_b(m, 'cl_obs') then '{}'::jsonb else jsonb_build_object('obs', '') end
    || coalesce((select jsonb_build_object('cliente_aniv', coalesce(to_char(c.nascimento, 'MM-DD') = to_char(a.inicio at time zone 'America/Sao_Paulo', 'MM-DD'), false), 'cliente_nc', c.nao_conversar)
       from ag_clientes c where c.id = a.cliente_id and c.company_id = a.company_id), '{}'::jsonb);
$function$;

create or replace function public.ag_espera_lista()
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); fone boolean;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  fone := coalesce((m->>'fone')::boolean, false);
  return coalesce((select jsonb_agg((to_jsonb(e) - 'cliente_fone') || jsonb_build_object('cliente_fone', case when fone then e.cliente_fone else '' end, 'cliente_fone4', right(e.cliente_fone, 4)) order by e.dia nulls last, e.criado_em)
    from ag_espera e where e.company_id = cid and e.status = 'aguardando' and (e.dia is null or e.dia >= (now() at time zone 'America/Sao_Paulo')::date)), '[]'::jsonb);
end $function$;

create or replace function public.ag_espera_salvar(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); cl record; v_id uuid; nome text; fone text := ''; bid text := nullif(p->>'barber_id', '');
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (coalesce((m->>'dono')::boolean, false) or public.perm_b(m, 'criar') or public.perm_b(m, 'criar_outros')) then raise exception 'perm_negada: lista de espera' using errcode = '42501'; end if;
  if bid is not null and not exists (select 1 from barbers b where b.id = bid and b.company_id = cid) then raise exception 'profissional_invalido'; end if;
  if nullif(p->>'cliente_id', '') is not null then
    select * into cl from ag_clientes where id = (p->>'cliente_id')::uuid and company_id = cid;
    if not found then raise exception 'cliente_nao_encontrado'; end if;
    nome := trim(cl.nome || ' ' || coalesce(cl.sobrenome, '')); fone := coalesce(cl.fone, '');
  else
    nome := left(trim(coalesce(p->>'cliente_nome', '')), 100);
    if coalesce((m->>'fone')::boolean, false) then fone := left(regexp_replace(coalesce(p->>'cliente_fone', ''), '\D', '', 'g'), 13); end if;
  end if;
  if length(nome) < 2 then raise exception 'nome_invalido'; end if;
  insert into ag_espera (company_id, cliente_id, cliente_nome, cliente_fone, servico, barber_id, dia, periodo, obs, criado_por)
  values (cid, cl.id, nome, fone, left(coalesce(p->>'servico', ''), 120), bid, nullif(p->>'dia', '')::date,
    case when p->>'periodo' in ('manha', 'tarde', 'noite') then p->>'periodo' else '' end, left(coalesce(p->>'obs', ''), 300), public.my_barber())
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $function$;

-- Tirar da lista (agendado ou desistiu). Não apaga: fica registrado com o status.
create or replace function public.ag_espera_fim(p_id uuid, p_status text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company();
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (coalesce((m->>'dono')::boolean, false) or public.perm_b(m, 'criar') or public.perm_b(m, 'criar_outros')) then raise exception 'perm_negada: lista de espera' using errcode = '42501'; end if;
  update ag_espera set status = case when p_status = 'agendado' then 'agendado' else 'removido' end where id = p_id and company_id = cid;
end $function$;

-- Ficha do cliente: marcar "não deseja conversar".
create or replace function public.ag_cli_nao_conversar(p_cliente uuid, p_valor boolean)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company();
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (coalesce((m->>'dono')::boolean, false) or public.perm_b(m, 'cl_obs') or public.perm_b(m, 'cl_cadastrar')) then raise exception 'perm_negada: editar cliente' using errcode = '42501'; end if;
  update ag_clientes set nao_conversar = coalesce(p_valor, false) where id = p_cliente and company_id = cid;
  if not found then raise exception 'cliente_invalido'; end if;
end $function$;

revoke all on function public.ag_espera_lista(), public.ag_espera_salvar(jsonb), public.ag_espera_fim(uuid, text), public.ag_cli_nao_conversar(uuid, boolean) from public, anon;
grant execute on function public.ag_espera_lista(), public.ag_espera_salvar(jsonb), public.ag_espera_fim(uuid, text), public.ag_cli_nao_conversar(uuid, boolean) to authenticated;

-- ag_salvar: guarda sem_pref (Sem preferência).
;

-- ag_salvar: guarda sem_pref (Sem preferência).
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

  if p ? 'inicio' then n.inicio := (p->>'inicio')::timestamptz; n.fim := (p->>'fim')::timestamptz; n.encaixe := coalesce((p->>'encaixe')::boolean, false); end if;
  if novo then n.encaixe := coalesce((p->>'encaixe')::boolean, false); end if;
  if p ? 'sem_pref' then n.sem_pref := coalesce((p->>'sem_pref')::boolean, false); elsif novo then n.sem_pref := false; end if;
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
    insert into ag_agendamentos (id, company_id, barber_id, cliente_id, cliente_nome, cliente_fone, inicio, fim, servicos, produtos, subtotal, valor, desconto_manual, status, origem, obs, encaixe, sem_pref)
    values (n.id, cid, n.barber_id, n.cliente_id, n.cliente_nome, n.cliente_fone, n.inicio, n.fim, n.servicos, n.produtos, coalesce(n.subtotal, 0), coalesce(n.valor, 0), coalesce(n.desconto_manual, 0), 'agendado', 'equipe', n.obs, n.encaixe, coalesce(n.sem_pref, false));
    perform public.ag_log_add(cid, n.barber_id, n.id, 'marcou', n.cliente_nome || ' · ' || to_char(n.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'));
  else
    update ag_agendamentos set barber_id = n.barber_id, cliente_id = n.cliente_id, cliente_nome = n.cliente_nome, cliente_fone = n.cliente_fone,
      inicio = n.inicio, fim = n.fim, encaixe = coalesce(n.encaixe, false), sem_pref = coalesce(n.sem_pref, false), servicos = n.servicos, produtos = n.produtos, subtotal = n.subtotal, valor = n.valor,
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
end $function$

;
