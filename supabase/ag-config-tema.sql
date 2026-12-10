-- Tema do web app do cliente (link de agendamento): escuro (noite), claro (dia) ou auto (segue o celular).
alter table public.ag_config add column if not exists tema text not null default 'escuro';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ag_config_tema_chk') then
    alter table public.ag_config add constraint ag_config_tema_chk check (tema in ('escuro', 'claro', 'auto'));
  end if;
end $$;
