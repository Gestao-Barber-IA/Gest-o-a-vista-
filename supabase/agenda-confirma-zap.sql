-- Confirmação do número pelo WhatsApp do próprio cliente (sem gastar o limite de conversas novas do número da barbearia):
-- o link gera um código, o cliente manda "Confirmar meu agendamento: 1234" para o WhatsApp da barbearia, o servidor
-- confere que veio do número informado e marca confirmado_em; a página (que espera com a chave) recebe a sessão.
alter table ag_codigos add column if not exists modo text;              -- null = código enviado; 'zap' = o cliente manda
alter table ag_codigos add column if not exists via uuid;               -- empresa cujo WhatsApp recebe a mensagem
alter table ag_codigos add column if not exists chave_hash text;        -- só a página que pediu pode buscar a sessão
alter table ag_codigos add column if not exists confirmado_em timestamptz;
alter table integrations add column if not exists wa_srv_numero text;   -- número do WhatsApp do servidor (informado por ele)
alter table integrations add column if not exists zap_confirma boolean not null default false; -- liga o botão no link (opt-in)
update integrations set zap_confirma = true where company_id in ('15c4cec0-3a23-4c05-ba00-4bfc2c86adaa', 'eaf7bc72-45db-494b-8a96-df866d9fb751');
