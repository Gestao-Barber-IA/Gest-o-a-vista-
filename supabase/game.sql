-- Lendas da Navalha (aba Game): progresso de cada profissional no jogo.
-- Moedas, gemas de meta, XP e energia são calculados no app a partir dos lançamentos (não ficam aqui);
-- aqui fica o que o jogador fez: gastos, itens comprados, equipamento, estrelas das fases, baús, energia usada.
create table if not exists public.game_perfis (
  company_id uuid not null references public.companies(id) on delete cascade,
  barber_id text not null,
  dados jsonb not null default '{}'::jsonb,
  avatar_url text,                 -- personagem ilustrado (IA) a partir da foto
  avatar_ok boolean not null default false, -- o gestor confirmou a autorização do profissional para usar a foto
  avatar_em timestamptz,
  atualizado timestamptz not null default now(),
  primary key (company_id, barber_id)
);
alter table public.game_perfis enable row level security;
grant select, insert, update on public.game_perfis to authenticated;
drop policy if exists game_ver on public.game_perfis;
create policy game_ver on public.game_perfis for select using (company_id = my_company());
drop policy if exists game_criar on public.game_perfis;
create policy game_criar on public.game_perfis for insert with check (company_id = my_company() and (is_gestor() or barber_id = my_barber()));
drop policy if exists game_editar on public.game_perfis;
create policy game_editar on public.game_perfis for update using (company_id = my_company() and (is_gestor() or barber_id = my_barber()));
-- O avatar (URL e autorização) só muda pelo gestor ou pela função game-avatar.
create or replace function public.game_trava_avatar() returns trigger language plpgsql as $$
begin
  if not public.is_gestor() and coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' then new.avatar_url := null; new.avatar_ok := false; new.avatar_em := null;
    else new.avatar_url := old.avatar_url; new.avatar_ok := old.avatar_ok; new.avatar_em := old.avatar_em; end if;
  end if;
  new.atualizado := now();
  return new;
end $$;
drop trigger if exists game_trava_avatar on public.game_perfis;
create trigger game_trava_avatar before insert or update on public.game_perfis for each row execute function public.game_trava_avatar();
grant all on public.game_perfis to service_role;
-- Avatar de corpo inteiro (fundo transparente) por faixa de nível: { "1": url, "2": url, "3": url }.
alter table public.game_perfis add column if not exists avatar_corpo jsonb not null default '{}'::jsonb;
create or replace function public.game_trava_avatar() returns trigger language plpgsql as $$
begin
  if not public.is_gestor() and coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' then new.avatar_url := null; new.avatar_ok := false; new.avatar_em := null; new.avatar_corpo := '{}'::jsonb;
    else new.avatar_url := old.avatar_url; new.avatar_ok := old.avatar_ok; new.avatar_em := old.avatar_em; new.avatar_corpo := old.avatar_corpo; end if;
  end if;
  new.atualizado := now();
  return new;
end $$;
-- Vídeos do herói (fal.ai): { "1": { "parado": url, "golpe": url, "palco": url, "jobs": {...}, "modelo": "..." } } por faixa.
alter table public.game_perfis add column if not exists avatar_video jsonb not null default '{}'::jsonb;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('game', 'game', true, 52428800, array['video/mp4', 'video/webm', 'image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create or replace function public.game_trava_avatar() returns trigger language plpgsql as $$
begin
  if not public.is_gestor() and coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' then new.avatar_url := null; new.avatar_ok := false; new.avatar_em := null; new.avatar_corpo := '{}'::jsonb; new.avatar_video := '{}'::jsonb;
    else new.avatar_url := old.avatar_url; new.avatar_ok := old.avatar_ok; new.avatar_em := old.avatar_em; new.avatar_corpo := old.avatar_corpo; new.avatar_video := old.avatar_video; end if;
  end if;
  new.atualizado := now();
  return new;
end $$;
-- Herói do dono (barber_id = 'dono'): o gestor também joga, com a foto dele; fica fora do ranking e dos relatórios.
alter table public.game_perfis add column if not exists foto_url text;
alter table public.game_perfis add column if not exists nome text;
