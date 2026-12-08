-- Cadastro do profissional em passos (Adicionar profissional): apelido, celular (com DDI) e e-mail ficam no cadastro.
-- O e-mail serve para o convite e para criar o acesso com senha; o celular, para enviar o convite pelo WhatsApp.
alter table public.barbers add column if not exists apelido text not null default '';
alter table public.barbers add column if not exists fone text not null default '';
alter table public.barbers add column if not exists email text not null default '';
