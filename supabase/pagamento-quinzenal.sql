-- Pagamento quinzenal da equipe: lançamentos (parcelamento, consumo na barbearia, desconto e bônus avulsos) e o registro de cada pagamento.
create table if not exists public.pg_lanc (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  barber_id text not null,
  tipo text not null check (tipo in ('parcelamento', 'consumo', 'desconto', 'bonus')),
  descricao text not null default '',
  valor numeric(12,2) not null check (valor > 0),          -- total (no parcelamento, o valor total)
  parcelas int not null default 1 check (parcelas between 1 and 48),
  data date not null,                                      -- data do lançamento (no parcelamento, a quinzena da 1ª parcela)
  por text not null default '', user_id uuid, criado_em timestamptz not null default now()
);
create index if not exists pg_lanc_emp on public.pg_lanc (company_id, barber_id);
create table if not exists public.pg_pagtos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  barber_id text not null,
  dia date not null,                                       -- sábado do pagamento
  ini date not null, fim date not null,
  itens jsonb not null default '[]'::jsonb,                -- extrato congelado ao marcar como pago
  total numeric(12,2) not null default 0,                  -- total a pagar da quinzena
  pagos jsonb not null default '[]'::jsonb,                -- [{valor, em, obs, por}] (pagamentos parciais)
  pago numeric(12,2) not null default 0,
  fechado boolean not null default false,
  atualizado_em timestamptz not null default now(),
  unique (company_id, barber_id, dia)
);
alter table public.pg_lanc enable row level security;
alter table public.pg_pagtos enable row level security;
grant all on public.pg_lanc, public.pg_pagtos to service_role;
grant select on public.pg_lanc, public.pg_pagtos to authenticated;
drop policy if exists pg_lanc_ver on public.pg_lanc;
create policy pg_lanc_ver on public.pg_lanc for select using (company_id = public.my_company() and (public.is_gestor() or barber_id = public.my_barber()));
drop policy if exists pg_pagtos_ver on public.pg_pagtos;
create policy pg_pagtos_ver on public.pg_pagtos for select using (company_id = public.my_company() and (public.is_gestor() or barber_id = public.my_barber()));

create or replace function public.pg_lanc_salvar(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); novo uuid;
begin
  if cid is null or not public.is_gestor() then raise exception 'perm_negada: pagamento quinzenal' using errcode = '42501'; end if;
  if not exists (select 1 from barbers where id = p->>'barber_id' and company_id = cid) then raise exception 'profissional_invalido'; end if;
  insert into pg_lanc (company_id, barber_id, tipo, descricao, valor, parcelas, data, por, user_id)
    values (cid, p->>'barber_id', p->>'tipo', left(coalesce(p->>'descricao', ''), 120), round((p->>'valor')::numeric, 2),
      case when p->>'tipo' = 'parcelamento' then greatest(1, coalesce((p->>'parcelas')::int, 1)) else 1 end, (p->>'data')::date, public.cx_quem(), auth.uid())
    returning id into novo;
  return novo;
end $$;
create or replace function public.pg_lanc_excluir(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_gestor() then raise exception 'perm_negada: pagamento quinzenal' using errcode = '42501'; end if;
  delete from pg_lanc where id = p_id and company_id = public.my_company();
end $$;
-- Registra um pagamento (parcial ou o restante) da quinzena; com fechar=true congela o extrato.
create or replace function public.pg_pagar(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); r pg_pagtos; v numeric := round(coalesce((p->>'valor')::numeric, 0), 2);
begin
  if cid is null or not public.is_gestor() then raise exception 'perm_negada: pagamento quinzenal' using errcode = '42501'; end if;
  if not exists (select 1 from barbers where id = p->>'barber_id' and company_id = cid) then raise exception 'profissional_invalido'; end if;
  insert into pg_pagtos (company_id, barber_id, dia, ini, fim) values (cid, p->>'barber_id', (p->>'dia')::date, (p->>'ini')::date, (p->>'fim')::date)
    on conflict (company_id, barber_id, dia) do nothing;
  select * into r from pg_pagtos where company_id = cid and barber_id = p->>'barber_id' and dia = (p->>'dia')::date for update;
  update pg_pagtos set
    pagos = case when v > 0 then pagos || jsonb_build_array(jsonb_build_object('valor', v, 'em', coalesce(nullif(p->>'em', ''), to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')), 'obs', left(coalesce(p->>'obs', ''), 120), 'por', public.cx_quem())) else pagos end,
    pago = pago + greatest(v, 0),
    itens = case when p ? 'itens' then p->'itens' else itens end,
    total = case when p ? 'total' then round((p->>'total')::numeric, 2) else total end,
    fechado = coalesce((p->>'fechar')::boolean, fechado), atualizado_em = now()
  where id = r.id returning * into r;
  return to_jsonb(r);
end $$;
-- Desfaz: tira o último pagamento registrado (ou reabre a quinzena).
create or replace function public.pg_desfazer(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare r pg_pagtos;
begin
  if not public.is_gestor() then raise exception 'perm_negada: pagamento quinzenal' using errcode = '42501'; end if;
  select * into r from pg_pagtos where id = p_id and company_id = public.my_company() for update;
  if not found then return; end if;
  if r.fechado then update pg_pagtos set fechado = false, atualizado_em = now() where id = r.id;
  elsif jsonb_array_length(r.pagos) > 0 then
    update pg_pagtos set pago = pago - coalesce((pagos->-1->>'valor')::numeric, 0), pagos = pagos - (jsonb_array_length(pagos) - 1), atualizado_em = now() where id = r.id;
  end if;
end $$;
revoke all on function public.pg_lanc_salvar(jsonb), public.pg_lanc_excluir(uuid), public.pg_pagar(jsonb), public.pg_desfazer(uuid) from public, anon;
grant execute on function public.pg_lanc_salvar(jsonb), public.pg_lanc_excluir(uuid), public.pg_pagar(jsonb), public.pg_desfazer(uuid) to authenticated;
