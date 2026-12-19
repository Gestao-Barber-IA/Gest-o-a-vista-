-- Agenda: vaga liberada avisa a lista de espera, alerta de atraso e sinal no Pix para quem falta muito.

alter table ag_config add column if not exists espera_auto boolean not null default false;
alter table ag_config add column if not exists sinal jsonb not null default '{}'::jsonb;
alter table ag_espera add column if not exists avisado_em timestamptz;
alter table ag_agendamentos add column if not exists sinal_valor numeric;
alter table ag_agendamentos add column if not exists sinal_pago boolean not null default false;
alter table ag_agendamentos add column if not exists atraso_avisado_em timestamptz;

-- 1) Horário cancelado: avisa no WhatsApp até 3 pessoas da lista de espera do mesmo dia e período (e do profissional, se escolheram um).
create or replace function public.ag_espera_vaga() returns trigger language plpgsql security definer set search_path = public as $$
declare cfg ag_config; d date; h int; per text; emp text; bn text; lk text; w record; n int := 0;
begin
  if new.status <> 'cancelado' or old.status = 'cancelado' then return new; end if;
  if new.inicio < now() + interval '30 minutes' then return new; end if;
  select * into cfg from ag_config where company_id = new.company_id;
  if not found or not coalesce(cfg.espera_auto, false) then return new; end if;
  d := (new.inicio at time zone 'America/Sao_Paulo')::date;
  h := extract(hour from new.inicio at time zone 'America/Sao_Paulo')::int;
  per := case when h < 12 then 'manha' when h < 18 then 'tarde' else 'noite' end;
  select name into emp from companies where id = new.company_id;
  select name into bn from barbers where id = new.barber_id;
  lk := case when coalesce(cfg.slug, '') = '' then '' else 'https://gestaoperformance.vercel.app/agendar/' || cfg.slug end;
  for w in select * from ag_espera e where e.company_id = new.company_id and (e.dia is null or e.dia = d) and e.status = 'aguardando'
      and coalesce(e.periodo, '') in ('', per) and coalesce(e.barber_id, '') in ('', new.barber_id)
      and length(regexp_replace(coalesce(e.cliente_fone, ''), '\D', '', 'g')) >= 10
      and (e.avisado_em is null or e.avisado_em < now() - interval '2 hours')
      order by e.criado_em limit 3 loop
    insert into wa_saida (company_id, fone, texto) values (new.company_id, w.cliente_fone,
      'Olá, ' || split_part(coalesce(w.cliente_nome, ''), ' ', 1) || '! 🎉 Abriu uma vaga ' ||
      case when d = (now() at time zone 'America/Sao_Paulo')::date then 'hoje' else 'no dia ' || to_char(d, 'DD/MM') end ||
      ' às *' || to_char(new.inicio at time zone 'America/Sao_Paulo', 'HH24:MI') || '*' || coalesce(' com ' || split_part(bn, ' ', 1), '') ||
      ' na ' || coalesce(emp, 'barbearia') || E'.\n\nVocê está na nossa lista de espera: quem marcar primeiro fica com o horário. ' ||
      case when lk = '' then 'Responda esta mensagem para garantir.' else E'Garanta aqui 👉 ' || lk || E'\nOu responda esta mensagem.' end);
    update ag_espera set avisado_em = now() where id = w.id;
    n := n + 1;
  end loop;
  if n > 0 then perform public.ag_log_add(new.company_id, new.barber_id, new.id, 'avisou lista de espera', n || ' pessoa(s) avisada(s) da vaga das ' || to_char(new.inicio at time zone 'America/Sao_Paulo', 'HH24:MI')); end if;
  return new;
end $$;
drop trigger if exists ag_espera_vaga on ag_agendamentos;
create trigger ag_espera_vaga after update of status on ag_agendamentos for each row execute function public.ag_espera_vaga();

-- 2) Avisar atraso: a recepção manda uma mensagem pronta ao cliente que ainda não chegou.
create or replace function public.ag_avisar_atraso(p_ag uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); a ag_agendamentos; emp text; fone text;
begin
  if cid is null or not (public.ag_equipe() or coalesce(public.perm_minhas()->>'tipo', '') in ('recepcao', 'gestor')) then raise exception 'perm_negada: avisar atraso' using errcode = '42501'; end if;
  select * into a from ag_agendamentos where id = p_ag and company_id = cid;
  if not found then raise exception 'horario_invalido'; end if;
  if a.status not in ('agendado', 'confirmado') then raise exception 'atraso_status'; end if;
  if a.atraso_avisado_em is not null and a.atraso_avisado_em > now() - interval '10 minutes' then raise exception 'atraso_ja_avisado'; end if;
  fone := coalesce(nullif(a.cliente_fone, ''), (select c.fone from ag_clientes c where c.id = a.cliente_id));
  if length(regexp_replace(coalesce(fone, ''), '\D', '', 'g')) < 10 then raise exception 'sem_telefone'; end if;
  select name into emp from companies where id = cid;
  insert into wa_saida (company_id, fone, texto) values (cid, fone,
    'Olá, ' || split_part(coalesce(a.cliente_nome, ''), ' ', 1) || '! Seu horário na ' || coalesce(emp, 'barbearia') || ' era às *' ||
    to_char(a.inicio at time zone 'America/Sao_Paulo', 'HH24:MI') || E'* e ainda não te vimos por aqui. 😊\n\nVocê ainda vem? Responda esta mensagem para a gente segurar o seu horário.');
  update ag_agendamentos set atraso_avisado_em = now() where id = a.id;
  perform public.ag_log_add(cid, a.barber_id, a.id, 'avisou atraso', a.cliente_nome);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.ag_avisar_atraso(uuid) to authenticated;

-- 3) Sinal: a recepção marca o sinal recebido (ou tira). Em falta com sinal pago, o valor fica retido no caixa.
create or replace function public.ag_sinal(p_ag uuid, p_pago boolean, p_valor numeric default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.my_company(); a ag_agendamentos;
begin
  if cid is null or not (public.ag_equipe() or coalesce(public.perm_minhas()->>'tipo', '') in ('recepcao', 'gestor')) then raise exception 'perm_negada: sinal' using errcode = '42501'; end if;
  select * into a from ag_agendamentos where id = p_ag and company_id = cid for update;
  if not found then raise exception 'horario_invalido'; end if;
  if a.status = 'finalizado' then raise exception 'sinal_finalizado'; end if;
  update ag_agendamentos set sinal_pago = coalesce(p_pago, false), sinal_valor = coalesce(p_valor, a.sinal_valor) where id = a.id;
  perform public.ag_log_add(cid, a.barber_id, a.id, case when p_pago then 'recebeu sinal' else 'tirou sinal' end, coalesce(p_valor, a.sinal_valor)::text);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.ag_sinal(uuid, boolean, numeric) to authenticated;

create or replace function public.ag_sinal_retido() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'faltou' and old.status <> 'faltou' and new.sinal_pago and coalesce(new.sinal_valor, 0) > 0 then
    insert into cx_movimentos (company_id, caixa_id, tipo, categoria, forma, valor, descricao, por)
      values (new.company_id, (select id from cx_caixas where company_id = new.company_id and status = 'aberto' limit 1), 'entrada', 'sinal', 'pix', new.sinal_valor,
        left('Sinal retido (falta): ' || coalesce(new.cliente_nome, ''), 200), 'Agenda');
  end if;
  return new;
end $$;
drop trigger if exists ag_sinal_retido on ag_agendamentos;
create trigger ag_sinal_retido after update of status on ag_agendamentos for each row execute function public.ag_sinal_retido();

-- Sinal automático: cliente com N faltas (na agenda + histórico importado) marca horário com sinal pendente.
-- modo 'total' (padrão): o pagamento antecipado é o valor total do horário; modo 'fixo': o valor configurado.
create or replace function public.ag_sinal_auto() returns trigger language plpgsql security definer set search_path = public as $$
declare s jsonb; f int; v numeric;
begin
  if new.cliente_id is null or new.status in ('cancelado', 'faltou', 'finalizado') then return new; end if;
  select sinal into s from ag_config where company_id = new.company_id;
  if not coalesce((s->>'on')::boolean, false) then return new; end if;
  v := case when coalesce(s->>'modo', 'fixo') = 'total' then coalesce(new.valor, new.subtotal, 0) else coalesce((s->>'valor')::numeric, 0) end;
  if tg_op = 'UPDATE' then
    -- Mudou o valor do horário (serviço trocado) e o sinal do modo total ainda não foi pago: acompanha.
    if new.sinal_valor is not null and not coalesce(new.sinal_pago, false) and coalesce(s->>'modo', 'fixo') = 'total' and v > 0 then new.sinal_valor := v; end if;
    return new;
  end if;
  if new.sinal_valor is not null or v <= 0 then return new; end if;
  select count(*) + coalesce((select (c.historico->>'faltas')::int from ag_clientes c where c.id = new.cliente_id), 0) into f
    from ag_agendamentos o where o.company_id = new.company_id and o.cliente_id = new.cliente_id and o.status = 'faltou';
  if f >= greatest(1, coalesce((s->>'faltas')::int, 2)) then new.sinal_valor := v; end if;
  return new;
end $$;
drop trigger if exists ag_sinal_auto on ag_agendamentos;
create trigger ag_sinal_auto before insert or update of valor on ag_agendamentos for each row execute function public.ag_sinal_auto();
