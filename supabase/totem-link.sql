-- Totem: o link do tablet fica guardado para o dono ver e copiar em qualquer aparelho.
-- A tabela integrations só é lida pelos gestores da empresa (política integrations_gestor); a função "totem"
-- continua validando só pelo hash (tt_token_hash).
alter table public.integrations add column if not exists tt_link text;
