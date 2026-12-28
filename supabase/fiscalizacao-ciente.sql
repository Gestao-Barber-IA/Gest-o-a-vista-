-- Ciência do profissional: advertência, último aviso (reincidência) e penalidade aparecem no app dele, que só é
-- liberado depois de assinar. Vale para registros criados a partir de 28/12/2026.
alter table discipline add column if not exists ciente_em timestamptz;
alter table discipline add column if not exists ciente_assinatura text;
alter table discipline add column if not exists ciente_nome text;

create or replace function public.disc_pendentes() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company(); bid text := public.my_barber();
begin
  if cid is null or bid is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'day', d.day, 'severity', d.severity, 'kind', d.kind, 'note', d.note,
                                                       'author', d.author, 'created_at', d.created_at) order by d.created_at)
    from discipline d
    where d.company_id = cid and d.barber_id = bid and d.severity in ('advertencia', 'reincidencia', 'penalidade')
      and d.ciente_em is null and d.created_at >= '2026-12-28 03:00+00'), '[]'::jsonb);
end $$;

create or replace function public.disc_ciente(p_id uuid, p_assinatura text, p_nome text) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); bid text := public.my_barber();
begin
  if cid is null or bid is null then raise exception 'perm_negada' using errcode = '42501'; end if;
  if coalesce(p_assinatura, '') !~ '^data:image/(png|jpeg);base64,' or length(p_assinatura) > 300000 then raise exception 'assinatura_invalida'; end if;
  update discipline set ciente_em = now(), ciente_assinatura = p_assinatura, ciente_nome = left(trim(coalesce(p_nome, '')), 80), updated_at = now()
   where id = p_id and company_id = cid and barber_id = bid and ciente_em is null;
  if not found then raise exception 'registro_invalido'; end if;
end $$;
revoke all on function public.disc_pendentes(), public.disc_ciente(uuid, text, text) from public, anon;
grant execute on function public.disc_pendentes(), public.disc_ciente(uuid, text, text) to authenticated;

-- O profissional lê os próprios registros com gravidade (para o pagamento quinzenal dele descontar a penalidade).
create or replace function public.disc_meus() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'barber_id', d.barber_id, 'day', d.day, 'severity', d.severity, 'kind', d.kind,
                                               'created_at', d.created_at, 'ciente_em', d.ciente_em)), '[]'::jsonb)
    from discipline d where d.company_id = public.my_company() and d.barber_id = public.my_barber() and public.my_barber() is not null
$$;
revoke all on function public.disc_meus() from public, anon;
grant execute on function public.disc_meus() to authenticated;
