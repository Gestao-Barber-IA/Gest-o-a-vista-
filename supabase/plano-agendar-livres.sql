-- Vender plano na comanda: depois da venda abre um card para marcar as próximas sessões.
-- Esta função traz o que a tela precisa para mostrar só horários vagos: prazo, dias do plano, duração da sessão,
-- sessões que faltam marcar e os horários ocupados do profissional (agendamentos e bloqueios) até o fim do plano.
create or replace function public.pac_agenda_livre(p_venda uuid, p_barber text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
    'marcadas', coalesce((select jsonb_agg(jsonb_build_object('inicio', a.inicio, 'barber_id', a.barber_id, 'n', a.pacote_sessao) order by a.inicio) from ag_agendamentos a
      where a.pacote_venda_id = v.id and a.status in ('agendado', 'confirmado', 'chegou') and a.inicio > now()), '[]'::jsonb),
    'ocupado', coalesce((select jsonb_agg(jsonb_build_array(x.i, x.f)) from (
        select a.inicio i, a.fim f from ag_agendamentos a where a.company_id = cid and a.barber_id = p_barber and a.status not in ('cancelado', 'faltou')
          and not coalesce(a.encaixe, false) and a.fim > now() and a.inicio < (ate + 1)::timestamp at time zone 'America/Sao_Paulo'
        union all
        select b.inicio, b.fim from ag_bloqueios b where b.company_id = cid and (b.barber_id is null or b.barber_id = p_barber)
          and b.fim > now() and b.inicio < (ate + 1)::timestamp at time zone 'America/Sao_Paulo') x), '[]'::jsonb));
end $$;
grant execute on function public.pac_agenda_livre(uuid, text) to authenticated;
