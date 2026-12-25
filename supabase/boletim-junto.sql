-- Boletim do dono com as unidades do mesmo dono numa mensagem só (cada unidade separada + resumo geral).
alter table public.integrations add column if not exists bo_juntar boolean not null default false;
-- Nuno Santos: o boletim sai pela Nova América às 23h com as duas unidades; a Dois Córregos não manda boletim próprio.
update public.integrations set bo_juntar = true, bo_on = true, bo_hour = '23:00' where company_id = '15c4cec0-3a23-4c05-ba00-4bfc2c86adaa';
update public.integrations set bo_on = false, bo_hour = '23:00' where company_id = 'eaf7bc72-45db-494b-8a96-df866d9fb751';
