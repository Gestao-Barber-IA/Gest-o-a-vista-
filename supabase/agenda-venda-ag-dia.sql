-- ag_dia sem as vendas de produto sem horário (venda = true)
CREATE OR REPLACE FUNCTION public.ag_dia(p_ini timestamp with time zone, p_fim timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); todos boolean;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  todos := public.perm_b(m, 'ver_todos');
  return jsonb_build_object(
    'ags', coalesce((select jsonb_agg(public.ag_vis(a, m) order by a.inicio) from ag_agendamentos a
      where a.company_id = cid and a.inicio < p_fim and a.fim > p_ini and not a.venda and (todos or a.barber_id = bid)), '[]'::jsonb),
    'bloqs', coalesce((select jsonb_agg(to_jsonb(b) order by b.inicio) from ag_bloqueios b
      where b.company_id = cid and b.inicio < p_fim and b.fim > p_ini and (todos or b.barber_id is null or b.barber_id = bid)), '[]'::jsonb),
    'pedidos', coalesce((select jsonb_agg(to_jsonb(x) order by x.inicio) from ag_bloq_pedidos x
      where x.company_id = cid and x.status = 'pendente' and x.inicio < p_fim and x.fim > p_ini and (todos or x.barber_id = bid)), '[]'::jsonb));
end $function$

