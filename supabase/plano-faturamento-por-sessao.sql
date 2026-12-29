-- Faturamento dos planos mensais (opção 2): o plano fatura por sessão feita (preço ÷ sessões), para o profissional que atendeu.
-- Os planos vendidos na AppBarber (até 22/12/2026) já contaram inteiros na venda: ficam marcados com regras.fat_venda e as sessões deles seguem a R$ 0.
update public.ag_pacote_vendas set regras = coalesce(regras, '{}'::jsonb) || '{"fat_venda": true}'::jsonb
  where vendido_em < '2026-12-23 03:00+00' and not coalesce((regras->>'fat_venda')::boolean, false);
CREATE OR REPLACE FUNCTION public.ag_lancar_dia(p_company uuid, p_barber text, p_dia date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare res jsonb; n int;
begin
  if exists (select 1 from public.integrations i where i.company_id = p_company and coalesce(i.est_code, '') <> '') then return; end if;
  select count(*) into n from public.ag_agendamentos a where a.company_id = p_company and a.barber_id = p_barber and a.status = 'finalizado' and (a.inicio at time zone 'America/Sao_Paulo')::date = p_dia;
  if n = 0 then delete from public.entries where id = 'ag_' || p_barber || '_' || p_dia; return; end if;
  with ag as (select * from public.ag_agendamentos a where a.company_id = p_company and a.barber_id = p_barber and a.status = 'finalizado' and (a.inicio at time zone 'America/Sao_Paulo')::date = p_dia),
       sv as (select s->>'nome' nome, coalesce((s->>'preco')::numeric, 0) preco from ag, jsonb_array_elements(ag.servicos) s),
       pr as (select coalesce((p->>'qtd')::numeric, 1) qtd, coalesce((p->>'preco')::numeric, 0) preco from ag, jsonb_array_elements(ag.produtos) p),
       nomes as (select nome, count(*) q, sum(preco) v from sv where coalesce(nome, '') <> '' group by nome),
       pg as (select '@' || coalesce(x->>'forma', '') || '|' || coalesce(x->>'maq', '') || '|' || coalesce(x->>'band', '') || '|' || coalesce(nullif(x->>'parcelas', ''), '1') k,
                     sum(coalesce(nullif(x->>'valor', '')::numeric, 0)) v
              from ag, jsonb_array_elements(public.ag_pag_partes(coalesce(ag.pagamento, '{}'), ag.valor)) x
              where coalesce(x->>'forma', '') <> '' group by 1),
       -- Plano mensal: cada sessão feita fatura preço ÷ sessões para quem atendeu (a venda em si não entra no faturamento).
       -- Planos vendidos na AppBarber (regras.fat_venda) já entraram inteiros no dia da venda: as sessões deles ficam a R$ 0.
       pac as (select coalesce(sum(round(v.preco / nullif(v.sessoes, 0), 2)), 0) v from public.ag_pacote_usos u join ag on ag.id = u.agendamento_id
              join public.ag_pacote_vendas v on v.id = u.venda_id where not coalesce((v.regras->>'fat_venda')::boolean, false) and p_dia >= date '2026-12-23')  -- até 22/12 o faturamento veio da AppBarber
  select jsonb_strip_nulls(jsonb_build_object(
      'fat', round((select sum(valor) from ag) + (select v from pac), 2),
      'pacV', nullif(round((select v from pac), 2), 0),
      'serv', (select count(*) from sv),
      'servV', round((select coalesce(sum(preco), 0) from sv), 2),
      'cli', (select count(distinct coalesce(cliente_id::text, nullif(cliente_fone, ''), cliente_nome)) from ag),
      'prod', (select coalesce(sum(qtd), 0) from pr),
      'prodV', round((select coalesce(sum(qtd * preco), 0) from pr), 2),
      'comanda', round((select max(valor) from ag), 2),
      'hOcup', round((select sum(extract(epoch from (fim - inicio))) / 3600 from ag)::numeric, 2),
      'svc', (select jsonb_object_agg(nome, jsonb_build_array(q, round(v, 2))) from nomes),
      'pag', (select jsonb_object_agg(k, round(v, 2)) from pg where v > 0)))
    into res;
  insert into public.entries (id, company_id, barber_id, date, data, source, updated_at)
    values ('ag_' || p_barber || '_' || p_dia, p_company, p_barber, p_dia, res, 'agenda', now())
    on conflict (barber_id, date, source) do update set data = excluded.data, updated_at = now();
end $function$;
