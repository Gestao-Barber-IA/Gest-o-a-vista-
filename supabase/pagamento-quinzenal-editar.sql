-- Pagamento quinzenal: editar um lançamento (desconto, parcelamento, bônus). Com p.id, altera o lançamento da empresa;
-- sem id, cria como antes.
create or replace function public.pg_lanc_salvar(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); novo uuid;
begin
  if cid is null or not public.is_gestor() then raise exception 'perm_negada: pagamento quinzenal' using errcode = '42501'; end if;
  if not exists (select 1 from barbers where id = p->>'barber_id' and company_id = cid) then raise exception 'profissional_invalido'; end if;
  if coalesce(p->>'id', '') <> '' then
    update pg_lanc set tipo = p->>'tipo', descricao = left(coalesce(p->>'descricao', ''), 120), valor = round((p->>'valor')::numeric, 2),
        parcelas = case when p->>'tipo' = 'parcelamento' then greatest(1, coalesce((p->>'parcelas')::int, 1)) else 1 end, data = (p->>'data')::date
      where id = (p->>'id')::uuid and company_id = cid and barber_id = p->>'barber_id'
      returning id into novo;
    if novo is null then raise exception 'lancamento_nao_encontrado'; end if;
    return novo;
  end if;
  insert into pg_lanc (company_id, barber_id, tipo, descricao, valor, parcelas, data, por, user_id)
    values (cid, p->>'barber_id', p->>'tipo', left(coalesce(p->>'descricao', ''), 120), round((p->>'valor')::numeric, 2),
      case when p->>'tipo' = 'parcelamento' then greatest(1, coalesce((p->>'parcelas')::int, 1)) else 1 end, (p->>'data')::date, public.cx_quem(), auth.uid())
    returning id into novo;
  return novo;
end $$;
revoke all on function public.pg_lanc_salvar(jsonb) from public, anon;
grant execute on function public.pg_lanc_salvar(jsonb) to authenticated;
