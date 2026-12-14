-- Hora em que o cliente chegou (status "No local"), para mostrar o tempo de espera no resumo do horário.
alter table ag_agendamentos add column if not exists chegou_em timestamptz;

create or replace function public.ag_chegou_em() returns trigger language plpgsql as $$
begin
  if new.status = 'chegou' and (tg_op = 'INSERT' or old.status is distinct from 'chegou') then new.chegou_em := now();
  elsif new.status in ('agendado', 'confirmado') then new.chegou_em := null;
  end if;
  return new;
end $$;

drop trigger if exists ag_chegou on ag_agendamentos;
create trigger ag_chegou before insert or update of status on ag_agendamentos
  for each row execute function public.ag_chegou_em();
