-- Pagamentos: tipo "comissao" (comissão a receber que ficou faltando), separado de bônus.
alter table public.pg_lanc drop constraint if exists pg_lanc_tipo_check;
alter table public.pg_lanc add constraint pg_lanc_tipo_check check (tipo = any (array['parcelamento', 'consumo', 'desconto', 'bonus', 'comissao']));
-- Comanda do Thiago Amorim (07/12) do Carlos: comissão que faltou, lançada depois do fechamento de 13–26/12; vai no pagamento seguinte.
update public.pg_lanc set tipo = 'comissao', data = '2026-12-27',
  descricao = left('Comanda Thiago Amorim 07/12 (Corte R$ 45 × 43%): estava aberta na AppBarber, finalizada em 27/12', 120)
  where id = 'cddf9bde-778a-4442-8fd9-2c693463a73b';
-- Ajustes de comissão lançados como bônus (quinzena 13–26/12) passam a "Comissão a receber"; valores e datas iguais.
update public.pg_lanc set tipo = 'comissao' where tipo = 'bonus'
  and (descricao ilike 'Ajuste%' or descricao ilike 'Comissão 14–17/12%' or descricao ilike 'Produtos 13–22/12 que faltaram%');
-- Os fechamentos já feitos guardam o texto dos itens: só o rótulo muda (de "Bônus: " para "Comissão a receber: ").
update public.pg_pagtos p set itens = (select jsonb_agg(case when x->>0 ilike 'Bônus: Ajuste%' or x->>0 ilike 'Bônus: Comissão 14–17/12%' or x->>0 ilike 'Bônus: Produtos 13–22/12 que faltaram%'
    then jsonb_set(x, '{0}', to_jsonb('Comissão a receber: ' || substr(x->>0, 8))) else x end order by o) from jsonb_array_elements(p.itens) with ordinality t(x, o))
  where p.ini = '2026-12-13' and p.itens::text like '%Bônus: %';
