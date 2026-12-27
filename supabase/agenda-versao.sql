-- Agenda aberta nos aparelhos: em vez de baixar o dia inteiro a cada 30 s, o app pergunta só a "versão" do dia
-- (um resumo de 32 letras de tudo o que o ag_dia devolveria) e recarrega quando ela muda. Economiza a cota de saída.
create or replace function public.ag_dia_versao(p_ini timestamptz, p_fim timestamptz) returns text language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); bid text := public.my_barber(); todos boolean;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  todos := public.perm_b(m, 'ver_todos');
  return md5(
    coalesce((select string_agg(a::text, '|' order by a.id) from ag_agendamentos a
      where a.company_id = cid and a.inicio < p_fim and a.fim > p_ini and (todos or a.barber_id = bid)), '') || '#' ||
    coalesce((select string_agg(b::text, '|' order by b.id) from ag_bloqueios b
      where b.company_id = cid and b.inicio < p_fim and b.fim > p_ini and (todos or b.barber_id is null or b.barber_id = bid)), '') || '#' ||
    coalesce((select string_agg(x::text, '|' order by x.id) from ag_bloq_pedidos x
      where x.company_id = cid and x.status = 'pendente' and x.inicio < p_fim and x.fim > p_ini and (todos or x.barber_id = bid)), ''));
end $$;
revoke all on function public.ag_dia_versao(timestamptz, timestamptz) from public, anon;
grant execute on function public.ag_dia_versao(timestamptz, timestamptz) to authenticated;
