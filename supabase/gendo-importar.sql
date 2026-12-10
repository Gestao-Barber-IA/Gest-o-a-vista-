-- Importação de clientes e agenda do Gendo (migração para o Gestão Salão IA).
-- historico: resumo do comportamento do cliente no sistema anterior (visitas, faltas, serviços preferidos, dia e horário preferidos...).
alter table public.ag_clientes add column if not exists historico jsonb;
alter table public.ag_clientes add column if not exists gendo_id text;
create unique index if not exists ag_clientes_gendo_uk on public.ag_clientes (company_id, gendo_id) where gendo_id is not null;
alter table public.ag_agendamentos add column if not exists gendo_id text;
create unique index if not exists ag_agendamentos_gendo_uk on public.ag_agendamentos (company_id, gendo_id) where gendo_id is not null;
-- gendo_importar: pedido de importação feito pelo suporte (ex.: {"desde":"2026-12-09"}); a função apaga o pedido ao terminar.
alter table public.integrations add column if not exists gendo_importar jsonb;
alter table public.integrations add column if not exists gendo_import jsonb;

-- cad_clientes passa a devolver o histórico importado.
CREATE OR REPLACE FUNCTION public.cad_clientes(p_q text, p_off integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company(); dg text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g'); ws text[];
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  if not (coalesce((m->>'dono')::boolean, false) or public.perm_b(m, 'cl_cadastrar') or public.ag_equipe()) then
    raise exception 'perm_negada: ver os clientes' using errcode = '42501';
  end if;
  ws := array(select w from unnest(regexp_split_to_array(lower(public.ag_sem_acento(trim(coalesce(p_q, '')))), '\s+')) w where w <> '' and w !~ '^\d+$');
  return (with base as (
      select c.* from ag_clientes c where c.company_id = cid
        and (length(dg) < 3 or right(c.fone, least(length(dg), 4)) = right(dg, least(length(dg), 4)))
        and not exists (select 1 from unnest(ws) w where lower(public.ag_sem_acento(c.nome || ' ' || coalesce(c.sobrenome, ''))) not like '%' || w || '%')),
    pag as (select * from base order by lower(public.ag_sem_acento(nome)), sobrenome limit 30 offset greatest(0, coalesce(p_off, 0))),
    vis as (select a.cliente_id, count(*) n, max(a.inicio) ult from ag_agendamentos a where a.company_id = cid and a.status = 'finalizado' and a.cliente_id in (select id from pag) group by a.cliente_id)
    select jsonb_build_object('total', (select count(*) from base), 'itens', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'sobrenome', p.sobrenome, 'final', right(p.fone, 4),
        'email', p.email, 'nascimento', p.nascimento, 'obs', p.obs, 'criado_em', p.criado_em, 'verificado', p.verificado_em is not null, 'visitas', coalesce(v.n, 0), 'ultima', v.ult, 'historico', p.historico - 'gendo_ids' - 'importado_em')
        order by lower(public.ag_sem_acento(p.nome)), p.sobrenome) from pag p left join vis v on v.cliente_id = p.id), '[]'::jsonb)));
end $function$;

-- Resumo do comportamento do cliente no sistema anterior (importado do Gendo), para a ficha na agenda.
create or replace function public.ag_cli_antes(p_cliente uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $f$
declare m jsonb := public.perm_minhas(); cid uuid := public.my_company();
begin
  if cid is null or p_cliente is null then return null; end if;
  if not (coalesce((m->>'dono')::boolean, false) or public.perm_b(m, 'cl_historico') or public.ag_equipe()) then return null; end if;
  return (select jsonb_build_object('visitas', h->'visitas', 'faltas', h->'faltas', 'cancelamentos', h->'cancelamentos', 'primeira', h->'primeira', 'ultima', h->'ultima',
      'intervalo_dias', h->'intervalo_dias', 'servicos', h->'servicos', 'dia_semana', h->'dia_semana', 'periodo', h->'periodo', 'horario', h->'horario', 'origem', h->'origem')
    from (select historico h from ag_clientes where id = p_cliente and company_id = cid and historico is not null) x);
end $f$;
grant execute on function public.ag_cli_antes(uuid) to authenticated;
