-- Desfazer a venda de um plano lançado errado, com justificativa obrigatória.
-- Dono/gerência: a qualquer momento. Recepção (quem opera o caixa): só no mesmo dia da venda e com o caixa da venda ainda aberto.
-- Desfaz tudo: tira o lançamento do caixa (se o caixa estiver aberto), devolve as sessões usadas e o preço normal dos serviços
-- nas comandas ainda abertas, desmarca as sessões futuras do plano e cancela a venda. Comanda já finalizada não é alterada.
create or replace function public.pac_desfazer_venda(p_venda uuid, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); v ag_pacote_vendas; mot text := left(trim(coalesce(p_motivo, '')), 300); hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  cx_st text; cx_res text := null; nd int := 0; nc int := 0; nf int := 0; dono boolean := public.is_gestor();
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if length(mot) < 5 then raise exception 'pacote_motivo'; end if;
  select * into v from ag_pacote_vendas where id = p_venda and company_id = cid for update;
  if not found then raise exception 'pacote_invalido'; end if;
  if v.status = 'cancelado' then raise exception 'pacote_ja_desfeito'; end if;
  if v.cx_mov_id is not null then select c.status into cx_st from cx_movimentos m join cx_caixas c on c.id = m.caixa_id where m.id = v.cx_mov_id; end if;
  if not dono then
    if not (public.pac_equipe() and public.cx_pode()) then raise exception 'perm_negada: desfazer venda de plano' using errcode = '42501'; end if;
    if (v.vendido_em at time zone 'America/Sao_Paulo')::date <> hoje then raise exception 'pacote_desfazer_dia'; end if;
    if v.cx_mov_id is not null and coalesce(cx_st, 'fechado') <> 'aberto' then raise exception 'pacote_desfazer_caixa'; end if;
  end if;
  -- 1) cancela a venda primeiro (assim desmarcar as sessões não conta falta no plano)
  update ag_pacote_vendas set status = 'cancelado', msg_venda_ag = null,
    obs = left(trim(coalesce(obs, '') || ' · Venda desfeita em ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' por ' || coalesce(public.cx_quem(), '?') || ': ' || mot), 1000)
    where id = v.id;
  -- 2) caixa
  if v.cx_mov_id is not null then
    if cx_st = 'aberto' then delete from cx_movimentos where id = v.cx_mov_id; cx_res := 'estornado';
    else cx_res := 'fechado'; end if;
  end if;
  -- 3) comandas ainda abertas que usaram o plano: o serviço volta ao preço normal
  with x as (select a.id, (select jsonb_agg(case when s->>'pacote' = v.id::text
        then (s - 'pacote' - 'pac_valor' - 'pac_sem_com' - 'preco0' - 'preco_tab') || jsonb_build_object('preco', coalesce((s->>'preco0')::numeric, (s->>'preco_tab')::numeric, (select sv.preco from ag_servicos sv where sv.id::text = s->>'id'), 0))
        else s end order by o) from jsonb_array_elements(a.servicos) with ordinality t(s, o)) sv
      from ag_agendamentos a where a.company_id = cid and a.status in ('agendado', 'confirmado', 'chegou')
        and (a.id = v.agendamento_id or exists (select 1 from jsonb_array_elements(a.servicos) s where s->>'pacote' = v.id::text)))
  update ag_agendamentos a set servicos = x.sv from x where a.id = x.id and x.sv is distinct from a.servicos;
  get diagnostics nc = row_count;
  update ag_agendamentos a set subtotal = t.sub, valor = greatest(0, round(t.sub - coalesce(a.desconto, 0) - coalesce(a.credito_usado, 0) - coalesce(a.desconto_manual, 0), 2))
    from (select a2.id, round(coalesce((select sum(coalesce((s->>'preco')::numeric, 0)) from jsonb_array_elements(a2.servicos) s), 0)
        + coalesce((select sum(coalesce((s->>'preco')::numeric, 0) * coalesce((s->>'qtd')::numeric, 1)) from jsonb_array_elements(a2.produtos) s), 0), 2) sub
      from ag_agendamentos a2 where a2.company_id = cid and a2.status in ('agendado', 'confirmado', 'chegou') and (a2.id = v.agendamento_id or a2.id in (select u.agendamento_id from ag_pacote_usos u where u.venda_id = v.id))) t
    where a.id = t.id and nc > 0;
  select count(*) into nf from ag_pacote_usos u join ag_agendamentos a on a.id = u.agendamento_id where u.venda_id = v.id and a.status = 'finalizado';
  -- 4) sessões usadas voltam
  delete from ag_pacote_usos where venda_id = v.id;
  update ag_pacote_vendas set usadas = 0 where id = v.id;
  -- 5) sessões futuras do plano saem da agenda (a comanda da venda fica)
  update ag_agendamentos set status = 'cancelado', obs = left(coalesce(obs, '') || ' · Plano desfeito: ' || mot, 500)
    where company_id = cid and pacote_venda_id = v.id and status in ('agendado', 'confirmado') and id is distinct from v.agendamento_id;
  get diagnostics nd = row_count;
  perform public.ag_log_add(cid, v.barber_id, v.agendamento_id, 'desfez venda do plano', v.nome || ' · ' || v.cliente_nome || ' · motivo: ' || mot);
  return jsonb_build_object('caixa', cx_res, 'valor', v.preco, 'forma', v.forma, 'desmarcadas', nd, 'comandas', nc, 'finalizadas', nf);
end $$;
grant execute on function public.pac_desfazer_venda(uuid, text) to authenticated;
