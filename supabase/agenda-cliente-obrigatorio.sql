-- Horário marcado pela equipe só com cliente cadastrado: nome, sobrenome e WhatsApp válido (celular com DDD).
-- Acaba com o "Sem cadastro" usado como bloqueio disfarçado. Horários antigos sem cadastro continuam editáveis.
create or replace function public.ag_whats_ok(f text) returns boolean language sql immutable as $$
  select coalesce(f, '') ~ '^[1-9][1-9]9[0-9]{8}$' and right(f, 8) !~ '^([0-9])\1{7}$' and right(f, 8) not in ('12345678', '87654321')
$$;

CREATE OR REPLACE FUNCTION public.ag_cliente_novo(p_nome text, p_sobrenome text, p_fone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); f text := regexp_replace(coalesce(p_fone, ''), '\D', '', 'g'); c ag_clientes;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  perform public.perm_exigir(m, 'cl_cadastrar', 'cadastrar cliente');
  if length(f) > 11 and left(f, 2) = '55' then f := substr(f, 3); end if;
  if not public.ag_whats_ok(f) then raise exception 'whats_invalido'; end if;
  if coalesce(trim(p_nome), '') = '' or coalesce(trim(p_sobrenome), '') = '' then raise exception 'nome_sobrenome'; end if;
  select * into c from ag_clientes where company_id = cid and fone = f;
  if not found then
    insert into ag_clientes (company_id, nome, sobrenome, fone) values (cid, left(trim(p_nome), 40), left(trim(coalesce(p_sobrenome, '')), 60), f) returning * into c;
    perform public.ag_log_add(cid, null, null, 'cadastrou cliente', trim(c.nome || ' ' || c.sobrenome) || ' · final ' || right(f, 4));
  end if;
  return public.ag_cli_vis(c, m);
end $function$;

-- Completar o cadastro na hora de marcar (sobrenome e/ou WhatsApp que faltam ou estão errados).
create or replace function public.ag_cliente_completar(p_cliente uuid, p_sobrenome text, p_fone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); c ag_clientes; f text := regexp_replace(coalesce(p_fone, ''), '\D', '', 'g');
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (coalesce((m->>'dono')::boolean, false) or public.perm_b(m, 'cl_cadastrar') or public.ag_equipe()) then raise exception 'perm_negada: completar cadastro' using errcode = '42501'; end if;
  select * into c from ag_clientes where id = p_cliente and company_id = cid;
  if not found then raise exception 'cliente_nao_encontrado'; end if;
  if length(f) > 11 and left(f, 2) = '55' then f := substr(f, 3); end if;
  if coalesce(trim(c.sobrenome), '') = '' then
    if coalesce(trim(p_sobrenome), '') = '' then raise exception 'nome_sobrenome'; end if;
    update ag_clientes set sobrenome = left(trim(p_sobrenome), 60) where id = c.id;
  end if;
  if not public.ag_whats_ok(regexp_replace(coalesce(c.fone, ''), '\D', '', 'g')) then
    if not public.ag_whats_ok(f) then raise exception 'whats_invalido'; end if;
    if exists (select 1 from ag_clientes where company_id = cid and fone = f and id <> c.id) then raise exception 'whats_em_uso'; end if;
    update ag_clientes set fone = f where id = c.id;
  end if;
  select * into c from ag_clientes where id = p_cliente;
  perform public.ag_log_add(cid, null, null, 'completou cadastro', trim(c.nome || ' ' || coalesce(c.sobrenome, '')) || ' · final ' || right(coalesce(c.fone, ''), 4));
  return public.ag_cli_vis(c, m);
end $$;
revoke all on function public.ag_cliente_completar(uuid, text, text) from public, anon;
grant execute on function public.ag_cliente_completar(uuid, text, text) to authenticated;

create or replace function public.ag_cliente_obrig_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare c ag_clientes;
begin
  if auth.uid() is null or coalesce(new.origem, '') <> 'equipe' then return new; end if;
  if tg_op = 'UPDATE' and (new.cliente_id is not distinct from old.cliente_id or (old.cliente_id is null and new.cliente_id is null)) then return new; end if;
  if new.cliente_id is null then raise exception 'cliente_obrigatorio' using errcode = '42501'; end if;
  select * into c from ag_clientes where id = new.cliente_id;
  if coalesce(trim(c.nome), '') = '' or coalesce(trim(c.sobrenome), '') = '' then raise exception 'cliente_incompleto: sobrenome' using errcode = '42501'; end if;
  if not public.ag_whats_ok(regexp_replace(coalesce(c.fone, ''), '\D', '', 'g')) then raise exception 'cliente_incompleto: whatsapp' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists ag_cliente_obrig on ag_agendamentos;
create trigger ag_cliente_obrig before insert or update of cliente_id on ag_agendamentos for each row execute function public.ag_cliente_obrig_trg();
