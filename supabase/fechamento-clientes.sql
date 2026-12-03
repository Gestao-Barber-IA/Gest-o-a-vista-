-- Clientes do mês para o fechamento (novos = 1ª visita no mês; únicos atendidos), calculados pelo servidor a partir
-- do histórico da agenda: { "AAAA-MM": { "novos": n, "unicos": n, "em": "..." } }.
alter table public.integrations add column if not exists fc_clientes jsonb;
alter table public.integrations add column if not exists fc_google jsonb; -- avaliações no Google por mês (fechamento)
