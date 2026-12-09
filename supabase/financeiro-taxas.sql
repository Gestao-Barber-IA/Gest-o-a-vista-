-- Financeiro, parte 3: taxas da maquininha.
-- 1) A comanda do sistema guarda, em cada pagamento no cartão (ou Pix na máquina), a maquininha e a bandeira.
-- 2) O lançamento automático do dia (agenda própria) leva o total por forma de pagamento (entries.data.pag),
--    no mesmo formato que a sincronização da AppBarber manda. O relatório de taxas lê dali.
-- 3) A recepção vê a lista das maquininhas e bandeiras (sem as taxas) para escolher na comanda.
-- Pode rodar mais de uma vez.

create or replace function public.ag_pag_norm(pag jsonb, total numeric) returns jsonb language plpgsql immutable set search_path = public as $$
declare v_gor numeric := round(greatest(0, coalesce(nullif(pag->>'gorjeta', '')::numeric, 0)), 2); v_partes jsonb := '[]'; x jsonb; v_soma numeric := 0; v_val numeric; v_f text; v_parc int;
  v_maq text; v_band text;
begin
  if v_gor > 5000 then raise exception 'gorjeta_invalida'; end if;
  for x in select * from jsonb_array_elements(public.ag_pag_partes(coalesce(pag, '{}') || jsonb_build_object('gorjeta', v_gor), total)) loop
    v_f := coalesce(x->>'forma', ''); v_val := round(coalesce(nullif(x->>'valor', '')::numeric, 0), 2);
    if v_f not in ('pix', 'dinheiro', 'debito', 'credito') then raise exception 'forma_pagamento'; end if;
    if v_val <= 0 then continue; end if;
    v_parc := case when v_f = 'credito' then least(12, greatest(1, coalesce(nullif(x->>'parcelas', '')::int, 1))) else 1 end;
    -- Maquininha (id do cadastro) e bandeira: só no cartão e no Pix.
    v_maq := case when v_f in ('debito', 'credito', 'pix') then nullif(left(btrim(coalesce(x->>'maq', '')), 40), '') end;
    v_band := case when v_f in ('debito', 'credito') then nullif(left(btrim(coalesce(x->>'band', '')), 30), '') end;
    v_partes := v_partes || jsonb_build_array(jsonb_build_object('forma', v_f, 'valor', v_val)
      || case when v_parc > 1 then jsonb_build_object('parcelas', v_parc) else '{}' end
      || case when v_maq is not null then jsonb_build_object('maq', v_maq) else '{}' end
      || case when v_band is not null then jsonb_build_object('band', v_band) else '{}' end);
    v_soma := v_soma + v_val;
  end loop;
  if jsonb_array_length(v_partes) = 0 then
    if coalesce(total, 0) + v_gor = 0 and coalesce(pag->>'forma', '') in ('pix', 'dinheiro', 'debito', 'credito') then
      return jsonb_build_object('forma', pag->>'forma', 'partes', '[]'::jsonb, 'gorjeta', 0);
    end if;
    raise exception 'forma_pagamento';
  end if;
  if abs(v_soma - (coalesce(total, 0) + v_gor)) > 0.05 then raise exception 'pagamento_soma: %', coalesce(total, 0) + v_gor; end if;
  return jsonb_strip_nulls(jsonb_build_object('forma', case when jsonb_array_length(v_partes) > 1 then 'misto' else v_partes->0->>'forma' end, 'partes', v_partes, 'gorjeta', v_gor,
    'recebido', nullif(round(coalesce(nullif(pag->>'recebido', '')::numeric, 0), 2), 0), 'troco', nullif(round(coalesce(nullif(pag->>'troco', '')::numeric, 0), 2), 0)));
end $$;

-- Lançamento automático do dia: igual ao anterior, mais "pag" = total recebido por forma de pagamento
-- (chave "@forma|maquininha|bandeira|parcelas"; inclui a gorjeta, porque a taxa da máquina incide sobre ela também).
create or replace function public.ag_lancar_dia(p_company uuid, p_barber text, p_dia date) returns void language plpgsql security definer set search_path = public as $$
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
              where coalesce(x->>'forma', '') <> '' group by 1)
  select jsonb_strip_nulls(jsonb_build_object(
      'fat', round((select sum(valor) from ag), 2),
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
end $$;
revoke all on function public.ag_lancar_dia(uuid, text, date) from public, anon, authenticated;

-- Maquininhas ativas e as bandeiras de cada uma (sem as taxas), para quem fecha a comanda.
create or replace function public.fin_maquinas_resumo() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.nome,
      'bandeiras', coalesce((select jsonb_agg(b->>'nome') from jsonb_array_elements(coalesce(m.taxas->'bandeiras', '[]')) b where coalesce(b->>'nome', '') <> ''), '[]'::jsonb))
    order by m.nome), '[]'::jsonb)
  from public.fin_maquinas m where m.company_id = public.my_company() and m.ativo;
$$;
revoke all on function public.fin_maquinas_resumo() from public, anon;
grant execute on function public.fin_maquinas_resumo() to authenticated;

-- Refaz os lançamentos automáticos dos últimos 3 meses (agenda própria) para já trazerem as formas de pagamento.
do $$ declare r record; begin
  for r in select distinct a.company_id, a.barber_id, (a.inicio at time zone 'America/Sao_Paulo')::date d from public.ag_agendamentos a
    where a.status = 'finalizado' and a.inicio >= date_trunc('month', now()) - interval '2 months' loop
    perform public.ag_lancar_dia(r.company_id, r.barber_id, r.d);
  end loop;
end $$;
