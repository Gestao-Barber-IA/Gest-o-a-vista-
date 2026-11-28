-- Relatório semanal da equipe: a atendente IA manda para cada profissional, no WhatsApp dele, os números da semana
-- (faturamento, comissão da AppBarber, clientes, ticket, produtos, meta do mês) com destaque e 3 sugestões.
alter table public.integrations add column if not exists rs_on boolean not null default false;
alter table public.integrations add column if not exists rs_dia integer not null default 0;        -- 0 = domingo
alter table public.integrations add column if not exists rs_hora text not null default '19:00';
alter table public.integrations add column if not exists rs_sem jsonb not null default '[]'::jsonb; -- ids dos profissionais que não recebem
alter table public.integrations add column if not exists rs_status text;
alter table public.integrations add column if not exists rs_status_at timestamptz;
alter table public.integrations add column if not exists rs_teste_req timestamptz;                 -- "Enviar teste para mim"
alter table public.integrations add column if not exists rs_teste_done timestamptz;
-- Comissão informada pelo dono para uma semana (ex.: copiada do Dashboard Profissional da AppBarber), usada quando
-- as comandas daquela semana foram lidas antes de a sincronização trazer a comissão. { de, ate, valores: { barber_id: R$ } }
alter table public.integrations add column if not exists rs_com jsonb not null default '{}'::jsonb;
