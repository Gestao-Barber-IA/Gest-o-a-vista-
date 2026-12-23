-- Nova América: comissões na agenda própria (aplicar na virada de 02/01, quando as comandas passam a ser do sistema).
-- Mesmas regras da AppBarber (iguais às da Dois Córregos): 43% padrão; % por serviço pelo nome; produtos de salão 22,22%
-- (Cera Matte e Leave-in 18,5%); bebidas, doces, lanches e acessórios (inclusive chaveiro) sem comissão.
update companies na set settings = jsonb_set(coalesce(na.settings, '{}'::jsonb), '{com}',
  (dc.settings->'com') || jsonb_build_object(
    'svcPct', coalesce((select jsonb_object_agg(sn.id::text, (dc.settings->'com'->'svcPct'->>sd.id::text)::numeric)
       from ag_servicos sd join ag_servicos sn on sn.company_id = na.id and lower(sn.nome) = lower(sd.nome)
      where sd.company_id = dc.id and dc.settings->'com'->'svcPct' ? sd.id::text), '{}'::jsonb),
    'prodPctBy', coalesce((select jsonb_object_agg(p.id::text, case when p.nome ~* '^(cera matte|leave-in)$' and coalesce(p.categoria, 'Beleza') = 'Beleza' then 18.5 else 0 end)
       from ag_produtos p where p.company_id = na.id and (p.nome ~* '^(cera matte|leave-in)$' or not p.online or p.categoria in ('Consumo', 'Acessórios'))), '{}'::jsonb)))
  from companies dc
 where na.id = '15c4cec0-3a23-4c05-ba00-4bfc2c86adaa' and dc.id = 'eaf7bc72-45db-494b-8a96-df866d9fb751';
