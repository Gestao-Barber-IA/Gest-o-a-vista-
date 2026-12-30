-- Alterar o dia/horário de uma sessão do plano já marcada (mesma sessão, mesmo número): muda horário e profissional.
create or replace function public.pac_remarcar(p_ag uuid, p_barber text, p_inicio timestamptz) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); a ag_agendamentos; v ag_pacote_vendas; dias int[]; antes text;
begin
  if cid is null or not public.pac_equipe() then raise exception 'perm_negada: alterar sessão do plano' using errcode = '42501'; end if;
  select * into a from ag_agendamentos where id = p_ag and company_id = cid;
  if not found or a.pacote_venda_id is null then raise exception 'sessao_invalida'; end if;
  if a.status not in ('agendado', 'confirmado') or exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id) then raise exception 'sessao_em_uso'; end if;
  select * into v from ag_pacote_vendas where id = a.pacote_venda_id and status = 'ativo';
  if not found then raise exception 'pacote_invalido'; end if;
  if not exists (select 1 from barbers where id = p_barber and company_id = cid) then raise exception 'profissional_invalido'; end if;
  if p_inicio < now() - interval '1 hour' then raise exception 'pacote_passado: 1'; end if;
  if v.validade is not null and (p_inicio at time zone 'America/Sao_Paulo')::date > v.validade then raise exception 'pacote_prazo: 1'; end if;
  select array_agg(x::int) into dias from jsonb_array_elements_text(coalesce(v.regras->'dias', '[]'::jsonb)) x;
  if coalesce(array_length(dias, 1), 0) > 0 and not (extract(dow from p_inicio at time zone 'America/Sao_Paulo')::int = any(dias)) then raise exception 'pacote_dia: 1'; end if;
  antes := to_char(a.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI');
  begin
    update ag_agendamentos set barber_id = p_barber, inicio = p_inicio, fim = p_inicio + (a.fim - a.inicio), aviso_conf_em = null, aviso_lemb_em = null where id = a.id;
  exception when exclusion_violation then raise exception 'pacote_conflito: 1';
  end;
  perform public.ag_log_add(cid, p_barber, a.id, 'alterou sessão do plano', coalesce(v.nome, '') || ' · ' || coalesce(a.cliente_nome, '') || ' · ' || antes || ' → ' || to_char(p_inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.pac_remarcar(uuid, text, timestamptz) from public, anon;
grant execute on function public.pac_remarcar(uuid, text, timestamptz) to authenticated;
