-- Um login em mais de uma empresa (ex.: duas unidades da mesma barbearia, cada uma como empresa separada).
-- profiles continua sendo a empresa ATUAL do usuário (todas as regras de acesso usam profiles.company_id);
-- company_members guarda o vínculo com cada empresa, e trocar_empresa() troca a empresa atual.

create table if not exists public.company_members (
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  role text not null default 'barbeiro',
  barber_id text,
  status text not null default 'ativo',
  criado_em timestamptz not null default now(),
  primary key (user_id, company_id)
);
alter table public.company_members enable row level security;
drop policy if exists company_members_self on public.company_members;
create policy company_members_self on public.company_members for select using (user_id = auth.uid());

-- A troca de empresa passa pela trava de cargo/vínculo do perfil.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(current_setting('gb.troca_empresa', true), '') = '1' then return new; end if;
  if not is_gestor() and (new.role is distinct from old.role or new.status is distinct from old.status
      or new.company_id is distinct from old.company_id or new.barber_id is distinct from old.barber_id) then
    raise exception 'Somente o gestor pode alterar cargo, situação ou vínculo.';
  end if;
  return new;
end $$;

-- Empresas do usuário logado (a atual vem marcada).
create or replace function public.minhas_empresas() returns json
language sql stable security definer set search_path to 'public' as $$
  with atual as (select company_id, role from profiles where id = auth.uid()),
  todas as (
    select m.company_id, m.role from company_members m where m.user_id = auth.uid() and m.status = 'ativo'
    union select company_id, role from atual
  )
  select coalesce(json_agg(json_build_object('id', c.id, 'nome', c.name, 'unidade', c.settings->>'unidadeNome',
    'role', t.role, 'atual', c.id = (select company_id from atual)) order by c.created_at), '[]'::json)
  from todas t join companies c on c.id = t.company_id
$$;

-- Troca a empresa atual (só para uma empresa em que o usuário tem vínculo ativo).
create or replace function public.trocar_empresa(cid uuid) returns json
language plpgsql security definer set search_path to 'public' as $$
declare p profiles; m company_members;
begin
  select * into p from profiles where id = auth.uid();
  if p.id is null then raise exception 'Perfil não encontrado.'; end if;
  if p.company_id = cid then return json_build_object('ok', true); end if;
  select * into m from company_members where user_id = auth.uid() and company_id = cid and status = 'ativo';
  if m.user_id is null then raise exception 'Você não tem acesso a essa empresa.'; end if;
  -- Guarda o vínculo da empresa atual como está hoje (cargo, profissional, situação).
  insert into company_members (user_id, company_id, role, barber_id, status)
    values (p.id, p.company_id, p.role, p.barber_id, p.status)
    on conflict (user_id, company_id) do update set role = excluded.role, barber_id = excluded.barber_id, status = excluded.status;
  perform set_config('gb.troca_empresa', '1', true);
  update profiles set company_id = m.company_id, role = m.role, barber_id = m.barber_id, status = m.status where id = p.id;
  perform set_config('gb.troca_empresa', '', true);
  return json_build_object('ok', true);
end $$;

grant execute on function public.minhas_empresas() to authenticated;
grant execute on function public.trocar_empresa(uuid) to authenticated;

-- Mudança de profissional entre unidades feita pela plataforma (dentro de uma transação marcada).
create or replace function public.guard_barber() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(current_setting('gb.troca_empresa', true), '') = '1' then return new; end if;
  if not is_gestor() and (new.name is distinct from old.name or new.active is distinct from old.active
      or new.role is distinct from old.role or new.instagram is distinct from old.instagram or new.company_id is distinct from old.company_id
      or new.unit is distinct from old.unit) then
    raise exception 'O profissional só pode trocar a própria foto e o próprio sonho.';
  end if;
  return new;
end $$;

-- Ranking geral das unidades: profissionais e resultados das OUTRAS unidades em que o usuário é gestor
-- (o app junta com os da unidade atual e calcula o ranking com as regras da unidade atual).
create or replace function public.unidades_ranking(desde date, ate date) returns json
language sql stable security definer set search_path to 'public' as $$
  with alvo as (
    select m.company_id from company_members m
    where m.user_id = auth.uid() and m.status = 'ativo' and m.role = 'gestor'
      and m.company_id <> (select company_id from profiles where id = auth.uid())
      and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'gestor' and p.status = 'ativo')
  )
  select json_build_object(
    'unidades', (select coalesce(json_agg(json_build_object('id', c.id, 'nome', coalesce(c.settings->>'unidadeNome', c.name))), '[]') from companies c where c.id in (select company_id from alvo)),
    'barbers', (select coalesce(json_agg(json_build_object('id', b.id, 'company_id', b.company_id, 'name', b.name, 'photo', b.photo, 'active', b.active, 'apelido', b.apelido, 'role', b.role, 'ranking', b.ranking)), '[]') from barbers b where b.company_id in (select company_id from alvo)),
    'entries', (select coalesce(json_agg(json_build_object('id', e.id, 'barber_id', e.barber_id, 'date', e.date, 'source', e.source, 'data', e.data)), '[]') from entries e where e.company_id in (select company_id from alvo) and e.date between desde - 120 and ate),
    'monthly', (select coalesce(json_agg(json_build_object('barber_id', x.barber_id, 'month', x.month, 'data', x.data)), '[]') from monthly x where x.company_id in (select company_id from alvo) and x.month between to_char(desde - 120, 'YYYY-MM') and to_char(ate, 'YYYY-MM')),
    'pop', (select coalesce(json_agg(json_build_object('barber_id', r.barber_id, 'day', r.day, 'data', r.data)), '[]') from pop_records r where r.company_id in (select company_id from alvo) and r.day between desde::text and ate::text),
    'starts', (select coalesce(json_object_agg(c.id, c.settings->'starts'), '{}') from companies c where c.id in (select company_id from alvo))
  )
$$;
grant execute on function public.unidades_ranking(date, date) to authenticated;

-- Unidade que usa o WhatsApp de outra unidade da mesma barbearia, e cópia única (serviços e clientes da AppBarber).
alter table public.integrations add column if not exists wa_numero_de uuid;
alter table public.integrations add column if not exists copia_pedido text, add column if not exists copia_feita timestamptz, add column if not exists copia_resumo text;

-- A função do servidor (service_role) lê os vínculos; o app lê só os próprios (política acima).
grant select, insert, update, delete on public.company_members to service_role;
grant select on public.company_members to authenticated;
alter table integrations add column if not exists copia_precos jsonb;
alter table integrations add column if not exists copia_agenda jsonb;
alter table ag_agendamentos add column if not exists ab_id text; -- código do agendamento na AppBarber (passado para a outra unidade)
alter table integrations add column if not exists copia_assinantes jsonb;

-- Feedback pela unidade irmã: o pedido de feedback sai pelo número da Sofia da unidade irmã.
alter table integrations add column if not exists fb_pela_irma boolean not null default false;
alter table wa_saida add column if not exists origem text; -- 'aviso' = lembrete/confirmação automáticos (contam no limite por hora)
alter table integrations add column if not exists fb_lider text; -- líder da unidade: recebe também os feedbacks negativos da equipe desta unidade
alter table wa_saida add column if not exists erro text; -- motivo da falha no envio (servidor do WhatsApp)
