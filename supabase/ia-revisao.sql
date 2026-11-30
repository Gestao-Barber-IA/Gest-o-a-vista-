-- Revisão das conversas da atendente IA: o gestor pede (rv_pedido = dia AAAA-MM-DD), o servidor manda as conversas daquele
-- dia (telefone só com os 4 últimos dígitos), para análise e ajuste das regras. Guarda por 15 dias.
create table if not exists public.ia_revisoes (
  company_id uuid not null references public.companies(id) on delete cascade,
  dia date not null,
  conversas jsonb not null default '[]'::jsonb,  -- [{ em, fone4, resultado, motivo, feitos, texto }]
  criado_em timestamptz not null default now(),
  primary key (company_id, dia)
);
alter table public.ia_revisoes enable row level security;
grant select on public.ia_revisoes to authenticated;
grant all on public.ia_revisoes to service_role;
drop policy if exists ia_revisoes_gestor on public.ia_revisoes;
create policy ia_revisoes_gestor on public.ia_revisoes for select using (company_id = my_company() and is_gestor());
alter table public.integrations add column if not exists rv_pedido text;   -- AAAA-MM-DD@quando
alter table public.integrations add column if not exists rv_status text;
