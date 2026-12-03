-- Conferência das comandas com a AppBarber: o app (ou o suporte) pede "AAAA-MM-DD..AAAA-MM-DD@quando" em ab_diag;
-- a sincronização relê essas comandas e grava o resultado em ab_diag_res.
alter table public.integrations add column if not exists ab_diag text;
alter table public.integrations add column if not exists ab_diag_res jsonb;
