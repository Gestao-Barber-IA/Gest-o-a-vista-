-- Consumo de créditos da API da AppBarber por dia e por função do servidor (Sofia, lembretes, confirmação, sincronização…).
create table if not exists public.ab_uso_dia (
  company_id uuid not null references public.companies(id) on delete cascade,
  dia date not null,
  fonte text not null,
  n integer not null default 0,
  primary key (company_id, dia, fonte)
);
alter table public.ab_uso_dia enable row level security;
grant select on public.ab_uso_dia to authenticated;
grant all on public.ab_uso_dia to service_role;
drop policy if exists ab_uso_dia_gestor on public.ab_uso_dia;
create policy ab_uso_dia_gestor on public.ab_uso_dia for select using (company_id = my_company() and is_gestor());
create or replace function public.ab_uso_fonte(p_company uuid, p_fonte text, p_n integer) returns void language sql security definer set search_path = public as $$
  insert into public.ab_uso_dia (company_id, dia, fonte, n)
  values (p_company, (now() at time zone 'America/Sao_Paulo')::date, left(coalesce(nullif(p_fonte, ''), 'outros'), 40), greatest(coalesce(p_n, 0), 0))
  on conflict (company_id, dia, fonte) do update set n = public.ab_uso_dia.n + excluded.n;
$$;
revoke all on function public.ab_uso_fonte(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.ab_uso_fonte(uuid, text, integer) to service_role;
