-- Substituído por agenda-aviso-broadcast.sql (aviso "agenda" no canal da empresa). As tabelas da agenda saem da
-- publicação de tempo real: o app não escuta mais as linhas delas.
do $$ begin
  begin alter publication supabase_realtime drop table public.ag_agendamentos; exception when others then null; end;
  begin alter publication supabase_realtime drop table public.ag_bloqueios; exception when others then null; end;
  begin alter publication supabase_realtime drop table public.ag_bloq_pedidos; exception when others then null; end;
end $$;
