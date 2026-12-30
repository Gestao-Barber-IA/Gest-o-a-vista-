-- Níveis (temporada = mês) e medalhas de recorde.
-- Nível: pela comissão do mês (serviços + produtos + gorjetas das comandas e, nos dias da AppBarber, pelo faturamento
-- importado). Mesmas regras do card "Seu ganho" (comFor/cmCalc). Os lançamentos do pagamento (pg_lanc) ficam de fora:
-- são acertos de quinzena e repetiriam comissão que já está nas comandas ou nos dias importados.
-- Unidades da mesma barbearia (settings.unidadeDe) contam juntas; a mesma pessoa em duas unidades (mesmo nome) soma.
-- Recordes: o melhor mês de todos os tempos em faturamento, clientes atendidos, produtos vendidos e planos vendidos.

create or replace function public.nv_nome(t text) returns text language sql immutable as $$
  select trim(regexp_replace(replace(regexp_replace(lower(translate(coalesce(t, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '^[0-9.\s]+', ''), '&', 'e'), '[^a-z0-9]+', ' ', 'g'))
$$;

-- Empresas da mesma barbearia (a unidade principal e as que apontam para ela).
create or replace function public.nv_grupo(p_company uuid) returns setof uuid language sql stable security definer set search_path = public as $$
  with r as (select coalesce(nullif(settings::jsonb->>'unidadeDe', '')::uuid, id) raiz from companies where id = p_company)
  select c.id from companies c, r where c.id = r.raiz or nullif(c.settings::jsonb->>'unidadeDe', '')::uuid = r.raiz
$$;

-- Comissão de cada profissional (barber_id) no mês, numa empresa.
create or replace function public.nv_comissao(p_company uuid, p_ym text)
returns table (barber_id text, com numeric) language plpgsql stable security definer set search_path = public as $$
declare
  v_cfg jsonb := coalesce((select settings::jsonb->'com' from companies where id = p_company), '{}');
  v_pct numeric := coalesce((v_cfg->>'pct')::numeric, 0);
  v_ppct numeric := coalesce((v_cfg->>'prodPct')::numeric, 0);
  v_pfix numeric := coalesce((v_cfg->>'prod')::numeric, 0);
  v_tdeb numeric := coalesce((v_cfg->'taxa'->>'deb')::numeric, 0);
  v_tcred numeric := coalesce((v_cfg->'taxa'->>'cred')::numeric, 0);
  v_casa boolean := v_cfg->>'desc' = 'casa';
  v_ini date := (p_ym || '-01')::date;
  v_fim date := ((p_ym || '-01')::date + interval '1 month')::date;
begin
  return query
  with svp as ( -- % por serviço (pelo nome, para os dias importados da AppBarber)
    select nv_nome(s.nome) n, (v_cfg->'svcPct'->>s.id::text)::numeric p from ag_servicos s
    where s.company_id = p_company and coalesce((v_cfg->'svcPct'->>s.id::text)::numeric, 0) > 0
  ), imp as (
    select e.barber_id bid, e.date, e.data d,
      coalesce(nullif(v_cfg->'pctBy'->>e.barber_id, '')::numeric, 0) pb
    from entries e where e.company_id = p_company and e.date >= v_ini and e.date < v_fim
      and e.source not in ('agenda', 'manual', 'ret', 'auto') and coalesce((e.data->>'fat')::numeric, 0) > 0
  ), impc as (
    select i.bid,
      (select case when coalesce(sum((v.value->>1)::numeric), 0) > 0
          then sum((v.value->>1)::numeric * coalesce((select max(p) from svp where svp.n = nv_nome(v.key)), case when i.pb > 0 then i.pb else v_pct end)) / 100
               * ((i.d->>'fat')::numeric - case when v_ppct > 0 then coalesce((i.d->>'prodV')::numeric, 0) else 0 end) / sum((v.value->>1)::numeric)
          else ((i.d->>'fat')::numeric - case when v_ppct > 0 then coalesce((i.d->>'prodV')::numeric, 0) else 0 end) * (case when i.pb > 0 then i.pb else v_pct end) / 100 end
        from jsonb_each(case when jsonb_typeof(i.d->'svc') = 'object' then i.d->'svc' else '{}' end) v where jsonb_typeof(v.value) = 'array') sv,
      case when v_ppct > 0 then coalesce((i.d->>'prodV')::numeric, 0) * v_ppct / 100 else coalesce((i.d->>'prod')::numeric, 0) * v_pfix end pr
    from imp i
  ), cmd as (
    select x.barber_id bid, x.servicos, x.produtos, coalesce(x.valor, 0) valor,
      coalesce((x.pagamento->>'gorjeta')::numeric, 0) gorj, x.pagamento pg,
      coalesce(nullif(v_cfg->'pctBy'->>x.barber_id, '')::numeric, 0) pb
    from ag_agendamentos x
    where x.company_id = p_company and x.status = 'finalizado'
      and (x.inicio at time zone 'America/Sao_Paulo')::date >= v_ini and (x.inicio at time zone 'America/Sao_Paulo')::date < v_fim
      and (coalesce(x.ab_id, '') like 'aberta:%' or not exists (select 1 from imp i where i.bid = x.barber_id and i.date = (x.inicio at time zone 'America/Sao_Paulo')::date))
  ), cmdf as (
    select c.*,
      (select coalesce(sum(coalesce((s->>'preco')::numeric, 0)), 0) from jsonb_array_elements(coalesce(c.servicos, '[]')) s)
      + (select coalesce(sum(coalesce((p->>'preco')::numeric, 0) * coalesce(nullif(p->>'qtd', '')::numeric, 1)), 0) from jsonb_array_elements(coalesce(c.produtos, '[]')) p) bruto,
      (select coalesce(sum(coalesce((t->>'valor')::numeric, 0) * case t->>'forma' when 'debito' then v_tdeb when 'credito' then v_tcred else 0 end / 100), 0)
         from jsonb_array_elements(case when jsonb_typeof(c.pg->'partes') = 'array' and jsonb_array_length(c.pg->'partes') > 0 then c.pg->'partes'
           when c.pg->>'forma' is not null then jsonb_build_array(jsonb_build_object('forma', c.pg->>'forma', 'valor', c.valor)) else '[]' end) t) taxa
    from cmd c
  ), cmdv as (
    select
      (case when v_casa or c.bruto <= 0 then 1 else least(1, greatest(0, c.valor / c.bruto)) end)
        * (case when c.valor + c.gorj > 0 then greatest(0, 1 - c.taxa / (c.valor + c.gorj)) else 1 end) f, c.*
    from cmdf c
  ), cmdc as (
    select c.bid,
      round((select coalesce(sum(
          case when coalesce(s->>'pacote', '') not in ('', 'false', 'null') then case when s->>'pac_sem_com' = 'true' then 0 else coalesce((s->>'pac_valor')::numeric, 0) end
               else coalesce((s->>'preco')::numeric, 0) * c.f end
          * case when coalesce((v_cfg->'svcPct'->>(s->>'id'))::numeric, 0) > 0 then (v_cfg->'svcPct'->>(s->>'id'))::numeric when c.pb > 0 then c.pb else v_pct end / 100), 0)
        from jsonb_array_elements(coalesce(c.servicos, '[]')) s), 2)
      + round((select coalesce(sum(case
          when coalesce((v_cfg->'prodPctBy'->>(p->>'id'))::numeric, -1) > 0 then coalesce((p->>'preco')::numeric, 0) * coalesce(nullif(p->>'qtd', '')::numeric, 1) * c.f * (v_cfg->'prodPctBy'->>(p->>'id'))::numeric / 100
          when (v_cfg->'prodPctBy'->>(p->>'id'))::numeric = 0 then 0
          when v_ppct > 0 then coalesce((p->>'preco')::numeric, 0) * coalesce(nullif(p->>'qtd', '')::numeric, 1) * c.f * v_ppct / 100
          else coalesce(nullif(p->>'qtd', '')::numeric, 1) * v_pfix end), 0)
        from jsonb_array_elements(coalesce(c.produtos, '[]')) p), 2)
      + c.gorj v
    from cmdv c
  ), tudo as (
    select bid, coalesce(sv, 0) + pr v from impc union all select bid, v from cmdc
  )
  select t.bid, round(sum(t.v), 2) from tudo t group by t.bid;
end $$;

-- Painel: nível de cada profissional no mês (pessoas da barbearia toda) e os recordistas de todos os tempos.
-- Qualquer pessoa da equipe vê (a moldura e as medalhas são públicas na barbearia); o valor da comissão só vai
-- para o gestor e para o próprio profissional. Os outros recebem só o nível e as estrelas.
create or replace function public.nv_painel(p_ym text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  cid uuid := public.my_company(); gest boolean := public.is_gestor(); meu text; res jsonb;
begin
  if cid is null then raise exception 'perm_negada' using errcode = '42501'; end if;
  if p_ym !~ '^\d{4}-\d{2}$' then raise exception 'mes_invalido'; end if;
  select p.barber_id into meu from profiles p where p.id = auth.uid();
  with g as (select nv_grupo(cid) id),
  bs as (select b.id, b.company_id, b.name, b.photo, b.active, nv_nome(b.name) k from barbers b join g on g.id = b.company_id
    where coalesce(b.role, '') not ilike '%recep%' and b.name !~* 'recep' and b.ranking is distinct from false), -- fora do ranking (ex.: o dono) fica fora dos níveis
  com as (select c.barber_id, c.com from g, lateral nv_comissao(g.id, p_ym) c),
  pes as (
    select bs.k,
      (array_agg(bs.name order by (bs.company_id = cid) desc, bs.active desc))[1] nome,
      (array_agg(bs.photo order by (bs.company_id = cid) desc, (bs.photo is not null) desc, bs.active desc))[1] foto,
      array_agg(bs.id) ids, bool_or(bs.active) ativo,
      coalesce(sum(com.com), 0) com
    from bs left join com on com.barber_id = bs.id group by bs.k
  ),
  mes as ( -- números de cada mês por pessoa (para os recordes)
    select bs.k, to_char(e.date, 'YYYY-MM') ym,
      sum(coalesce((e.data->>'fat')::numeric, 0)) fat, sum(coalesce((e.data->>'cli')::numeric, 0)) cli,
      sum(coalesce((e.data->>'prod')::numeric, 0)) prod, sum(coalesce((e.data->>'planos')::numeric, 0)) planos
    from entries e join bs on bs.id = e.barber_id
    where e.source not in ('ret', 'auto') and e.date < date_trunc('month', now() at time zone 'America/Sao_Paulo')::date + interval '1 month'
    group by 1, 2
  ),
  pv as (select bs.k, to_char(v.vendido_em at time zone 'America/Sao_Paulo', 'YYYY-MM') ym, count(*) n
    from ag_pacote_vendas v join bs on bs.id = v.barber_id where coalesce(v.status, '') not in ('cancelado', 'cancelada') group by 1, 2),
  mm as (select coalesce(m.k, pv.k) k, coalesce(m.ym, pv.ym) ym, coalesce(m.fat, 0) fat, coalesce(m.cli, 0) cli, coalesce(m.prod, 0) prod,
      coalesce(m.planos, 0) + coalesce(pv.n, 0) planos from mes m full join pv on pv.k = m.k and pv.ym = m.ym),
  rec as (
    select ind, k, ym, v from (
      select 'fat' ind, k, ym, fat v, row_number() over (order by fat desc, ym) r from mm where fat > 0
      union all select 'cli', k, ym, cli, row_number() over (order by cli desc, ym) from mm where cli > 0
      union all select 'prod', k, ym, prod, row_number() over (order by prod desc, ym) from mm where prod > 0
      union all select 'planos', k, ym, planos, row_number() over (order by planos desc, ym) from mm where planos > 0
    ) t where r = 1
  )
  select jsonb_build_object('ym', p_ym,
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('k', p.k, 'nome', p.nome, 'foto', p.foto, 'ids', p.ids, 'ativo', p.ativo,
        'com', case when gest or meu = any(p.ids) then p.com end, 'nivel', floor(p.com / 1000)::int, 'estrelas', least(4, floor((p.com - floor(p.com / 1000) * 1000) / 250)::int))
      order by p.com desc) from pes p where p.ativo or p.com > 0), '[]'),
    'recordes', coalesce((select jsonb_agg(jsonb_build_object('ind', r.ind, 'k', r.k, 'nome', (select nome from pes where pes.k = r.k), 'ym', r.ym, 'v', r.v)) from rec r), '[]'))
  into res;
  return res;
end $$;

revoke all on function public.nv_comissao(uuid, text) from public, anon, authenticated;
revoke all on function public.nv_grupo(uuid) from public, anon, authenticated;
grant execute on function public.nv_painel(text) to authenticated;
