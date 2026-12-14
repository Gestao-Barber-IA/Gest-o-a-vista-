-- Agenda: esticar ou encolher um bloqueio direto na grade (mesmas regras de quem pode bloquear).
create or replace function public.ag_bloq_ajustar(p_id uuid, p_ini timestamptz, p_fim timestamptz)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); dono boolean; b ag_bloqueios; quem text;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if p_ini is null or p_fim is null or p_fim <= p_ini then raise exception 'horario_invalido'; end if;
  select * into b from ag_bloqueios where id = p_id and company_id = cid for update;
  if not found then raise exception 'bloqueio_nao_encontrado'; end if;
  dono := coalesce((m->>'dono')::boolean, false);
  if not dono then
    if b.barber_id is not null and b.barber_id = bid then perform public.perm_exigir(m, 'bl_proprio', 'bloquear horários da própria agenda');
    else perform public.perm_exigir(m, 'bl_outros', 'bloquear a agenda de outros profissionais'); end if;
    if p_ini < now() + make_interval(hours => coalesce((m->>'bl_antec')::int, 0)) and p_ini < b.inicio then
      raise exception 'perm_antecedencia: %', coalesce((m->>'bl_antec')::int, 0) using errcode = '42501';
    end if;
    if exists (select 1 from ag_agendamentos a where a.company_id = cid and (b.barber_id is null or a.barber_id = b.barber_id) and a.status not in ('cancelado', 'faltou', 'finalizado')
               and a.inicio < p_fim and a.fim > p_ini and not (a.inicio < b.fim and a.fim > b.inicio)) then
      raise exception 'bloq_cliente' using errcode = '42501';
    end if;
    if p_fim - p_ini > interval '4 hours' and coalesce(m->>'bl_dia', 'nao') <> 'sim' then
      raise exception 'perm_negada: bloqueio de mais de 4 horas' using errcode = '42501';
    end if;
  end if;
  update ag_bloqueios set inicio = p_ini, fim = p_fim where id = b.id;
  quem := coalesce((select name from barbers where id = b.barber_id), 'Todos');
  perform public.ag_log_add(cid, b.barber_id, null, 'ajustou bloqueio', quem || ' · ' || to_char(p_ini at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || ' → ' || to_char(p_fim at time zone 'America/Sao_Paulo', 'HH24:MI') || case when b.motivo <> '' then ' · ' || b.motivo else '' end);
end $function$;
revoke all on function public.ag_bloq_ajustar(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.ag_bloq_ajustar(uuid, timestamptz, timestamptz) to authenticated;
