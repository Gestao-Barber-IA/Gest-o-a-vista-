-- Alerta (opt-in) de horário marcado pelo próprio profissional que parece bloqueio disfarçado: sem cliente, nome genérico,
-- telefone incompleto ou da equipe, ou cliente cadastrado por ele na hora e sem outro horário.
alter table ag_config add column if not exists alerta_bloqueio boolean not null default false;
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
    -- Horários que o próprio profissional marcou e que parecem bloqueio disfarçado (opt-in em ag_config.alerta_bloqueio; só gestor vê).
    'suspeitos', case when public.is_gestor() and coalesce((select alerta_bloqueio from ag_config where company_id = cid), false) then coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'inicio', x.inicio, 'barber_id', x.barber_id, 'cliente_nome', x.cliente_nome, 'marcado_em', x.em, 'quem', x.quem, 'motivos', to_jsonb(x.motivos)) order by x.inicio)
      from (
select a.id, a.inicio, a.barber_id, a.cliente_nome, m.em, m.quem,
  array_remove(array[
    case when a.cliente_id is null then 'sem cliente cadastrado' end,
    case when length(trim(a.cliente_nome)) < 3 or a.cliente_nome ~* '^\s*(sem\M|cliente\M|bloq|reserv|teste|ocupad|almo[cç]o|pausa|folga|intervalo|livre|n[aã]o marcar|x+\s*$|[.\-_ ]+$)' then 'nome genérico' end,
    case when k.id is not null and length(regexp_replace(coalesce(k.fone, ''), '\D', '', 'g')) < 10 then 'telefone incompleto' end,
    case when k.id is not null and length(regexp_replace(coalesce(k.fone, ''), '\D', '', 'g')) >= 8 and exists (select 1 from profiles p join barbers b on b.id = p.barber_id
      where b.company_id = a.company_id and length(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) >= 8 and right(regexp_replace(p.phone, '\D', '', 'g'), 8) = right(regexp_replace(k.fone, '\D', '', 'g'), 8)) then 'telefone de alguém da equipe' end,
    case when k.id is not null and k.criado_em between m.em - interval '15 minutes' and m.em + interval '1 minute'
      and not exists (select 1 from ag_agendamentos o where o.cliente_id = k.id and o.id <> a.id and o.status <> 'cancelado') then 'cliente cadastrado por ele na hora, sem outro horário' end
  ], null) motivos
from ag_agendamentos a
join lateral (select l.em, l.quem from ag_log l join profiles p on p.id = l.user_id where l.agendamento_id = a.id and l.acao = 'marcou' and p.barber_id = a.barber_id order by l.em limit 1) m on true
left join ag_clientes k on k.id = a.cliente_id
where a.company_id = cid and a.status <> 'cancelado' and a.inicio > now() - interval '31 days' and a.inicio < now() + interval '30 days'
      ) x where cardinality(x.motivos) > 0), '[]'::jsonb) else '[]'::jsonb end,
    'caixa_aberto', v.id is not null,
    'caixa_antigo', v.id is not null and (v.aberto_em at time zone 'America/Sao_Paulo')::date < agora::date,
    'caixa_sem_abrir', v.id is null and aberto_hoje);
end $function$;
