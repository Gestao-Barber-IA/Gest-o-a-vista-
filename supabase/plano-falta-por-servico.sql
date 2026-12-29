-- Plano mensal: ao finalizar, faltar ou desmarcar sem aviso, conta UMA SESSÃO POR SERVIÇO do plano no horário
-- (ex.: corte + barba do plano = 2 sessões). Vale para o plano ligado ao horário (pacote_venda_id) e para os serviços
-- marcados com o plano na comanda (servicos[].pacote). Sessões já usadas neste horário não contam de novo.
CREATE OR REPLACE FUNCTION public.pac_status_trg()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare v ag_pacote_vendas; vid uuid; conta boolean; r jsonb; enviados uuid[] := '{}'; alvo int; ja int; k int;
begin
  if new.status is not distinct from old.status then return new; end if;
  for vid in select distinct x from (
      select new.pacote_venda_id x
      union all select nullif(s->>'pacote', '')::uuid from jsonb_array_elements(case when jsonb_typeof(new.servicos) = 'array' then new.servicos else '[]'::jsonb end) s
        where coalesce(s->>'pacote', '') ~ '^[0-9a-f-]{36}$') q where x is not null loop
    select * into v from ag_pacote_vendas where id = vid and company_id = new.company_id for update;
    continue when not found or v.status <> 'ativo';
    r := coalesce(v.regras, '{}'::jsonb); conta := false;
    if new.status = 'finalizado' then conta := true;
    elsif new.status = 'faltou' then conta := coalesce((r->>'falta_conta')::boolean, false);
    elsif new.status = 'cancelado' then conta := coalesce((r->>'falta_conta')::boolean, false) and now() > new.inicio - make_interval(hours => coalesce((r->>'aviso_horas')::int, 24));
    end if;
    continue when not conta;
    select greatest(1, count(*)) into alvo from jsonb_array_elements(case when jsonb_typeof(new.servicos) = 'array' then new.servicos else '[]'::jsonb end) s where s->>'pacote' = v.id::text;
    select count(*) into ja from ag_pacote_usos where agendamento_id = new.id and venda_id = v.id;
    k := least(alvo - ja, v.sessoes - v.usadas);
    if k > 0 then
      update ag_pacote_vendas set usadas = usadas + k where id = v.id;
      insert into ag_pacote_usos (company_id, venda_id, barber_id, agendamento_id, por)
        select new.company_id, v.id, new.barber_id, new.id, case when new.status = 'finalizado' then public.cx_quem() else 'Automático: ' || case new.status when 'faltou' then 'falta' else 'desmarcou sem aviso' end end
        from generate_series(1, k);
    end if;
  end loop;
  -- Plano vendido nesta comanda: ao fechar (ou cancelar/faltar) sai a mensagem de venda, já com as sessões usadas e a validade
  -- (no lugar da mensagem de sessão, para o cliente não receber duas).
  if new.status in ('finalizado', 'cancelado', 'faltou') then
    for vid in select x.id from ag_pacote_vendas x where x.msg_venda_ag = new.id loop
      update ag_pacote_vendas set msg_venda_ag = null where id = vid;
      perform public.pac_msg_enviar(vid, 'venda'); enviados := enviados || vid;
    end loop;
  end if;
  if new.status = 'finalizado' and old.status <> 'finalizado' then
    for vid in select distinct u.venda_id from ag_pacote_usos u where u.agendamento_id = new.id loop
      if vid = any(enviados) then continue; end if;
      select * into v from ag_pacote_vendas where id = vid;
      perform public.pac_msg_enviar(vid, case when v.usadas >= v.sessoes then 'fim' else 'sessao' end);
    end loop;
  end if;
  return new;
end $function$;
