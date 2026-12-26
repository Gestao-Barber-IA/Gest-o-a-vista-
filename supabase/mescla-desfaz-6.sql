-- Desfaz 6 pares da 2ª rodada (podem ser pessoas diferentes): Bruno, Luan, Levi, Polly, Piemonte e Vinícius Berg, em NA e DC.
begin;
create temp table seis on commit drop as select b.id bid, b.mesclado_em_id fid from ag_clientes_mescla_bkp b where b.company_id in ('15c4cec0-3a23-4c05-ba00-4bfc2c86adaa','eaf7bc72-45db-494b-8a96-df866d9fb751') and (
 (right(b.fone,4)='0000' and lower(trim(b.nome))='bruno') or (right(b.fone,4)='4249' and trim(b.nome)='Luan') or (right(b.fone,4)='5665' and b.nome ilike 'Levi%') or
 (right(b.fone,4)='5995' and trim(b.nome)='Polly') or (right(b.fone,4)='4333' and trim(b.nome)='Piemonte') or (right(b.fone,4)='5136' and b.sobrenome ilike 'Berg%'));
-- Gustavo e Brayan voltam ao número de antes (sem o 9), que era o deles; o com 9 é o de Bruno/Luan.
update public.ag_clientes f set fone = substr(f.fone,1,2) || substr(f.fone,4)
from seis s join public.ag_clientes_mescla_bkp b on b.id = s.bid where f.id = s.fid and f.fone = b.fone and length(f.fone) = 11;
insert into public.ag_clientes (id,company_id,nome,sobrenome,fone,email,nascimento,obs,verificado_em,sessao_hash,sessao_expira,criado_em,favorito,codigo,historico,gendo_id,nao_conversar,tags,senha_hash,senha_em,senha_tent,senha_bloq_ate) select id,company_id,nome,sobrenome,fone,email,nascimento,obs,verificado_em,sessao_hash,sessao_expira,criado_em,favorito,codigo,historico,gendo_id,nao_conversar,tags,senha_hash,senha_em,senha_tent,senha_bloq_ate from public.ag_clientes_mescla_bkp where id in (select bid from seis);
delete from public.ag_clientes_mescla_bkp where id in (select bid from seis);
commit;
