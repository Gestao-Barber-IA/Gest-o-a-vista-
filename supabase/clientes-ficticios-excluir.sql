-- Exclui cadastros com número claramente fictício (só zeros/noves, sequência, DDD inexistente) na NA e na DC,
-- sem agendamentos. Cópia em ag_clientes_excluidos_bkp.
begin;
create table if not exists public.ag_clientes_excluidos_bkp (like public.ag_clientes);
alter table public.ag_clientes_excluidos_bkp add column if not exists excluido_em timestamptz default now(), add column if not exists motivo text;
alter table public.ag_clientes_excluidos_bkp enable row level security;
create temp table fict on commit drop as select c.id, c.company_id, c.nome, c.sobrenome, c.fone from ag_clientes c
where c.company_id in ('15c4cec0-3a23-4c05-ba00-4bfc2c86adaa','eaf7bc72-45db-494b-8a96-df866d9fb751') and (
  substr(c.fone,3) ~ '^9?(\d)\1{7}$'
  or substr(c.fone,3) ~ '^9{1,2}0{7}$'
  or substr(c.fone,3) ~ '^9?(12345678|23456789)$'
  or left(c.fone,2) in ('00','90')
  or substr(c.fone,3) ~ '^0{6,7}\d{1,2}$' or c.fone ~ '^(19){5}$' or c.fone ~ '^0100\d{0,2}1010$')
and not exists (select 1 from ag_agendamentos a where a.cliente_id=c.id);
insert into public.ag_clientes_excluidos_bkp select c.*, now(), 'número fictício' from public.ag_clientes c where c.id in (select id from fict);
delete from public.ag_clientes where id in (select id from fict);
commit;
