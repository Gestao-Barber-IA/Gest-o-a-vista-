-- WhatsApp do salão conectado pelo app (QR code na tela): o servidor do Gestão mantém uma sessão por empresa.
-- wa_app_estado: desligado | pedido (o gestor pediu o QR) | qr (QR na tela) | conectado | desconectado | sair (pedido para desconectar)
alter table public.integrations add column if not exists wa_app_estado text not null default 'desligado';
alter table public.integrations add column if not exists wa_app_qr text;
alter table public.integrations add column if not exists wa_app_qr_em timestamptz;
alter table public.integrations add column if not exists wa_app_numero text;
alter table public.integrations add column if not exists wa_app_msg text;
alter table public.integrations add column if not exists wa_app_em timestamptz;
