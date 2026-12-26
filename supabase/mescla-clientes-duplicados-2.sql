-- 2ª rodada (pedido do dono): pares com o mesmo número com e sem o 9 e primeiros nomes diferentes na Nova América e na
-- Dois Córregos. Fica o cadastro com nome e sobrenome; empate: o de 11 dígitos. O que sai vai para ag_clientes_mescla_bkp.
begin;
create table if not exists public.ag_clientes_mescla_bkp (like public.ag_clientes);
alter table public.ag_clientes_mescla_bkp add column if not exists mesclado_em_id uuid, add column if not exists mesclado_em timestamptz default now();
alter table public.ag_clientes_mescla_bkp enable row level security;
create temp table pares on commit drop as with v as (select *, right(fone,8) k, (coalesce(trim(nome),'')<>'' and coalesce(trim(sobrenome),'')<>'') completo from ag_clientes where company_id in ('15c4cec0-3a23-4c05-ba00-4bfc2c86adaa','eaf7bc72-45db-494b-8a96-df866d9fb751')),
g as (select company_id, k from v group by 1,2 having count(*)=2 and count(distinct length(fone))=2 and min(length(fone))=10 and max(length(fone))=11 and count(distinct lower(split_part(trim(nome),' ',1)))>1),
r as (select v.*, row_number() over (partition by v.company_id, v.k order by v.completo desc, length(v.fone) desc, v.criado_em) rk from v join g using (company_id, k))
select a.company_id, a.id fica, b.id sai from r a join r b on a.company_id=b.company_id and a.k=b.k and a.rk=1 and b.rk=2;
insert into public.ag_clientes_mescla_bkp select c.*, p.fica, now() from public.ag_clientes c join pares p on p.sai = c.id;
-- Completa o cadastro que fica com o que só o outro tinha.
update public.ag_clientes f set
  email = coalesce(nullif(f.email,''), s.email), nascimento = coalesce(f.nascimento, s.nascimento), favorito = coalesce(f.favorito, s.favorito),
  obs = concat_ws(E'\n', nullif(f.obs,''), case when s.obs is distinct from f.obs then nullif(s.obs,'') end),
  tags = coalesce((select array_agg(distinct x) from unnest(coalesce(f.tags,'{}') || coalesce(s.tags,'{}')) x), '{}'),
  nao_conversar = coalesce(f.nao_conversar,false) or coalesce(s.nao_conversar,false),
  verificado_em = greatest(f.verificado_em, s.verificado_em), criado_em = least(f.criado_em, s.criado_em),
  senha_hash = coalesce(f.senha_hash, s.senha_hash), senha_em = case when f.senha_hash is null then s.senha_em else f.senha_em end
from pares p join public.ag_clientes s on s.id = p.sai where f.id = p.fica;
-- Sessão aberta no cadastro que sai continua valendo no que fica.
insert into public.ag_cli_sessoes (company_id, cliente_id, token_hash, expira)
select s.company_id, p.fica, s.sessao_hash, s.sessao_expira from pares p join public.ag_clientes s on s.id = p.sai
where s.sessao_hash is not null and s.sessao_expira > now() on conflict do nothing;
-- Move tudo o que aponta para o cadastro que sai (sem disparar gatilhos de caixa/estoque/cashback).
set local session_replication_role = replica;
update public.ag_agendamentos t set cliente_id = p.fica from pares p where t.cliente_id = p.sai;
update public.ag_avaliacoes t set cliente_id = p.fica from pares p where t.cliente_id = p.sai;
update public.ag_cupom_usos t set cliente_id = p.fica from pares p where t.cliente_id = p.sai;
update public.ag_cashback t set cliente_id = p.fica from pares p where t.cliente_id = p.sai;
update public.ag_pacote_vendas t set cliente_id = p.fica from pares p where t.cliente_id = p.sai;
update public.ag_espera t set cliente_id = p.fica from pares p where t.cliente_id = p.sai;
update public.ag_cli_sessoes t set cliente_id = p.fica from pares p where t.cliente_id = p.sai;
set local session_replication_role = origin;
delete from public.ag_clientes c using pares p where c.id = p.sai;
commit;
