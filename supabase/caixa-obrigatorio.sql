-- Caixa obrigatório (opção por empresa em ag_config.caixa_obrig): só finaliza comanda com o caixa DE HOJE aberto.
-- Vale para qualquer caminho (comanda, venda de produto, app do barbeiro). Rotinas do sistema (sem usuário logado) passam.
alter table public.ag_config add column if not exists caixa_obrig boolean not null default false;

create or replace function public.ag_caixa_obrig_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_ab timestamptz;
begin
  if new.status is distinct from 'finalizado' or (tg_op = 'UPDATE' and old.status = 'finalizado') or auth.uid() is null then return new; end if;
  if not coalesce((select caixa_obrig from ag_config where company_id = new.company_id), false) then return new; end if;
  select aberto_em into v_ab from cx_caixas where company_id = new.company_id and status = 'aberto' order by aberto_em desc limit 1;
  if v_ab is null then raise exception 'caixa_fechado'; end if;
  if (v_ab at time zone 'America/Sao_Paulo')::date < v_hoje then raise exception 'caixa_de_ontem: %', to_char(v_ab at time zone 'America/Sao_Paulo', 'DD/MM'); end if;
  return new;
end $$;

drop trigger if exists ag_caixa_obrig on public.ag_agendamentos;
create trigger ag_caixa_obrig before insert or update of status on public.ag_agendamentos for each row execute function public.ag_caixa_obrig_trg();

update public.ag_config set caixa_obrig = true where company_id in ('15c4cec0-3a23-4c05-ba00-4bfc2c86adaa', 'eaf7bc72-45db-494b-8a96-df866d9fb751');
