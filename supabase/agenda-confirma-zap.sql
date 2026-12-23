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

-- Número em aquecimento (Dois Córregos): códigos, lembretes e confirmações saem pelo número da Sofia da unidade irmã.
alter table integrations add column if not exists lemb_pela_irma boolean not null default false;
update integrations set lemb_pela_irma = true where company_id = 'eaf7bc72-45db-494b-8a96-df866d9fb751';
update integrations set wa_limites = wa_limites || '{"codigos_irma":true}'::jsonb where company_id = 'eaf7bc72-45db-494b-8a96-df866d9fb751';
-- Reserva: com o número da Sofia no limite, os lembretes da unidade voltam por 30 min para o número dela (lemb_reserva_ate);
-- lemb_feitos ({dia, cods}) evita que os dois números mandem o mesmo lembrete.
alter table integrations add column if not exists lemb_reserva_ate timestamptz;
alter table integrations add column if not exists lemb_feitos jsonb;
