-- Pagamentos: tipo "comissao" (comissão a receber que ficou faltando), separado de bônus.
alter table public.pg_lanc drop constraint if exists pg_lanc_tipo_check;
alter table public.pg_lanc add constraint pg_lanc_tipo_check check (tipo = any (array['parcelamento', 'consumo', 'desconto', 'bonus', 'comissao']));
-- Comanda do Thiago Amorim (07/12) do Carlos: comissão que faltou, lançada depois do fechamento de 13–26/12; vai no pagamento seguinte.
update public.pg_lanc set tipo = 'comissao', data = '2026-12-27',
  descricao = left('Comanda Thiago Amorim 07/12 (Corte R$ 45 × 43%): estava aberta na AppBarber, finalizada em 27/12', 120)
  where id = 'cddf9bde-778a-4442-8fd9-2c693463a73b';
