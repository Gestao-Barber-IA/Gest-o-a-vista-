-- Comandas esquecidas: últimos 31 dias, mais as comandas abertas trazidas da AppBarber (ab_id 'aberta:…'), de qualquer data.
CREATE OR REPLACE FUNCTION public.cx_alertas()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); agora timestamp := now() at time zone 'America/Sao_Paulo'; oc jsonb; v cx_caixas; aberto_hoje boolean;
begin
  if cid is null or not public.cx_pode() then return '{}'::jsonb; end if;
  select coalesce(settings->'ocup', '{}'::jsonb) into oc from companies where id = cid;
  select * into v from cx_caixas where company_id = cid and status = 'aberto';
  aberto_hoje := not (coalesce(oc->'closed', '[0]'::jsonb) @> to_jsonb(extract(dow from agora)::int))
    and to_char(agora, 'HH24:MI') >= coalesce(oc->>'open', '09:00') and to_char(agora, 'HH24:MI') < coalesce(oc->>'close', '20:00');
  return jsonb_build_object(
    'estoque', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'estoque', p.estoque, 'min', p.estoque_min) order by p.estoque - p.estoque_min, p.nome)
      from ag_produtos p where p.company_id = cid and p.ativo and p.controla and p.estoque_min > 0 and p.estoque <= p.estoque_min), '[]'::jsonb),
    'comandas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'inicio', a.inicio, 'barber_id', a.barber_id, 'cliente_nome', a.cliente_nome, 'status', a.status, 'ab', a.ab_id like 'aberta:%') order by a.inicio)
      from ag_agendamentos a where a.company_id = cid and a.status in ('agendado', 'confirmado', 'chegou') and a.cmd_enviada is null and a.fim < now() - interval '30 minutes' and (a.inicio > now() - interval '31 days' or a.ab_id like 'aberta:%')), '[]'::jsonb),
    -- Fila da recepção: comandas que o profissional lançou e enviou para receber o pagamento.
    'aguardando', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'inicio', a.inicio, 'barber_id', a.barber_id, 'cliente_nome', a.cliente_nome, 'valor', a.valor, 'enviada', a.cmd_enviada) order by a.cmd_enviada)
      from ag_agendamentos a where a.company_id = cid and a.status in ('agendado', 'confirmado', 'chegou') and a.cmd_enviada is not null and a.inicio > now() - interval '3 days'), '[]'::jsonb),
    'caixa_aberto', v.id is not null,
    'caixa_antigo', v.id is not null and (v.aberto_em at time zone 'America/Sao_Paulo')::date < agora::date,
    'caixa_sem_abrir', v.id is null and aberto_hoje);
end $function$;
