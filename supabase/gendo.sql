-- Integração com o Gendo (sistema de agenda): subdomínio e token da empresa, e o resultado do teste de conexão.
-- O token fica na linha da empresa (mesma regra de acesso da chave da AppBarber: só a gestão da empresa lê).
alter table integrations
  add column if not exists gendo_sub text,
  add column if not exists gendo_token text,
  add column if not exists gendo_status text,
  add column if not exists gendo_amostra jsonb,
  add column if not exists gendo_testado_em timestamptz;
