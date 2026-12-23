-- Categoria do produto (Beleza, Consumo, Acessórios) para agrupar e pesquisar na venda.
alter table ag_produtos add column if not exists categoria text;
update ag_produtos set categoria = case
  when nome ~* '(água|agua|coca|guaran|fanta|monster|red bull|budweiser|heineken|schweppes|suco|h2o|yopr|amendoim|bala|balinha|bombom|brigadeiro|canudo|cone|dog|hamb|halls|pa[çc]oca|pé de mo|pizza|pudim|salgad|sundae|trident|trouxa|trufa)' then 'Consumo'
  when nome ~* '(adaptador|cabo|fone|pen drive|relógio|relogio|chaveiro|máquina|maquina|escova|dermaroller)' then 'Acessórios'
  else 'Beleza' end
where categoria is null;
