-- Confirmação na véspera e lembrete antes do horário pelo WhatsApp do salão (conectado por QR code no app).
-- Marcam quando cada aviso saiu, para não repetir.
alter table public.ag_agendamentos add column if not exists aviso_conf_em timestamptz, add column if not exists aviso_lemb_em timestamptz;
