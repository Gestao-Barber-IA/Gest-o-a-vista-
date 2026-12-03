alter table public.integrations add column if not exists cmd_excluir jsonb; -- serviços que não contam para a maior comanda (ex.: ["prótese"])
