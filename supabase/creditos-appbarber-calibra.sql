-- Contador de créditos da AppBarber mais fiel:
-- 1) Quando a AppBarber responde "saldo insuficiente" pela primeira vez depois da recarga registrada, o saldo real é zero:
--    guarda o fator de correção (créditos da recarga / consultas contadas) e passa o contador para o total da recarga.
-- 2) Se depois de zerar a AppBarber volta a responder, houve uma recarga: marca ab_recarga_at para o app pedir o registro.
alter table public.integrations add column if not exists ab_fator numeric not null default 1;
alter table public.integrations add column if not exists ab_recarga_at timestamptz;

create or replace function public.ab_add_uso(p_company uuid, p_n integer, p_zero boolean)
returns void language sql security definer set search_path = public as $$
  update public.integrations
     set ab_fator = case when p_zero and ab_pack > 0 and ab_used > 0 and (ab_zero_at is null or ab_zero_at < coalesce(ab_reset_at, '-infinity'::timestamptz))
                         then least(1.5, greatest(1, ab_pack::numeric / ab_used)) else ab_fator end,
         ab_used = case when p_zero and ab_pack > 0 and ab_used > 0 and (ab_zero_at is null or ab_zero_at < coalesce(ab_reset_at, '-infinity'::timestamptz))
                        then greatest(ab_used, ceil(ab_pack / least(1.5, greatest(1, ab_pack::numeric / ab_used)))::int)
                        else ab_used + greatest(coalesce(p_n, 0), 0) end,
         ab_recarga_at = case when not p_zero and coalesce(p_n, 0) > 0 and ab_zero_at is not null and ab_zero_at >= coalesce(ab_reset_at, '-infinity'::timestamptz)
                              and (ab_recarga_at is null or ab_recarga_at < ab_zero_at) and now() - ab_zero_at > interval '2 minutes'
                              then now() else ab_recarga_at end,
         ab_zero_at = case when p_zero then now() else ab_zero_at end
   where company_id = p_company;
$$;
revoke all on function public.ab_add_uso(uuid, integer, boolean) from public, anon, authenticated;
grant execute on function public.ab_add_uso(uuid, integer, boolean) to service_role;
