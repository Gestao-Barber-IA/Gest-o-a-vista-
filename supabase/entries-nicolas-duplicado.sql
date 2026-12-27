-- 27/12: Nicolas Antony, 18 e 19/12. As comandas foram finalizadas no AppBarber da Nova América e na agenda
-- própria da Dois Córregos (mesmos 15 clientes, R$ 875 + R$ 290). Removido o faturamento duplicado da Nova
-- América (source 'api'); cópia em entries_excluidos_bkp.
begin;
create table if not exists entries_excluidos_bkp as select e.*, now() as excluido_em, ''::text as motivo from entries e where false;
insert into entries_excluidos_bkp select e.*, now(), 'Nicolas 18-19/12: comandas finalizadas no AppBarber da NA e na DC (duplicadas)'
  from entries e join barbers b on b.id = e.barber_id
  where e.company_id = '15c4cec0-3a23-4c05-ba00-4bfc2c86adaa' and e.source = 'api' and b.name = 'Nicolas Antony' and e.date in ('2026-12-18', '2026-12-19');
delete from entries e using barbers b
  where b.id = e.barber_id and e.company_id = '15c4cec0-3a23-4c05-ba00-4bfc2c86adaa' and e.source = 'api' and b.name = 'Nicolas Antony' and e.date in ('2026-12-18', '2026-12-19');
commit;
