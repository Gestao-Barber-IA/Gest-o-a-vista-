-- Mensagem do plano: a lista de horários mostra também as sessões já contadas, com o que aconteceu
-- (feita ✅, falta ❌, desmarcou em cima da hora ❌). Antes só apareciam os horários futuros, e uma falta parecia sessão feita.
-- O histórico entra na mensagem de venda (p_depois = -infinity); nas outras, só os próximos horários.
create or replace function public.pac_horarios_txt(p_venda uuid, p_depois timestamptz)
returns text language sql stable security definer set search_path = public as $$
  with v as (select * from ag_pacote_vendas where id = p_venda),
  usados as (
    select coalesce(a.inicio, u.em) ini, a.pacote_sessao n, coalesce(a.barber_id, u.barber_id) bid, a.cliente_nome,
      case a.status when 'faltou' then ' · ❌ *faltou* (sessão contada)' when 'cancelado' then ' · ❌ *desmarcou em cima da hora* (sessão contada)' else ' · ✅ feita' end st
    from ag_pacote_usos u left join ag_agendamentos a on a.id = u.agendamento_id
    where u.venda_id = p_venda and p_depois = '-infinity'::timestamptz),
  usados_n as (select ini, coalesce(n, row_number() over (order by ini)::int) n, bid, cliente_nome, st from usados),
  futuros as (
    select a.inicio ini, a.pacote_sessao n, a.barber_id bid, a.cliente_nome, '' st from ag_agendamentos a
    where a.pacote_venda_id = p_venda and a.status in ('agendado', 'confirmado', 'chegou') and a.inicio > p_depois
      and not exists (select 1 from ag_pacote_usos u where u.agendamento_id = a.id)),
  tudo as (select * from usados_n union all select * from futuros)
  select string_agg('• ' || coalesce(t.n::text || 'ª sessão: ', '') ||
      (array['dom','seg','ter','qua','qui','sex','sáb'])[extract(dow from t.ini at time zone 'America/Sao_Paulo')::int + 1] || ', ' ||
      to_char(t.ini at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || case when b.name is not null then ' com ' || split_part(b.name, ' ', 1) else '' end ||
      case when t.cliente_nome is not null and t.cliente_nome <> v.cliente_nome then ' · ' || split_part(t.cliente_nome, ' ', 1) else '' end || t.st, E'\n' order by t.ini)
  from tudo t cross join v left join barbers b on b.id = t.bid;
$$;
