-- Origem pelo link do profissional: o web app grava em link_prof o profissional do link que o cliente abriu.
alter table public.ag_agendamentos add column if not exists link_prof text;

-- Resumo dos agendamentos feitos pelo web app num período (pela data em que o cliente marcou).
-- Dono vê todos (por link de profissional e pelo link geral); o profissional vê só os do link dele.
create or replace function public.ag_links_resumo(p_ini timestamptz, p_fim timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company(); bid text := public.my_barber(); dono boolean := public.is_gestor();
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('link', x.link_prof, 'qtd', x.qtd, 'valor', x.valor, 'feitos', x.feitos, 'clientes', x.clientes))
    from (select a.link_prof, count(*) qtd, coalesce(sum(a.valor) filter (where a.status = 'finalizado'), 0) valor,
                 count(*) filter (where a.status = 'finalizado') feitos, count(distinct a.cliente_id) clientes
          from ag_agendamentos a
          where a.company_id = cid and a.origem = 'app' and a.criado_em >= p_ini and a.criado_em < p_fim
            and a.status not in ('cancelado')
            and (dono or (bid is not null and a.link_prof = bid))
          group by a.link_prof) x), '[]'::jsonb);
end $$;
revoke all on function public.ag_links_resumo(timestamptz, timestamptz) from public, anon;
grant execute on function public.ag_links_resumo(timestamptz, timestamptz) to authenticated;

-- Ranking "quem mais trouxe clientes pelo link": toda a equipe vê (só contagens, sem valores).
create or replace function public.ag_links_ranking(p_ini timestamptz, p_fim timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid uuid := public.my_company();
begin
  if cid is null then raise exception 'sem_empresa'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('link', x.link_prof, 'clientes', x.clientes, 'qtd', x.qtd, 'feitos', x.feitos))
    from (select a.link_prof, count(distinct coalesce(a.cliente_id::text, a.cliente_fone, a.id::text)) clientes, count(*) qtd,
                 count(*) filter (where a.status = 'finalizado') feitos
          from ag_agendamentos a
          where a.company_id = cid and a.origem = 'app' and a.link_prof is not null
            and a.criado_em >= p_ini and a.criado_em < p_fim and a.status not in ('cancelado')
          group by a.link_prof) x), '[]'::jsonb);
end $$;
revoke all on function public.ag_links_ranking(timestamptz, timestamptz) from public, anon;
grant execute on function public.ag_links_ranking(timestamptz, timestamptz) to authenticated;
