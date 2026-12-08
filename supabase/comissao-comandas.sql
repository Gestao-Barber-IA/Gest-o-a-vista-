-- Comissão calculada a partir das comandas: a tela recebe as comandas finalizadas do período (itens, descontos,
-- pagamento e gorjeta) e aplica as regras de Comissões e prêmios (companies.settings->'com').
-- Dono e nível Gestor veem todos; o profissional, só as próprias comandas (o extrato dele).
-- "oficial": a agenda própria é a oficial (sem AppBarber conectada); senão é só uma prévia (modo teste).
create or replace function public.cm_comandas(p_ini date, p_fim date, p_barber text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company(); m jsonb := public.perm_minhas(); bid text := public.my_barber(); todos boolean;
  a timestamptz := (p_ini::timestamp at time zone 'America/Sao_Paulo'); b timestamptz := ((p_fim + 1)::timestamp at time zone 'America/Sao_Paulo');
begin
  if cid is null then return '{}'::jsonb; end if;
  todos := public.is_gestor() or coalesce(m->>'tipo', '') = 'gestor';
  if not todos then if bid is null then return '{}'::jsonb; end if; p_barber := bid; end if;
  if p_fim - p_ini > 92 then raise exception 'periodo_longo'; end if;
  return jsonb_build_object(
    'oficial', not exists (select 1 from integrations i where i.company_id = cid and coalesce(i.est_code, '') <> ''),
    'comandas', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'barber_id', x.barber_id, 'inicio', x.inicio, 'pago_em', coalesce(x.pago_em, x.fim),
        'cliente_nome', x.cliente_nome, 'servicos', x.servicos, 'produtos', x.produtos, 'subtotal', x.subtotal, 'valor', x.valor,
        'desconto', coalesce(x.desconto, 0) + coalesce(x.credito_usado, 0) + coalesce(x.desconto_manual, 0), 'pagamento', x.pagamento) order by x.inicio)
      from ag_agendamentos x where x.company_id = cid and x.status = 'finalizado' and x.inicio >= a and x.inicio < b
        and (p_barber is null or x.barber_id = p_barber)), '[]'::jsonb));
end $$;
revoke all on function public.cm_comandas(date, date, text) from public, anon;
grant execute on function public.cm_comandas(date, date, text) to authenticated;
