-- Planos do Tyler vendidos na AppBarber (comissão já paga): lançados com sem_comissao, sessões feitas e comandas de 23-24/12 finalizadas como sessão. Já aplicado em 27/12.
begin;
create temp table t_p (cli uuid, plano text, vend date, feitas_ab int, cmd uuid, prox uuid) on commit drop;
insert into t_p values
 ('82d5eeb4-86d4-48f3-9921-cbb526cb4f45','Essencial','2026-12-05',3,'174e3052-aeab-47ed-a556-7623f2c8403c',null),
 ('70bf3a01-b3a7-4d1f-a969-b4228ae567be','Executivo','2026-12-07',3,null,(select id from ag_agendamentos where ab_id='258973758')),
 ('c927df03-3da8-4f02-9d32-52e1150ee4b6','Essencial','2026-12-08',2,'3d2a7639-43ec-4e14-8e80-0f6ad87bff83',(select id from ag_agendamentos where ab_id='259005844')),
 ('56dbf79a-d60e-47e5-ad68-913d4038938c','Essencial','2026-12-18',1,'134f0166-dd13-4e18-b81b-b415705122ea',(select id from ag_agendamentos where company_id='15c4cec0-3a23-4c05-ba00-4bfc2c86adaa' and cliente_id='56dbf79a-d60e-47e5-ad68-913d4038938c' and status='agendado' and inicio::date='2026-12-30'));
create temp table t_v on commit drop as select t.*, gen_random_uuid() vid from t_p t;
insert into ag_pacote_vendas (id, company_id, pacote_id, nome, servicos, cliente_id, cliente_nome, sessoes, usadas, preco, forma, barber_id, vendido_em, validade, obs, por, regras)
 select v.vid, '15c4cec0-3a23-4c05-ba00-4bfc2c86adaa', pk.id, pk.nome, pk.servicos, c.id, trim(c.nome||' '||coalesce(c.sobrenome,'')), pk.sessoes, v.feitas_ab, pk.preco, null, 'b_cqp2cbeuzm',
   (v.vend::text||' 12:00 America/Sao_Paulo')::timestamptz, public.pac_validade(v.vend, pk.validade_dias, pk.regras->'dias'),
   'Vendido na AppBarber em '||to_char(v.vend,'DD/MM')||' · pago lá · comissão já paga ao Tyler', 'Lançado pelo dono (plano da AppBarber)',
   pk.regras || jsonb_build_object('sem_comissao', true, 'msg_sessao_on', false)
 from t_v v join ag_pacotes pk on pk.company_id='15c4cec0-3a23-4c05-ba00-4bfc2c86adaa' and pk.nome=v.plano join ag_clientes c on c.id=v.cli;
-- sessões feitas na AppBarber (antes da agenda nova), uma por semana a partir da venda
insert into ag_pacote_usos (company_id, venda_id, barber_id, agendamento_id, por, em)
 select '15c4cec0-3a23-4c05-ba00-4bfc2c86adaa', v.vid, 'b_cqp2cbeuzm', null, 'AppBarber (sessão feita antes da agenda nova)', (v.vend + 7*(g-1))::timestamp + interval '12 hours'
 from t_v v, generate_series(1, v.feitas_ab) g;
-- comandas abertas de 23/12 e 24/12: viram sessão do plano, R$ 0, sem comissão
update ag_agendamentos a set pacote_venda_id = v.vid, sinal_valor = null, valor = 0, subtotal = 0,
   servicos = (select jsonb_agg(s || jsonb_build_object('preco0', s->'preco', 'preco_tab', s->'preco', 'preco', 0, 'pacote', v.vid, 'pac_valor', 0, 'pac_sem_com', true)) from jsonb_array_elements(a.servicos) s),
   pagamento = '{"forma":"dinheiro","partes":[],"gorjeta":0}'::jsonb
 from t_v v where a.id = v.cmd;
update ag_agendamentos a set status='finalizado' from t_v v where a.id=v.cmd;
-- próximos horários de plano (30/12): ligados ao plano
update ag_agendamentos a set pacote_venda_id = v.vid from t_v v where a.id = v.prox;
update ag_pacote_vendas set regras = regras || '{"msg_sessao_on": true}'::jsonb where id in (select vid from t_v);
select v.plano, x.cliente_nome, x.usadas, x.sessoes, x.validade, x.status, (select count(*) from ag_pacote_usos u where u.venda_id=x.id) usos from t_v v join ag_pacote_vendas x on x.id=v.vid;
