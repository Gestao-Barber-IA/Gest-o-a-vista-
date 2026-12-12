-- Conectar o WhatsApp da Sofia (número dos clientes) pelo app, lendo um QR code na tela.
-- O app grava cl_qr_estado = 'pedido'; o servidor gera o QR (cl_qr) e avisa quando conectou.
alter table integrations add column if not exists cl_qr_estado text;
alter table integrations add column if not exists cl_qr text;
alter table integrations add column if not exists cl_qr_em timestamptz;
alter table integrations add column if not exists cl_qr_msg text;
