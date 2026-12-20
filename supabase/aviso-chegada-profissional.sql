-- Recepção marca "No local" na agenda/comanda: o profissional recebe no WhatsApp dele (pelo WhatsApp do salão,
-- fila wa_saida) o aviso da chegada do cliente, como no check-in do totem. Só para horário de hoje, uma vez por
-- agendamento, e não avisa quando o próprio profissional marca. O totem marca aviso_chegada_em (ele já avisa).
alter table ag_agendamentos add column if not exists aviso_chegada_em timestamptz;

create or replace function ag_chegou_avisar() returns trigger language plpgsql security definer set search_path = public as $$
declare fone text; servs text; hoje date := (now() at time zone 'America/Sao_Paulo')::date; quem text;
begin
  if new.status <> 'chegou' or (tg_op = 'UPDATE' and old.status = 'chegou') or new.aviso_chegada_em is not null then return null; end if;
  if (new.inicio at time zone 'America/Sao_Paulo')::date <> hoje or new.barber_id is null then return null; end if;
  -- o próprio profissional marcou: não precisa avisar
  select p.barber_id into quem from profiles p where p.id = auth.uid();
  if quem is not null and quem = new.barber_id then return null; end if;
  -- outro horário do mesmo cliente com o mesmo profissional já avisado agora há pouco (serviços seguidos)
  if exists (select 1 from ag_agendamentos x where x.company_id = new.company_id and x.barber_id = new.barber_id and x.id <> new.id
      and x.cliente_fone = new.cliente_fone and coalesce(new.cliente_fone, '') <> '' and x.aviso_chegada_em > now() - interval '15 minutes') then
    update ag_agendamentos set aviso_chegada_em = now() where id = new.id; return null;
  end if;
  select regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') into fone from profiles p
    where p.barber_id = new.barber_id and coalesce(p.status, 'ativo') = 'ativo' and coalesce(p.phone, '') <> '' limit 1;
  if fone is null or length(fone) < 10 then return null; end if;
  select string_agg(nullif(trim(e.v->>'nome'), ''), ' + ' order by e.o) into servs from jsonb_array_elements(case when jsonb_typeof(new.servicos) = 'array' then new.servicos else '[]'::jsonb end) with ordinality e(v, o);
  insert into wa_saida (company_id, fone, texto) values (new.company_id, fone,
    '✅ ' || coalesce(nullif(split_part(trim(coalesce(new.cliente_nome, '')), ' ', 1), ''), 'Seu cliente') || ' chegou para o horário das '
    || replace(to_char(new.inicio at time zone 'America/Sao_Paulo', 'HH24:MI'), ':', 'h')
    || coalesce(' (' || servs || ')', '') || '. Marcado como No local na recepção.');
  update ag_agendamentos set aviso_chegada_em = now() where id = new.id;
  return null;
end $$;

drop trigger if exists ag_chegou_aviso on ag_agendamentos;
create trigger ag_chegou_aviso after insert or update of status on ag_agendamentos for each row execute function ag_chegou_avisar();
