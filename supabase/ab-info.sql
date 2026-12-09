-- Diagnóstico: última resposta da AppBarber vista pelo servidor (cabeçalhos sem a chave e campos fora de "data"),
-- para descobrir se ela informa o saldo de créditos. Só gestores leem (política integrations_gestor).
alter table public.integrations add column if not exists ab_info jsonb;
