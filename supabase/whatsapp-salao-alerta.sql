-- WhatsApp do salão: número que recebe o aviso quando a conexão cai (e quando o aviso foi mandado).
alter table integrations add column if not exists wa_app_alerta text;
alter table integrations add column if not exists wa_app_avisado_em timestamptz;
update integrations set wa_app_alerta = '19996389124' where company_id = 'e9ed0ec0-7c1a-43f9-af54-37bbb39f6c30' and wa_app_alerta is null;
