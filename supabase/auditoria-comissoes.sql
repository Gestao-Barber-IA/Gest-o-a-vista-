alter table integrations add column if not exists copia_auditoria jsonb; -- auditoria de comissões lida da AppBarber
alter table integrations add column if not exists copia_ler jsonb; -- lista de comandas para a auditoria ler
