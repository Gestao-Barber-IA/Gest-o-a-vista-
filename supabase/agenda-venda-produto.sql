-- Venda de produto sem horário (recepção): vira uma comanda só de produtos, finalizada, marcada com venda = true.
-- Entra no caixa, baixa o estoque, conta comissão de produto para quem vendeu e fica no histórico do cliente,
-- mas não aparece na grade da agenda nem conta como atendimento (feedback, último atendimento, retorno).
alter table ag_agendamentos add column if not exists venda boolean not null default false;

create or replace function public.ag_venda_produto(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); r jsonb; vid uuid; ini timestamptz := date_trunc('minute', now()); base jsonb;
begin
  if public.my_company() is null then raise exception 'sem_empresa'; end if;
  if not coalesce((m->>'dono')::boolean, false) and coalesce(m->>'tipo', '') not in ('recepcao', 'gestor') then
    raise exception 'perm_negada: venda sem horário é da recepção' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p->'produtos', '[]'::jsonb)) = 0 then raise exception 'venda_sem_produto'; end if;
  base := jsonb_build_object('barber_id', p->>'barber_id', 'inicio', ini, 'fim', ini + interval '1 minute', 'encaixe', true,
    'produtos', p->'produtos', 'servicos', '[]'::jsonb, 'subtotal', p->'subtotal', 'valor', p->'valor', 'status', 'chegou', 'desconto_manual', coalesce(p->'desconto_manual', '0'::jsonb))
    || case when nullif(p->>'cliente_id', '') is not null then jsonb_build_object('cliente_id', p->>'cliente_id')
            else jsonb_build_object('cliente_id', '', 'cliente_nome', coalesce(nullif(trim(p->>'cliente_nome'), ''), 'Venda no balcão'), 'cliente_fone', coalesce(p->>'cliente_fone', '')) end;
  r := public.ag_salvar(base); vid := (r->>'id')::uuid;
  update ag_agendamentos set venda = true, obs = left('Venda de produto (sem horário)' || coalesce(' · ' || nullif(trim(p->>'obs'), ''), ''), 300) where ag_agendamentos.id = vid;
  perform public.ag_salvar(jsonb_build_object('id', vid, 'status', 'finalizado', 'pagamento', p->'pagamento'));
  return jsonb_build_object('id', vid);
end $$;
grant execute on function public.ag_venda_produto(jsonb) to authenticated;
