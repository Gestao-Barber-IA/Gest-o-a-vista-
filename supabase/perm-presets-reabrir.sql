CREATE OR REPLACE FUNCTION public.perm_presets()
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select jsonb_build_object(
    'barbeiro', jsonb_build_object('ver_todos', false, 'criar', true, 'criar_outros', false, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', false, 'bl_dia', 'aprovar', 'bl_antec', 24,
      'cl_cadastrar', true, 'cl_historico', false, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', false, 'cm_desc', 0, 'cm_finalizar', false, 'cm_reabrir', false,
      'meu_horario', false, 'meus_servicos', false),
    'senior', jsonb_build_object('ver_todos', false, 'criar', true, 'criar_outros', false, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', false, 'bl_dia', 'aprovar', 'bl_antec', 12,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 10, 'cm_finalizar', false, 'cm_reabrir', false,
      'meu_horario', false, 'meus_servicos', false),
    'lider', jsonb_build_object('ver_todos', true, 'criar', true, 'criar_outros', true, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', true, 'bl_dia', 'aprovar', 'bl_antec', 0,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 10, 'cm_finalizar', false, 'cm_reabrir', false,
      'meu_horario', false, 'meus_servicos', false),
    'recepcao', jsonb_build_object('ver_todos', true, 'criar', true, 'criar_outros', true, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', true, 'bl_dia', 'sim', 'bl_antec', 0,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 10, 'cm_finalizar', true, 'cm_reabrir', true,
      'meu_horario', false, 'meus_servicos', false),
    'gestor', jsonb_build_object('ver_todos', true, 'criar', true, 'criar_outros', true, 'remarcar', true, 'cancelar', true, 'falta', true,
      'fora_horario', true, 'encaixe', true, 'bl_proprio', true, 'bl_outros', true, 'bl_dia', 'sim', 'bl_antec', 0,
      'cl_cadastrar', true, 'cl_historico', true, 'cl_obs', true, 'cm_lancar', true, 'cm_remover', true, 'cm_desc', 20, 'cm_finalizar', true, 'cm_reabrir', true,
      'meu_horario', true, 'meus_servicos', true));
$function$

