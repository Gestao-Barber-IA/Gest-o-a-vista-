-- Agente de tráfego do Google Ads (aba Tráfego no app).
-- O servidor busca os números das campanhas, a IA decide os ajustes dentro dos limites escolhidos pelo dono e o
-- servidor aplica. As chaves do Google ficam só no servidor (/etc/gbia-sync.env), nunca nestas tabelas.
alter table public.integrations add column if not exists ga_on boolean not null default false;
alter table public.integrations add column if not exists ga_customer text;            -- conta do Google Ads (opcional: o servidor usa a conectada)
alter table public.integrations add column if not exists ga_teto numeric not null default 2000; -- teto de gasto por mês (R$)
alter table public.integrations add column if not exists ga_auto jsonb not null default '{"lances":true,"palavras":true,"anuncios":true,"campanhas":true}'::jsonb;
alter table public.integrations add column if not exists ga_pedido timestamptz;       -- botão "Analisar agora"
alter table public.integrations add column if not exists ga_status text;
alter table public.integrations add column if not exists ga_status_at timestamptz;
alter table public.integrations add column if not exists ga_resumo jsonb;             -- números atuais (campanhas, gasto do mês, últimos 30 dias)

-- Números por dia e campanha (gráfico e tabela da aba).
create table if not exists public.ads_dias (
  company_id uuid not null references public.companies(id) on delete cascade,
  dia date not null,
  campanha_id text not null,
  campanha text,
  custo numeric not null default 0,
  cliques integer not null default 0,
  impressoes integer not null default 0,
  conversoes numeric not null default 0,
  valor numeric not null default 0,
  primary key (company_id, dia, campanha_id)
);
alter table public.ads_dias enable row level security;
grant select on public.ads_dias to authenticated;
grant all on public.ads_dias to service_role;
drop policy if exists ads_dias_gestor on public.ads_dias;
create policy ads_dias_gestor on public.ads_dias for select using (company_id = my_company() and is_gestor());

-- Cada ajuste feito pelo agente (com o antes, o depois e como desfazer). O gestor pode pedir para desfazer.
create table if not exists public.ads_acoes (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  em timestamptz not null default now(),
  tipo text not null,
  campanha text,
  alvo text,
  detalhe text,
  motivo text,
  antes jsonb,
  depois jsonb,
  desfazer jsonb,
  sistema boolean not null default false,   -- feito por uma regra fixa (ex.: teto do mês), não pela IA
  status text not null default 'feita',      -- feita | erro | desfazer (pedido pelo app) | desfeita
  erro text
);
create index if not exists ads_acoes_empresa on public.ads_acoes (company_id, em desc);
alter table public.ads_acoes enable row level security;
grant select, update (status) on public.ads_acoes to authenticated;
grant all on public.ads_acoes to service_role;
drop policy if exists ads_acoes_gestor on public.ads_acoes;
create policy ads_acoes_gestor on public.ads_acoes for select using (company_id = my_company() and is_gestor());
drop policy if exists ads_acoes_desfazer on public.ads_acoes;
create policy ads_acoes_desfazer on public.ads_acoes for update using (company_id = my_company() and is_gestor() and status = 'feita')
  with check (company_id = my_company() and is_gestor() and status = 'desfazer');

-- Análise diária da IA (o que viu, o que fez, o que observar).
create table if not exists public.ads_analises (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  em timestamptz not null default now(),
  resumo text,
  dados jsonb not null default '{}'::jsonb
);
create index if not exists ads_analises_empresa on public.ads_analises (company_id, em desc);
alter table public.ads_analises enable row level security;
grant select on public.ads_analises to authenticated;
grant all on public.ads_analises to service_role;
drop policy if exists ads_analises_gestor on public.ads_analises;
create policy ads_analises_gestor on public.ads_analises for select using (company_id = my_company() and is_gestor());
