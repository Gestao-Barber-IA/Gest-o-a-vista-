-- Agenda na hora: avisos de tempo real quando um horário, bloqueio ou pedido de bloqueio muda
-- (cada aparelho só recebe as linhas que o RLS deixa ver).
do $$ begin
  begin alter publication supabase_realtime add table public.ag_agendamentos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.ag_bloqueios; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.ag_bloq_pedidos; exception when duplicate_object then null; end;
end $$;
