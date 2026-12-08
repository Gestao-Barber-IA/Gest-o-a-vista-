-- Cadastro do profissional em passos (Adicionar profissional): apelido, celular (com DDI) e e-mail ficam no cadastro.
-- O e-mail serve para o convite e para criar o acesso com senha; o celular, para enviar o convite pelo WhatsApp.
alter table public.barbers add column if not exists apelido text not null default '';
alter table public.barbers add column if not exists fone text not null default '';
alter table public.barbers add column if not exists email text not null default '';

-- Documentos e endereço do profissional: tabela separada (os colegas não veem), só o dono grava; o próprio profissional lê os dele.
create or replace function public.cpf_valido(v text) returns boolean language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(v, ''), '\D', '', 'g'); s int; r int; i int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  s := 0; for i in 1..9 loop s := s + substr(d, i, 1)::int * (11 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if; if r <> substr(d, 10, 1)::int then return false; end if;
  s := 0; for i in 1..10 loop s := s + substr(d, i, 1)::int * (12 - i); end loop;
  r := (s * 10) % 11; if r = 10 then r := 0; end if; return r = substr(d, 11, 1)::int;
end $$;
create or replace function public.cnpj_valido(v text) returns boolean language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(v, ''), '\D', '', 'g'); s int; r int; i int; w int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
begin
  if length(d) <> 14 or d ~ '^(\d)\1{13}$' then return false; end if;
  s := 0; for i in 1..12 loop s := s + substr(d, i, 1)::int * w[i + 1]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end; if r <> substr(d, 13, 1)::int then return false; end if;
  s := 0; for i in 1..13 loop s := s + substr(d, i, 1)::int * w[i]; end loop;
  r := s % 11; r := case when r < 2 then 0 else 11 - r end; return r = substr(d, 14, 1)::int;
end $$;

create table if not exists public.barber_docs (
  barber_id text primary key references public.barbers(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  cpf text not null check (public.cpf_valido(cpf)),
  cnpj text not null default '' check (cnpj = '' or public.cnpj_valido(cnpj)),
  cep text not null check (cep ~ '^\d{8}$'),
  logradouro text not null default '', numero text not null default '', complemento text not null default '',
  bairro text not null default '', cidade text not null default '', uf text not null default '',
  doc_frente text, doc_verso text,                -- caminhos no armazenamento "documentos" (privado)
  atualizado timestamptz not null default now()
);
create unique index if not exists barber_docs_cpf on public.barber_docs (company_id, cpf);
alter table public.barber_docs enable row level security;
grant select, insert, update, delete on public.barber_docs to authenticated;
drop policy if exists barber_docs_ler on public.barber_docs;
create policy barber_docs_ler on public.barber_docs for select using (company_id = public.my_company() and (public.is_gestor() or barber_id = public.my_barber()));
drop policy if exists barber_docs_gravar on public.barber_docs;
create policy barber_docs_gravar on public.barber_docs for all using (company_id = public.my_company() and public.is_gestor()) with check (company_id = public.my_company() and public.is_gestor());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists documentos_ler on storage.objects;
create policy documentos_ler on storage.objects for select using (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.my_company()::text and (public.is_gestor() or (storage.foldername(name))[2] = public.my_barber()));
drop policy if exists documentos_enviar on storage.objects;
create policy documentos_enviar on storage.objects for insert with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.my_company()::text and public.is_gestor());
drop policy if exists documentos_apagar on storage.objects;
create policy documentos_apagar on storage.objects for delete using (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.my_company()::text and public.is_gestor());
