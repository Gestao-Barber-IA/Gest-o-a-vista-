-- pac_agenda_livre: marcadas com id (para desmarcar).
CREATE OR REPLACE FUNCTION public.pac_agenda_livre(p_venda uuid, p_barber text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid := public.my_company(); v ag_pacote_vendas; srv ag_servicos; n int; pend int; ate date; de date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if cid is null or not public.pac_equipe() then raise exception 'perm_negada: agendar sessão do plano' using errcode = '42501'; end if;
  select * into v from ag_pacote_vendas where id = p_venda and company_id = cid;
  if not found then raise exception 'pacote_invalido'; end if;
  if not exists (select 1 from barbers where id = p_barber and company_id = cid) then raise exception 'profissional_invalido'; end if;
  select count(*) into pend from ag_agendamentos a where a.pacote_venda_id = v.id and a.status in ('agendado', 'confirmado', 'chegou')
    and not exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id);
  select min(g) into n from generate_series(1, v.sessoes) g where not exists (select 1 from ag_agendamentos a where a.pacote_venda_id = v.id and a.pacote_sessao = g
    and (a.status in ('agendado', 'confirmado', 'chegou', 'finalizado') or exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id)));
  select * into srv from ag_servicos where company_id = cid and id = coalesce(nullif(v.regras->'roteiro'->>(coalesce(n, 1) - 1), '')::uuid, v.servicos[1]);
  ate := coalesce(v.validade, de + 35);
  return jsonb_build_object(
    'validade', v.validade, 'dias', coalesce(v.regras->'dias', '[]'::jsonb), 'intervalo', coalesce((v.regras->>'intervalo')::int, 7),
    'faltam', greatest(0, v.sessoes - v.usadas - pend), 'sessoes', v.sessoes, 'usadas', v.usadas, 'dur', greatest(coalesce(srv.duracao, 40), 5), 'servico', srv.nome,
    'marcadas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'inicio', a.inicio, 'barber_id', a.barber_id, 'n', a.pacote_sessao) order by a.inicio) from ag_agendamentos a
      where a.pacote_venda_id = v.id and a.status in ('agendado', 'confirmado', 'chegou') and a.inicio > now()), '[]'::jsonb),
    'ocupado', coalesce((select jsonb_agg(jsonb_build_array(x.i, x.f)) from (
        select a.inicio i, a.fim f from ag_agendamentos a where a.company_id = cid and a.barber_id = p_barber and a.status not in ('cancelado', 'faltou')
          and not coalesce(a.encaixe, false) and a.fim > now() and a.inicio < (ate + 1)::timestamp at time zone 'America/Sao_Paulo'
        union all
        select b.inicio, b.fim from ag_bloqueios b where b.company_id = cid and (b.barber_id is null or b.barber_id = p_barber)
          and b.fim > now() and b.inicio < (ate + 1)::timestamp at time zone 'America/Sao_Paulo') x), '[]'::jsonb));
end $function$

;

-- Desmarcar uma sessão do plano marcada por engano (sem desfazer a venda): apaga o horário futuro ainda não usado.
-- Apagar (e não cancelar) não avisa a lista de espera nem conta como cancelamento do cliente.
create or replace function public.pac_desmarcar(p_ag uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); a ag_agendamentos; v ag_pacote_vendas;
begin
  if cid is null or not public.pac_equipe() then raise exception 'perm_negada: desmarcar sessão do plano' using errcode = '42501'; end if;
  select * into a from ag_agendamentos where id = p_ag and company_id = cid;
  if not found or a.pacote_venda_id is null then raise exception 'sessao_invalida'; end if;
  if a.status not in ('agendado', 'confirmado') or exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id) then raise exception 'sessao_em_uso'; end if;
  if a.inicio < now() then raise exception 'sessao_passada'; end if;
  select * into v from ag_pacote_vendas where id = a.pacote_venda_id;
  delete from ag_agendamentos where id = a.id;
  perform public.ag_log_add(cid, a.barber_id, null, 'desmarcou sessão do plano', coalesce(v.nome, '') || ' · ' || coalesce(a.cliente_nome, '') || ' · ' || to_char(a.inicio at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.pac_desmarcar(uuid) from public, anon;
grant execute on function public.pac_desmarcar(uuid) to authenticated;
