-- Limite próprio de conversas novas do número de uma unidade (ex.: aquecimento de número novo).
-- {"hora": 5, "dia": 20}: no máximo 5 conversas novas por hora e 20 por dia. Nulo = padrão do servidor (15/h, 80/dia).
alter table public.integrations add column if not exists wa_limites jsonb;
