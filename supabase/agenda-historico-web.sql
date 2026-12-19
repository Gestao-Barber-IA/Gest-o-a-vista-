-- Histórico do cliente no Web App: visitas realizadas e horários marcados na AppBarber (lidos pelo servidor),
-- por unidade e pela chave do telefone (10 dígitos, sem o 9 extra). Só a função do servidor e o Web App leem/gravam.
create table if not exists public.ag_historico_ext (
  company_id uuid not null references public.companies(id) on delete cascade,
  fone_key text not null,
  visitas jsonb,
  futuros jsonb,
  atualizado timestamptz not null default now(),
  primary key (company_id, fone_key)
);
alter table public.ag_historico_ext enable row level security;
revoke all on public.ag_historico_ext from anon, authenticated;
grant select, insert, update, delete on public.ag_historico_ext to service_role;
