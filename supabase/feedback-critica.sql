-- WhatsApp do dono para críticas: quando um cliente reclama do atendimento, a atendente IA manda o relato
-- para este número e avisa o profissional para procurar a gerência.
alter table public.integrations add column if not exists fb_dono text not null default '';
