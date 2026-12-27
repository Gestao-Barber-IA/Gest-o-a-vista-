-- Última sessão do plano: ag_vis devolve cliente_plano.ultima (💎 vermelho na agenda para oferecer a renovação).
CREATE OR REPLACE FUNCTION public.ag_vis(a ag_agendamentos, m jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select (case when coalesce((m->>'fone')::boolean, false) then to_jsonb(a) else to_jsonb(a) - 'cliente_fone' || jsonb_build_object('cliente_fone', '') end)
    || jsonb_build_object('cliente_fone4', right(coalesce(a.cliente_fone, ''), 4))
    -- Cliente com plano mensal ativo (💎 na agenda): plano, sessões usadas e total.
    -- ultima: este horário é (ou foi) a última sessão do plano -> 💎 vermelho, hora de oferecer a renovação.
    || coalesce((select jsonb_build_object('cliente_plano', jsonb_build_object('nome', pv.nome, 'usadas', pv.usadas, 'total', pv.sessoes, 'validade', pv.validade,
         'ultima', case
           when exists (select 1 from ag_pacote_usos u where u.venda_id = pv.id and u.agendamento_id = a.id) then
             (select count(*) from ag_pacote_usos u2 where u2.venda_id = pv.id and u2.em <= (select max(u.em) from ag_pacote_usos u where u.venda_id = pv.id and u.agendamento_id = a.id)) >= pv.sessoes
           when a.status in ('agendado', 'confirmado', 'chegou') then
             pv.usadas + 1 + (select count(*) from ag_agendamentos o where o.pacote_venda_id = pv.id and o.id <> a.id and o.status in ('agendado', 'confirmado', 'chegou') and o.inicio < a.inicio) >= pv.sessoes
           else false end))
         from ag_pacote_vendas pv where pv.cliente_id = a.cliente_id and pv.company_id = a.company_id and (pv.status = 'ativo' or exists (select 1 from ag_pacote_usos u where u.venda_id = pv.id and u.agendamento_id = a.id))
           and (pv.validade >= (a.inicio at time zone 'America/Sao_Paulo')::date or exists (select 1 from ag_pacote_usos u where u.venda_id = pv.id and u.agendamento_id = a.id)) and (pv.vendido_em::date <= (a.inicio at time zone 'America/Sao_Paulo')::date + 1 or pv.agendamento_id = a.id
             or exists (select 1 from ag_pacote_usos u where u.venda_id = pv.id and u.agendamento_id = a.id))
         order by pv.vendido_em desc limit 1), '{}'::jsonb)
    -- Sessões de plano mensal usadas neste horário: plano, números das sessões (1 e 2 de 4) e quantas restam.
    || coalesce((select jsonb_build_object('plano_sessoes', jsonb_agg(x)) from (
         select jsonb_build_object('nome', pv.nome, 'total', pv.sessoes, 'usadas', pv.usadas, 'validade', pv.validade,
           'nums', jsonb_agg((select count(*) from ag_pacote_usos u2 where u2.venda_id = pv.id and u2.em <= u.em) order by u.em)) x
         from ag_pacote_usos u join ag_pacote_vendas pv on pv.id = u.venda_id where u.agendamento_id = a.id group by pv.id) s having count(*) > 0), '{}'::jsonb)
    -- Plano mensal vendido nesta comanda: nome, valor, forma e data (a comanda fica a R$ 0, o plano foi pago à parte).
    || coalesce((select jsonb_build_object('planos_vendidos', jsonb_agg(jsonb_build_object('nome', pv.nome, 'preco', pv.preco, 'forma', pv.forma, 'em', pv.vendido_em) order by pv.vendido_em))
         from ag_pacote_vendas pv where pv.agendamento_id = a.id and pv.company_id = a.company_id having count(*) > 0), '{}'::jsonb)
    || case when public.perm_b(m, 'cl_obs') then '{}'::jsonb else jsonb_build_object('obs', '') end
    || coalesce((select jsonb_build_object('cliente_aniv', coalesce(to_char(c.nascimento, 'MM-DD') = to_char(a.inicio at time zone 'America/Sao_Paulo', 'MM-DD'), false), 'cliente_nc', c.nao_conversar,
         'cliente_tags', to_jsonb(coalesce(c.tags, '{}')),
         'cliente_1a', coalesce((c.historico->>'visitas')::int, 0) = 0 and coalesce((c.historico->>'agendamentos')::int, 0) = 0
           and coalesce(c.historico->'visitas_unidades', '{}'::jsonb) = '{}'::jsonb
           -- Veio do cadastro de clientes da AppBarber (base antiga da barbearia): não é cliente novo.
           and coalesce(c.historico->>'origem', '') not in ('appbarber', 'appbarber_unidade')
           -- Já era cliente da unidade irmã (cadastro antigo ou atendimento anterior lá): não é primeira vez na casa.
           and not public.ag_cliente_irma_antigo(a.company_id, c.fone, a.inicio)
           and not exists (select 1 from ag_agendamentos o where o.cliente_id = a.cliente_id and o.company_id = a.company_id and o.id <> a.id
             and o.inicio < a.inicio and o.status not in ('cancelado', 'faltou')))
       from ag_clientes c where c.id = a.cliente_id and c.company_id = a.company_id), '{}'::jsonb);
$function$;
