-- Agenda na hora (2ª versão): cada mudança em horários, bloqueios ou pedidos de bloqueio manda um aviso curto
-- ("agenda") no canal da empresa (company-<id>), o mesmo que o app já escuta. O aviso não leva dados do cliente;
-- a agenda aberta só confere a versão do dia e recarrega se mudou. Vale para tudo: recepção, agenda online, Sofia e servidor.
create or replace function public.ag_aviso_agenda() returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid := coalesce((case when tg_op = 'DELETE' then old.company_id else new.company_id end), null);
begin
  if cid is not null then
    begin perform realtime.send(jsonb_build_object('t', tg_table_name), 'agenda', 'company-' || cid::text, false);
    exception when others then null; end; -- o aviso nunca pode travar a gravação do horário
  end if;
  return null;
end $$;
drop trigger if exists ag_aviso_agenda on public.ag_agendamentos;
create trigger ag_aviso_agenda after insert or update or delete on public.ag_agendamentos for each row execute function public.ag_aviso_agenda();
drop trigger if exists ag_aviso_agenda on public.ag_bloqueios;
create trigger ag_aviso_agenda after insert or update or delete on public.ag_bloqueios for each row execute function public.ag_aviso_agenda();
drop trigger if exists ag_aviso_agenda on public.ag_bloq_pedidos;
create trigger ag_aviso_agenda after insert or update or delete on public.ag_bloq_pedidos for each row execute function public.ag_aviso_agenda();
