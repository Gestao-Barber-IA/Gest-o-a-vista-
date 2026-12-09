-- Financeiro, parte 2 (menu principal › Financeiro): despesas e outras receitas do mês, contas a pagar e
-- lançamentos que se repetem todo mês (ex.: aluguel). O faturamento das comandas vem da AppBarber (entries).
-- Só o dono e o nível Gestor veem e editam. Aplicar depois de financeiro-cadastros.sql.

create table if not exists public.fin_recorrentes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tipo text not null default 'despesa' check (tipo in ('despesa', 'receita')),
  descricao text not null check (length(trim(descricao)) between 1 and 120),
  categoria_id uuid references public.fin_categorias(id) on delete set null,
  fornecedor_id uuid references public.fin_fornecedores(id) on delete set null,
  valor numeric not null check (valor > 0),
  dia integer not null default 10 check (dia between 1 and 28),   -- dia do vencimento
  desde date not null default (date_trunc('month', now() at time zone 'America/Sao_Paulo'))::date,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index if not exists fin_rec_emp on public.fin_recorrentes (company_id);

create table if not exists public.fin_lancamentos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tipo text not null default 'despesa' check (tipo in ('despesa', 'receita')),
  descricao text not null check (length(trim(descricao)) between 1 and 120),
  categoria_id uuid references public.fin_categorias(id) on delete set null,
  fornecedor_id uuid references public.fin_fornecedores(id) on delete set null,
  valor numeric not null check (valor > 0),
  vencimento date not null,           -- também é o mês em que entra no resultado (competência)
  pago boolean not null default false,
  pago_em date,
  forma text not null default '',     -- dinheiro | pix | debito | credito | boleto | transferencia
  obs text not null default '',
  recorrente_id uuid references public.fin_recorrentes(id) on delete set null,
  por text not null default '',
  criado_em timestamptz not null default now()
);
create index if not exists fin_lanc_emp on public.fin_lancamentos (company_id, vencimento);
create unique index if not exists fin_lanc_rec_mes on public.fin_lancamentos (recorrente_id, (date_trunc('month', vencimento::timestamp))) where recorrente_id is not null;

do $$ declare t text; begin
  foreach t in array array['fin_recorrentes', 'fin_lancamentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_gestor', t);
    execute format('create policy %I on public.%I for all using (company_id = public.my_company() and public.is_gestor()) with check (company_id = public.my_company() and public.is_gestor())', t || '_gestor', t);
  end loop;
end $$;

-- Gera no mês os lançamentos que se repetem (uma vez só por mês; apagar um gerado não o recria).
create or replace function public.fin_gerar(p_mes date) returns integer language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); ini date := date_trunc('month', p_mes)::date; n integer;
begin
  if cid is null or not public.is_gestor() then raise exception 'perm_negada: financeiro' using errcode = '42501'; end if;
  if ini > (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month')::date then return 0; end if;
  insert into fin_lancamentos (company_id, tipo, descricao, categoria_id, fornecedor_id, valor, vencimento, recorrente_id, por)
    select r.company_id, r.tipo, r.descricao, r.categoria_id, r.fornecedor_id, r.valor, ini + (r.dia - 1), r.id, 'automático'
    from fin_recorrentes r
    where r.company_id = cid and r.ativo and r.desde <= ini
      and not exists (select 1 from fin_recorrentes_gerados g where g.recorrente_id = r.id and g.mes = ini)
  on conflict do nothing;
  get diagnostics n = row_count;
  insert into fin_recorrentes_gerados (recorrente_id, mes) select r.id, ini from fin_recorrentes r where r.company_id = cid and r.ativo and r.desde <= ini on conflict do nothing;
  return n;
end $$;

-- Controle do que já foi gerado em cada mês (para não recriar um lançamento que o dono apagou).
create table if not exists public.fin_recorrentes_gerados (
  recorrente_id uuid not null references public.fin_recorrentes(id) on delete cascade,
  mes date not null,
  primary key (recorrente_id, mes)
);
alter table public.fin_recorrentes_gerados enable row level security;
revoke all on public.fin_recorrentes_gerados from anon, authenticated;
grant all on public.fin_recorrentes_gerados to service_role;

revoke all on function public.fin_gerar(date) from public, anon;
grant execute on function public.fin_gerar(date) to authenticated;
