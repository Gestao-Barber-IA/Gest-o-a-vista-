-- Histórico do cliente: inclui os produtos comprados em cada atendimento.
CREATE OR REPLACE FUNCTION public.ag_historico(p_cliente uuid, p_ag uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); f text;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if p_ag is not null then select nullif(cliente_fone, '') into f from ag_agendamentos where id = p_ag and company_id = cid; end if;
  if p_cliente is null and f is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'barber_id', a.barber_id, 'inicio', a.inicio, 'fim', a.fim, 'servicos', a.servicos, 'produtos', a.produtos, 'valor', a.valor, 'status', a.status) order by a.inicio desc)
    from (select * from ag_agendamentos a where a.company_id = cid and (a.cliente_id = p_cliente or (f is not null and a.cliente_fone = f))
      and (public.perm_b(m, 'cl_historico') or a.barber_id = bid) order by a.inicio desc limit 40) a), '[]'::jsonb);
end $function$;
