-- Venda de produto sem horário: opção "Recepção (sem comissão)".
CREATE OR REPLACE FUNCTION public.ag_venda_produto(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m jsonb := public.perm_minhas(); r jsonb; rec text; vid uuid; ini timestamptz := date_trunc('minute', now()); base jsonb;
begin
  if public.my_company() is null then raise exception 'sem_empresa'; end if;
  if not coalesce((m->>'dono')::boolean, false) and coalesce(m->>'tipo', '') not in ('recepcao', 'gestor') then
    raise exception 'perm_negada: venda sem horário é da recepção' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p->'produtos', '[]'::jsonb)) = 0 then raise exception 'venda_sem_produto'; end if;
  -- Vendido pela recepção: vai para o cadastro interno "Recepção" (inativo, fora do ranking e da comissão).
  if p->>'barber_id' = 'recepcao' then
    select id into rec from barbers where company_id = public.my_company() and role = 'Recepção' order by created_at limit 1;
    if rec is null then
      rec := 'b_rec' || substr(md5(public.my_company()::text || clock_timestamp()::text), 1, 8);
      insert into barbers (id, company_id, name, active, role, ranking) values (rec, public.my_company(), 'Recepção', false, 'Recepção', false);
    end if;
    p := jsonb_set(p, '{barber_id}', to_jsonb(rec));
  end if;
  base := jsonb_build_object('barber_id', p->>'barber_id', 'inicio', ini, 'fim', ini + interval '1 minute', 'encaixe', true,
    'produtos', p->'produtos', 'servicos', '[]'::jsonb, 'subtotal', p->'subtotal', 'valor', p->'valor', 'status', 'chegou', 'desconto_manual', coalesce(p->'desconto_manual', '0'::jsonb))
    || case when nullif(p->>'cliente_id', '') is not null then jsonb_build_object('cliente_id', p->>'cliente_id')
            else jsonb_build_object('cliente_id', '', 'cliente_nome', coalesce(nullif(trim(p->>'cliente_nome'), ''), 'Venda no balcão'), 'cliente_fone', coalesce(p->>'cliente_fone', '')) end;
  r := public.ag_salvar(base); vid := (r->>'id')::uuid;
  update ag_agendamentos set venda = true, obs = left('Venda de produto (sem horário)' || coalesce(' · ' || nullif(trim(p->>'obs'), ''), ''), 300) where ag_agendamentos.id = vid;
  perform public.ag_salvar(jsonb_build_object('id', vid, 'status', 'finalizado', 'pagamento', p->'pagamento'));
  return jsonb_build_object('id', vid);
end $function$

;
