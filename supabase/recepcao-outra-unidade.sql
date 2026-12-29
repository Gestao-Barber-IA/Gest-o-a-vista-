-- Recepção de uma unidade com acesso à outra (para agendar lá): não fecha o caixa de lá e não conta como recepção
-- presente lá (senão os profissionais de lá não conseguiriam finalizar as próprias comandas na ausência da recepção).
CREATE OR REPLACE FUNCTION public.cx_recepcao_ausente_em(p_company uuid, p_ts timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare agora timestamp := p_ts at time zone 'America/Sao_Paulo'; dow int := extract(dow from agora)::int; hm text := to_char(agora, 'HH24:MI');
  oc jsonb; r record; f jsonb; presente boolean := false; dentro boolean;
begin
  select coalesce(settings->'ocup', '{}'::jsonb) into oc from companies where id = p_company;
  if coalesce(oc->'closed', '[0]'::jsonb) @> to_jsonb(dow) or hm < coalesce(oc->>'open', '09:00') or hm >= coalesce(oc->>'close', '20:00') then return true; end if;
  for r in select b.id, p.horarios, p.horarios_dia from barbers b left join ag_profissionais p on p.barber_id = b.id
           where b.company_id = p_company and b.active is not false and b.role ilike '%recep%'
             -- recepção da outra unidade com acesso aqui só para agendar: não conta como recepção presente nesta unidade
             and not exists (select 1 from perm_profissionais pp where pp.barber_id = b.id and pp.p->>'cx_fechar' = 'false') loop
    if r.horarios_dia is not null and r.horarios_dia ? to_char(agora, 'YYYY-MM-DD') then
      dentro := false;
      for f in select * from jsonb_array_elements(r.horarios_dia->to_char(agora, 'YYYY-MM-DD')) loop
        if hm >= f->>0 and hm < f->>1 then dentro := true; end if;
      end loop;
    elsif r.horarios is not null and r.horarios ? dow::text then
      dentro := false;
      for f in select * from jsonb_array_elements(r.horarios->dow::text) loop
        if hm >= f->>0 and hm < f->>1 then dentro := true; end if;
      end loop;
    elsif r.horarios is not null and r.horarios <> '{}'::jsonb then dentro := false; -- tem horário cadastrado e nesse dia é folga
    else dentro := true; end if;
    if dentro and exists (select 1 from ag_bloqueios x where x.company_id = p_company and x.barber_id = r.id and x.inicio <= p_ts and x.fim > p_ts) then dentro := false; end if;
    if dentro then presente := true; end if;
  end loop;
  return not presente;
end $function$;
