-- Categoria do serviço (ex.: Depilação, Cabelo, Sobrancelha): agrupa a lista no link de agendamento e no cadastro.
alter table public.ag_servicos add column if not exists categoria text not null default '';
