-- Login do cliente no app de agendamento: uma sessão por aparelho (antes era uma só por cliente) e senha opcional.
create table if not exists public.ag_cli_sessoes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  cliente_id uuid not null references public.ag_clientes(id) on delete cascade,
  token_hash text not null,
  expira timestamptz not null,
  criado_em timestamptz not null default now(),
  unique (company_id, token_hash)
);
create index if not exists ag_cli_sessoes_cli on public.ag_cli_sessoes (cliente_id);
alter table public.ag_cli_sessoes enable row level security; -- só a função do servidor (service role) acessa
grant select, insert, update, delete on public.ag_cli_sessoes to service_role;

-- Senha: guardada só como hash PBKDF2 (nunca o texto). Erros seguidos travam por 15 minutos.
alter table public.ag_clientes add column if not exists senha_hash text;
alter table public.ag_clientes add column if not exists senha_em timestamptz;
alter table public.ag_clientes add column if not exists senha_tent integer not null default 0;
alter table public.ag_clientes add column if not exists senha_bloq_ate timestamptz;

-- As sessões que já existiam continuam valendo (passam para a tabela nova).
insert into public.ag_cli_sessoes (company_id, cliente_id, token_hash, expira)
select company_id, id, sessao_hash, sessao_expira from public.ag_clientes
where sessao_hash is not null and sessao_expira > now()
on conflict (company_id, token_hash) do nothing;
