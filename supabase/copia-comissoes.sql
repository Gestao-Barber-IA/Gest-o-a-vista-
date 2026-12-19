-- Comissões lidas da AppBarber (% por profissional, serviço e produto) para aplicar na unidade irmã, com conferência.
alter table integrations add column if not exists copia_comissoes jsonb;
