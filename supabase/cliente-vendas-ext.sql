-- Vendas para este cliente também com o que veio da AppBarber (Nova América): produtos das comandas da AppBarber
-- (ag_historico_ext.produtos, enviados pela sincronização) e serviços das visitas (ag_historico_ext.visitas).
-- E um resumo em texto para o aviso de chegada no WhatsApp do profissional (as duas unidades).
alter table ag_historico_ext add column if not exists produtos jsonb;

-- Mesma chave de telefone do servidor (chaveFone): DDD + 8 dígitos, sem 55 e sem o 9 da frente.
create or replace function public.ag_fone_key(f text) returns text language sql immutable as $$
  select right(case when length(d2) = 11 then substr(d2, 1, 2) || substr(d2, 4) else d2 end, 10)
  from (select ltrim(case when length(d) > 11 and left(d, 2) = '55' then substr(d, 3) else d end, '0') d2
        from (select regexp_replace(coalesce(f, ''), '\D', '', 'g') d) a) b
$$;

-- Nome de serviço sem o número da frente ("1.1 Corte Tradicional" → "corte tradicional").
create or replace function public.ag_svc_base(n text) returns text language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(lower(coalesce(n, '')), '^\s*\d+(\.\d+)*\s*[-.)]?\s*', ''), '\s+', ' ', 'g'))
$$;

-- Dados do cliente: { p: produtos, s: serviços } juntando a agenda própria e a AppBarber.
create or replace function public.ag_vendas_dados(cid uuid, p_cliente uuid, f text, p_excluir uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with ags as (
    select a.id, a.inicio, a.barber_id, a.produtos, a.servicos from ag_agendamentos a
    where a.company_id = cid and a.status = 'finalizado' and a.inicio >= now() - interval '730 days'
      and ((p_cliente is not null and a.cliente_id = p_cliente) or (coalesce(f, '') <> '' and a.cliente_fone = f)) and a.id is distinct from p_excluir),
  ext as (select h.visitas, h.produtos from ag_historico_ext h where h.company_id = cid and coalesce(f, '') <> '' and h.fone_key = public.ag_fone_key(f) limit 1),
  pr as (
    select lower(btrim(x.v->>'nome')) k, x.v->>'id' id, x.v->>'nome' nome, a.inicio, a.barber_id::text bid, null::text prof, a.id::text ag, greatest(1, coalesce((x.v->>'qtd')::numeric, 1)) q
      from ags a, jsonb_array_elements(case when jsonb_typeof(a.produtos) = 'array' then a.produtos else '[]'::jsonb end) x(v) where coalesce(x.v->>'nome', '') <> ''
    union all
    select lower(btrim(x.v->>1)), null, x.v->>1, ((x.v->>0) || 'T12:00:00-03:00')::timestamptz, null, x.v->>3, 'ab' || (x.v->>0) || (x.v->>1), greatest(1, coalesce((x.v->>2)::numeric, 1))
      from ext e, jsonb_array_elements(case when jsonb_typeof(e.produtos) = 'array' then e.produtos else '[]'::jsonb end) x(v)
      where coalesce(x.v->>1, '') <> '' and (x.v->>0) ~ '^\d{4}-\d{2}-\d{2}$'),
  sv as (
    select public.ag_svc_base(x.v->>'nome') k, x.v->>'id' id, x.v->>'nome' nome, a.inicio, a.barber_id::text bid, null::text prof, a.id::text ag, coalesce((x.v->>'extra')::boolean, false) ex
      from ags a, jsonb_array_elements(case when jsonb_typeof(a.servicos) = 'array' then a.servicos else '[]'::jsonb end) x(v) where coalesce(x.v->>'nome', '') <> ''
    union all
    select public.ag_svc_base(s.nome), null, btrim(regexp_replace(s.nome, '^\s*\d+(\.\d+)*\s*[-.)]?\s*', '')), ((x.v->>0) || 'T12:00:00-03:00')::timestamptz, null, x.v->>2, 'ab' || (x.v->>0), false
      from ext e, jsonb_array_elements(case when jsonb_typeof(e.visitas) = 'array' then e.visitas else '[]'::jsonb end) x(v),
        regexp_split_to_table(coalesce(x.v->>3, ''), '\s*\+\s*') s(nome)
      where btrim(s.nome) <> '' and (x.v->>0) ~ '^\d{4}-\d{2}-\d{2}$' and (x.v->>0)::date >= current_date - 730)
  select jsonb_build_object(
    'p', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'ultima', ultima, 'vezes', vezes, 'qtd', qtd, 'barber_id', bid, 'prof', prof) order by ultima desc) from (
      select k, (array_agg(id order by inicio desc))[1] id, (array_agg(nome order by inicio desc))[1] nome, max(inicio) ultima, count(distinct ag) vezes, sum(q) qtd,
        (array_agg(bid order by inicio desc))[1] bid, (array_agg(prof order by inicio desc))[1] prof from pr group by k) t), '[]'::jsonb),
    's', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'ultima', ultima, 'vezes', vezes, 'extra', ex, 'barber_id', bid, 'prof', prof) order by ultima desc) from (
      select k, (array_agg(id order by inicio desc))[1] id, (array_agg(nome order by inicio desc))[1] nome, max(inicio) ultima, count(distinct ag) vezes, bool_or(ex) ex,
        (array_agg(bid order by inicio desc))[1] bid, (array_agg(prof order by inicio desc))[1] prof from sv group by k) t), '[]'::jsonb))
$$;

create or replace function public.ag_cli_vendas(p_cliente uuid, p_ag uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company(); f text;
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if p_ag is not null then select nullif(cliente_fone, '') into f from ag_agendamentos where id = p_ag and company_id = cid; end if;
  if f is null and p_cliente is not null then select nullif(fone, '') into f from ag_clientes where id = p_cliente and company_id = cid; end if;
  if p_cliente is null and f is null then return jsonb_build_object('p', '[]'::jsonb, 's', '[]'::jsonb, 'top', '[]'::jsonb); end if;
  return public.ag_vendas_dados(cid, p_cliente, f, p_ag) || jsonb_build_object('top', coalesce((select jsonb_agg(id order by n desc) from (
      select x.v->>'id' id, count(*) n from ag_agendamentos a, jsonb_array_elements(case when jsonb_typeof(a.produtos) = 'array' then a.produtos else '[]'::jsonb end) x(v)
      where a.company_id = cid and a.status = 'finalizado' and a.inicio >= now() - interval '90 days' and x.v->>'id' is not null group by 1 order by 2 desc limit 15) t), '[]'::jsonb));
end $$;
revoke all on function public.ag_cli_vendas(uuid, uuid) from public, anon;
grant execute on function public.ag_cli_vendas(uuid, uuid) to authenticated;
revoke all on function public.ag_vendas_dados(uuid, uuid, text, uuid) from public, anon, authenticated;

-- Resumo curto para o WhatsApp do profissional (aviso de chegada). Vazio se não houver nada para dizer.
create or replace function public.ag_vendas_resumo(cid uuid, f text, p_cliente uuid default null, p_excluir uuid default null) returns text
language plpgsql stable security definer set search_path = public as $$
declare d jsonb := public.ag_vendas_dados(cid, p_cliente, f, p_excluir); st jsonb; trad text[]; combo text[];
  lp text; lx text; ln text; feitosS text[]; feitosP text[];
begin
  select settings into st from companies where id = cid;
  select coalesce(array_agg(public.ag_svc_base(x)), '{}') into trad from jsonb_array_elements_text(case when jsonb_typeof(st->'extraTrad') = 'array' then st->'extraTrad' else '[]'::jsonb end) x;
  select coalesce(array_agg(public.ag_svc_base(x)), '{}') into combo from jsonb_object_keys(case when jsonb_typeof(st->'extraCombo') = 'object' then st->'extraCombo' else '{}'::jsonb end) x;
  -- Produtos que já comprou (até 3): há quantos dias e se já pode oferecer de novo (30 dias).
  select string_agg(x->>'nome' || ' (há ' || g || ' dia' || case when g = 1 then '' else 's' end || case when g >= 30 then ' ✅ pode oferecer de novo' else '' end || ')', ' · ' order by ord)
    into lp from (select x, ord, greatest(0, current_date - ((x->>'ultima')::timestamptz at time zone 'America/Sao_Paulo')::date) g
      from jsonb_array_elements(d->'p') with ordinality t(x, ord) order by ord limit 3) a;
  -- Extras já feitos (até 3).
  select string_agg(x->>'nome' || ' (há ' || g || ' dia' || case when g = 1 then '' else 's' end || ')', ' · ' order by ord)
    into lx from (select x, ord, greatest(0, current_date - ((x->>'ultima')::timestamptz at time zone 'America/Sao_Paulo')::date) g
      from jsonb_array_elements(d->'s') with ordinality t(x, ord)
      where coalesce((x->>'extra')::boolean, false) or not (public.ag_svc_base(x->>'nome') = any(trad)) order by ord limit 3) a;
  select coalesce(array_agg(public.ag_svc_base(x->>'nome')), '{}') into feitosS from jsonb_array_elements(d->'s') x;
  select coalesce(array_agg(lower(btrim(x->>'nome'))), '{}') into feitosP from jsonb_array_elements(d->'p') x;
  -- Ainda não vendido: 3 extras (agenda própria + serviços da AppBarber) e 3 produtos mais vendidos da casa (90 dias).
  select string_agg(n, ', ') into ln from (
    (select n from (select distinct on (public.ag_svc_base(n)) btrim(regexp_replace(n, '^\s*\d+(\.\d+)*\s*[-.)]?\s*', '')) n, public.ag_svc_base(n) k from (
        select s.nome n from ag_servicos s where s.company_id = cid and s.ativo is not false
        union all select x->>'nome' from integrations i, jsonb_array_elements(case when jsonb_typeof(i.ab_services) = 'array' then i.ab_services else '[]'::jsonb end) x where i.company_id = cid) u
      where coalesce(n, '') <> '' and not (public.ag_svc_base(n) = any(trad)) and not (public.ag_svc_base(n) = any(combo)) and not exists (select 1 from unnest(feitosS) fs where fs like '%' || public.ag_svc_base(n) || '%') -- combo feito ("Corte & Sobrancelha") já conta a sobrancelha
        and public.ag_svc_base(n) !~ '(combo|&| e corte| e barba)') q
      order by (select count(*) from ag_historico_ext h, jsonb_array_elements(case when jsonb_typeof(h.visitas) = 'array' then h.visitas else '[]'::jsonb end) v
                 where h.company_id = cid and (v->>0) >= to_char(current_date - 90, 'YYYY-MM-DD') and public.ag_svc_base(v->>3) like '%' || q.k || '%')
             + (select count(*) from ag_agendamentos a, jsonb_array_elements(case when jsonb_typeof(a.servicos) = 'array' then a.servicos else '[]'::jsonb end) x
                 where a.company_id = cid and a.status = 'finalizado' and a.inicio >= now() - interval '90 days' and public.ag_svc_base(x->>'nome') = q.k) desc, k limit 3)
    union all
    (select n from (select nome n, count(*) c from (
        select x.v->>'nome' nome from ag_agendamentos a, jsonb_array_elements(case when jsonb_typeof(a.produtos) = 'array' then a.produtos else '[]'::jsonb end) x(v)
          where a.company_id = cid and a.status = 'finalizado' and a.inicio >= now() - interval '90 days'
        union all select x.v->>1 from ag_historico_ext h, jsonb_array_elements(case when jsonb_typeof(h.produtos) = 'array' then h.produtos else '[]'::jsonb end) x(v)
          where h.company_id = cid and (x.v->>0) >= to_char(current_date - 90, 'YYYY-MM-DD')) u
      where coalesce(nome, '') <> '' and not (lower(btrim(nome)) = any(feitosP)) group by nome order by 2 desc limit 3) q)) z;
  return nullif(concat_ws(E'\n',
    case when lp is not null then '🛍️ Já comprou: ' || lp end,
    case when lx is not null then '✂️ Extras que já fez: ' || lx end,
    case when ln is not null then '💡 Ainda não vendido para ele: ' || ln end), '');
end $$;
revoke all on function public.ag_vendas_resumo(uuid, text, uuid, uuid) from public, anon, authenticated;

-- Aviso de chegada (agenda própria): leva o resumo de vendas junto.
create or replace function ag_chegou_avisar() returns trigger language plpgsql security definer set search_path = public as $$
declare fone text; servs text; hoje date := (now() at time zone 'America/Sao_Paulo')::date; quem text; res text;
begin
  if new.status <> 'chegou' or (tg_op = 'UPDATE' and old.status = 'chegou') or new.aviso_chegada_em is not null then return null; end if;
  if (new.inicio at time zone 'America/Sao_Paulo')::date <> hoje or new.barber_id is null then return null; end if;
  select p.barber_id into quem from profiles p where p.id = auth.uid();
  if quem is not null and quem = new.barber_id then return null; end if;
  if exists (select 1 from ag_agendamentos x where x.company_id = new.company_id and x.barber_id = new.barber_id and x.id <> new.id
      and x.cliente_fone = new.cliente_fone and coalesce(new.cliente_fone, '') <> '' and x.aviso_chegada_em > now() - interval '15 minutes') then
    update ag_agendamentos set aviso_chegada_em = now() where id = new.id; return null;
  end if;
  select regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') into fone from profiles p
    where p.barber_id = new.barber_id and coalesce(p.status, 'ativo') = 'ativo' and coalesce(p.phone, '') <> '' limit 1;
  if fone is null or length(fone) < 10 then return null; end if;
  select string_agg(nullif(trim(e.v->>'nome'), ''), ' + ' order by e.o) into servs from jsonb_array_elements(case when jsonb_typeof(new.servicos) = 'array' then new.servicos else '[]'::jsonb end) with ordinality e(v, o);
  begin res := public.ag_vendas_resumo(new.company_id, new.cliente_fone, new.cliente_id, new.id); exception when others then res := null; end;
  insert into wa_saida (company_id, fone, texto) values (new.company_id, fone,
    '✅ ' || coalesce(nullif(split_part(trim(coalesce(new.cliente_nome, '')), ' ', 1), ''), 'Seu cliente') || ' chegou para o horário das '
    || replace(to_char(new.inicio at time zone 'America/Sao_Paulo', 'HH24:MI'), ':', 'h')
    || coalesce(' (' || servs || ')', '') || '. Marcado como No local na recepção.' || coalesce(E'\n\n' || res, ''));
  update ag_agendamentos set aviso_chegada_em = now() where id = new.id;
  return null;
end $$;
