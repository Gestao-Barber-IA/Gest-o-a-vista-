-- Financeiro, parte 1 (Cadastros): fornecedores, categorias financeiras (custo fixo, custo variável, investimento)
-- e maquininhas com as taxas por bandeira. Só o dono e o nível Gestor veem e editam.

create table if not exists public.fin_fornecedores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 80),
  contato text not null default '',      -- nome do vendedor/representante
  fone text not null default '',
  email text not null default '',
  documento text not null default '',    -- CNPJ ou CPF
  obs text not null default '',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index if not exists fin_forn_emp on public.fin_fornecedores (company_id, nome);

create table if not exists public.fin_categorias (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  grupo text not null check (grupo in ('fixo', 'variavel', 'investimento')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create unique index if not exists fin_cat_nome on public.fin_categorias (company_id, grupo, lower(nome));

-- taxas: { "pix": 0.99, "bandeiras": [ { "nome": "Visa", "debito": 1.37, "credito": 3.15, "parc2_6": 4.39, "parc7_12": 5.02 } ] }
create table if not exists public.fin_maquinas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 60),
  taxas jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index if not exists fin_maq_emp on public.fin_maquinas (company_id);

-- Produto à venda ligado ao fornecedor (o custo já existe em ag_produtos.custo).
alter table public.ag_produtos add column if not exists fornecedor_id uuid references public.fin_fornecedores(id) on delete set null;

do $$ declare t text; begin
  foreach t in array array['fin_fornecedores', 'fin_categorias', 'fin_maquinas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_gestor', t);
    execute format('create policy %I on public.%I for all using (company_id = public.my_company() and public.is_gestor()) with check (company_id = public.my_company() and public.is_gestor())', t || '_gestor', t);
  end loop;
end $$;
