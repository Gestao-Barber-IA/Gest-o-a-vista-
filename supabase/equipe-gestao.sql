-- Gestão da equipe: dados de pagamento (Pix), vales descontados da comissão, agendamentos futuros de um profissional
-- (folgas, férias e saída da equipe) e o status "desligado" (acesso ao app encerrado, histórico guardado).

-- Saída da equipe: o login do profissional fica "desligado" (my_company/my_barber só valem para "ativo": perde o acesso na hora).
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check check (status in ('ativo', 'pendente', 'recusado', 'desligado'));

-- Pix e banco junto dos documentos (mesma proteção: só o dono grava; o profissional lê os dele).
alter table public.barber_docs add column if not exists pix_tipo text not null default '';
alter table public.barber_docs add column if not exists pix_chave text not null default '';
alter table public.barber_docs add column if not exists banco text not null default '';
alter table public.barber_docs drop constraint if exists barber_docs_pix;
alter table public.barber_docs add constraint barber_docs_pix check (
  (pix_tipo = '' and pix_chave = '')
  or (pix_tipo = 'cpf' and public.cpf_valido(pix_chave))
  or (pix_tipo = 'cnpj' and public.cnpj_valido(pix_chave))
  or (pix_tipo = 'email' and pix_chave ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$')
  or (pix_tipo = 'celular' and pix_chave ~ '^\+?\d{10,15}$')
  or (pix_tipo = 'aleatoria' and pix_chave ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'));

-- Vales (adiantamentos): descontados da comissão do mês da data do vale. Quem cuida do caixa lança; pode sair do caixa.
create table if not exists public.vales (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  barber_id text not null references public.barbers(id) on delete cascade,
  data date not null,
  valor numeric not null check (valor > 0 and valor <= 100000),
  motivo text not null default '',
  cx_mov_id bigint,                              -- saída no caixa, quando o dinheiro saiu da gaveta/Pix da loja
  por text not null default '',
  user_id uuid,
  criado_em timestamptz not null default now()
);
create index if not exists vales_emp on public.vales (company_id, data);
alter table public.vales enable row level security;
grant all on public.vales to service_role;
grant select on public.vales to authenticated;
drop policy if exists vales_ver on public.vales;
create policy vales_ver on public.vales for select using (company_id = public.my_company() and (public.is_gestor() or public.cx_pode() or barber_id = public.my_barber()));

create or replace function public.vale_lancar(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); bid text := p->>'barber_id'; v numeric := round(coalesce((p->>'valor')::numeric, 0), 2);
  d date := coalesce(nullif(p->>'data', '')::date, (now() at time zone 'America/Sao_Paulo')::date); f text := nullif(p->>'forma', ''); mot text := left(coalesce(p->>'motivo', ''), 120);
  nome text; mov bigint; novo uuid;
begin
  if cid is null or not (public.is_gestor() or public.cx_pode()) then raise exception 'perm_negada: lançar vale' using errcode = '42501'; end if;
  select name into nome from barbers where id = bid and company_id = cid;
  if nome is null then raise exception 'profissional_invalido'; end if;
  if v <= 0 or v > 100000 then raise exception 'valor_invalido'; end if;
  if d > (now() at time zone 'America/Sao_Paulo')::date + 31 or d < (now() at time zone 'America/Sao_Paulo')::date - 400 then raise exception 'data_invalida'; end if;
  if f is not null then
    if f not in ('dinheiro', 'pix') then raise exception 'lancamento_invalido'; end if;
    insert into cx_movimentos (company_id, caixa_id, tipo, categoria, forma, valor, descricao, por, user_id)
      values (cid, (select id from cx_caixas where company_id = cid and status = 'aberto'), 'saida', 'vale', f, v, left('Vale: ' || nome || case when mot <> '' then ' · ' || mot else '' end, 200), public.cx_quem(), auth.uid())
      returning id into mov;
  end if;
  insert into vales (company_id, barber_id, data, valor, motivo, cx_mov_id, por, user_id) values (cid, bid, d, v, mot, mov, public.cx_quem(), auth.uid()) returning id into novo;
  perform public.ag_log_add(cid, bid, null, 'lançou vale', nome || ' · R$ ' || v || case when f is not null then ' (saiu do caixa: ' || f || ')' else '' end);
  return jsonb_build_object('id', novo);
end $$;

-- Excluir vale: o dono, qualquer um; quem cuida do caixa, só o que lançou no mesmo dia. A saída do caixa ligada também sai.
create or replace function public.vale_excluir(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); x vales;
begin
  select * into x from vales where id = p_id and company_id = cid;
  if not found then return; end if;
  if not (public.is_gestor() or (public.cx_pode() and x.user_id = auth.uid() and x.criado_em::date = now()::date)) then
    raise exception 'perm_negada: excluir este vale' using errcode = '42501';
  end if;
  if x.cx_mov_id is not null then update cx_movimentos set excluido = true, excluido_por = public.cx_quem() where id = x.cx_mov_id and company_id = cid; end if;
  delete from vales where id = p_id;
  perform public.ag_log_add(cid, x.barber_id, null, 'excluiu vale', coalesce((select name from barbers where id = x.barber_id), '') || ' · R$ ' || x.valor);
end $$;
revoke all on function public.vale_lancar(jsonb), public.vale_excluir(uuid) from public, anon;
grant execute on function public.vale_lancar(jsonb), public.vale_excluir(uuid) to authenticated;

-- Agendamentos que ainda vão acontecer de um profissional num período (folga, férias, saída): só o dono.
create or replace function public.eq_futuros(p_barber text, p_ini timestamptz, p_fim timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company();
begin
  if not public.is_gestor() then raise exception 'perm_negada' using errcode = '42501'; end if;
  return jsonb_build_object('n', (select count(*) from ag_agendamentos a where a.company_id = cid and a.barber_id = p_barber and a.status in ('agendado', 'confirmado')
      and a.inicio >= greatest(p_ini, now()) and a.inicio < p_fim),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('inicio', x.inicio, 'cliente', x.cliente_nome) order by x.inicio) from (
      select a.inicio, a.cliente_nome from ag_agendamentos a where a.company_id = cid and a.barber_id = p_barber and a.status in ('agendado', 'confirmado')
        and a.inicio >= greatest(p_ini, now()) and a.inicio < p_fim order by a.inicio limit 8) x), '[]'::jsonb));
end $$;
revoke all on function public.eq_futuros(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.eq_futuros(text, timestamptz, timestamptz) to authenticated;
