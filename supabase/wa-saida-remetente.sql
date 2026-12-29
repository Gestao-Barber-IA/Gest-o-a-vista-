-- Toda mensagem que entra na fila do WhatsApp passa pelo wa_remetente: se o número da própria unidade não está no ar
-- (ex.: Dois Córregos com o WhatsApp próprio desconectado), ela sai pelo número da unidade irmã que está no ar.
-- Antes, algumas funções (plano mensal, confirmação de horário, chegada do cliente, lista de espera, atraso) gravavam
-- direto na fila da unidade e a mensagem dava "WhatsApp desconectado".
create or replace function public.wa_saida_rotear() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.company_id is not null and coalesce(new.status, 'novo') = 'novo' then new.company_id := public.wa_remetente(new.company_id); end if;
  return new;
end $$;
drop trigger if exists wa_saida_rotear on public.wa_saida;
create trigger wa_saida_rotear before insert on public.wa_saida for each row execute function public.wa_saida_rotear();
