/* Atualizações do sistema (aba Atualizações).
   A cada mudança publicada, acrescente uma entrada NO TOPO da lista, com a data e o que mudou,
   escrito para o dono da empresa (sem termos técnicos). Tipos: novo, melhoria, correcao. */
window.GB_UPDATES = [
  { id: '2026-12-30-equipe-comissao', date: '2026-12-30', title: 'Performance da equipe: comissão e nome fixo', items: [
    ['novo', 'Em Detalhado por profissional, nova coluna Comissão ao lado do Faturamento (comissão + planos + produtos + prêmios + bônus do mês), só para quem pode ver o ganho da equipe.'],
    ['melhoria', 'A foto e o nome de cada profissional ficam fixos à esquerda ao arrastar a tabela para o lado.'],
  ] },
  { id: '2026-12-30-plano-taxa', date: '2026-12-30', title: 'Plano no cartão com a taxa da maquininha', items: [
    ['novo', 'Na venda do plano mensal, o valor muda sozinho pela forma de pagamento: débito + 3%, crédito + 5%. Pix e dinheiro ficam com o valor normal. O valor com a taxa é o que entra no caixa.'],
  ] },
  { id: '2026-12-30-caixa-plano', date: '2026-12-30', title: 'Caixa: comanda do plano não conta como dinheiro', items: [
    ['correcao', 'Comandas de R$ 0 (sessão paga no plano) não aparecem mais em "Dinheiro das comandas" no resumo do fechamento do caixa. Na tela do Caixa elas aparecem como "sem cobrança (plano)".'],
  ] },
  { id: '2026-12-30-meta-unidades', date: '2026-12-30', title: 'Meta geral soma as duas unidades', items: [
    ['correcao', 'O faturamento da Meta geral da loja (Início e Tela da loja) agora soma as duas unidades e todos os profissionais, inclusive o dono. Antes contava só a unidade aberta.'],
  ] },
  { id: '2026-12-30-plano-sem-alterar', date: '2026-12-30', title: 'Sessões do plano: só Desmarcar', items: [
    ['melhoria', 'Tiramos o botão Alterar das sessões do plano: para trocar o horário, toque em Desmarcar e escolha o novo dia na mesma tela.'],
  ] },
  { id: '2026-12-30-plano-desm-fica', date: '2026-12-30', title: 'Desmarcar continua na escolha por semana', items: [
    ['correcao', 'Ao desmarcar uma sessão na escolha por semana, a tela continua na mesma lista de semanas (antes voltava para a sugestão).'],
  ] },
  { id: '2026-12-30-plano-alterar', date: '2026-12-30', title: 'Alterar sessão do plano', items: [
    ['novo', 'Cada sessão marcada do plano agora tem Alterar, além de Desmarcar: toque, escolha o novo dia e horário (em qualquer semana livre) e a mesma sessão muda de lugar na agenda, sem precisar desmarcar e marcar de novo. Dá para trocar o profissional também.'],
  ] },
  { id: '2026-12-30-plano-semana', date: '2026-12-30', title: 'Sessão marcada aparece na semana', items: [
    ['melhoria', 'Na escolha por semana, a sessão marcada aparece na própria linha da semana, com dia, horário, profissional e Desmarcar. A semana de hoje mostra a sessão de hoje. Semanas já com sessão não mostram mais os outros dias, para não marcar duas na mesma semana.'],
  ] },
  { id: '2026-12-30-plano-desmarcar', date: '2026-12-30', title: 'Desmarcar sessões do plano', items: [
    ['novo', 'Marcou as sessões do plano no horário errado? Em Marcar as próximas sessões, cada sessão tem Desmarcar (e Desmarcar todas). O horário sai da agenda sem desfazer a venda e sem avisar a lista de espera; depois é só escolher os novos dias.'],
    ['melhoria', 'Na comanda, o cartão do plano tem o botão Próximas sessões para abrir de novo a marcação a qualquer momento.'],
  ] },
  { id: '2026-12-30-plano-desfazer', date: '2026-12-30', title: 'Desfazer a venda do plano na comanda', items: [
    ['correcao', 'O botão Desfazer venda volta a aparecer no plano dentro da comanda mesmo depois de fechar e abrir a comanda de novo (plano vendido hoje; o dono pode desfazer em qualquer dia).'],
  ] },
  { id: '2026-12-30-plano-sessoes', date: '2026-12-30', title: 'Marcar as sessões do plano em um clique', items: [
    ['melhoria', 'Ao vender um plano, o sistema já sugere as próximas sessões no mesmo dia da semana e horário do atendimento de hoje, com o mesmo profissional, uma por semana. Um clique marca todas. Se o horário estiver ocupado, sugere o livre mais próximo e avisa.'],
    ['melhoria', 'Para escolher outros dias, a lista agora é organizada por semana (Semana 2, Semana 3…), com a semana que já tem sessão marcada com ✓.'],
  ] },
  { id: '2026-12-29-comissoes-appbarber', date: '2026-12-29', title: 'Comissões com o mês inteiro', items: [
    ['correcao', 'A tela Comissões do profissional agora soma também os dias que vieram da AppBarber (antes da agenda própria), calculados pelo faturamento importado com as mesmas regras. Assim dá para ver o mês completo desde o dia 1º. No Analítico, cada dia da AppBarber aparece com os serviços, o faturamento e a comissão.'],
  ] },
  { id: '2026-12-29-perf-lider', date: '2026-12-29', title: 'Líder vê os próprios números', items: [
    ['correcao', 'Quem tem acesso de líder ou gerente de área agora vê em Minha performance a própria Temporada e o Seu ganho no mês, antes dos números da área.'],
  ] },
  { id: '2026-12-29-perf-ordem', date: '2026-12-29', title: 'Minha performance mais direta', items: [
    ['melhoria', 'A Temporada do mês (nível, estrelas e quanto falta) agora é o primeiro card de Minha performance, logo abaixo do mês.'],
    ['melhoria', '"Como seus pontos são calculados" fica recolhido; toque nele para abrir a explicação completa.'],
  ] },
  { id: '2026-12-29-niveis-comemoracao', date: '2026-12-29', title: 'Comemoração de nível', items: [
    ['novo', 'Quando o profissional sobe de nível no mês, o app abre uma tela de comemoração com o brasão novo, as estrelas e quanto falta para o próximo nível. Do Ouro para cima, parabéns e quantos por cento dos barbeiros do Brasil ele já supera; abaixo do Ouro, uma mensagem para ir além.'],
    ['novo', 'Nos primeiros dias do mês, a tela de fechamento da temporada passada mostra o nível em que ele terminou. Se caiu de nível em relação ao mês anterior, a mensagem é mais firme, para ele voltar a subir.'],
  ] },
  { id: '2026-12-29-niveis-visual', date: '2026-12-29', title: 'Níveis: brasões e molduras novos', items: [
    ['melhoria', 'Brasões novos, em metal espelhado, cada nível com um formato. Nos metais, uma ferramenta de barbeiro no centro (pente, pincel, navalha, máquina e tesoura); nas pedras e diamantes, a pedra lapidada; asas, coroa e raios vão aparecendo conforme o nível sobe.'],
    ['melhoria', 'Da Safira para cima, a foto do profissional ganha moldura de joia: aro na cor da pedra, a pedra embaixo e um brilho girando. Rubi e diamantes com pedras nas laterais, Diamante Vermelho com coroa e Diamante Dourado com aura de luz e faíscas.'],
  ] },
  { id: '2026-12-29-niveis', date: '2026-12-29', title: 'Níveis da temporada e medalhas de recorde', items: [
    ['novo', 'Cada mês é uma temporada. Pela comissão do mês, o profissional sobe de nível: Bronze a partir de R$ 1.000 e um nível a cada R$ 1.000 (Bronze, Titânio, Platina, Prata, Ouro, Safira, Esmeralda, Rubi, Diamante Azul, Diamante Vermelho e Diamante Dourado). A cada R$ 250 ganha uma estrela; 4 estrelas sobem o nível. No dia 1º tudo recomeça.'],
    ['novo', 'Em Minha performance, o card da Temporada mostra o brasão, as estrelas, quanto falta para a próxima estrela e o próximo nível, a trilha de todos os níveis e o nível alcançado na temporada passada.'],
    ['novo', 'A foto de cada profissional ganha a moldura do nível em que ele está no mês, em todas as telas do sistema.'],
    ['novo', 'Medalhas de recorde: maior faturamento, mais clientes atendidos, mais produtos vendidos e mais planos vendidos num mês, de todos os tempos e nas duas unidades. A medalha fica no perfil de quem detém o recorde e aparece para toda a equipe em Performance da equipe.'],
    ['melhoria', 'O valor da comissão aparece só para o próprio profissional e para a gestão; os outros veem apenas o nível e as estrelas.'],
  ] },
  { id: '2026-12-29-pg-comissao', date: '2026-12-29', title: 'Pagamento: lançamento de comissão a receber', items: [
    ['novo', 'Em Pagamentos, novo tipo de lançamento "Comissão a receber (ficou faltando)", para comissão que não entrou no pagamento certo (ex.: comanda finalizada depois). Soma no pagamento como comissão, não como bônus.'],
  ] },
  { id: '2026-12-29-perf-periodo', date: '2026-12-29', title: 'Minha performance: escolher o período na reta final do mês', items: [
    ['correcao', 'Com o pódio guardado (reta final do mês), a tela Minha performance mostrava só as setas e ficava presa no período escolhido antes (ex.: Semana). Agora tem os botões Dia, Semana e Mês, e no Mês aparece o faturamento do mês inteiro.'],
  ] },
  { id: '2026-12-29-planos-por-profissional', date: '2026-12-29', title: 'Planos vendidos por profissional', items: [
    ['novo', 'Em Planos mensais › Vendidos, as fotos dos profissionais aparecem no topo com quantos planos cada um tem. Toque na foto para ver só os clientes dele, ou em Todos.'],
    ['melhoria', 'Filtro Ativos ou Inativos (encerrados e cancelados). A lista vem do maior plano para o menor: Premium, Executivo, Elite e Essencial, com o total de cada tipo.'],
  ] },
  { id: '2026-12-29-plano-desfazer', date: '2026-12-29', title: 'Desfazer a venda de um plano lançado errado', items: [
    ['novo', 'Botão Desfazer venda na comanda (logo depois de vender) e em Planos mensais › Vendidos. É preciso escrever o motivo, que fica registrado no histórico.'],
    ['novo', 'Desfaz tudo de uma vez: tira o valor do caixa, volta o preço normal do serviço na comanda e desmarca as próximas sessões do plano.'],
    ['melhoria', 'A recepção pode desfazer só no mesmo dia da venda e com o caixa ainda aberto. Depois disso, só o dono ou a gerência.'],
  ] },
  { id: '2026-12-29-plano-marcar-sessoes', date: '2026-12-29', title: 'Vendeu o plano: já marca as próximas sessões', items: [
    ['novo', 'Na comanda, depois de tocar em Vender plano, abre um card para marcar as próximas sessões do cliente na hora.'],
    ['novo', 'O card mostra só os dias do plano (segunda a quinta), até o prazo, e só os dias e horários em que a agenda do profissional está aberta: folga, bloqueio e horário ocupado não aparecem.'],
    ['melhoria', 'Dá para trocar o profissional no card. Cada horário tocado já fica marcado na agenda como sessão do plano.'],
  ] },
  { id: '2026-12-29-recepcao-duas-unidades', date: '2026-12-29', title: 'Recepção agenda nas duas unidades', items: [
    ['novo', 'A recepção de uma unidade pode trocar para a outra pelo seletor de unidade (como o dono) e agendar clientes lá.'],
    ['melhoria', 'Na outra unidade ela não fecha o caixa (o botão Fechar caixa não aparece) e não conta como recepção presente, para os profissionais de lá continuarem finalizando as próprias comandas quando a recepção de lá não está.'],
  ] },
  { id: '2026-12-29-luna-status', date: '2026-12-29', title: 'WhatsApp da atendente: status certo depois de reconectar', items: [
    ['correcao', 'Depois de ler o QR code, o cartão do WhatsApp da atendente mostra Conectado em verde. Antes podia dizer desconectado, em vermelho, mesmo já conectado.'],
  ] },
  { id: '2026-12-28-termos-cpf', date: '2026-12-28', title: 'Termos: recepção assina com CPF', items: [
    ['melhoria', 'Quem tem a função Recepcionista assina os Termos e Regras com o CPF (os profissionais parceiros continuam com o CNPJ). Em Contratos aparece o CPF no lugar do CNPJ.'],
  ] },
  { id: '2026-12-28-ver-todos', date: '2026-12-28', title: 'Liberar a agenda de todos para o profissional', items: [
    ['novo', 'Em Profissionais, cada cadastro tem a opção "Ver a agenda de todos". Marcada, o profissional vê no app as fotos de toda a equipe da unidade no topo da agenda e troca para a agenda de qualquer um (útil quando a unidade está sem o computador da recepção).'],
    ['melhoria', 'É a mesma permissão "Ver a agenda dos outros profissionais" dos Parâmetros: mudar em um lugar muda no outro. Marcar horário na agenda do colega continua dependendo da permissão "Marcar na agenda de outro profissional".'],
  ] },
  { id: '2026-12-28-transf', date: '2026-12-28', title: 'Profissionais: cadastro antigo de quem mudou de unidade', items: [
    ['melhoria', 'Os cadastros antigos de Nova América de Nicolas, Izaquias, Larissa e Felype mostram "mudou para Dois Córregos" no lugar de "sem acesso", ficam no fim da lista e não têm mais o botão Convidar. O login deles está no cadastro de Dois Córregos; o cadastro antigo só guarda o histórico de Nova América.'],
  ] },
  { id: '2026-12-28-ag-alinha', date: '2026-12-28', title: 'Agenda: horários alinhados com a régua de horas', items: [
    ['correcao', 'Na agenda do celular, os horários dos profissionais apareciam cerca de meia hora abaixo da régua de horas (ex.: o das 09:00 na altura das 09:40). Agora cada horário fica na linha certa.'],
  ] },
  { id: '2026-12-28-historico', date: '2026-12-28', title: 'Histórico de indicadores de fevereiro a setembro de 2026', items: [
    ['novo', 'Os painéis mensais de fevereiro, abril, maio, junho, julho, agosto e setembro de 2026 foram trazidos para o sistema: faturamento, clientes, serviços, ticket médio, taxa de ocupação e produtos de cada profissional. Aparecem em Relatórios mensais, no pódio de cada mês e no perfil do profissional, para comparar nas reuniões individuais.'],
    ['melhoria', 'Nos meses do histórico, quem saiu da equipe continua aparecendo no ranking dos meses em que trabalhou.'],
  ] },
  { id: '2026-12-28-disc-ciente', date: '2026-12-28', title: 'Advertência, último aviso e penalidade: o profissional assina que está ciente', items: [
    ['novo', 'Quando o profissional recebe advertência, último aviso (reincidência) ou penalidade na Fiscalização, o app dele abre uma tela com o registro e só libera depois que ele marca que está ciente, escreve o nome e assina com o dedo.'],
    ['novo', 'O último aviso aparece em vermelho, com destaque, avisando que o próximo registro é penalidade (comissão menor na quinta, sexta e sábado seguintes).'],
    ['novo', 'Na Fiscalização, cada registro mostra "Aguardando assinatura" ou "Ciente" com a data, e o registro aberto mostra a assinatura. Em "Ver como profissional" a gestão vê a prévia, sem salvar.'],
    ['correcao', 'O pagamento quinzenal no app do profissional agora desconta a penalidade de verdade (antes ele não tinha acesso aos próprios registros).'],
  ] },
  { id: '2026-12-29-pro-penalidade', date: '2026-12-29', title: 'Pagamento no celular do profissional mostra a penalidade', items: [
    ['correcao', 'No app do profissional, o pagamento quinzenal não mostrava a penalidade da Fiscalização (só aparecia na tela da gestão), e o profissional via um valor "A receber" que já estava certo no pagamento. Agora os dois mostram a mesma conta.'],
  ] },
  { id: '2026-12-29-indicadores-planos-link', date: '2026-12-29', title: 'Novos indicadores: renovação de planos e clientes pelo link', items: [
    ['novo', 'Planos mensais: a partir de janeiro, o plano registrado no sistema entra sozinho no indicador do profissional, só quando é o primeiro plano do cliente.'],
    ['novo', 'Novo indicador Renovação de planos: conta os clientes que já tiveram plano e fecharam de novo.'],
    ['novo', 'Novo indicador Clientes pelo link próprio: quantos clientes agendaram pelo link de cada profissional.'],
    ['melhoria', 'Os dois indicadores novos já aparecem no pódio, mas só pontuam a partir de janeiro de 2027.'],
  ] },
  { id: '2026-12-29-pro-clientes-plano', date: '2026-12-29', title: 'Clientes de plano no app do profissional', items: [
    ['novo', 'Na aba Clientes do app do profissional aparece o quadro Meus clientes de plano: quem tem plano ativo com ele, qual o plano, quantas sessões já usou, quantas restam e até quando vale (avisa quando faltam 5 dias ou menos). O botão Ver clientes com plano inativo mostra quem já fez plano com ele e não renovou, para oferecer de novo.'],
  ] },
  { id: '2026-12-28-cobrar-junto', date: '2026-12-28', title: 'Cobrar várias comandas do mesmo cliente juntas', items: [
    ['novo', 'Ao abrir a comanda, aparecem as outras comandas do mesmo cliente no dia, mesmo com profissionais diferentes (ex.: luzes com um e corte com outro). Toque em Cobrar junto em uma, duas ou todas, e finalize uma vez só. Cada comanda é finalizada com a sua parte do pagamento, então a comissão de cada profissional fica certa.'],
  ] },
  { id: '2026-12-28-produtos-no-horario', date: '2026-12-28', title: 'Produtos comprados aparecem no horário', items: [
    ['melhoria', 'Ao abrir um horário na agenda, aparece a linha Produtos com o que o cliente comprou (ex.: 2x Pomada + Shampoo), logo abaixo dos serviços. O histórico do cliente também mostra os produtos de cada atendimento.'],
  ] },
  { id: '2026-12-28-plano-sem-comissao', date: '2026-12-28', title: 'Sessão de plano já pago não soma comissão', items: [
    ['correcao', 'As sessões de planos vendidos até 12/12 (comissão já paga na venda, na AppBarber) estavam somando comissão no pagamento quinzenal. Agora entram com R$ 0, como já aparecia na comanda.'],
  ] },
  { id: '2026-12-28-cliente-obrigatorio', date: '2026-12-28', title: 'Todo horário com cliente cadastrado', items: [
    ['novo', 'Para marcar um horário na agenda, o cliente precisa ter nome, sobrenome e um WhatsApp válido (celular com DDD). Não dá mais para marcar "Sem cadastro", nem usar um horário falso como bloqueio. Para fechar a agenda, use o pedido de bloqueio, que passa pelo dono ou pela gerência.'],
    ['melhoria', 'Se o cliente escolhido estiver com o cadastro incompleto, a tela já pede o sobrenome ou o WhatsApp que falta, e o cadastro fica corrigido.'],
  ] },
  { id: '2026-12-28-hora-extra-folga', date: '2026-12-28', title: 'Hora extra no dia de folga e no domingo', items: [
    ['novo', 'O profissional pode abrir a própria agenda no dia de folga pelo botão Hora extra. No domingo, só entre 09:00 e 14:00. Dias fechados pela gestão (feriado ou folga dada pela recepção) continuam fechados.'],
    ['melhoria', 'O aviso de hora extra no WhatsApp vai para o dono, os gestores e a recepção que têm telefone no cadastro, além dos números já configurados.'],
  ] },
  { id: '2026-12-28-hora-extra-so-aumenta', date: '2026-12-28', title: 'Hora extra só aumenta o expediente', items: [
    ['correcao', 'Na tela de Hora extra não dá mais para diminuir o expediente (chegar mais tarde ou sair mais cedo). Para isso, é preciso pedir um bloqueio de horário, que passa pela aprovação do dono ou da gerência. Os campos de entrada e saída voltam sozinhos para o horário normal se alguém tentar diminuir.'],
  ] },
  { id: '2026-12-28-hora-extra-nova', date: '2026-12-28', title: 'Hora extra nova, em um toque', items: [
    ['melhoria', 'O botão Hora extra abre uma tela nova: botões prontos para começar mais cedo (−30 min, −1h, −1h30, −2h) e sair mais tarde (+30 min até +2h), campos de entrada e saída para qualquer horário, uma linha do tempo mostrando o expediente normal (azul) e a hora extra (dourado) e o total de horas a mais. Um toque em "Abrir hora extra" e pronto.'],
  ] },
  { id: '2026-12-28-pro-foto-meta', date: '2026-12-28', title: 'Agenda do profissional: foto e meta do dia', items: [
    ['melhoria', 'No topo da agenda do profissional aparecem a foto, o nome e a barra de progresso da meta de faturamento do dia (quanto já fez / meta e a %).'],
  ] },
  { id: '2026-12-28-agenda-dia-inteiro', date: '2026-12-28', title: 'Agenda mostra o dia inteiro', items: [
    ['correcao', 'Em dia de folga ou com pouca coisa marcada, a agenda mostrava só a faixa do horário marcado e o resto ficava preto. Agora mostra sempre pelo menos o horário de funcionamento da barbearia, e no dia sem expediente aparece "Sem expediente neste dia".'],
  ] },
  { id: '2026-12-28-pro-layout-pc', date: '2026-12-28', title: 'Tela do profissional no computador', items: [
    ['correcao', 'No computador, a agenda do profissional usava o cabeçalho da recepção, que cobria os dias da semana e o botão Hora extra ao rolar. Agora fica igual ao celular.'],
  ] },
  { id: '2026-12-28-pro-barra-alinhada', date: '2026-12-28', title: 'Tela do profissional no computador', items: [
    ['correcao', 'No computador com o menu lateral (por exemplo, o dono em "Ver como profissional"), a barra de baixo (Comissões, Comandas, Agenda, Clientes, Menu) e o botão + ficavam deslocados para a esquerda. Agora ficam alinhados com a tela do profissional.'],
  ] },
  { id: '2026-12-28-agenda-almoco-hora-extra', date: '2026-12-28', title: 'Agenda do profissional: almoço e hora extra', items: [
    ['melhoria', 'O horário de almoço aparece na agenda com cor própria (amarelo) e a palavra "Almoço" no meio, também no modo Noite.'],
    ['correcao', 'No celular do profissional, o botão Hora extra (relógio) voltou: fica no topo, ao lado de "Voltar para hoje". Com ele o profissional abre a agenda antes ou depois do expediente só naquele dia; o dono e a gerência recebem o aviso.'],
  ] },
  { id: '2026-12-23-fechamento-cego', date: '2026-12-23', title: 'Fechamento cego do caixa', items: [
    ['novo', 'Ao fechar o caixa, quem fecha digita o dinheiro contado sem ver o valor esperado. Se não bater, o sistema pede para contar de novo; se ainda assim não bater, o caixa só fecha com o motivo da diferença.'],
    ['novo', 'Ao fechar, o resumo do caixa (comandas, dinheiro, Pix, cartões, saídas, gaveta, diferença, motivo e troco) vai no WhatsApp do dono e da gerência.'],
  ] },
  { id: '2026-12-23-caixa-troco', date: '2026-12-23', title: 'Caixa: troco para o próximo dia', items: [
    ['novo', 'Ao fechar o caixa, informe o troco que fica na gaveta para o próximo dia; a próxima abertura já vem com esse valor. Para abrir, o valor inicial é obrigatório (0 se não tiver nada).'],
    ['melhoria', 'Botão de Entrada em verde e de Saída em vermelho.'],
  ] },
  { id: '2026-12-23-caixa-rapido-atalhos', date: '2026-12-23', title: 'Caixa rápido com atalhos', items: [
    ['melhoria', 'No caixa rápido da agenda (botão da carteira no canto), uma barra de atalhos: Caixa, Vender, Entrada, Saída, Sangria, Suprimento e Abrir/Fechar caixa. O cartão ficou mais largo e sem rolagem para o lado.'],
  ] },
  { id: '2026-12-23-hora-extra-prof', date: '2026-12-23', title: 'Hora extra pelo próprio profissional', items: [
    ['novo', 'O profissional também pode fazer hora extra num dia: no reloginho do topo da coluna dele, comece mais cedo e/ou saia mais tarde (o almoço e os outros dias não mudam). Na hora, o dono e a gerência recebem um aviso no WhatsApp com o horário de antes e o novo.'],
  ] },
  { id: '2026-12-23-hora-extra', date: '2026-12-23', title: 'Hora extra só num dia', items: [
    ['novo', 'Na agenda do dia, o reloginho no topo da coluna do profissional muda o horário dele só naquele dia (ex.: hora extra das 08:00 às 21:00), sem mexer nos outros dias. Também dá para marcar folga no dia ou voltar ao normal. O link de agendamento já abre os horários novos. Para recepção, nível Gestor e dono.'],
  ] },
  { id: '2026-12-23-produto-categoria', date: '2026-12-23', title: 'Produtos por categoria', items: [
    ['novo', 'Cada produto agora tem categoria: Beleza, Consumo (bebidas e comidas) ou Acessórios. Os produtos já cadastrados foram separados automaticamente; dá para trocar no cadastro do produto.'],
    ['melhoria', 'Na venda de produto sem horário: filtre por categoria e pesquise pelo nome (Enter adiciona o primeiro).'],
  ] },
  { id: '2026-12-23-venda-desconto', date: '2026-12-23', title: 'Desconto na venda de produto', items: [
    ['melhoria', 'Na venda de produto sem horário dá para dar um desconto em % (ex.: cliente com benefício), com o motivo. A recepção vai até o limite de desconto dela nos Parâmetros; o dono, sem limite.'],
  ] },
  { id: '2026-12-23-venda-produto', date: '2026-12-23', title: 'Vender produto sem horário', items: [
    ['novo', 'A recepção vende produto para quem não tem horário: na agenda, botão Vender produto (no topo ou no caixa rápido, o botão da carteira no canto). Escolha o cliente (ou só o nome), os produtos, quem vendeu e a forma de pagamento. A venda entra no caixa do dia, baixa o estoque, conta a comissão do produto para quem vendeu e fica no histórico do cliente, sem ocupar horário na agenda.'],
  ] },
  { id: '2026-12-23-reabrir-comanda', date: '2026-12-23', title: 'Reabrir comanda finalizada por engano', items: [
    ['novo', 'Finalizou a comanda errado? Clique com o botão direito no horário (ou segure o dedo no celular) e escolha Reabrir comanda. Precisa escrever o motivo, que fica no registro. O horário volta para No local e o pagamento sai do caixa até finalizar de novo. Liberado para o dono, a recepção e o nível Gestor; para outros, ligue a permissão Reabrir comanda em Parâmetros.'],
  ] },
  { id: '2026-12-22-data-legivel', date: '2026-12-22', title: 'Dia da agenda mais fácil de ler', items: [
    ['melhoria', 'O dia mostrado no topo da agenda (ex.: Terça-feira, 22 de dezembro) ficou maior e na cor do texto, em vez do dourado clarinho.'],
  ] },
  { id: '2026-12-22-pesquisa-servico', date: '2026-12-22', title: 'Pesquisar serviço ao agendar', items: [
    ['melhoria', 'No novo agendamento (e ao editar um horário), tem um campo para pesquisar o serviço pelo nome: digite parte do nome (ex.: "naval") e clique no serviço, ou aperte Enter para escolher o primeiro.'],
  ] },
  { id: '2026-12-22-caixa-rapido', date: '2026-12-22', title: 'Caixa rápido na agenda', items: [
    ['novo', 'Na agenda, o botãozinho da carteira no canto de baixo, à direita, abre o caixa do dia num cartão pequeno na mesma tela: abrir e fechar o caixa, ver o que tem na gaveta e lançar entrada, despesa, sangria e suprimento sem sair da agenda.'],
  ] },
  { id: '2026-12-22-reverter-local', date: '2026-12-22', title: 'Reverter "No local" marcado por engano', items: [
    ['novo', 'Marcou "No local" (ou "Ausente") por engano? Clique com o botão direito no horário (ou segure o dedo no celular) e escolha Reverter. O horário volta para agendado, e os itens da comanda continuam lá.'],
  ] },
  { id: '2026-12-22-horario-wa', date: '2026-12-22', title: 'Pedir feedback e mandar o link pelo horário', items: [
    ['melhoria', 'No horário aberto na agenda, junto do Lembrete no WhatsApp, agora tem Pedir feedback e Enviar link de agendamento (já com o profissional). O botão Não deseja conversar saiu dali (continua no menu do horário).'],
  ] },
  { id: '2026-12-22-esticar-centro', date: '2026-12-22', title: 'Esticar horário só pelo centro', items: [
    ['melhoria', 'Para aumentar ou diminuir um horário na agenda, puxe o tracinho no centro da borda de cima ou de baixo. O resto do cartão não estica mais, e rolar a tela não muda o horário.'],
  ] },
  { id: '2026-12-22-agenda-fim', date: '2026-12-22', title: 'Agenda mostra até que horas vai o atendimento', items: [
    ['melhoria', 'Cada horário na agenda mostra o início e o fim (ex.: 19:40–20:20 Gustavo).'],
  ] },
  { id: '2026-12-21-trocar-item-motivo', date: '2026-12-21', title: 'Trocar item da comanda com motivo', items: [
    ['melhoria', 'Quem tem a permissão "Tirar ou trocar itens da comanda" (Parâmetros › Comanda) pode tirar ou trocar um serviço ou produto depois que o cliente chegou, escrevendo o motivo. O motivo fica no registro da agenda para o dono.'],
  ] },
  { id: '2026-12-21-feedback-profissional-certo', date: '2026-12-21', title: 'Feedback da Dois Córregos com o barbeiro certo', items: [
    ['correcao', 'Quando o cliente responde ao pedido de feedback da Dois Córregos (enviado pelo número da Sofia), a atendente agora sabe que a resposta é sobre o barbeiro daquele atendimento. Antes ela podia confundir com o barbeiro de costume do cliente.'],
  ] },
  { id: '2026-12-21-lembrete-endereco', date: '2026-12-21', title: 'Endereço no lembrete e recado atrasado', items: [
    ['correcao', 'O lembrete enviado pelo WhatsApp da unidade mostrava {endereco} em vez do endereço. Agora aparece o endereço cadastrado em Agenda › Configurações.'],
    ['correcao', 'Quando o WhatsApp da atendente volta depois de um tempo fora, recados curtos que ficaram parados ("a caminho", "ok", 👍) não recebem mais uma resposta fora de hora.'],
  ] },
  { id: '2026-12-21-sofia-nao-inventa', date: '2026-12-21', title: 'Sofia não supõe onde o cliente foi atendido', items: [
    ['correcao', 'A atendente só diz onde, com quem e a que horas o cliente foi atendido quando a agenda mostra o atendimento finalizado. Sem esse registro, ela agradece e, se ainda houver horário marcado, ajuda a liberar a vaga.'],
  ] },
  { id: '2026-12-21-sofia-libera-vaga', date: '2026-12-21', title: 'Sofia libera a vaga de quem não vem', items: [
    ['correcao', 'Quando o cliente avisa que não vem e que vai remarcar sozinho (pelo aplicativo ou depois), a atendente cancela o horário na hora para liberar a vaga. Se o sistema recusar por causa do prazo, ela pede para a recepção cancelar.'],
  ] },
  { id: '2026-12-21-feedback-dc', date: '2026-12-21', title: 'Feedback na Dois Córregos e freio no WhatsApp', items: [
    ['novo', 'A Dois Córregos passa a pedir feedback aos clientes novos e a quem foi pela 1ª vez com o barbeiro, depois da comanda finalizada. O pedido sai pelo número da Sofia, para não pesar no número da unidade.'],
    ['melhoria', 'Os lembretes que saem pelo WhatsApp da unidade respeitam o limite de mensagens por hora do número (aquecimento). O que passar do limite sai nos minutos seguintes, por ordem de horário.'],
  ] },
  { id: '2026-12-21-agendar-dados-obrigatorios', date: '2026-12-21', title: 'Nome, sobrenome e celular obrigatórios', items: [
    ['melhoria', 'Ao marcar um horário novo na agenda, a recepção e os barbeiros precisam informar nome, sobrenome e celular do cliente. Assim o lembrete e a confirmação sempre chegam, e não ficam horários só com o primeiro nome.'],
  ] },
  { id: '2026-12-21-sofia-aceite', date: '2026-12-21', title: 'Sofia marca quando o cliente aceita', items: [
    ['correcao', 'Quando a atendente oferece o mesmo horário com dois barbeiros e o cliente só responde "pode sim", ela já marca com o primeiro barbeiro citado e avisa com quem ficou, em vez de perguntar de novo. E, se ainda faltar alguma resposta do cliente, ela deixa claro que o horário ainda não está marcado.'],
  ] },
  { id: '2026-12-20-pro-setas-iphone', date: '2026-12-20', title: 'Agenda do profissional no iPhone', items: [
    ['correcao', 'No iPhone, o mês com as setas de semana anterior e próxima ficava escondido atrás da área do relógio e da câmera. Agora aparece logo abaixo dela.'],
  ] },
  { id: '2026-12-20-produto-sem-comissao', date: '2026-12-20', title: 'Produto sem comissão', items: [
    ['melhoria', 'Em Comissões › % diferente por produto, colocar 0 faz o produto não dar comissão (em branco continua usando o % padrão). Os Chaveiros da Dois Córregos já estão sem comissão.'],
  ] },
  { id: '2026-12-20-vendas-nova-america', date: '2026-12-20', title: 'Vendas do cliente também na Nova América', items: [
    ['novo', 'A sincronização da AppBarber passa a trazer os produtos que cada cliente comprou (das comandas que ela já lê, sem gastar crédito a mais).'],
    ['novo', 'O aviso de chegada no WhatsApp do barbeiro (totem ou "No local" na recepção) vem com o resumo do cliente: o que já comprou e há quantos dias, extras que já fez e o que ainda não foi vendido para ele. Vale nas duas unidades.'],
    ['correcao', 'Quem já fez combo com sobrancelha não aparece mais com "Sobrancelha" como ainda não vendida.'],
  ] },
  { id: '2026-12-20-vendas-cliente', date: '2026-12-20', title: 'Comanda: o que este cliente já comprou', items: [
    ['novo', 'Na comanda e na ficha do horário, novo quadro "Vendas para este cliente": produtos que ele já comprou (há quantos dias, quantas vezes e com quem), com o aviso "já pode oferecer de novo" depois de 30 dias, e os serviços extras que ele já fez.'],
    ['novo', '"Ainda não vendido para ele": extras que ele nunca fez e produtos que ele nunca comprou (os mais vendidos da casa primeiro, sem os que estão sem estoque). Na comanda, é só tocar para lançar.'],
    ['melhoria', 'Vale o que foi vendido por qualquer profissional da unidade nos últimos 2 anos, para ninguém oferecer de novo o que o cliente acabou de comprar com um colega.'],
  ] },
  { id: '2026-12-20-economia-appbarber', date: '2026-12-20', title: 'Menos créditos da AppBarber, sem mudar a operação', items: [
    ['melhoria', 'A Sofia guarda o cadastro dos clientes já encontrados por 7 dias (antes consultava a AppBarber a cada conversa). Cliente novo continua sendo conferido.'],
    ['melhoria', 'Lembretes, aviso de chegada, totem e Sofia passam a usar a mesma leitura da agenda de hoje, em vez de cada um ler a sua.'],
    ['melhoria', 'O aviso de chegada só confere a agenda quando há horário começando perto daquela hora.'],
    ['melhoria', 'Horários livres guardados por 10 minutos e a lista de profissionais por 3 dias. Os números da AppBarber (ranking) atualizam a cada 30 minutos.'],
  ] },
  { id: '2026-12-20-aviso-chegada-ab', date: '2026-12-20', title: 'Aviso de chegada também com a agenda da AppBarber', items: [
    ['novo', 'Na unidade que usa a AppBarber, quando a recepção marca o cliente como "No local" lá, o profissional recebe o aviso da chegada no WhatsApp dele (o servidor confere a agenda de hoje a cada 4 minutos, das 8h às 21h).'],
  ] },
  { id: '2026-12-20-aviso-chegada', date: '2026-12-20', title: 'Profissional avisado no WhatsApp quando o cliente chega', items: [
    ['novo', 'Quando a recepção marca o cliente como "No local" na agenda ou na comanda, o profissional recebe na hora uma mensagem no WhatsApp dele: quem chegou, o horário e os serviços. Igual ao check-in do totem.'],
    ['melhoria', 'Vale só para horários de hoje, manda uma vez por cliente (serviços seguidos viram um aviso só) e não avisa quando o próprio profissional marca.'],
  ] },
  { id: '2026-12-20-checklist-ranking', date: '2026-12-20', title: 'Checklist: quem não disputa o ranking não aparece', items: [
    ['melhoria', 'Quem está com "Participa do ranking" desmarcado (ex.: o dono) não aparece mais no Checklist Agenda Cheia nem na contagem de "sem registro" do dia.'],
    ['correcao', 'Dois Córregos: os checklists feitos antes da mudança de unidade (novembro até 16/12) passaram para o cadastro atual de cada profissional.'],
    ['novo', 'Dois Córregos: comissões de serviços e produtos configuradas com os mesmos percentuais usados na AppBarber.'],
  ] },
  { id: '2026-12-19-preco-justificado', date: '2026-12-19', title: 'Comanda: profissional altera valor com justificativa', items: [
    ['novo', 'Nova permissão "Alterar o valor de um serviço ou produto na comanda": o profissional pode mudar o valor, mas precisa escrever o motivo para salvar.'],
    ['novo', 'Cada alteração fica registrada para o dono (item, valor antigo e novo, quem mudou, cliente e o motivo). O dono vê um aviso na Agenda e a lista no Resumo do dia, com "Marcar como visto".'],
    ['melhoria', 'Dois Córregos: todos os profissionais já podem lançar serviços e produtos na comanda e alterar valores com justificativa.'],
  ] },
  { id: '2026-12-19-ranking-link', date: '2026-12-19', title: 'Ranking: quem mais trouxe clientes pelo link', items: [
    ['novo', 'Em Performance da equipe, novo quadro "Quem mais trouxe clientes pelo link": mostra no mês quantos clientes cada profissional trouxe pelo link pessoal dele, com medalhas para os 3 primeiros. Toda a equipe vê. É um destaque à parte e não muda a pontuação geral.'],
  ] },
  { id: '2026-12-19-origem-link', date: '2026-12-19', title: 'Origem dos agendamentos pelo link', items: [
    ['novo', 'Todo horário marcado pelo web app guarda de onde veio: o link de qual profissional ou o link geral da barbearia.'],
    ['novo', 'Em Agenda › Configurar › Web app do cliente, o dono vê no mês quantos agendamentos cada link trouxe, quantos clientes, quantos foram atendidos e o valor. O profissional vê no card do link dele quantos agendamentos o link dele trouxe no mês.'],
  ] },
  { id: '2026-12-19-link-profissional', date: '2026-12-19', title: 'Link de agendamento de cada profissional', items: [
    ['novo', 'Cada profissional tem o próprio link: o link da barbearia com /nome do profissional no final (ex.: …/agendar/nunosantosdoiscorregos/izaquias). O cliente que abrir já marca direto com ele.'],
    ['novo', 'O profissional vê o link dele em Clientes (no celular) e em Meu horário, com os botões Copiar e Enviar. O dono vê o link de todos em Agenda › Configurar › Link de cada profissional.'],
  ] },
  { id: '2026-12-19-ver-profissional', date: '2026-12-19', title: 'Ver como o profissional vê', items: [
    ['novo', 'No menu do dono, "Ver como o profissional vê": escolha um profissional e veja a agenda, as comandas, as comissões e os clientes do jeito que aparecem no celular dele, com os dados reais. Toque em Sair na faixa amarela para voltar.'],
  ] },
  { id: '2026-12-19-agenda-profissional', date: '2026-12-19', title: 'Agenda do profissional no celular', items: [
    ['novo', 'No celular, o profissional vê a agenda em tela cheia, como no app da AppBarber: mês e semana em cima, os horários dele com hora de início e fim, serviço e cliente, e o botão + para marcar.'],
    ['novo', 'Barra de baixo com atalhos: Comissões (sintético e analítico, por período), Comandas (abertas e fechadas, com filtro), Agenda, Clientes (busca e histórico, com Marcar horário) e Menu.'],
  ] },
  { id: '2026-12-19-webapp-historico', date: '2026-12-19', title: 'Web App: histórico completo do cliente', items: [
    ['melhoria', 'Em Agendamentos, o cliente vê os próximos horários e o histórico, incluindo os atendimentos e os horários marcados na AppBarber e nas outras unidades da barbearia (com o nome da unidade). Dá para tocar em Agendar de novo a partir de um atendimento antigo.'],
  ] },
  { id: '2026-12-19-ausentes', date: '2026-12-19', title: 'Ausentes: comanda vermelha e pagamento antecipado', items: [
    ['melhoria', 'Comanda marcada como Ausente (o cliente faltou sem avisar) agora fica vermelha na agenda.'],
    ['novo', 'Com 2 ausências, o cliente só garante o próximo horário pagando antes no Pix. Na Proteção da agenda dá para escolher o número de faltas, a chave Pix e se o pagamento é o valor total do serviço ou um sinal fixo.'],
    ['novo', 'No WhatsApp, a Sofia e a Luna dão a notícia com delicadeza, mandam o valor e a chave Pix, marcam o horário quando chega o comprovante e avisam a recepção para conferir o pagamento.'],
  ] },
  { id: '2026-12-19-fora-ranking', date: '2026-12-19', title: 'Profissional fora do ranking', items: [
    ['novo', 'Em Equipe, cada profissional tem a opção Participa do ranking. Desmarcada (ex.: o dono, que atende mas não disputa), ele some do ranking da unidade e do ranking geral das unidades, e a agenda dele continua normal.'],
  ] },
  { id: '2026-12-19-geral-mudanca', date: '2026-12-19', title: 'Ranking geral soma o mês de quem mudou de unidade', items: [
    ['correcao', 'No Ranking geral das unidades, quem mudou de unidade no meio do mês passa a somar os resultados e pontos de antes da mudança (feitos na unidade antiga) aos da unidade nova.'],
    ['correcao', 'O ranking da própria unidade também: quem veio de outra unidade da barbearia traz os resultados e os pontos do checklist de antes da mudança. Vale só para o ranking (o faturamento e o caixa da unidade não mudam).'],
  ] },
  { id: '2026-12-19-whatsapp-unidade', date: '2026-12-19', title: 'WhatsApp próprio da unidade', items: [
    ['novo', 'Uma unidade pode ter o próprio WhatsApp: a Sofia atende por ele (marca, remarca e cancela na agenda da unidade) e os lembretes e a confirmação da véspera da unidade saem por ele. Conecte em Configurações › Integração › Atendente IA › Conectar pelo QR code, com o celular do número da unidade. Até conectar, continua tudo pelo número da outra unidade.'],
  ] },
  { id: '2026-12-19-folga-jornada', date: '2026-12-19', title: 'Folga automática no checklist pela jornada', items: [
    ['novo', 'No checklist, a Disponibilidade comercial marca a folga sozinha no dia de folga do profissional: domingo (todos folgam), o dia sem horário na jornada da agenda (Agenda › Profissionais) ou o dia em que ele não atende na jornada da AppBarber (lida uma vez por semana).'],
    ['novo', 'Hora extra: se o profissional atendeu no dia de folga (agenda aberta), o dia vira Disponibilidade confirmada e ele ganha os pontos. Se a gestão desfizer a marcação automática, ela não volta para aquele dia.'],
  ] },
  { id: '2026-12-19-busca-comanda', date: '2026-12-19', title: 'Lupa para buscar na comanda', items: [
    ['novo', 'Na comanda, ao tocar em + serviço, + produto ou + plano mensal, aparece uma lupa: digite parte do nome (sem precisar de acento) e a lista mostra só o que combina. No computador, a lupa já abre pronta para digitar e o Enter escolhe o primeiro da lista.'],
  ] },
  { id: '2026-12-19-menu-unidades', date: '2026-12-19', title: 'Menu recolhido da agenda com as unidades', items: [
    ['correcao', 'Na agenda, o menu recolhido voltou a mostrar os ícones. Para quem tem mais de uma unidade, a troca de unidade aparece no menu recolhido como dois botões com as iniciais (ex.: NA e DC).'],
  ] },
  { id: '2026-12-19-cores-comanda', date: '2026-12-19', title: 'Cores da comanda pela ação', items: [
    ['melhoria', 'Na agenda, a cor da comanda mostra a etapa: agendado em azul médio, confirmado em azul escuro, cliente no local em laranja e finalizado em verde.'],
    ['melhoria', 'O encaixe passou a ser rosa (com a borda tracejada), para não confundir com o laranja do cliente no local.'],
  ] },
  { id: '2026-12-19-primeira-vez-unidades', date: '2026-12-19', title: 'Troféu de primeira vez vale para a barbearia toda', items: [
    ['correcao', 'Na agenda de uma unidade, o cliente que já foi atendido em outra unidade da barbearia não aparece mais como "primeira vez". O troféu fica só para quem nunca veio em nenhuma unidade.'],
    ['correcao', 'Os horários trazidos da AppBarber não mostram mais "undefined" no cartão da agenda: agora aparece "AppBarber".'],
  ] },
  { id: '2026-12-18-creditos', date: '2026-12-18', title: 'Contador de créditos da AppBarber mais fiel', items: [
    ['melhoria', 'Quando a AppBarber avisa que o saldo acabou, o sistema mede quanto o contador estava abaixo do real e passa a corrigir a estimativa com esse valor.'],
    ['novo', 'Se a AppBarber volta a funcionar depois de zerar, o app avisa "Recarga detectada" e pede para registrar quantos créditos foram comprados.'],
    ['correcao', 'O servidor não perde mais consultas no contador quando um envio falha ou a sincronização é interrompida.'],
  ] },
  { id: '2026-12-17-precos', date: '2026-12-17', title: 'Preço por dia da semana e por profissional', items: [
    ['novo', 'Na Agenda > Serviços, cada serviço tem "Preço por dia e por profissional": dá para fazer promoção em dias da semana (ex.: segunda a quarta mais barato) e cobrar um preço próprio de um profissional.'],
    ['melhoria', 'O link de agendamento, a Sofia e a comanda já usam o preço certo do dia e do profissional. O preço do profissional tem prioridade sobre o do dia.'],
  ] },
  { id: '2026-12-17-unidades', date: '2026-12-17', title: 'Duas unidades com o mesmo login e ranking geral', items: [
    ['novo', 'Quem tem acesso a mais de uma unidade (empresa) troca de unidade direto no menu, sem sair da conta. Cada unidade tem a própria equipe, agenda, metas e números.'],
    ['novo', 'No Início, o dono pode ver o "Ranking geral das unidades": o pódio e o ranking juntam os profissionais de todas as unidades, com o nome da unidade de cada um.'],
    ['melhoria', 'Uma unidade pode usar o WhatsApp da outra para os lembretes. O lembrete pode trazer o endereço da unidade (escreva {endereco} no texto) e, por 60 dias, avisa quando o profissional do cliente mudou de unidade.'],
    ['melhoria', 'A Sofia sabe quais profissionais atendem na outra unidade: ela explica a mudança, passa o endereço e o link de agendamento da outra unidade, e nunca diz que o profissional saiu da barbearia.'],
  ] },
  { id: '2026-12-16-sofia-outro-dia', date: '2026-12-16', title: 'Sofia já sugere horários quando o cliente quer outro dia', items: [
    ['melhoria', 'Quando o cliente pede para remarcar "para outro dia" sem dizer qual, a Sofia não pergunta mais em aberto: ela já oferece 2 ou 3 horários nos próximos dias com o mesmo profissional, perto do dia e horário de costume do cliente. O horário atual só é trocado quando ele escolhe o novo.'],
  ] },
  { id: '2026-12-16-whatsapp-salao-aviso', date: '2026-12-16', title: 'WhatsApp do salão: aviso quando cair e contato na agenda online', items: [
    ['novo', 'Em Configurações › WhatsApp do salão, escolha um número em "Avisar se desconectar". Se o WhatsApp do salão se desconectar do sistema, esse número recebe um aviso no WhatsApp com o passo a passo para religar.'],
    ['melhoria', 'Agenda online: quando o código não pode ser enviado (WhatsApp do salão fora do ar), a cliente vê o botão "Falar com o salão no WhatsApp", com a mensagem já escrita, para marcar direto com vocês.'],
  ] },
  { id: '2026-12-15-whatsapp-empresa-certa', date: '2026-12-15', title: 'Mensagens sempre pelo WhatsApp da própria empresa', items: [
    ['correcao', 'Quando o WhatsApp próprio de uma empresa (conectado pelo QR code no app) caía, os lembretes, confirmações e códigos da agenda dela podiam sair pelo número de outra empresa atendida pelo mesmo servidor. Agora cada empresa só manda mensagens pelo próprio WhatsApp; se ele cair, as mensagens esperam a reconexão.'],
  ] },
  { id: '2026-12-15-reuniao-individual', date: '2026-12-15', title: 'Reunião individual com cada profissional', items: [
    ['novo', 'Novo em Gestão de pessoas: Reunião individual. Escolha o profissional e o mês e os slides saem prontos: resultado com faturamento, produtos, serviços extras e ticket comparados com o mês anterior (em alta, estável ou em queda), gráfico da evolução, o que foi bem, pontos de atenção, plano de ação, metas para o próximo mês e combinados.'],
    ['novo', 'Você edita o texto de qualquer slide, acrescenta slides novos, muda a ordem e tira o que não quiser. A versão editada fica salva por profissional e mês.'],
    ['novo', 'Botão Apresentar abre os slides em tela cheia (setas do teclado para passar) e Baixar PDF gera uma página por slide.'],
  ] },
  { id: '2026-12-14-sofia-recepcao-presa', date: '2026-12-14', title: 'Sofia: conversa não fica presa com a recepção', items: [
    ['correcao', 'Quando a Sofia passava uma conversa para a recepção e ninguém da equipe respondia, a conversa podia ficar com a recepção para sempre, e a Sofia não respondia mais aquele cliente. Agora, depois de 2 horas sem resposta da equipe, ela volta a atender quando o cliente escreve.'],
  ] },
  { id: '2026-12-14-sofia-prof-saiu', date: '2026-12-14', title: 'Sofia confere se o barbeiro ainda está na casa', items: [
    ['correcao', 'Antes de oferecer "o de sempre", a Sofia confere na agenda se o profissional de costume do cliente ainda trabalha na barbearia. Se ele saiu, ela não oferece mais horário com ele: mantém o serviço e o dia de costume e pergunta se o cliente tem preferência entre os profissionais de hoje.'],
  ] },
  { id: '2026-12-14-agenda-sem-pref-form', date: '2026-12-14', title: 'Agenda: formulário mais enxuto', items: [
    ['melhoria', 'Saiu do novo horário a caixa "Cliente sem preferência de profissional". No computador, dá para marcar pelo botão direito no horário. Quem vem da lista de espera sem preferência continua marcado assim.'],
  ] },
  { id: '2026-12-14-agenda-form-celular', date: '2026-12-14', title: 'Agenda: novo horário arrumado no celular', items: [
    ['correcao', 'No celular, o campo do dia não passa mais da borda e o horário fica alinhado com a duração.'],
    ['melhoria', 'Serviços sem a moldura branca, e os botões ficaram grandes: Fechar à esquerda e Marcar à direita, como no computador.'],
  ] },
  { id: '2026-12-14-sofia-msg-ilegivel', date: '2026-12-14', title: 'Sofia: menos avisos de "mensagem que não abriu"', items: [
    ['correcao', 'Quando o WhatsApp do servidor não consegue abrir uma mensagem de primeira, ele pede de novo ao celular do cliente e ela costuma chegar em segundos. Antes a Sofia ignorava essa segunda chegada e já avisava a equipe; agora ela responde normalmente e só avisa se a mensagem não chegar em 2 minutos.'],
  ] },
  { id: '2026-12-14-agenda-protecao', date: '2026-12-14', title: 'Agenda: menos cadeira vazia e menos falta', items: [
    ['novo', 'Vaga liberada avisa a lista de espera: quando um horário é cancelado, a Sofia manda no WhatsApp para até 3 pessoas da lista daquele dia e período, com o link para marcar. Ligue em Agenda › Configurar › Proteção da agenda.'],
    ['novo', 'Cliente atrasado: 10 minutos depois do início sem chegar, o cartão fica com a borda laranja piscando. No botão direito, "Avisar atraso" manda uma mensagem pronta no WhatsApp.'],
    ['novo', 'Sinal no Pix para quem falta muito: a partir do número de faltas que você escolher, o cliente recebe o pedido de sinal ao marcar. A recepção marca "Sinal recebido" no botão direito e o valor é descontado na comanda. Se faltar de novo, o sinal fica no caixa.'],
    ['novo', 'Desfazer: depois de arrastar, esticar, trocar de profissional, cancelar ou mudar o status, aparece o botão Desfazer por 8 segundos.'],
    ['novo', 'Botão "Horário livre" na agenda: mostra os 3 próximos horários vagos de cada profissional para o serviço escolhido. Um toque já abre o agendamento.'],
    ['novo', 'Etiquetas do cliente (VIP, Reclamou, Indicação, Atenção...) e venda rápida de produto pelo botão direito.'],
    ['melhoria', 'A agenda se atualiza sozinha a cada 30 segundos para mostrar o que outra pessoa mudou.'],
    ['melhoria', 'O encaixe agora também é conferido no servidor: só o dono ou a recepção com permissão de encaixe.'],
    ['correcao', 'Os ícones de aniversariante (🎂) e "não deseja conversar" (🤫) voltaram a aparecer certos no cartão.'],
  ] },
  { id: '2026-12-14-agenda-primeira-vez', date: '2026-12-14', title: 'Agenda: troféu na primeira vez', items: [
    ['novo', 'O horário do cliente que vem pela primeira vez (primeiro agendamento na casa) ganha um troféu dourado brilhando no cartão. O resumo ao passar o mouse também mostra "Primeira vez na casa".'],
  ] },
  { id: '2026-12-14-agenda-resumo', date: '2026-12-14', title: 'Agenda: resumo ao passar o mouse', items: [
    ['novo', 'No computador, pare o mouse sobre um horário para ver o resumo: cliente (final do telefone), serviços e produtos, horário e profissional, status, valor do agendamento e da comanda (ou como foi pago), origem, etiquetas (plano mensal, encaixe, aniversariante...), observação e histórico (visitas, última vez e faltas).'],
    ['novo', 'Cliente no local mostra há quanto tempo está esperando.'],
    ['melhoria', 'Quem não tem acesso ao caixa não vê os valores no resumo (só nos próprios horários).'],
  ] },
  { id: '2026-12-14-agenda-trocar-barbeiro', date: '2026-12-14', title: 'Agenda: arrastar para outro barbeiro', items: [
    ['novo', 'Arraste o horário para a coluna de outro profissional para passar o cliente para ele. Dá para mudar a hora no mesmo movimento. Se o outro já tiver cliente nesse horário, o sistema pergunta se deixa como encaixe.'],
    ['melhoria', 'Cliente que já está no local também pode ser arrastado para outro horário ou profissional.'],
  ] },
  { id: '2026-12-14-plano-comissao', date: '2026-12-14', title: 'Plano mensal: comissão por sessão', items: [
    ['correcao', 'A finalização rápida (botão direito na agenda) agora reconhece a sessão do plano mensal: o serviço fica a R$ 0 e a sessão é contada.'],
    ['melhoria', 'O barbeiro recebe a comissão do plano a cada atendimento finalizado, sobre o valor da sessão (preço do plano ÷ sessões). Se o cliente tem plano e ainda não usou a sessão no horário, a finalização rápida abre a comanda para você decidir.'],
  ] },
  { id: '2026-12-14-planos-mensais', date: '2026-12-14', title: 'Planos mensais na comanda', items: [
    ['novo', 'Na comanda, toque em + plano mensal para vender um plano ao cliente: escolha o plano e a forma de pagamento. O valor entra no caixa na hora e o atendimento de hoje já conta como a 1ª sessão (fica a R$ 0).'],
    ['melhoria', '"Pacotes" agora se chamam "Planos mensais" em todo o sistema: menu, agenda (ícone 🗓️), comanda, caixa e mensagens do WhatsApp.'],
  ] },
  { id: '2026-12-14-agenda-esticar', date: '2026-12-14', title: 'Agenda: esticar horário e bloqueio', items: [
    ['novo', 'Na agenda, puxe a borda de cima ou de baixo de um horário para mudar o início ou o fim do atendimento (de 5 em 5 minutos). Se encostar em outro cliente, o sistema pergunta se deixa como encaixe.'],
    ['novo', 'O bloqueio também estica e encolhe pela borda, com as mesmas regras de quem pode bloquear.'],
    ['correcao', 'Arrastar um encaixe para outro horário não tira mais a marcação de encaixe.'],
  ] },
  { id: '2026-12-14-agenda-encaixe-recepcao', date: '2026-12-14', title: 'Agenda: encaixe pela recepção', items: [
    ['novo', 'No cartão do agendamento, a recepção (e o dono) tem a opção Encaixe: marca o cliente em qualquer horário, mesmo com bloqueio (almoço), fora do expediente ou em cima de outro cliente, e ajusta a duração do atendimento. O encaixe não vale para o web app nem para a atendente IA.'],
  ] },
  { id: '2026-12-14-agenda-x-vermelho', date: '2026-12-14', title: 'Agenda: ícone de cancelar', items: [
    ['melhoria', 'No menu do botão direito, "Cancelar horário" ganhou um X vermelho.'],
  ] },
  { id: '2026-12-14-agenda-fluida', date: '2026-12-14', title: 'Agenda: atualização sem "Carregando o dia"', items: [
    ['melhoria', 'Depois de marcar, cancelar, mudar o status ou fechar uma comanda, a agenda continua na tela e só atualiza o que mudou, sem passar pela tela "Carregando o dia…".'],
  ] },
  { id: '2026-12-14-agenda-botao-direito', date: '2026-12-14', title: 'Agenda: botão direito no horário', items: [
    ['novo', 'No computador, clique com o botão direito num horário da agenda para as ações rápidas: Abrir comanda, Finalizar comanda (escolhe Pix, Dinheiro, Débito ou Crédito e confirma, sem abrir a comanda), Confirmar, No local, Ausente, Cancelar, Sem preferência, Alterar para encaixe, Não deseja conversar, Ver horário e Editar ou remarcar.'],
  ] },
  { id: '2026-12-14-agenda-botoes', date: '2026-12-14', title: 'Agenda: botões do cartão', items: [
    ['melhoria', 'No cartão da agenda, Fechar (ou Voltar) fica sempre à esquerda e o botão de confirmar (Marcar, Salvar, Bloquear) sempre à direita.'],
  ] },
  { id: '2026-12-14-agenda-abas', date: '2026-12-14', title: 'Agenda: abas no cartão e agendamento recorrente', items: [
    ['novo', 'No cartão da agenda (computador), abas Novo agendamento, Bloquear horário, Desbloquear horário e Agendamento recorrente. O bloqueio já vem com o profissional e o horário em que você clicou.'],
    ['novo', 'Agendamento recorrente: marca o mesmo cliente, serviço e horário toda semana (ou a cada 2, 3 ou 4 semanas), até 12 vezes. Se algum dia já tiver cliente, os outros são marcados e o sistema avisa qual não deu.'],
  ] },
  { id: '2026-12-14-agenda-cartao', date: '2026-12-14', title: 'Agenda: agendar num cartão por cima da agenda', items: [
    ['melhoria', 'No computador, tocar num espaço vazio ou num horário abre um cartão por cima da agenda, sem trocar de página: a agenda continua visível atrás. Para fechar, toque no X, fora do cartão ou aperte Esc.'],
  ] },
  { id: '2026-12-14-agenda-letra', date: '2026-12-14', title: 'Agenda: letra maior nos cartões', items: [
    ['melhoria', 'No computador, a letra dos cartões da agenda ficou maior: nome do cliente, serviço e status mais fáceis de ler de longe.'],
  ] },
  { id: '2026-12-14-agenda-20min', date: '2026-12-14', title: 'Agenda: horas de 20 em 20 minutos', items: [
    ['melhoria', 'No computador, a coluna de horas e as linhas da agenda vão de 20 em 20 minutos, com números maiores e menos poluição. Os cartões continuam do mesmo tamanho.'],
  ] },
  { id: '2026-12-14-agenda-cartoes', date: '2026-12-14', title: 'Agenda: cartões maiores', items: [
    ['melhoria', 'No computador, os cartões dos horários ficaram maiores (mais altos e com letra maior) e o nome do cliente usa até duas linhas, sem cortar os ícones.'],
    ['correcao', 'O fundo das colunas da agenda agora vai até o fim do dia.'],
  ] },
  { id: '2026-12-14-agenda-cor-unica', date: '2026-12-14', title: 'Agenda: colunas no mesmo tom', items: [
    ['melhoria', 'No computador, as colunas dos profissionais na agenda ficam todas no mesmo tom de preto (sem a faixa alternada).'],
  ] },
  { id: '2026-12-14-agenda-etapa2', date: '2026-12-14', title: 'Agenda: lista de espera, sem cadastro, sem preferência e novos ícones', items: [
    ['novo', 'Lista de espera no Painel da agenda: ponha o cliente que queria um horário sem vaga (serviço, profissional, dia e período). Com um toque em Agendar, abre o novo horário já preenchido e o cliente sai da lista.'],
    ['novo', 'Alerta no Painel quando tem cliente na lista de espera para o dia (e horário cancelado para encaixar).'],
    ['novo', 'Cores novas: Sem cadastro (roxo, cliente só com o nome) e Sem preferência (escuro, cliente que não escolheu profissional). No novo horário tem a opção "Cliente sem preferência de profissional"; quem marca pelo web app sem escolher profissional já entra assim.'],
    ['novo', 'Ícones 🎂 Aniversariante (aniversário no dia do horário) e 🤫 Cliente não deseja conversar (marque no horário do cliente).'],
  ] },
  { id: '2026-12-14-agenda-recepcao-2', date: '2026-12-14', title: 'Agenda da recepção igual à referência', items: [
    ['melhoria', 'No computador, a Agenda ocupa a tela toda: topo fino com a busca de clientes, barra com Profissionais, Meta, data, zoom, Modo recepção e Painel, e a grade de 10 em 10 minutos logo abaixo.'],
    ['novo', 'Modo recepção: deixa a agenda em tela cheia, sem menu e sem topo. Para sair, toque em Sair da tela cheia ou aperte Esc.'],
    ['novo', 'O Painel agora flutua por cima da agenda, com mini calendário (pontinho nos dias com horários), Nova comanda, Produtos/Serviços (consulta rápida), Legenda, Ícones e Alertas. Resumo do dia e Configurar também ficam no Painel.'],
    ['melhoria', 'Os status passam a se chamar No local (antes Chegou), Realizado (antes Finalizado) e Ausência (antes Faltou), com as cores da legenda. Os horários mostram ícones de pacote, cupom, web app e atendente IA.']] },
  { id: '2026-12-14-agenda-recepcao', date: '2026-12-14', title: 'Agenda da recepção no computador', items: [
    ['novo', 'No computador, a Agenda ganhou um formato para a recepção: o menu vira uma barra fina só com os ícones (a seta › abre o menu completo) e tudo fica numa linha só: profissionais, meta do dia, data, busca, Novo horário e Painel.'],
    ['novo', 'Botão Painel: abre ao lado o mini calendário do mês, as ações (novo horário, bloquear, desbloquear), a consulta rápida de serviços e produtos com preço, duração e estoque, e a legenda das cores.'],
    ['melhoria', 'A grade mostra a foto de cada profissional, o nome e as horas ficam fixos ao rolar, e ela abre já no horário de agora.']] },
  { id: '2026-12-14-agenda-tela-cheia', date: '2026-12-14', title: 'Agenda com a tela inteira no computador', items: [
    ['melhoria', 'No computador, ao abrir a Agenda o menu lateral recolhe sozinho e a agenda ocupa a largura toda, mostrando mais profissionais de uma vez. Para abrir o menu, toque no ☰ no canto de cima; nas outras telas ele volta a ficar fixo.']] },
  { id: '2026-12-13-sofia-hora-extra', date: '2026-12-13', title: 'Sofia e a hora extra em dia fechado', items: [
    ['correcao', 'A Sofia não diz mais ao cliente que a barbearia está fechada num dia em que ele já tem horário marcado (ex.: domingo com hora extra). Antes de falar que a casa fecha num dia, ela confere na agenda se algum profissional abriu horários.']] },
  { id: '2026-12-12-sofia-qr', date: '2026-12-12', title: 'Conectar a Sofia pelo QR code no app', items: [
    ['novo', 'Em Integração & API › Atendente IA, o bloco "WhatsApp da Sofia" mostra um QR code para reconectar o número dela direto pelo app, sem precisar do terminal do servidor.']] },
  { id: '2026-12-12-protecao-numero', date: '2026-12-12', title: 'Proteção do WhatsApp contra restrição', items: [
    ['novo', 'O servidor agora limita as conversas novas no WhatsApp dos clientes: no máximo 15 por hora e 80 por dia, somando lembretes, confirmações, convites e as conversas que a recepção começa pelo celular. Respostas a quem escreveu não contam.'],
    ['melhoria', 'Quando o limite é atingido, lembretes e confirmações esperam e saem na hora seguinte, em vez de serem perdidos.']] },
  { id: '2026-12-10-troca-empresa', date: '2026-12-10', title: 'Troca de empresa no mesmo aparelho', items: [
    ['correcao', 'Ao sair de uma empresa e entrar em outra no mesmo aparelho, a tela de Integração & API podia continuar mostrando as conexões da empresa anterior. Agora o sistema recarrega tudo ao trocar de empresa.']] },
  { id: '2026-12-10-avisos-whatsapp-salao', date: '2026-12-10', title: 'Confirmação e lembrete pelo WhatsApp do salão', items: [
    ['novo', 'Com o WhatsApp do salão conectado pelo QR code, a Confirmação de presença (na véspera) e o Lembrete de agendamento (horas antes) saem por esse número, lendo a agenda do sistema.'],
    ['novo', 'Na confirmação, a cliente responde 1 para confirmar (o horário fica Confirmado na agenda) ou 2 para cancelar (o horário é liberado e ela recebe o link para remarcar). Outras respostas chegam no celular do salão.']] },
  { id: '2026-12-10-gendo-desconectar', date: '2026-12-10', title: 'Desconectar o Gendo', items: [
    ['novo', 'Integração & API › Sincronização Gendo: botão Desconectar (pede confirmação). Apaga o endereço e o token do Gendo; clientes, histórico, serviços e horários já trazidos continuam no sistema.']] },
  { id: '2026-12-10-agenda-zoom', date: '2026-12-10', title: 'Agenda: aumentar ou diminuir', items: [
    ['novo', 'Agenda do dia: botões − e + acima da grade aumentam ou diminuem os horários e a letra (de 70% a 200%). Toque no número para voltar ao normal.'],
    ['novo', 'Cada pessoa escolhe o tamanho no próprio celular ou computador, e ele fica guardado para as próximas vezes.']] },
  { id: '2026-12-10-agenda-curtos', date: '2026-12-10', title: 'Agenda: serviço aparece nos horários curtos', items: [
    ['correcao', 'Horários curtos (20 ou 30 minutos) agora mostram o serviço ao lado do nome da cliente, em vez de só o nome.'],
    ['correcao', 'Horários trazidos do Gendo sem valor passaram a usar o preço do serviço no catálogo, e o total marcado do dia fica certo.']] },
  { id: '2026-12-10-webapp-tema', date: '2026-12-10', title: 'Link de agendamento: modo dia ou noite', items: [
    ['novo', 'Agenda › Configurar › Web app do cliente › Aparência: escolha Modo noite (fundo escuro), Modo dia (fundo claro) ou Automático (segue o celular do cliente). As cores do seu logo continuam valendo nos dois modos.'],
    ['melhoria', 'Para salões, o link de agendamento agora fala "o salão" em vez de "a barbearia".']] },
  { id: '2026-12-10-servicos-categorias', date: '2026-12-10', title: 'Serviços por categoria no link de agendamento', items: [
    ['novo', 'No link de agendamento, os serviços aparecem separados por categoria (ex.: Depilação, Cabelo, Sobrancelha). O cliente toca na categoria para abrir; a busca procura em todas.'],
    ['novo', 'Cadastros › Serviços: novo campo Categoria em cada serviço. Na agenda, a lista de serviços também vem agrupada.'],
    ['correcao', 'Ao escolher um serviço no link, a tela não volta mais para o topo. O botão Continuar fica fixo embaixo, mostrando quantos serviços foram escolhidos.']] },
  { id: '2026-12-10-whatsapp-qr', date: '2026-12-10', title: 'Conectar o WhatsApp do salão pelo QR code', items: [
    ['novo', 'Integração & API › WhatsApp do salão: toque em Conectar WhatsApp e leia o QR code com o celular do salão (WhatsApp › Aparelhos conectados › Conectar um aparelho), como no WhatsApp Web.'],
    ['novo', 'Conectado, o código de confirmação do cadastro no link de agendamento e as confirmações de horário saem por esse número. Dá para desconectar pelo mesmo cartão.']] },
  { id: '2026-12-10-agenda-arrastar-encaixe', date: '2026-12-10', title: 'Agenda: arrastar horário e encaixe', items: [
    ['novo', 'Agenda: arraste um horário para cima ou para baixo para mudar a hora. No celular, segure o horário um instante e arraste.'],
    ['novo', 'Encaixe: se já tiver cliente naquele horário, o sistema pergunta se você quer deixar os dois ao mesmo tempo. Os dois aparecem lado a lado na coluna do profissional.'],
    ['novo', 'Importar do Gendo agora traz também o catálogo de serviços (duração e preço), já ligado a cada profissional pelas categorias que ela atende no Gendo.']] },
  { id: '2026-12-10-gendo-importar', date: '2026-12-10', title: 'Trazer clientes e agenda do Gendo', items: [
    ['novo', 'Integração & API › Sincronização Gendo: botão Importar do Gendo. Traz o cadastro de todos os clientes e lança na agenda os horários já marcados a partir da data escolhida, na profissional de mesmo nome. Não traz faturamento e pode ser repetido sem duplicar nada.'],
    ['novo', 'Cada cliente importado vem com o histórico do Gendo: visitas, faltas, cancelamentos, serviços mais feitos, dia e horário em que costuma vir e de quantos em quantos dias voltava. Aparece em Cadastros › Clientes e na ficha do cliente na agenda.']] },
  { id: '2026-12-10-gendo-conexao', date: '2026-12-10', title: 'Conexão com o Gendo', items: [
    ['novo', 'Integração & API › Sincronização com o sistema: nova opção Gendo. Informe o endereço do seu Gendo e o token da API e toque em Testar conexão.'],
    ['novo', 'O token fica guardado no servidor e só aparecem os 4 últimos caracteres.']] },
  { id: '2026-12-10-sync-generico', date: '2026-12-10', title: 'Sincronização com o sistema', items: [
    ['melhoria', 'Integração & API: o cartão agora se chama Sincronização com o sistema. Primeiro você escolhe o sistema que usa (AppBarber ou outro); o nome do sistema aparece no cartão depois de conectado.'],
    ['melhoria', 'Com outro sistema, o cartão leva direto ao Passo a passo (guia para o suporte) e à chave da API.']] },
  { id: '2026-12-10-admin-liberar-plano', date: '2026-12-10', title: 'Painel do SaaS: liberar plano sem assinatura', items: [
    ['novo', 'Painel do SaaS: botão Liberar plano em cada empresa. Escolha Essencial, Profissional ou Premium e o prazo (30 dias, 3 meses, 6 meses, 1 ano ou sem prazo). A empresa usa o plano como cortesia, sem assinar.'],
    ['melhoria', 'Na tela Assinatura da empresa aparece qual plano foi liberado e até quando.']] },
  { id: '2026-12-10-horario-por-dia', date: '2026-12-10', title: 'Horário de funcionamento por dia da semana', items: [
    ['novo', 'Configurações › Indicadores e metas › Horário de funcionamento: cada dia da semana tem a sua abertura e o seu fechamento (ex.: segunda a sexta das 9h às 19h e sábado das 9h às 18h). Desmarque os dias em que fecha.'],
    ['novo', 'Botão para copiar o horário de segunda para terça a sexta.'],
    ['melhoria', 'A agenda, o web app do cliente, a Sofia, os lembretes e a busca na AppBarber seguem o horário de cada dia. A taxa de ocupação usa a média de horas dos dias abertos.'],
    ['correcao', 'Agora dá para marcar a empresa aberta todos os dias (antes, sem nenhum dia fechado, o domingo continuava fechado).']] },
  { id: '2026-12-10-ag-demo-app', date: '2026-12-10', title: 'Web app do cliente na demonstração', items: [
    ['novo', 'Na demonstração, Agenda › Configurar mostra o link do web app do cliente com Copiar e Abrir. Ele abre o app como o cliente vê, com os profissionais e serviços da demonstração.'],
    ['novo', 'Para entrar no app da demonstração, use qualquer WhatsApp e o código 1234. Nada é enviado.'],
    ['novo', 'O horário marcado pelo app aparece na hora na Agenda da demonstração (no mesmo navegador), com a origem Web app.']] },
  { id: '2026-12-10-fin-taxas-precos', date: '2026-12-10', title: 'Financeiro: taxas da maquininha, fornecedores e preço ideal', items: [
    ['novo', 'Financeiro › Taxas: quanto foi pago de taxa de maquininha no mês, por máquina e por bandeira, com a taxa média e a projeção do ano.'],
    ['novo', 'Na comanda, ao receber no cartão ou no Pix, escolha a maquininha e a bandeira: a taxa sai certa no relatório.'],
    ['novo', 'Com a AppBarber: as formas de pagamento das comandas chegam pela sincronização. Ligue cada uma (ex.: "Crédito Visa") à maquininha e à bandeira uma vez.'],
    ['novo', 'Sem comandas no sistema? Digite o total vendido no mês por maquininha, forma e bandeira e o sistema calcula as taxas.'],
    ['novo', 'Financeiro › Fornecedores: gasto com cada fornecedor no mês, em 3, 6 ou 12 meses, mês a mês, para negociar.'],
    ['novo', 'Financeiro › Preços: preço ideal de cada serviço e produto (insumos, custo fixo por hora atendida, impostos, taxa, comissão e lucro desejado), o lucro no preço atual e um simulador.'],
    ['melhoria', 'As taxas da maquininha calculadas entram sozinhas nos custos variáveis do Resultado.'],
  ] },
  { id: '2026-12-09-fin-painel', date: '2026-12-09', title: 'Painel Financeiro', items: [
    ['novo', 'Menu Financeiro (só o dono): o resultado do mês com faturamento, custos variáveis, margem de contribuição, custos fixos, lucro, investimentos e o ponto de equilíbrio.'],
    ['novo', 'Lançamentos: contas a pagar e receitas extras, com categoria, fornecedor, vencimento e forma de pagamento. Um toque marca como pago.'],
    ['novo', 'Contas que se repetem todo mês (aluguel, internet, sistema) são criadas sozinhas em cada mês. Na aba Todo mês você ajusta o valor e o dia.'],
    ['melhoria', 'Aviso das contas vencidas e das que ainda estão em aberto no mês.'],
  ] },
  { id: '2026-12-09-fin-cadastros', date: '2026-12-09', title: 'Financeiro: fornecedores, categorias e maquininhas', items: [
    ['novo', 'Cadastros › Fornecedores: quem vende para a barbearia, com contato, CNPJ e observações. Cada produto à venda fica ligado ao fornecedor, com o custo por unidade e a margem calculada na hora.'],
    ['novo', 'Cadastros › Categorias financeiras: custos fixos, custos variáveis e investimentos, já com as categorias mais comuns de uma barbearia. Dá para renomear, desativar e criar novas.'],
    ['novo', 'Cadastros › Maquininhas e taxas: cada máquina com a taxa do Pix e, por bandeira, as taxas do débito, do crédito à vista e do parcelado (2 a 6x e 7 a 12x).'],
  ] },
  { id: '2026-12-09-economia-creditos', date: '2026-12-09', title: 'Menos créditos da AppBarber', items: [
    ['melhoria', 'As consultas à AppBarber ficam guardadas por alguns minutos e valem para todas as funções (Sofia, vagas, lembretes, totem…): a mesma consulta não é paga duas vezes.'],
    ['melhoria', 'O histórico de dias que já passaram fica guardado por horas, e o cadastro do cliente por 10 minutos.'],
    ['melhoria', 'Convites para vagas a cada 30 minutos e agenda cheia de hora em hora. De noite (22h às 7h), a sincronização das comandas roda de hora em hora.'],
  ] },
  { id: '2026-12-08-sofia-elogio', date: '2026-12-08', title: 'Sofia entende melhor os elogios', items: [
    ['correcao', 'Expressões como "sem contar com a recepção, todos vocês são top" agora são entendidas como elogio, e não como crítica. Na dúvida, a Sofia pergunta antes de registrar uma crítica.'],
    ['melhoria', 'Se o cliente disser que a Sofia entendeu errado, ela desfaz a crítica, avisa o dono (e o profissional, se tinha sido avisado) e volta a atender a conversa.'],
    ['melhoria', 'Crítica desfeita não conta no relatório semanal do profissional.'],
  ] },
  { id: '2026-12-08-totem-link', date: '2026-12-08', title: 'Link do totem sempre visível', items: [
    ['melhoria', 'O link do tablet fica guardado na conta: o dono vê, copia e abre o link na aba Totem em qualquer aparelho. Links gerados antes desta mudança precisam ser gerados de novo uma vez.'],
    ['melhoria', 'O botão Gerar novo link continua disponível, para trocar o link se ele vazar ou para desligar um tablet antigo.'],
  ] },
  { id: '2026-12-08-pai-filho', date: '2026-12-08', title: 'Pacote dividido: pai e filho', items: [
    ['novo', 'Nas regras do pacote, marque "Pode ser dividido com outra pessoa" (ex.: pai e filho, 2 cortes para cada).'],
    ['novo', 'Na venda, escreva o nome da segunda pessoa e escolha para quem é cada sessão. Na agenda, o horário aparece com o nome de quem vai ser atendido.'],
    ['melhoria', 'O pacote, o pagamento e as mensagens do WhatsApp ficam com o responsável; a lista de horários da mensagem mostra o nome de quem vai em cada sessão.'],
    ['novo', 'Idade máxima da outra pessoa (ex.: filho até 12 anos): na venda, a idade é obrigatória e o sistema não deixa passar do limite.'],
    ['melhoria', 'Só o responsável e a pessoa informada na venda podem usar as sessões do pacote.'],
  ] },
  { id: '2026-12-08-aba-totem', date: '2026-12-08', title: 'Nova aba Totem', items: [
    ['novo', 'Totem no menu principal: status (funcionando, desligado ou aguardando o servidor), o link do tablet com Copiar e Abrir, as configurações e as ofertas do totem num lugar só.'],
    ['novo', 'Passo a passo para instalar no tablet: tela cheia, adicionar à tela inicial e prender o app na tela.'],
    ['melhoria', 'O link do totem continua aparecendo no aparelho de quem gerou, enquanto for o link atual.'],
  ] },
  { id: '2026-12-08-pacote-regras', date: '2026-12-08', title: 'Pacotes com regras próprias e sessões agendadas', items: [
    ['novo', 'Cada pacote tem as suas regras, definidas pelo dono: prazo para usar, profissional e horário fixos, dias da semana permitidos, intervalo entre as sessões, faltas, troca de serviço com acréscimo, desconto nos produtos, brinde e regras escritas.'],
    ['novo', 'Na venda, as sessões são agendadas de uma vez: escolha o profissional, o dia e o horário da 1ª sessão; o sistema monta as outras pelo intervalo e avisa se alguma cai num dia não permitido ou passa do prazo.'],
    ['novo', 'Falta sem aviso (ou desmarcar em cima da hora) conta sozinha como sessão feita, se o pacote tiver essa regra.'],
    ['novo', 'Mensagens automáticas no WhatsApp da empresa: na contratação (com todos os horários e as regras) e depois de cada sessão (quantas restam e os próximos horários). O texto de cada uma é editável no pacote.'],
    ['novo', 'Pacotes com mais de um serviço (ex.: corte ou barba): na venda, escolha o serviço de cada sessão (ex.: 2 cortes + 2 barbas).'],
    ['novo', 'Roteiro das sessões: cada sessão do pacote pode ter o seu serviço (ex.: corte e barba numa semana, barba e pézinho na outra). A troca de serviço da venda vale também no roteiro.'],
    ['melhoria', 'Na comanda de uma sessão do pacote, o serviço já abre a R$ 0 e os benefícios aparecem (o desconto nos produtos é aplicado sozinho).'],
  ] },
  { id: '2026-12-08-pacote-comanda', date: '2026-12-08', title: 'Pacote direto na comanda', items: [
    ['novo', 'Ao abrir a comanda de um cliente com pacote, aparece "Usar sessão no Corte" (ou no serviço que o pacote cobre). Com um toque, a sessão é descontada e o serviço fica a R$ 0, marcado como pago no pacote.'],
    ['novo', 'Comissão da sessão do pacote: o profissional ganha o % dele sobre o valor da sessão (preço do pacote ÷ número de sessões). Ex.: pacote de R$ 160 com 4 cortes = R$ 40 por sessão; com 40%, R$ 16. Aparece no extrato como "(pacote)".'],
    ['melhoria', 'Na comanda, a linha do serviço mostra qual sessão é (ex.: Sessão 1/4 · restam 3) e avisa quando é a última sessão do pacote.'],
    ['melhoria', 'Comanda sem nada a cobrar fecha sem pedir forma de pagamento. Se usou a sessão por engano, toque em Desfazer na linha do serviço: a sessão volta ao pacote e o preço normal volta.'],
  ] },
  { id: '2026-12-08-cadastros', date: '2026-12-08', title: 'Nova aba Cadastros', items: [
    ['novo', 'Cadastros no menu principal, com Clientes, Profissionais, Serviços, Produtos e Pacotes num lugar só.'],
    ['novo', 'Clientes: lista com busca por nome ou final do telefone, número de visitas e última visita, cadastro de cliente novo e edição de e-mail, aniversário e observações. O link do agendamento online fica no topo para copiar ou mandar no WhatsApp.'],
    ['novo', 'Pacotes de sessões: crie pacotes (ex.: 4 cortes por R$ 160, válido por 90 dias), venda para o cliente com o valor entrando no caixa e desconte uma sessão a cada visita, com histórico e desfazer.'],
    ['novo', 'Na agenda, o horário de um cliente com pacote mostra quantas sessões restam e o botão Usar 1 sessão.'],
    ['melhoria', 'Produtos mostra o estoque de cada item (OK, Acabando, Zerado). Adicionar profissional agora fica em Cadastros › Profissionais.'],
  ] },
  { id: '2026-12-08-equipe-gestao', date: '2026-12-08', title: 'Equipe: cadastro completo, vales, Pix, férias e saída', items: [
    ['novo', 'Aviso de cadastro incompleto na Equipe: mostra o que falta (celular, e-mail, CPF, endereço) e o botão Completar cadastro abre direto no passo certo.'],
    ['novo', 'Chave Pix e banco no cadastro do profissional. Em Comissões, o botão Copiar Pix deixa o pagamento pronto.'],
    ['novo', 'Vales: lance o adiantamento em Comissões ou no Caixa. Ele sai do total a pagar no fechamento e, se saiu da gaveta ou do Pix da loja, entra como saída no caixa. O profissional vê os vales no ganho do mês.'],
    ['novo', 'Folgas e férias por período: bloqueia a agenda e o app do cliente nesses dias, sem mexer no horário de trabalho. Avisa se já houver cliente marcado.'],
    ['novo', 'Saída da equipe: mostra o que fica pendente (clientes marcados, comissão e vales), guarda a data e o motivo, encerra o acesso ao app na hora e mantém o histórico. Reativar devolve o acesso.'],
  ] },
  { id: '2026-12-08-cadastro-docs', date: '2026-12-08', title: 'Cadastro do profissional: documentos e endereço', items: [
    ['novo', 'Novo passo Documentos: CPF obrigatório e CNPJ opcional, os dois conferidos (número inválido não passa).'],
    ['novo', 'Endereço completo pelo CEP: digite o CEP e rua, bairro, cidade e estado aparecem sozinhos; falta só o número.'],
    ['novo', 'Foto do documento (frente e verso) ou o arquivo digital em PDF, opcional, guardado numa área protegida: só o dono vê (e o próprio profissional).'],
    ['melhoria', 'Nos horários, o botão + Período virou Horário de almoço: entrada, saída e o intervalo do almoço em cada dia.'],
  ] },
  { id: '2026-12-08-cadastro-passos', date: '2026-12-08', title: 'Adicionar profissional em passos', items: [
    ['novo', 'O cadastro de profissional agora é um passo a passo: Dados, Serviços, Horários e Acesso, uma tela de cada vez.'],
    ['novo', 'Dados com celular, e-mail e apelido, e as chaves Tornar gestor, Tornar líder e Recepcionista.'],
    ['novo', 'Serviços no modo Automático (faz todos) ou Manual (você escolhe), com a comissão do profissional no mesmo passo.'],
    ['novo', 'Horário de trabalho por dia, com + Período para separar o almoço. Vale para a agenda e o app do cliente.'],
    ['novo', 'Com uma senha no primeiro passo, o acesso ao app já fica pronto; sem senha, o convite vai direto para o WhatsApp dele.'],
    ['melhoria', 'Editar em passos: muda dados, serviços e horários de quem já está na equipe pelas mesmas telas.'],
  ] },
  { id: '2026-12-08-comissao-comandas', date: '2026-12-08', title: 'Comissão calculada pelas comandas', items: [
    ['novo', 'Com a agenda própria, a comissão é calculada comanda por comanda: cada serviço com o seu % (dá para ter % diferente por serviço), produtos com % do valor vendido (geral ou por produto) e a gorjeta inteira para o profissional.'],
    ['novo', 'Você escolhe se o desconto é dividido com o profissional ou se a casa assume, e pode descontar a taxa da maquininha no débito e no crédito antes da comissão.'],
    ['novo', 'Extrato: em Comissões e prêmios, toque em Extrato para ver cada comanda com a base, o % e quanto rendeu. O profissional vê o extrato dele em Minha performance › Ganho do mês.'],
    ['melhoria', 'Enquanto a AppBarber for a agenda oficial, aparece uma prévia do que daria pelas comandas da agenda própria.'],
  ] },
  { id: '2026-12-08-comanda-nova', date: '2026-12-08', title: 'Agenda no celular e comanda nova', items: [
    ['novo', 'Agenda: faixa da semana e as fotos dos profissionais no topo. No celular aparece uma pessoa por vez (o barbeiro já abre na própria agenda); "Todos" mostra lado a lado.'],
    ['novo', 'O horário abre em tela própria, com o essencial e o próximo passo em botões grandes: Confirmar, Cliente chegou e Abrir comanda. Lembrete no WhatsApp para quem vê o telefone.'],
    ['novo', 'Comanda nova: + produto, + serviço, + desconto, + gorjeta e + pagamento. Dá para dividir o pagamento (ex.: parte no Pix e parte no dinheiro), parcelar no crédito e ver o troco na hora.'],
    ['novo', 'Gorjeta: vai para o profissional e não entra no faturamento nem na meta. Aparece no caixa, no Resumo do dia e para o próprio profissional (hoje e no mês).'],
    ['novo', 'Fila "Aguardando pagamento" para a recepção: quando o profissional envia a comanda, ela aparece no topo da agenda e do Caixa do dia, com aviso na tela. "Receber" abre direto no pagamento.'],
  ] },
  { id: '2026-12-08-fluxo-caixa', date: '2026-12-08', title: 'Fluxo de caixa e estoque', items: [
    ['novo', 'Novo item Fluxo de caixa no menu (dono, nível Gestor e recepção). Caixa do dia: abre com o troco, as comandas finalizadas na agenda entram sozinhas, lança despesa, entrada, sangria e suprimento, e no fechamento conta a gaveta e mostra se faltou ou sobrou.'],
    ['novo', 'Aba Fluxo: entradas, saídas e saldo por período, dia a dia, recebido por forma de pagamento, despesas por categoria e o histórico de fechamentos.'],
    ['novo', 'Aba Estoque: quantidade de cada produto, mínimo, custo e situação (OK, Acabando, Zerado). Entrada de compra (pode lançar a saída no caixa), baixa por uso interno ou perda, contagem da prateleira e produtos de uso interno. Produto vendido na comanda sai do estoque sozinho.'],
    ['novo', 'Avisos na tela para a recepção: produto acabando, comanda que passou do horário sem ser finalizada e caixa sem abrir.'],
    ['melhoria', 'Finalizar comanda: quem não é da recepção (com a permissão ligada) só finaliza a própria comanda, e só quando a recepção está de folga, no almoço ou fora do horário da casa (hora extra).'],
  ] },
  { id: '2026-12-08-dono-profissional', date: '2026-12-08', title: 'Dono que também atende', items: [
    ['novo', 'Em Meu cadastro, o dono pode ligar a própria conta ao seu cadastro de profissional: continua com tudo de dono e ganha a própria coluna na agenda, os números no ranking, a comissão e o herói no game, sem criar outra conta.'],
  ] },
  { id: '2026-12-08-parametros', date: '2026-12-08', title: 'Parâmetros: o que cada profissional pode fazer', items: [
    ['novo', 'Nova aba Parâmetros no menu principal (só o dono): escolha o perfil de cada pessoa (Barbeiro, Barbeiro sênior, Líder, Recepção ou Gestor) e ligue ou desligue o que ela pode fazer na agenda, nos clientes e na comanda.'],
    ['novo', 'Na Agenda, cada profissional vê só a própria agenda. O dono, o nível Gestor, o líder e a recepção veem a de todos (dá para mudar em Parâmetros).'],
    ['novo', 'O telefone completo e os dados do cliente ficam só com o dono, o nível Gestor e a recepção; os outros veem o final do número. Reabrir ou cancelar comanda finalizada, mudar preço e editar serviços ficam só com o dono.'],
    ['novo', 'Desconto acima do limite de cada um só com a senha do gestor. Bloqueio do dia inteiro pode pedir a aprovação do gestor. Cada ação fica no Registro de ações.'],
  ] },
  { id: '2026-11-29-heroi-dono', date: '2026-11-29', title: 'Lendas da Navalha: herói do dono', items: [
    ['novo', 'O gestor também tem o próprio herói (Game › Avatares › Enviar sua foto): cria a ilustração e o vídeo, compra itens e joga as fases para testar. Ele evolui com a média da equipe e não entra no ranking.'],
  ] },
  { id: '2026-11-29-heroi-video', date: '2026-11-29', title: 'Lendas da Navalha: herói em vídeo', items: [
    ['novo', 'O herói pode ganhar vídeos animados de verdade (IA de vídeo): parado, ele respira com a capa e o cabelo ao vento; ao tocar, dá o golpe e comemora. Em Game › Avatares (botão 🎬) ou pelo próprio profissional no palco dele.'],
  ] },
  { id: '2026-11-29-heroi-corpo', date: '2026-11-29', title: 'Lendas da Navalha: herói de corpo inteiro e animado', items: [
    ['novo', 'O herói agora é uma ilustração de corpo inteiro em estilo anime, com o uniforme da casa, animada no palco do jogo (respira, a capa balança, toque nele para golpear) e lutando nas fases.'],
    ['novo', 'O visual muda com o nível: Guardião Azul (nível 1), Tempestade Violeta (nível 5) e Chama Dourada (nível 8). Ao subir de faixa, o próprio profissional cria o novo visual (com a autorização marcada pelo gestor).'],
  ] },
  { id: '2026-11-29-game', date: '2026-11-29', title: 'Lendas da Navalha: o game da equipe', items: [
    ['novo', 'Nova aba Lendas da Navalha (menu GP · Gestão de pessoas): cada profissional tem um herói que evolui com o trabalho real. Faturamento vira moedas, meta batida vira gemas, atendimentos viram XP e os clientes do dia viram energia para jogar.'],
    ['novo', 'Loja de armas, armaduras e capas, habilidades liberadas pelo nível, mapa de fases por mês com baús e um chefão que só abre com a meta do mês batida, e ranking de poder da equipe.'],
    ['novo', 'Fases de ação no celular (deite a tela): ande, ataque, pule, use as habilidades e ganhe estrelas e gemas.'],
    ['novo', 'Avatar ilustrado por IA a partir da foto do profissional (Game › Avatares, só o gestor, com a autorização de cada um).'],
  ] },
  { id: '2026-11-28-feedback-lid', date: '2026-11-28', title: 'Atendente IA responde o feedback de quem já conversou no dia', items: [
    ['correcao', 'Cliente que já tinha conversado com a barbearia no mesmo dia e depois respondeu o pedido de feedback (ou outra mensagem automática) ficava sem resposta da atendente. Agora ela junta as conversas e responde com o link de avaliação.'],
  ] },
  { id: '2026-11-28-relatorio-equipe', date: '2026-11-28', title: 'Relatório semanal da equipe no WhatsApp', items: [
    ['novo', 'Toda semana, no dia e hora escolhidos, cada profissional recebe no WhatsApp dele os números da semana (faturamento, comissão, clientes, ticket, produtos e meta do mês), um destaque e 3 sugestões para a próxima semana. Você recebe o resumo da equipe. Em Integração › Relatório semanal da equipe, com botão para enviar um teste só para você.'],
    ['novo', 'A sincronização com a AppBarber passa a trazer a comissão de cada profissional (calculada pela AppBarber).'],
  ] },
  { id: '2026-11-28-presente-inteiro', date: '2026-11-28', title: 'Presente da reconquista chega inteiro', items: [
    ['correcao', 'A mensagem do presente de retorno chegava cortada no final (ex.: "Você prefer"). Agora a atendente envia o texto completo, e se o cliente perguntar como vocês estão, ela responde antes.'],
  ] },
  { id: '2026-11-28-sofia-adiantar', date: '2026-11-28', title: 'Atendente IA: adiantar horário com o mesmo profissional', items: [
    ['correcao', 'Quando o cliente aceita adiantar o próprio horário com o mesmo profissional (ex.: Agenda sem buracos, de 15h40 para 15h20), a atendente faz a troca direto na agenda. Se a agenda recusar, o horário antigo volta e ela oferece outro.'],
    ['correcao', 'Corrigido um erro de hoje à tarde em que a atendente parava de responder com a mensagem "Too many strict tools".'],
  ] },
  { id: '2026-11-28-critica', date: '2026-11-28', title: 'Feedback negativo direto no WhatsApp do dono', items: [
    ['novo', 'Quando um cliente critica ou reclama de um atendimento, a atendente IA pede desculpas, manda o relato direto para o WhatsApp do dono e avisa o profissional para procurar a gerência e resolver com o cliente. Configure o número em Pedido de feedback › WhatsApp do dono para críticas.'],
  ] },
  { id: '2026-11-28-sofia-troca', date: '2026-11-28', title: 'Atendente IA troca o serviço no mesmo horário', items: [
    ['correcao', 'Cliente pede para trocar o serviço do horário marcado (ex.: corte por pezinho) mantendo o mesmo horário: a atendente agora faz a troca. Antes ela dizia que o horário não aceitava a troca.'],
  ] },
  { id: '2026-11-28-sofia-lembrete', date: '2026-11-28', title: 'Atendente IA sabe do lembrete do dia', items: [
    ['correcao', 'Quando o cliente responde ao lembrete do horário (ex.: "bom dia", 👍), a atendente já sabe que ele tem horário hoje: responde lembrando o horário e não oferece um novo agendamento.'],
  ] },
  { id: '2026-11-27-sofia-tom', date: '2026-11-27', title: 'Atendente IA: respostas mais diretas', items: [
    ['melhoria', 'Quando o cliente responde a uma mensagem da barbearia (confirmação, lembrete ou convite), a atendente não se apresenta de novo: vai direto ao assunto. De manhã, ela responde o que ficou da noite sem dizer "vi sua mensagem".'],
    ['melhoria', 'Cliente avisa que não vai conseguir vir: em vez de perguntar "cancelar ou remarcar?", a atendente já oferece 2 ou 3 horários próximos com o mesmo profissional. Se ele não quiser remarcar, ela cancela para liberar a vaga.'],
  ] },
  { id: '2026-11-27-planos-sem', date: '2026-11-27', title: 'Venda de planos: profissionais que não fecham plano', items: [
    ['novo', 'No cartão Venda de planos, marque os profissionais que NÃO fecham planos (ex.: o dono). Quem costuma cortar com eles não recebe convite de plano e a atendente IA não oferece plano com eles.'],
  ] },
  { id: '2026-11-27-confirmacao', date: '2026-11-27', title: 'Confirmação de presença: sem 2º aviso para quem já confirmou', items: [
    ['correcao', 'Quem confirmou a presença com a atendente IA na véspera às vezes recebia o 2º aviso no dia (quando o servidor reiniciava de madrugada ou a agenda ainda não mostrava "Confirmado"). Agora a confirmação e a resposta do cliente ficam gravadas no servidor por alguns dias, e o 2º aviso só vai para quem realmente não respondeu.'],
  ] },
  { id: '2026-11-27-lid', date: '2026-11-27', title: 'Atendente IA: respostas que chegam por outro endereço do WhatsApp', items: [
    ['correcao', 'Às vezes o WhatsApp entrega a resposta do cliente por um código interno ("@lid") sem o número junto. Aí um "ok" à confirmação de presença era tratado como um simples "recebido" e o horário não era confirmado (o cliente recebia o 2º aviso). Agora a atendente IA descobre o número e responde na conversa certa.'],
  ] },
  { id: '2026-11-27-agenda-ajustes', date: '2026-11-27', title: 'Agenda própria: feedback, planos e cashback pela comanda', items: [
    ['novo', 'Pedido de feedback também na agenda própria: depois da comanda fechada, cliente novo na casa (ou atendido pela 1ª vez por aquele profissional) recebe o pedido no WhatsApp.'],
    ['novo', 'Planos na agenda própria: os "Planos mensais vendidos" dos Lançamentos valem como assinantes por 30 dias, e a atendente IA aplica a regra do plano (mesmo profissional, mesma semana) nos horários deles.'],
    ['melhoria', 'Cashback pelo valor da comanda: ao finalizar, o cashback é recalculado pelo total cobrado e passa a valer para qualquer cliente cadastrado (não só quem agendou pelo app).'],
  ] },
  { id: '2026-11-27-independente', date: '2026-11-27', title: 'Agenda própria completa: atendente IA, automações, comanda e caixa', items: [
    ['novo', 'Sem AppBarber conectada, a agenda do sistema passa a ser a agenda oficial: a atendente IA marca, remarca, cancela e confirma nela, e os lembretes, a confirmação na véspera, Preencher vagas, Agenda cheia, Agenda sem buracos, Retorno, Reconquista, Aniversário e o totem leem a agenda própria.'],
    ['novo', 'Comanda: ao marcar Finalizado, a recepção fecha a comanda (serviços, produtos do balcão, desconto na hora e forma de pagamento: Pix, dinheiro com troco, débito ou crédito).'],
    ['novo', 'Caixa (Agenda › Caixa): total do dia por forma de pagamento e por profissional, produtos vendidos, descontos e a lista de comandas, com botão de imprimir.'],
    ['novo', 'Cada comanda fechada entra sozinha em Lançamentos (faturamento, serviços, clientes, produtos e horas de cada profissional) e no ranking.'],
  ] },
  { id: '2026-11-27-funil', date: '2026-11-27', title: 'Funil de venda no agendamento online', items: [
    ['novo', 'Web app: barra de etapas (Serviço, Profissional, Data e hora, Confirmar), calendário do mês com os dias livres em verde e os cheios em vermelho, e os horários separados em Manhã, Tarde e Noite.'],
    ['novo', '"Aproveite também" na hora de confirmar: serviços extras e produtos recomendados para o serviço. Extras marcados como "Sem tempo extra" (ex.: sobrancelha) entram no mesmo horário; os que ocupam tempo só aparecem quando cabem na agenda. Produtos ficam reservados para retirar no atendimento.'],
    ['novo', 'Oferta especial depois de confirmar: ex.: Barba de R$ 40 por R$ 32 no mesmo horário, com "Adicionar ao atendimento" ou "Seguir sem adicionar". Tela final com o resumo e "Chegue com 10 min de antecedência".'],
    ['novo', 'Cashback: o cliente vê "Faltam R$ X para liberar" e quanto vai ganhar; o crédito é liberado quando o horário é marcado como Finalizado e ele usa na próxima visita (Menu › Meu cashback). Cancelou ou faltou: o cashback cai e o crédito usado volta.'],
    ['novo', 'Cupons de desconto (% ou R$, validade, limite, 1 por cliente). Em Agenda › Configurar › Vendas no agendamento você configura tudo; no horário, a recepção vê o que foi vendido e o total a cobrar.'],
  ] },
  { id: '2026-11-26-dominio', date: '2026-11-26', title: 'Links com o endereço oficial', items: [
    ['melhoria', 'Os links que você manda (agendamento online, totem e convite de profissional) agora usam sempre o endereço oficial gestaoperformance.vercel.app, mesmo abrindo o sistema por outro endereço.'],
  ] },
  { id: '2026-11-26-link', date: '2026-11-26', title: 'Link personalizado do web app', items: [
    ['novo', 'Em Agenda › Configurar › Web app do cliente, escolha o seu link (ex.: /agendar/nunosantos). É o link que você manda para os clientes. O link antigo, com o código da empresa, continua funcionando.'],
  ] },
  { id: '2026-11-26-webapp-app', date: '2026-11-26', title: 'Web app do cliente com cara de aplicativo', items: [
    ['novo', 'Menu embaixo (Início, Agendamentos e Menu). No Início: banners de promoção, o próximo horário, "Agendar horário" e "Repetir último".'],
    ['novo', 'Página da barbearia com foto de capa, endereço e mapa, e as abas Serviços (busca e Agendar em cada serviço), Profissionais (Agendar com ele e favorito), Detalhes (horário, WhatsApp e Instagram), Planos ("Quero assinar" abre o WhatsApp com a mensagem pronta) e Avaliações.'],
    ['novo', 'Várias unidades no mesmo link: o cliente escolhe a loja e vê só a equipe dela.'],
    ['novo', 'Avaliações: depois de um atendimento finalizado, o cliente dá de 1 a 5 estrelas. O comentário só aparece no app se ele autorizar, e você pode esconder qualquer um.'],
    ['novo', 'Menu do cliente: Meus dados, Favorito, Histórico, Planos, Avaliações, Perguntas frequentes, Falar no WhatsApp e Termos de uso. Agenda › Configurar ganhou a Vitrine do web app e o ícone e a descrição de cada serviço.'],
  ] },
  { id: '2026-11-26-agenda-premium', date: '2026-11-26', title: 'Agenda: ficha do cliente, metas, filtro e busca', items: [
    ['novo', 'Novo agendamento com cliente cadastrado: busque por nome ou telefone, ou cadastre na hora (o mesmo cadastro do web app). A ficha mostra os últimos 3 atendimentos, o próximo horário, há quantos dias foi o último, de quantos em quantos dias ele volta (a partir de 3 visitas) e as faltas.'],
    ['novo', 'Serviços com "+ adicionar serviço": a duração e o valor somam sozinhos.'],
    ['novo', 'Metas na agenda: meta do dia da barbearia no topo e de cada profissional no cabeçalho da coluna, com barra. Com a AppBarber conectada, o realizado vem dos lançamentos; sem API, dos horários finalizados.'],
    ['novo', 'Filtro de profissionais (fica salvo no aparelho), busca de clientes e agendamentos no topo, grade no intervalo da agenda (ex.: de 10 em 10 minutos) e Desbloquear: lista dos bloqueios dos próximos 14 dias, para tirar um a um ou todos do dia.'],
  ] },
  { id: '2026-11-26-agenda-fonte', date: '2026-11-26', title: 'Agenda própria: modo teste com a AppBarber conectada', items: [
    ['melhoria', 'Com a AppBarber conectada, o sistema usa só a agenda dela (atendente IA, lembretes, confirmações, vagas e resultados). A agenda própria e o web app ficam em modo teste, com aviso, e passam a valer como agenda oficial quando não houver API conectada.'],
  ] },
  { id: '2026-11-26-agenda', date: '2026-11-26', title: 'Agenda própria e web app do cliente', items: [
    ['novo', 'Agenda no menu: o dia de cada profissional em colunas. Toque num espaço vazio para marcar, num horário para remarcar ou mudar o status (Confirmado, Chegou, Finalizado, Faltou, Cancelado) e bloqueie horários (almoço, curso). O sistema não deixa marcar dois clientes no mesmo horário do mesmo profissional.'],
    ['novo', 'Agenda › Configurar: serviços (duração e preço), horário de cada profissional por dia da semana e o link do web app do cliente.'],
    ['novo', 'Web app do cliente: o cliente abre o link, faz um cadastro rápido (nome, sobrenome e WhatsApp com código de 4 números) e marca sozinho o serviço, o profissional (ou sem preferência), o dia e o horário. Depois ele vê e cancela os horários dele e completa o cadastro (e-mail e aniversário). A confirmação chega pelo WhatsApp da barbearia.'],
  ] },
  { id: '2026-11-25-sem-buracos', date: '2026-11-25', title: 'Agenda sem buracos', items: [
    ['novo', 'Em Integração & API › Agenda sem buracos: quando um horário marcado deixou um buraco menor que 40 minutos na agenda do profissional, o cliente recebe um pedido gentil para vir um pouco antes ou depois (ex.: 14h40 ou 15h20 em vez de 15h). Se ele aceitar, a atendente IA remarca; se não, o horário continua o mesmo.'],
  ] },
  { id: '2026-11-25-encaixe', date: '2026-11-25', title: 'Atendente IA: horários sem buraco na agenda', items: [
    ['melhoria', 'A atendente IA oferece primeiro os horários que encostam num atendimento (ou deixam espaço para outro serviço), para não sobrar buraco de 20 minutos na agenda do profissional. Ex.: se o anterior termina 14h40, ela oferece 14h40 ou 15h20, não 15h. Vale também para os convites de Retorno e da Agenda cheia.'],
  ] },
  { id: '2026-11-25-lembrete-tarde', date: '2026-11-25', title: 'Lembrete de agendamento: antecedência diferente à tarde', items: [
    ['melhoria', 'No Lembrete de agendamento, dá para usar uma antecedência para os horários da manhã e outra a partir de um horário (ex.: até 13h, 1 hora antes; a partir das 13h, 2 horas antes).'],
  ] },
  { id: '2026-11-25-feedback-novo-profissional', date: '2026-11-25', title: 'Pedido de feedback também na 1ª vez com o profissional', items: [
    ['melhoria', 'O pedido de feedback agora vai também para o cliente da casa que foi atendido pela primeira vez por aquele profissional (nos últimos 6 meses), além dos clientes novos na barbearia. A pergunta é sobre o atendimento desse profissional.'],
  ] },
  { id: '2026-11-25-indicacao', date: '2026-11-25', title: 'Indicação premiada', items: [
    ['novo', 'Em Integração & API › Indicação premiada: no dia seguinte a uma visita, o cliente fiel recebe um código próprio para indicar amigos. O amigo novo fala o código com a atendente IA e ganha o benefício na primeira visita; quando ele vem, quem indicou recebe o prêmio no WhatsApp e aparece na lista de prêmios a entregar. No Resultado da atendente IA aparece a nova seção Indicação premiada.'],
  ] },
  { id: '2026-11-25-instagram', date: '2026-11-25', title: 'Atendente IA no Instagram (Direct)', items: [
    ['novo', 'Em Integração & API › Instagram (Direct): a atendente IA responde as mensagens do Direct como no WhatsApp (dúvidas, horários e agendamento; ela pede o celular para agendar). O cartão traz o passo a passo para ligar o app da Meta. No Resultado da atendente IA aparece a nova origem "Instagram".'],
  ] },
  { id: '2026-11-25-analise-mensal', date: '2026-11-25', title: 'Análise do mês e plano de ação com IA', items: [
    ['novo', 'No dia 1º de cada mês, a IA analisa o mês anterior (faturamento, clientes, equipe, atendente IA e automações, comparando com o mês anterior e a meta) e manda no seu WhatsApp o resumo, o que melhorou, o que preocupa e 3 ações concretas para o mês. Também fica em Relatórios mensais, no mês escolhido, com o botão Gerar a análise agora.'],
  ] },
  { id: '2026-11-25-previsao', date: '2026-11-25', title: 'Previsão do faturamento do mês e alerta de meta', items: [
    ['melhoria', 'Em Performance da empresa, a previsão do faturamento do mês passa a considerar a média de cada dia da semana nas últimas 4 semanas e o valor que já está marcado na agenda da AppBarber (em vez de só o ritmo médio).'],
    ['novo', 'O Boletim do dono traz a meta do mês, o realizado e a previsão; se a previsão estiver abaixo da meta, avisa quanto falta por dia e sugere ações.'],
  ] },
  { id: '2026-11-25-atualizar-servidor', date: '2026-11-25', title: 'Atualizar o servidor pelo app', items: [
    ['novo', 'Em Integração & API › Servidor e atualizações: veja a versão em uso e toque em Atualizar servidor agora para receber a melhoria na hora, sem precisar do Termius.'],
  ] },
  { id: '2026-11-25-boletim', date: '2026-11-25', title: 'Boletim do dono no WhatsApp', items: [
    ['novo', 'Em Integração & API › Boletim do dono: todo dia, no horário escolhido, você recebe no WhatsApp o resumo do dia: faturamento e por profissional, o que a atendente IA fez, confirmações de presença, vagas preenchidas, agenda cheia, planos e a ocupação de amanhã.'],
  ] },
  { id: '2026-11-25-agenda-cheia', date: '2026-11-25', title: 'Agenda cheia automática', items: [
    ['novo', 'Em Integração & API › Agenda cheia automática: todo dia o sistema mede a ocupação de cada profissional no próximo dia aberto. Quem estiver abaixo do limite (padrão 60%) recebe convites para os clientes dele que estão perto do prazo de voltar, no horário livre mais perto do que cada um costuma vir. A atendente IA responde e marca.'],
    ['novo', 'O cartão mostra a ocupação de cada profissional, e no Resultado da atendente IA aparece a nova origem "Agenda cheia".'],
  ] },
  { id: '2026-11-25-memoria', date: '2026-11-25', title: 'Atendente IA com memória do cliente', items: [
    ['novo', 'A atendente IA conhece o "de sempre" de cada cliente (serviço, barbeiro, dia e horário de costume, pela agenda) e propõe isso numa pergunta só, em vez de perguntar tudo de novo. Se o cliente passou do ritmo dele, ela comenta com leveza.'],
    ['novo', 'Ela também guarda o que o cliente conta de útil para os próximos atendimentos (ex.: prefere depois das 18h, leva o filho). Em Integração & API › Memória dos clientes você vê, corrige ou apaga (LGPD). Saúde, religião, política, dinheiro e documentos não são guardados.'],
    ['melhoria', 'A oferta do adicional continua sempre na confirmação do horário; a do plano vem só depois, nunca as duas juntas.'],
  ] },
  { id: '2026-11-25-venda-planos', date: '2026-11-25', title: 'Venda de planos para clientes frequentes', items: [
    ['novo', 'Em Integração & API › Venda de planos: o sistema calcula, pela frequência de cada cliente na AppBarber, quanto ele gasta por mês pagando avulso. Quem vem pelo menos umas 3 vezes no mês e não é assinante recebe a oferta do plano que combina com o serviço dele, mostrando a economia: pela atendente IA depois de agendar e, se quiser, num convite por dia.'],
    ['novo', 'Quem se interessa vai para a recepção fechar. No Resultado da atendente IA aparecem os convites, os interessados e os planos fechados (cliente que virou assinante até 45 dias depois da oferta), com o valor por mês.'],
  ] },
  { id: '2026-11-24-confirmacao', date: '2026-11-24', title: 'Confirmação de presença: menos faltas', items: [
    ['novo', 'Em Integração & API › Confirmação de presença: na véspera, cada cliente com horário recebe um pedido para confirmar. A atendente IA lê a resposta: confirma o horário na AppBarber (status Confirmado), remarca ou cancela, e o horário liberado entra no Preencher vagas.'],
    ['novo', 'No dia, quem não respondeu recebe um 2º aviso algumas horas antes; quem não responde nenhum aparece como risco de falta no cartão, para a recepção ligar. No Resultado da atendente IA, a nova seção mostra quantos confirmaram, remarcaram, cancelaram e não responderam.'],
  ] },
  { id: '2026-11-24-resultado-datas', date: '2026-11-24', title: 'Resultado da atendente IA: escolha as datas', items: [
    ['melhoria', 'Na tela Resultado da atendente IA, o botão Personalizar deixa escolher o período (de uma data até outra, até 1 ano) além de 7 dias, este mês e mês passado.'],
  ] },
  { id: '2026-11-24-ia-brincadeira', date: '2026-11-24', title: 'Atendente IA: brincadeira, pagamento e aniversário', items: [
    ['melhoria', 'A atendente IA entra na brincadeira do cliente com leveza e segue o agendamento, em vez de chamar a recepção. Pergunta de pagamento (Pix, cartão) no meio do agendamento não interrompe mais a marcação, e o nome para o cadastro é pedido só depois da escolha do horário.'],
    ['melhoria', 'Com os Parabéns aos aniversariantes ligado, a atendente IA conhece o presente de aniversário prometido na mensagem e fala dele quando o cliente comentar.'],
  ] },
  { id: '2026-11-24-ia-volta-recepcao', date: '2026-11-24', title: 'Atendente IA: conversa da recepção não fica sem resposta', items: [
    ['melhoria', 'Quando uma conversa foi passada para a recepção e a equipe não fala nela há 2 horas, se o cliente escrever de novo a atendente IA volta a atender (lendo o que a recepção já respondeu). Se a conversa foi parar na recepção por um erro da IA e ninguém respondeu, ela volta depois de 30 minutos.'],
    ['correcao', 'A atendente IA encontra o barbeiro pelo nome do cadastro mesmo quando a agenda usa outro (ex.: Izaque e Izaquias).'],
  ] },
  { id: '2026-11-24-ia-planos', date: '2026-11-24', title: 'Atendente IA: regra dos planos mensais', items: [
    ['melhoria', 'A atendente IA reconhece quem é assinante de plano (pela AppBarber) e só remarca horário do plano com o mesmo profissional, na mesma semana e nos dias que o plano permite. Se o cliente pedir outro profissional ou contar que trocou, ela explica a regra e chama a recepção, sem dizer que "não tem problema".'],
    ['correcao', 'Quando a recepção responde uma conversa pelo celular, a atendente IA fica quieta por 1 hora mesmo se o servidor reiniciar nesse tempo (antes, um reinício fazia ela voltar a responder).'],
  ] },
  { id: '2026-11-24-preencher-vagas', date: '2026-11-24', title: 'Preencher vagas: horário cancelado vira convite na hora', items: [
    ['novo', 'Em Integração & API › Preencher vagas: quando um cliente cancela um horário de hoje ou de amanhã e ele continua livre, o sistema convida na hora clientes que costumam ser atendidos por esse profissional, já estão no prazo de voltar e costumam vir perto desse horário. A atendente IA responde e marca; o primeiro que confirmar fica com a vaga.'],
    ['novo', 'Você escolhe quantos convites por vaga (1 a 3), o máximo por dia, a antecedência mínima e o texto. No Resultado da atendente IA aparece a nova origem "Vagas preenchidas".'],
  ] },
  { id: '2026-11-24-ia-sem-preferencia', date: '2026-11-24', title: 'Atendente IA: quem atende o cliente sem preferência', items: [
    ['melhoria', 'Quando o cliente não tem preferência de profissional, a atendente IA oferece primeiro os horários de quem tem menos atendimentos marcados no dia. Em caso de empate, vai para quem tem a maior taxa de fidelização (clientes novos que voltaram com o mesmo profissional, últimos 180 dias). Se esse profissional não tiver horário no período pedido, passa para o próximo.'],
  ] },
  { id: '2026-11-24-resultado-historico', date: '2026-11-24', title: 'Resultado da atendente IA: histórico desde o início', items: [
    ['melhoria', 'A tela Resultado da atendente IA também mostra o que veio antes da atualização: os agendamentos feitos pela atendente e pelo totem (até 3 meses, com valor, profissional e se o cliente veio, direto da AppBarber), as conversas e o custo dos últimos 30 dias e os convites de retorno e reconquista.'],
  ] },
  { id: '2026-11-24-resultado-ia', date: '2026-11-24', title: 'Resultado da atendente IA e do totem', items: [
    ['novo', 'Nova tela no menu, em Gestor: Resultado da atendente IA, com cores e gráficos. Mostra quantos agendamentos a atendente IA e o totem fizeram, quanto valiam, quantos clientes vieram de fato (conferido na AppBarber no dia seguinte), o faturamento realizado, o custo da IA e quanto cada real de IA trouxe de volta.'],
    ['novo', 'Mostra também de onde veio cada agendamento (WhatsApp, retorno, reconquista, feedback ou totem), os adicionais aceitos nas ofertas e o resultado por profissional. Escolha 7 dias, este mês ou o mês passado.'],
  ] },
  { id: '2026-11-24-feedback-elogio', date: '2026-11-24', title: 'Feedback: resposta ao elogio e parabéns ao profissional', items: [
    ['novo', 'No cartão Pedido de feedback, dois campos novos: a resposta da atendente IA quando o cliente elogia (ex.: pedindo a avaliação no Google) e os parabéns que o profissional recebe no WhatsApp dele, com as palavras do cliente. Crítica ou reclamação continua indo para a recepção.'],
  ] },
  { id: '2026-11-23-presente', date: '2026-11-23', title: 'Reconquista: a atendente IA envia o presente de retorno', items: [
    ['novo', 'No cartão Reconquista de clientes sumidos, o campo Presente de retorno: quando o cliente aceita o presente, a atendente IA responde com esse texto (até 24 h depois do convite, mesmo fora do horário dela) e já ajuda a agendar, anotando o presente na observação do agendamento. No campo Depois de agendar, a mensagem que vai junto da confirmação do horário (ex.: o cupom de desconto).'],
  ] },
  { id: '2026-11-23-ranking-novato', date: '2026-11-23', title: 'Ranking justo para quem entrou no meio do mês', items: [
    ['melhoria', 'Quem começou na equipe no meio do mês tem a nota dos indicadores de total (faturamento, serviços, clientes, planos, produtos, extras e checklist) proporcional aos dias que trabalhou, como se tivesse os mesmos dias de quem mais trabalhou. Os números mostrados continuam os reais, a nota dos outros não muda e o título (MVP ou Destaque) usa os números reais. No ranking aparece "proporcional" ao lado do nome.'],
    ['novo', 'Em Equipe, o campo Data de início na equipe (no cadastro de um profissional novo e em cada profissional). Com a data preenchida, o sistema sabe exatamente quando ele começou; sem ela, descobre pelo primeiro lançamento.'],
  ] },
  { id: '2026-11-22-integracao-cartoes', date: '2026-11-22', title: 'Integração & API organizada em cartões', items: [
    ['melhoria', 'Em Configurações › Integração & API, cada configuração virou um cartão, separado por assunto (agenda, WhatsApp, recepção, mensagens para clientes e técnico), com o status de cada um (ligado, desligado, com erro). Tocando no cartão, abre só aquela configuração, com o botão para voltar.'],
  ] },
  { id: '2026-11-22-ofertas', date: '2026-11-22', title: 'Ofertas no final do agendamento (totem e Sofia)', items: [
    ['novo', 'Em Integração, o cartão Ofertas no final do agendamento: cadastre até 6 adicionais (ex.: sobrancelha por R$ 15, depilação de nariz e orelha, hidratação). Antes de confirmar, o totem da recepção mostra "Aproveite e adicione" e a Sofia oferece no WhatsApp, uma vez, sem insistir.'],
    ['melhoria', 'Aceitando, o serviço entra logo depois no mesmo horário, com o mesmo profissional, e a oferta vai na observação do agendamento. Oferta marcada como "vai na comanda, sem tempo extra" (ex.: sobrancelha) não ocupa a agenda: o totem troca pelo combo da agenda quando existir (ex.: Corte Tradicional & Sobrancelha) ou anota na observação, e a atendente IA avisa a recepção e o profissional para incluir na comanda. Dá para escolher quando oferecer: corte (tem corte), corte + barba (tem os dois) ou corte, sem barba (tem corte e não tem barba). Assim a hidratação de cabelo e barba aparece para quem faz os dois, e a de cabelo ou a de barba para quem faz só um. Até 6 ofertas.'],
  ] },
  { id: '2026-11-22-totem', date: '2026-11-22', title: 'Totem de autoatendimento na recepção', items: [
    ['novo', 'Em Integração, o cartão Totem de autoatendimento: gere o link e deixe aberto num tablet na recepção. O cliente digita o celular; se tem horário hoje, toca em Cheguei e o horário fica como "No local" na AppBarber, com aviso ao profissional no WhatsApp.'],
    ['novo', 'Quem não tem horário agenda na hora no próprio tablet: escolhe o serviço, o profissional, o dia e um horário livre. Cliente novo informa nome e sobrenome e já sai cadastrado. Agendando para agora, o check-in já é feito junto.'],
  ] },
  { id: '2026-11-22-sofia-endereco', date: '2026-11-22', title: 'Sofia: resposta ao convite de retorno não fica mais sem resposta', items: [
    ['correcao', 'O WhatsApp às vezes identifica o mesmo cliente por dois endereços diferentes. Quando o convite saía por um e a resposta chegava pelo outro, a Sofia não ligava as duas mensagens e o cliente ficava sem resposta. Agora ela reconhece que é o mesmo cliente, lê o convite e continua a conversa (o mesmo vale para a pausa quando a recepção responde pelo celular).'],
  ] },
  { id: '2026-11-22-fila-sofia', date: '2026-11-22', title: 'Sofia: mensagens esperando resposta não se perdem mais', items: [
    ['correcao', 'Se o servidor reiniciar (atualização, instalador, reinício), as mensagens que a Sofia ainda ia responder (da noite, de quando ela estava desligada ou fora do horário) ficam guardadas e ela responde quando voltar. Áudio que não dá para recuperar vira um pedido gentil para o cliente mandar de novo.'],
  ] },
  { id: '2026-11-21-aviso-desconectado', date: '2026-11-21', title: 'Aviso quando o WhatsApp dos clientes desconecta', items: [
    ['novo', 'Se o WhatsApp que fala com os clientes (lembretes, Sofia, parabéns, reconquista) desconectar do servidor por 10 minutos, o número da equipe manda um aviso para o WhatsApp de avisos urgentes, com o comando para reconectar. Quando voltar, avisa que está tudo funcionando de novo.'],
    ['correcao', 'O cartão da Atendente IA mostra erro "WhatsApp desconectado" em vez de "ok" quando o número cai, e o status dos lembretes volta para "conectado" sozinho depois de uma reconexão automática.'],
  ] },
  { id: '2026-11-21-retorno', date: '2026-11-21', title: 'Retorno no tempo certo (convite no ritmo de cada cliente)', items: [
    ['novo', 'Em Integração, o cartão Retorno no tempo certo: o sistema aprende pela agenda de quantos em quantos dias cada cliente costuma voltar, o dia da semana, o horário e o profissional de costume. Alguns dias antes do prazo dele (padrão 2, dá para mudar), se ainda não marcou, recebe no WhatsApp um convite com um horário livre no dia do prazo, do jeito dele (ex.: na quarta, sugerindo sexta às 14h com o Lucas).'],
    ['melhoria', 'Só para quem tem pelo menos 3 atendimentos e volta num ritmo entre 7 e 60 dias. Quem já tem horário marcado ou pediu SAIR não recebe. Com a Sofia ligada, quando o cliente responde ela já sabe o horário sugerido e marca na hora. O cartão mostra quantos convites saíram e quantos voltaram.'],
  ] },
  { id: '2026-11-18-contrato-excluir', date: '2026-11-18', title: 'Contratos: excluir um contrato preenchido errado', items: [
    ['novo', 'Em Contratos, ao abrir um documento, o dono ou gestor pode tocar em Excluir contrato (com confirmação). Se for da versão atual dos termos, o profissional lê e assina de novo na próxima vez que abrir o sistema.'],
  ] },
  { id: '2026-11-18-sofia', date: '2026-11-18', title: 'Atendente IA no WhatsApp (Sofia)', items: [
    ['novo', 'Em Integração, o cartão Atendente IA no WhatsApp: nos dias e horários escolhidos (ex.: folga e almoço da recepção, cedo e à noite; vários horários por dia), a Sofia responde os clientes no WhatsApp da barbearia, tira dúvidas de serviços e preços e marca, remarca e cancela horários direto na AppBarber, sempre depois que o cliente confirma.'],
    ['melhoria', 'Se a recepção responder pelo celular, ela sai da conversa por 1 hora (dá para mudar) e, quando volta, já leu o que a recepção e o cliente conversaram, continuando de onde pararam. Reclamação, desconto ou dúvida que ela não resolve fica como não lida para a recepção, com o recado no cartão. Dá para escolher o nome, os horários, o modelo de IA e passar informações da casa (endereço, pagamento…).'],
    ['novo', 'Relatório semanal da atendente: todo domingo à noite, os números da semana, onde ela travou e sugestões de regras novas. Aprovando uma sugestão, ela entra nas informações da atendente na hora. Dá para receber o aviso do relatório no WhatsApp.'],
  ] },
  { id: '2026-11-18-aniversario', date: '2026-11-18', title: 'Parabéns aos aniversariantes no WhatsApp', items: [
    ['novo', 'Em Integração, o cartão Parabéns aos aniversariantes: todo dia, a partir das 9h, os clientes que fazem aniversário recebem a mensagem de parabéns com o convite para um serviço extra de cortesia. Quem responder fala com a recepção.'],
    ['melhoria', 'Usa a lista de aniversariantes da AppBarber (1 crédito por dia), sai pelo número dos clientes com o ritmo de sempre, 1 vez por ano por cliente. Quem faz aniversário num dia fechado (ex.: domingo) recebe o parabéns antecipado no último dia aberto (ex.: sábado), com a oferta para vir nesse dia.'],
  ] },
  { id: '2026-11-18-checklist-centro', date: '2026-11-18', title: 'Checklist: profissional e dia escolhidos à vista', items: [
    ['correcao', 'No celular, as listas de profissionais e de dias do mês rolam sozinhas até o profissional escolhido e o dia de hoje (ou o dia escolhido).'],
  ] },
  { id: '2026-11-17-folga', date: '2026-11-17', title: 'Checklist: dia de folga', items: [
    ['novo', 'No card Disponibilidade comercial, o botão Folga hoje (dono, gestor ou líder): o profissional fica com o ponto cinza, entra como "de folga" e não como "sem registro", não conta como dia trabalhado e não recebe o lembrete de 13h no WhatsApp.'],
  ] },
  { id: '2026-11-17-reconquista', date: '2026-11-17', title: 'Reconquista de clientes sumidos', items: [
    ['novo', 'Em Integração, o cartão Reconquista de clientes sumidos: quem não vem há 3 a 12 meses recebe, aos poucos, um convite perguntando se pode receber um presente de retorno. Quem responder fala com a recepção.'],
    ['melhoria', 'Começa por quem sumiu há menos tempo, até o número de mensagens por dia escolhido (padrão 15), entre 10h e 18h. Cada cliente recebe no máximo 1 vez a cada 6 meses, o sistema confere se ele já não marcou horário. O cartão mostra quantos voltaram a agendar.'],
  ] },
  { id: '2026-11-17-feedback', date: '2026-11-17', title: 'Pedido de feedback para clientes novos', items: [
    ['novo', 'Em Integração, o cartão Pedido de feedback para clientes novos: quando a comanda de um cliente que não veio nos últimos 180 dias é paga, ele recebe no WhatsApp um pedido de opinião sobre o atendimento do profissional.'],
    ['melhoria', 'Sai pelo mesmo número do lembrete de agendamento, entre 8h e 21h, uma vez por comanda. Comandas de plano ficam de fora. Não gasta créditos da AppBarber.'],
  ] },
  { id: '2026-11-17-checklist-performance', date: '2026-11-17', title: 'Checklist: card Checklist de performance', items: [
    ['melhoria', 'O card das tarefas agora se chama Checklist de performance e fica logo abaixo da Disponibilidade comercial. O card do topo (POP — Agenda Lotada) saiu da página.'],
  ] },
  { id: '2026-11-17-amarelo-texto', date: '2026-11-17', title: 'Texto do cartão amarelo', items: [
    ['melhoria', 'Disponibilidade alterada (amarelo) agora diz: Alteração não comunicada para reorganização da agenda e dos clientes.'],
  ] },
  { id: '2026-11-17-creditos-ab', date: '2026-11-17', title: 'Contador de créditos da API AppBarber', items: [
    ['novo', 'Em Integração, o cartão Créditos da API AppBarber: o sistema conta as consultas que faz (cada uma gasta 1 crédito) e mostra o saldo estimado, a média por dia e quantos dias ainda dura. Registre ali cada recarga.'],
    ['novo', 'Aviso no sininho e na tela quando o saldo estimado fica abaixo de 15% ou dura menos de 5 dias, e quando a AppBarber avisa que o saldo acabou.'],
  ] },
  { id: '2026-11-17-economia-creditos', date: '2026-11-17', title: 'Menos consultas à AppBarber (economia de créditos)', items: [
    ['melhoria', 'Cada consulta à API da AppBarber gasta crédito. A sincronização dos números passou a rodar a cada 15 minutos e o lembrete dos clientes confere a agenda a cada 15 minutos, só no horário de funcionamento.'],
    ['melhoria', 'Comandas ainda abertas (cliente não pagou) são relidas a cada 45 minutos, e não mais a cada 20. 10 minutos depois do fechamento, a sincronização roda uma última vez e relê todas as que ficaram abertas, para o dia terminar com tudo atualizado.'],
    ['novo', 'Em Configurações › Horário de funcionamento, marque os dias em que a barbearia fecha (ex.: domingo): nesses dias não há consulta à AppBarber nem lembrete no WhatsApp.'],
  ] },
  { id: '2026-11-17-wa-principal', date: '2026-11-17', title: 'Lembrete dos clientes pelo WhatsApp principal', items: [
    ['novo', 'No cartão Lembrete de agendamento para os clientes, escolha o número que envia: o 2º chip ou o WhatsApp principal da barbearia. No principal, o cliente reconhece o número e as respostas caem direto na recepção.'],
    ['melhoria', 'Proteções no número principal: textos sorteados entre várias versões, de 40 a 90 segundos entre envios, até 20 por hora e 150 por dia, sem links e pausa automática se 3 envios seguidos falharem. O 2º chip continua de reserva: é só trocar no cartão.'],
  ] },
  { id: '2026-11-17-wa-dois-numeros', date: '2026-11-17', title: 'Um número para a equipe e outro para os clientes', items: [
    ['melhoria', 'Os lembretes no WhatsApp podem sair por dois chips: um só para a equipe (checklist) e outro só para os clientes (lembrete de agendamento). Se um número tiver problema, o outro continua funcionando.'],
  ] },
  { id: '2026-11-17-wa-clientes', date: '2026-11-17', title: 'Lembrete de agendamento para os clientes no WhatsApp', items: [
    ['novo', 'Em Integração, o cartão Lembrete de agendamento para os clientes: o servidor confere a agenda da AppBarber a cada 15 minutos e manda um WhatsApp para o cliente antes do horário (por padrão, 1 hora antes).'],
    ['melhoria', 'Horários seguidos do mesmo cliente viram uma mensagem só, e quem agendou em cima da hora recebe o lembrete 20 minutos antes. O dono escolhe a antecedência, o texto e uma resposta automática para quem responder ao lembrete.'],
  ] },
  { id: '2026-11-17-wa-lembretes', date: '2026-11-17', title: 'Lembretes do checklist no WhatsApp', items: [
    ['novo', 'Em Integração, o cartão Lembretes automáticos no WhatsApp: no horário escolhido (ex.: 13h), quem está trabalhando hoje e fez menos que o mínimo de pontos do Checklist Agenda Cheia recebe uma mensagem no WhatsApp.'],
    ['melhoria', 'O dono escolhe o horário, o mínimo de pontos e o texto da mensagem, e vê se o envio está funcionando. Uma mensagem por pessoa por dia, com intervalo entre os envios.'],
  ] },
  { id: '2026-11-17-fisc-audio', date: '2026-11-17', title: 'Fiscalização por áudio', items: [
    ['novo', 'Na Fiscalização, o botão Registrar por áudio: o dono, o gestor ou o líder fala o que aconteceu e o sistema preenche o registro sozinho, com o profissional, o tipo de falta, a data (hoje, ontem, sábado, dia 12) e o relato. A gravidade segue a sugestão de sempre.'],
    ['melhoria', 'Nada é salvo sem conferência: o formulário abre preenchido e avisa quando não entendeu o nome ou o tipo. Usa o reconhecimento de voz do próprio celular, sem custo; o áudio não fica guardado, só o texto.'],
  ] },
  { id: '2026-11-17-fisc-relatorio', date: '2026-11-17', title: 'Relatório mensal da Fiscalização', items: [
    ['novo', 'Nova aba Relatório do mês na Fiscalização: total de registros e comparação com o mês anterior, por gravidade, por tipo, vermelhos e amarelos da Disponibilidade por dia da semana, e o resumo de cada profissional.'],
    ['novo', 'Sugestões de atitudes por regras claras: plano de ação para penalidade ou reincidência, conversa e revisão da agenda para 2 ou mais vermelhos, treinamento quando a mesma falta aparece em 3 ou mais profissionais, e reconhecimento para quem fechou o mês sem registros.'],
    ['novo', 'No dia 1º de cada mês, aviso no sininho e na tela de que o relatório do mês anterior está pronto, para o dono, o gestor e os líderes com acesso à Fiscalização. Dá para imprimir, salvar em PDF e mandar o resumo de cada um pelo WhatsApp.'],
  ] },
  { id: '2026-11-17-checklist-ordem', date: '2026-11-17', title: 'Checklist: nova ordem das tarefas', items: [
    ['melhoria', 'O card Registro do dia agora se chama Posicionamento estratégico nas redes sociais e fica logo abaixo da Disponibilidade comercial.'],
    ['melhoria', 'Ordem das tarefas seguindo o dia, da mais fácil para a mais difícil: Pró Atividade, 5 Stories, 10 Convites no Instagram, 3 Publicações com o cliente, 3 Retornos agendados, 3 Avaliações no Google e 5 Abordagens.'],
  ] },
  { id: '2026-11-17-fisc-cores', date: '2026-11-17', title: 'Fiscalização com a cor do botão', items: [
    ['melhoria', 'Registros que vêm da Disponibilidade comercial aparecem na cor do botão: vermelho para compromisso comercial não atendido e amarelo para disponibilidade alterada. O relato também usa os nomes novos.'],
  ] },
  { id: '2026-11-16-ranking-justo', date: '2026-11-16', title: 'Ranking mais justo', items: [
    ['melhoria', 'Nota de cada indicador proporcional ao líder: o 1º tira 100 e quem fez 70% do resultado dele tira 70. Antes, o último levava 0 mesmo quando estava perto.'],
    ['melhoria', 'Retenção de clientes antigos e Fidelização de clientes novos: quem ainda tem poucos clientes fica de fora do indicador, sem nota zero. A nota geral usa os outros pesos.'],
    ['novo', 'Mínimo de dias para disputar posição: metade dos dias de quem mais trabalhou no período, no máximo 5. Antes disso, a pessoa aparece como Entrando no ranking, com os números dela, sem mexer na nota dos outros.'],
  ] },
  { id: '2026-11-16-checklist-dia', date: '2026-11-16', title: 'Checklist: níveis pela média por dia trabalhado', items: [
    ['melhoria', 'Os níveis e a garantia do Checklist Agenda Cheia agora usam a média de pontos por dia trabalhado, e não o total do mês. Quem trabalha 22 ou 28 dias concorre de igual para igual. Dia trabalhado é o dia com atendimento na agenda (AppBarber) ou com registro no checklist; quem trabalhou e não fez o checklist tem o dia contado com zero.'],
    ['melhoria', 'Novas faixas (por dia, de 24 pts possíveis): Elite 20,5 · Ouro 16 · Prata 14,5 · Bronze 12,5 · Em desenvolvimento 11. As garantias continuam as mesmas.'],
    ['melhoria', 'No ranking, o indicador Checklist Agenda Cheia passa a ser a média de pontos por dia trabalhado.'],
    ['novo', 'Tarefas: 5 Stories (3 nos horários estratégicos 8h30, 12h e 17h30) vale 3 pts; 5 Abordagens vale 4 pts; Avaliações no Google passa a 3 por dia; nova tarefa 3 Retornos agendados (print da agenda com o próximo horário do cliente), 3 pts; Pró Atividade ganhou exemplos.'],
    ['novo', 'Compromisso comercial não atendido (vermelho) agora desconta 3 pts do dia, além de ficar sem o bônus. O dia nunca fica negativo. O dono muda o valor em Editar estrutura do checklist.'],
    ['melhoria', 'Regras do programa: a garantia é apurada por mês fechado (do dia 1º ao último dia), pela comissão dos atendimentos do período, e não pela data de pagamento.'],
    ['melhoria', 'Stories Estratégico entrou dentro dos 5 Stories. Os dias anteriores continuam com os pontos que já tinham.'],
  ] },
  { id: '2026-11-16-retencao', date: '2026-11-16', title: 'Retenção de clientes antigos e fidelização de clientes novos', items: [
    ['novo', 'Dois novos indicadores: Retenção de clientes antigos (dos clientes que já frequentavam a casa, quantos voltaram com o mesmo profissional em até 45 dias) e Fidelização de clientes novos (dos clientes na primeira visita, quantos voltaram com o mesmo profissional em até 45 dias).'],
    ['melhoria', 'Os números vêm da sincronização AppBarber. Os indicadores chegam desligados: ligue em Configurações › Indicadores e metas.'],
    ['melhoria', 'Planos mensais: cliente novo que fecha plano conta como fidelizado; assinante que volta todo mês fica fora das duas taxas.'],
  ] },
  { id: '2026-11-16-contratos', date: '2026-11-16', title: 'Nova aba Contratos', items: [
    ['novo', 'Depois da assinatura dos termos e regras, o documento fica guardado na aba Contratos: o texto como estava no dia, nome completo, CNPJ, data e a assinatura. Dá para imprimir ou salvar em PDF.'],
    ['melhoria', 'O dono vê o contrato de todos; cada profissional, gestor e líder vê só o seu.'],
    ['melhoria', 'No cartão de termos, o botão Ver como o profissional vê mostra a tela de aceite sem salvar nada. Na demonstração, Ver como profissional já abre a tela de termos.'],
  ] },
  { id: '2026-11-16-termos', date: '2026-11-16', title: 'Termos e regras com assinatura', items: [
    ['novo', 'Em Configurações › Empresa › Termos e regras da barbearia, o dono publica as regras. Ao entrar, cada profissional, gestor e líder lê, marca o aceite, escreve o nome completo e o CNPJ e assina com o dedo; só então o sistema libera.'],
    ['novo', 'O dono vê quem já assinou (com nome, data e a assinatura) e quem falta. Publicar uma nova versão pede o aceite de todos de novo.'],
  ] },
  { id: '2026-11-16-nota', date: '2026-11-16', title: 'Como seus pontos são calculados', items: [
    ['novo', 'No topo de Minha performance, o profissional vê até quantos pontos (de 100) vale cada indicador, conforme os pesos definidos pelo dono.'],
  ] },
  { id: '2026-11-16-ganho', date: '2026-11-16', title: 'Ganho do mês em Minha performance', items: [
    ['novo', 'Em Minha performance, o profissional vê quanto ganhou no mês: comissão, planos e produtos, prêmios do ranking, bônus registrados e descontos de penalidade.'],
    ['melhoria', 'Só o próprio profissional, o dono, o gestor e o líder com o novo acesso extra "Ver o ganho da equipe" veem esse valor. Os colegas não.'],
  ] },
  { id: '2026-11-15-tipos-bonus', date: '2026-11-15', title: 'Tipos de bônus da empresa', items: [
    ['novo', 'Na aba Bônus, a nova aba Tipos de bônus da empresa: o dono cadastra os bônus que a casa oferece (nome, o que ganha e como ganhar) e toda a equipe consulta.'],
    ['melhoria', 'O dono muda os tipos de bônus quando quiser (por exemplo, todo mês). Cada alteração aparece para a equipe em Avisos e alterações.'],
    ['melhoria', 'Ao registrar um bônus, dá para escolher um bônus da empresa e o formulário já vem preenchido. Só o dono, o gestor e o líder autorizado registram bônus; o profissional só acompanha os dele.'],
  ] },
  { id: '2026-11-15-comanda-disp', date: '2026-11-15', title: 'Maior comanda e Disponibilidade comercial', items: [
    ['melhoria', 'A comanda feita no dia em que o profissional teve Disponibilidade alterada ou Compromisso comercial não atendido não conta para o destaque Maior comanda (pódio, Tela da loja e fechamento).'],
    ['melhoria', 'No perfil do profissional, esse valor aparece em vermelho, com o aviso de que não conta no pódio e o valor que está valendo.'],
  ] },
  { id: '2026-11-15-disp-comercial', date: '2026-11-15', title: 'Disponibilidade comercial', items: [
    ['melhoria', 'O cartão Horário de chegada passa a se chamar Disponibilidade comercial, com 3 situações: Disponibilidade confirmada, Disponibilidade alterada e Compromisso comercial não atendido. As regras de pontos e de Fiscalização continuam as mesmas.'],
  ] },
  { id: '2026-11-15-chegada-regras', date: '2026-11-15', title: 'Horário de chegada: novas regras na Fiscalização', items: [
    ['melhoria', 'O Horário de chegada fica no topo do Registro do dia. O profissional vê as regras: no horário participa dos bônus; após o horário não participa; atrasado fica registrado na Fiscalização.'],
    ['melhoria', 'Amarelo (após o horário combinado): registra na Fiscalização (tipo Atraso), sem somar para advertência.'],
    ['melhoria', 'Vermelho (atrasado), no mês: 1º atraso advertência, 2º reincidência, do 3º em diante penalidade.'],
  ] },
  { id: '2026-11-15-combo-extra', date: '2026-11-15', title: 'Serviços extras: opção Combo com extra', items: [
    ['novo', 'Em Indicadores e metas › Serviços extras, cada serviço agora tem 3 opções: Tradicional, Extra ou Combo com extra.'],
    ['novo', 'Combo com extra (ex.: Corte Tradicional & Sobrancelha): cada combo conta 1 serviço extra; no valor, conta só a diferença entre o preço do combo e o do serviço tradicional dele (o sistema sugere e o dono pode trocar).'],
  ] },
  { id: '2026-11-15-precos', date: '2026-11-15', title: 'Nova aba Tabela de Preços e Planos', items: [
    ['novo', 'Aba Tabela de Preços e Planos no menu principal, no mesmo formato dos POPs: o dono cria tabelas (ex.: Serviços, Planos mensais) e anexa as imagens; toda a equipe consulta e amplia com um toque.'],
  ] },
  { id: '2026-11-14-extras', date: '2026-11-14', title: 'Novo indicador: Serviços extras', items: [
    ['novo', 'Serviços extras conta os serviços além dos tradicionais (ex.: sobrancelha, pigmentação). Em Indicadores e metas › Serviços extras, o dono marca quais serviços são tradicionais: o resto conta como extra.'],
    ['novo', 'Dá para escolher se conta a quantidade ou o valor em R$. O indicador chega desligado: ligue na chave quando quiser usar.'],
    ['melhoria', 'A sincronização AppBarber passa a enviar os serviços de cada comanda pelo nome. Sem integração, o total do mês é lançado em Lançamentos.'],
  ] },
  { id: '2026-11-14-bonus', date: '2026-11-14', title: 'Nova aba Bônus', items: [
    ['novo', 'Aba Bônus no menu principal: o dono, a gestão e o líder autorizado registram bônus financeiro (com atalho da roleta de R$ 10 a R$ 50 ao vender 3 produtos) ou outro tipo de bônus (ex.: 2 ingressos VIP no cinema), sempre com a referência de por que o profissional ganhou.'],
    ['novo', 'Cada profissional vê só os próprios bônus, com o total do mês e do ano. A liderança vê os de toda a equipe.'],
    ['melhoria', 'Novo acesso extra do líder em Adicionar profissional: Bônus.'],
  ] },
  { id: '2026-11-14-check-adj', date: '2026-11-14', title: 'Pontos do checklist trazidos do sistema anterior', items: [
    ['melhoria', 'Os pontos do Checklist Agenda Cheia que vieram do sistema anterior foram somados aos pontos de novembro de cada profissional. No checklist, aparecem no dia 1º como "trazidos do sistema anterior".'],
  ] },
  { id: '2026-11-14-comanda-plano', date: '2026-11-14', title: 'Maior comanda sem planos mensais', items: [
    ['melhoria', 'Comandas de plano mensal (venda do plano ou atendimento pago pelo plano) não contam mais como maior comanda do mês. A sincronização AppBarber reconhece pelo nome (plano, assinatura, clube, mensalidade) e pelos dados de pagamento.'],
    ['melhoria', 'A maior comanda só conta depois que o pagamento da comanda for finalizado na AppBarber.'],
    ['melhoria', 'A venda de planos mensais não conta mais como produto vendido (nem em quantidade, nem em valor). Continua no faturamento.'],
  ] },
  { id: '2026-11-13-so-finalizadas', date: '2026-11-13', title: 'AppBarber: só comandas finalizadas', items: [
    ['melhoria', 'A sincronização com a AppBarber passa a contar só as comandas finalizadas, com o valor real cobrado, igual ao Dashboard Profissional da AppBarber. Sem valor provisório do agendamento.'],
    ['melhoria', 'Atendimento com comanda ainda aberta entra no ranking assim que a comanda for paga (a sincronização confere as comandas abertas a cada 20 minutos).'],
  ] },
  { id: '2026-11-13-qtd-valor', date: '2026-11-13', title: 'Serviços e produtos por quantidade ou por valor', items: [
    ['novo', 'Em Configurações › Indicadores e metas, o dono escolhe se Serviços realizados e Venda de produtos contam a quantidade ou o valor em R$ (Valor em serviços, Valor em produtos vendidos).'],
    ['melhoria', 'A sincronização AppBarber já envia os dois. O valor em produtos não inclui o consumo de geladeira ou bar. Em Lançamentos aparece o campo do modo escolhido.'],
  ] },
  { id: '2026-11-13-indicadores', date: '2026-11-13', title: 'Ligar, desligar e criar indicadores', items: [
    ['novo', 'Em Configurações › Indicadores e metas, cada indicador tem uma chave para ativar ou desativar. Salva na hora: o indicador desativado sai da nota, das metas e de Lançamentos, e os números já lançados ficam guardados.'],
    ['novo', 'Indicadores personalizados: crie indicadores só da sua empresa (ex.: Avaliações no Google), com tipo (quantidade ou R$), meta do mês e prioridade. Eles entram na nota, no ranking, nas metas e em Lançamentos.'],
  ] },
  { id: '2026-11-13-chegada-3', date: '2026-11-13', title: 'Horário de chegada com 3 botões e penalidade automática', items: [
    ['novo', 'O Horário de chegada fica no topo do Checklist Agenda Cheia, sem prova, com 3 botões: Chegou no horário combinado (verde, ganha os pontos), Chegou após o horário combinado (amarelo, sem bônus) e Chegou atrasado (vermelho, sem bônus).'],
    ['novo', 'O vermelho gera sozinho um registro na Fiscalização (tipo falta): no mês, a 1ª vez é ocorrência, a 2ª reincidência e da 3ª em diante penalidade.'],
    ['novo', 'Nova aba Penalidades na Fiscalização, com os profissionais que levaram penalidade. O dono, o gestor e os líderes com acesso à Fiscalização recebem o aviso no sino.'],
  ] },
  { id: '2026-11-13-tutorial-api', date: '2026-11-13', title: 'Passo a passo da integração', items: [
    ['novo', 'Em Configurações › Integração & API, um passo a passo para cada caso: quem usa a AppBarber, quem usa outro sistema e quem não tem integração.'],
    ['novo', 'Guia técnico pronto para mandar ao suporte do seu sistema, com a sua chave, o endereço, os campos e os códigos dos profissionais. Dá para copiar ou enviar por WhatsApp.'],
  ] },
  { id: '2026-11-13-sync-nuvem', date: '2026-11-13', title: 'Sincronização AppBarber pela nuvem, 24 horas', items: [
    ['novo', 'Em Integração & API, o dono coloca o código do estabelecimento e a chave da API da AppBarber. O servidor do sistema busca os atendimentos e as comandas a cada 10 minutos, 24 horas por dia.'],
    ['melhoria', 'Não precisa mais deixar computador ligado na barbearia. O cartão mostra se está funcionando e a hora da última sincronização.'],
  ] },
  { id: '2026-11-13-chegada', date: '2026-11-13', title: 'Horário de chegada marcado pela gestão', items: [
    ['melhoria', 'Tarefas como Horário de chegada só podem ser marcadas pelo dono, pelo gestor ou pelo líder (nunca pelo próprio profissional). Um toque já marca, aprovada, sem foto.'],
    ['melhoria', 'O dono escolhe isso em cada tarefa do checklist: "Só o dono, o gestor ou o líder marcam".'],
  ] },
  { id: '2026-11-13-checklist-botoes', date: '2026-11-13', title: 'Botões − e + no Checklist Agenda Cheia', items: [
    ['melhoria', 'Cada tarefa do checklist voltou a ter os botões − e + com as bolinhas de cada unidade. O + abre a prova da próxima unidade; o − tira a última que ainda não foi aprovada. Tarefas de uma vez só têm o botão Marcar como feito.'],
  ] },
  { id: '2026-11-12-fisc-lider', date: '2026-11-12', title: 'Fiscalização para o líder', items: [
    ['novo', 'Em Adicionar profissional › Acessos extras do líder, o dono pode liberar a Fiscalização para o líder: ele vê a página e registra ocorrências da equipe (nunca as próprias). Apagar continua só com o dono.'],
  ] },
  { id: '2026-11-12-maior-comanda', date: '2026-11-12', title: 'Maior comanda com foto', items: [
    ['novo', 'Em Lançamentos, cada profissional registra a maior comanda do mês. A foto da comanda é obrigatória e o valor só vale se for maior que a atual dele.'],
    ['melhoria', 'O destaque Maior comanda vai para quem tiver a maior: se outro profissional registrar uma maior, ele passa a ser o destaque. O dono e a gestão veem a foto e podem apagar um registro errado.'],
  ] },
  { id: '2026-11-12-tv-leve', date: '2026-11-12', title: 'Tela da loja leve no navegador da TV', items: [
    ['melhoria', 'Aberta direto no navegador da Smart TV, a Tela da loja entra sozinha no modo leve: tira os efeitos pesados (desfoque, sombras animadas, reflexo e névoa) e mantém o movimento, para não travar.'],
    ['melhoria', 'Também liga se perceber a animação lenta. Para forçar: adicione ?leve=1 (ligar) ou ?leve=0 (desligar) ao endereço.'],
  ] },
  { id: '2026-11-12-planos', date: '2026-11-12', title: 'Registro de planos mensais vendidos', items: [
    ['novo', 'O dono cadastra os planos da empresa em Configurações › Indicadores e metas › Planos mensais da empresa.'],
    ['novo', 'Cada profissional registra em Lançamentos os planos que fechou: nome e sobrenome do cliente, WhatsApp válido e qual plano. O indicador Planos mensais conta esses registros.'],
    ['melhoria', 'Os dados do cliente só aparecem para o dono, a gestão e o próprio profissional.'],
  ] },
  { id: '2026-11-12-ausencia', date: '2026-11-12', title: 'Dias de ausência com − e +', items: [
    ['melhoria', 'Em Lançamentos, os dias de ausência (férias, atestado) agora mudam só pelos botões − e +, um dia por vez, sem digitar.'],
    ['melhoria', 'O indicador Agendamentos saiu de Lançamentos, das metas e dos totais da empresa por enquanto.'],
  ] },
  { id: '2026-11-12-foguete', date: '2026-11-12', title: 'Foguete na meta da loja', items: [
    ['melhoria', 'Um foguete com rastro de fogo conduz a ponta da barra de progresso da meta da loja, no Início e na Tela da loja.'],
  ] },
  { id: '2026-11-12-tv-palco', date: '2026-11-12', title: 'Tela da loja: palco do pódio e prêmio da meta', items: [
    ['novo', 'Na TV, o pódio ganhou um palco com holofotes, halo de luz no 1º lugar, névoa e piso espelhado, e ficou bem maior.'],
    ['novo', 'O prêmio da meta da loja aparece no topo da TV (foto, nome e barra de progresso) e ganhou uma tela própria no rodízio, com a foto em tela cheia.'],
    ['melhoria', 'Ranking mais estreito para destacar o pódio, e os botões de som e tela cheia somem sozinhos depois de alguns segundos.'],
  ] },
  { id: '2026-11-12-premio', date: '2026-11-12', title: 'Prêmio da meta da loja no Início', items: [
    ['novo', 'Cadastre a foto, o nome e a descrição do prêmio da meta (ex.: 5 dias na praia) em Performance da empresa › Editar metas. Ele aparece em destaque no Início de toda a equipe, com a foto grande e a barra de quanto falta.'],
  ] },
  { id: '2026-11-12-tv-cartoes', date: '2026-11-12', title: 'Alertas e Guardiões ocupando a TV inteira', items: [
    ['melhoria', 'Na Tela da loja, as telas "Quanto falta para subir de posição" e "Os guardiões do mês" agora usam toda a tela da TV: cartões maiores e letras ampliadas para leitura de longe.'],
  ] },
  { id: '2026-11-12-guardioes', date: '2026-11-12', title: 'Os guardiões do mês com luzes animadas', items: [
    ['melhoria', 'Na Tela da loja, a tela "Quem está puxando cada resultado" ganhou cartões dourados com brilho pulsando, reflexo e luz dourada animada atrás das fotos, fotos maiores e valores em destaque.'],
  ] },
  { id: '2026-11-12-tv-cheia', date: '2026-11-12', title: 'Tela da loja ocupando a TV inteira', items: [
    ['melhoria', 'Em computador ou TV, a tela do pódio usa toda a largura e altura: o pódio cresce até a altura da tela e o ranking ocupa o resto, com letras maiores (e se ajusta sozinho quando há muitos profissionais).'],
  ] },
  { id: '2026-11-12-tv-nitida', date: '2026-11-12', title: 'Tela da loja nítida em qualquer TV', items: [
    ['melhoria', 'A Tela da loja agora é desenhada na resolução real da TV (Full HD ou 4K): textos, fotos e pódio ficam nítidos, com as animações rodando.'],
  ] },
  { id: '2026-11-11-horarios', date: '2026-11-11', title: 'Horário de funcionamento e dos profissionais', items: [
    ['novo', 'Em Configurações › Indicadores e metas › Horário de funcionamento e taxa de ocupação, dá para cadastrar um horário próprio para cada profissional (entrada, saída, almoço e dias no mês). A taxa de ocupação de cada um passa a usar o horário dele.'],
    ['melhoria', 'Enquanto o horário não for cadastrado, o Início mostra o lembrete em Primeiros passos e em Pendências, com o botão que leva direto ao lugar certo.'],
  ] },
  { id: '2026-11-11-cores-logo', date: '2026-11-11', title: 'O app nas cores da sua marca', items: [
    ['novo', 'Com o logo da empresa enviado, o app inteiro passa a usar as cores dele: botões, destaques, menu e fechamento, para toda a equipe.'],
    ['melhoria', 'Para voltar às cores padrão, desmarque "Usar as cores do meu logo no app" em Configurações › Empresa.'],
  ] },
  { id: '2026-11-11-tv-dono', date: '2026-11-11', title: 'Tela da loja só para o dono', items: [
    ['melhoria', 'A Tela da loja (TV) saiu do menu e do topo do app dos profissionais. Continua disponível para o dono.'],
  ] },
  { id: '2026-11-11-editar-excluir', date: '2026-11-11', title: 'Editar nome e excluir profissional', items: [
    ['novo', 'Em Adicionar profissional, o dono pode mudar o nome de cada profissional (útil para ficar igual ao do sistema de agenda).'],
    ['novo', 'Botão Excluir, com confirmação: apaga o profissional e todo o histórico dele. Para só tirar do ranking e guardar o histórico, continue usando Desativar.'],
  ] },
  { id: '2026-11-11-sem-fidelizacao', date: '2026-11-11', title: 'Taxa de fidelização retirada por enquanto', items: [
    ['melhoria', 'A Taxa de fidelização saiu dos indicadores, do ranking, das metas e dos lançamentos. Os pesos dos outros indicadores foram redistribuídos sozinhos.'],
  ] },
  { id: '2026-11-11-avisos', date: '2026-11-11', title: 'Avisos e alterações para a equipe', items: [
    ['novo', 'Nova tela Avisos e alterações no menu de todos. Quando o dono muda algo que afeta a equipe, o aviso aparece sozinho, com a data.'],
    ['melhoria', 'Entram: pesos e % de cada indicador, metas, comissões e prêmios, checklist, POPs, regra de ocupação, autolançamento e mudanças de acesso. Avisos pessoais (acesso, metas individuais, comissão) só aparecem para a própria pessoa.'],
    ['melhoria', 'O profissional vê no menu quantos avisos novos tem.'],
  ] },
  { id: '2026-11-11-autolancamento', date: '2026-11-11', title: 'Profissional lança os próprios números', items: [
    ['novo', 'Para quem usa sistema sem integração: em Configurações › Indicadores e metas, marque os indicadores que cada profissional pode lançar sozinho.'],
    ['melhoria', 'O profissional vê Lançamentos no menu e preenche só os próprios números, só nos indicadores liberados. Campos da integração continuam travados.'],
  ] },
  { id: '2026-11-11-prioridades', date: '2026-11-11', title: 'Pesos dos indicadores mais fáceis', items: [
    ['melhoria', 'Em Configurações › Indicadores e metas, escolha a prioridade de cada indicador (Essencial, Importante, Complementar ou Não usar) e o sistema calcula os pesos sozinho.'],
    ['novo', 'Modelos prontos conforme o objetivo: Faturar mais, Agenda cheia, Fidelizar clientes e Equilibrado.'],
    ['melhoria', 'Cada indicador mostra quanto vale na nota geral (ex.: "vale 24% da nota"). O ajuste fino por número continua disponível.'],
  ] },
  { id: '2026-11-11-marca-cliente', date: '2026-11-11', title: 'O sistema com a cara da sua empresa', items: [
    ['melhoria', 'Com o logo enviado, o menu mostra o logo e o nome da sua empresa (o nome do sistema fica pequeno, em cima).'],
    ['melhoria', 'O fechamento do mês abre com o logo da sua empresa; a marca do sistema aparece só de forma discreta.'],
    ['melhoria', 'Os cards dos profissionais levam o nome da sua empresa no rodapé.'],
    ['melhoria', 'O fechamento do mês ganha as cores da identidade visual do seu logo: fundo, títulos, brilhos e detalhes.'],
  ] },
  { id: '2026-11-11-aprovacao', date: '2026-11-11', title: 'Cadastro com aprovação', items: [
    ['melhoria', 'Novas empresas passam por uma análise da nossa equipe antes do primeiro acesso. O teste grátis de 7 dias começa a contar na aprovação.'],
  ] },
  { id: '2026-11-10-protecao', date: '2026-11-10', title: 'Proteção do sistema', items: [
    ['melhoria', 'A Tela da loja e o fechamento mostram discretamente o nome da empresa licenciada.'],
    ['melhoria', 'Mais proteção contra cópia do sistema. Campos de digitação e botões de copiar continuam funcionando normalmente.'],
  ] },
  { id: '2026-11-10-rotina', date: '2026-11-10', title: 'Checklist Líder e Recepção', items: [
    ['novo', 'Nova tela Checklist Líder e Recepção, em Gestão de pessoas: tarefas com horário para o líder de barbeiros e para a recepção marcarem ao longo do dia.'],
    ['novo', 'Só o dono e quem tem acesso de Gestor criam e mudam as tarefas: horário, dias da semana e se a tarefa exige foto e descrição para ser confirmada.'],
    ['novo', 'Tarefa que passou do horário sem ser marcada aparece como Atrasada. Escolha outro dia para ver o histórico com horários, quem fez e as fotos.'],
  ] },
  { id: '2026-11-10-penalidade', date: '2026-11-10', title: 'Penalidade e folga remunerada', items: [
    ['melhoria', 'Na Fiscalização, a gravidade Suspensão passou a se chamar Penalidade.'],
    ['novo', 'Penalidade: a comissão do profissional cai 10 pontos % na quinta, sexta e sábado seguintes ao registro, com o desconto calculado sozinho em Comissões e prêmios.'],
    ['novo', 'Folga remunerada: quem tiver a maior taxa de ocupação do mês, com faturamento acima de R$ 13.500, ganha 1 dia de folga pago pela sua média diária de ganho no mês.'],
  ] },
  { id: '2026-11-10-fiscalizacao', date: '2026-11-10', title: 'Fiscalização (controle disciplinar)', items: [
    ['novo', 'Nova aba Fiscalização, em Gestor: registre atrasos, faltas e problemas de atendimento, higiene ou uniforme, com gravidade, data e relato do líder.'],
    ['novo', 'A gravidade é sugerida sozinha: a mesma falta nos últimos 30 dias vira Reincidência.'],
    ['novo', 'Busca, filtros por profissional, tipo, gravidade e mês, resumo de quem tem mais registros e planilha para baixar.'],
  ] },
  { id: '2026-11-10-menu', date: '2026-11-10', title: 'Menu mais organizado', items: [
    ['melhoria', 'Os conjuntos do menu (Apresentações, Gestão de pessoas, Gestor, Sistema e Conta) agora minimizam: toque no nome do conjunto para esconder ou mostrar as abas. O app lembra como você deixou.'],
  ] },
  { id: '2026-11-10-comissoes', date: '2026-11-10', title: 'Comissões, sonhos, feedback pronto e unidades', items: [
    ['novo', 'Comissões e prêmios: defina as regras (% do faturamento, planos, produtos, prêmios por colocação, MVP, Destaque e meta) e o sistema calcula o valor de cada profissional no mês, com planilha.'],
    ['novo', 'Sonhos: cada profissional conta o sonho dele e vê em quantos meses chega lá, guardando parte da comissão.'],
    ['novo', 'Feedback do mês pronto na performance de cada profissional, para copiar ou enviar no WhatsApp.'],
    ['novo', 'Unidades: quem tem mais de uma loja vê o ranking de cada unidade ou o geral, no Início e na Tela da loja, e compara as unidades em Performance da empresa.'],
    ['novo', 'Importar planilha (CSV) exportada do seu sistema de agenda, em Configurações › Integração & API.'],
    ['melhoria', 'Saíram do menu os itens "em breve" que já existem em outras telas (Metas, Tarefas e Cockpit).'],
  ] },
  { id: '2026-11-10-feedback', date: '2026-11-10', title: 'Atualizações, sugestões e reporte de erros', items: [
    ['novo', 'Aba Atualizações: tudo o que muda no sistema fica registrado aqui, com a data.'],
    ['novo', 'Aba Sugestões de melhorias: sugira melhorias, veja as ideias de outros donos e vote nas que mais fazem sentido para você.'],
    ['novo', 'Aba Reportar erro: conte o que aconteceu (com print, se quiser) e acompanhe a resposta da nossa equipe.'],
  ] },
  { id: '2026-11-10-fechamento', date: '2026-11-10', title: 'Fechamento do mês com músicas em todas as telas', items: [
    ['novo', 'Música própria para as telas "É hora do pódio", "Líderes do mês" e "Parabéns ao pódio".'],
    ['novo', 'A colocação do pódio aparece no ápice da música (o momento em que ela explode).'],
    ['melhoria', '"É hora do pódio" entra letra por letra, mais devagar.'],
    ['melhoria', 'Abertura mais fluida e mais leve, inclusive espelhando o notebook na TV.'],
    ['melhoria', 'As músicas carregam antes de começar, e a abertura espera a música ficar pronta.'],
    ['correcao', 'Os cards dos profissionais aparecem inteiros na tela (duas colunas no notebook e na TV), sem barras de rolagem.'],
    ['correcao', 'No celular, a palavra FECHAMENTO cabe na tela e o título não fica mais borrado no iPhone.'],
  ] },
  { id: '2026-11-09-ajuda', date: '2026-11-09', title: 'Tutoriais e primeiros passos', items: [
    ['novo', 'Botão "Como usar esta tela" no topo de cada tela, com o passo a passo e dicas.'],
    ['novo', 'Central de ajuda com tutoriais de todas as telas e busca.'],
    ['novo', 'Início do dono: Primeiros passos para a conta nova e Pendências do dia (aprovações, provas do checklist, lançamentos, fechamento e aniversários).'],
    ['melhoria', 'Menu com "Gestão Barber IA" / "Gestão Salão IA" e "Performance da empresa" sempre numa linha.'],
  ] },
  { id: '2026-11-09-dados', date: '2026-11-09', title: 'Seus dados mais leves e seguros', items: [
    ['novo', 'Cópia dos seus dados em Configurações › Empresa: arquivo completo e planilha dos lançamentos.'],
    ['melhoria', 'Fotos da equipe e logo guardados à parte: o app abre mais rápido, principalmente no 4G.'],
    ['melhoria', 'Política de privacidade atualizada.'],
  ] },
  { id: '2026-11-09-cards', date: '2026-11-09', title: 'Cards para os stories', items: [
    ['novo', 'Card do mês de cada profissional, card do MVP ou do Destaque do mês e card de parabéns, em Relatórios mensais.'],
    ['novo', 'Card de aniversário dos profissionais, com foto e o logo da empresa.'],
    ['melhoria', 'No Gestão Salão IA, o card do MVP é rosé gold.'],
  ] },
  { id: '2026-11-09-fechamento', date: '2026-11-09', title: 'Fechamento do mês renovado', items: [
    ['novo', 'Abertura animada "É hora do FECHAMENTO" no ritmo da música.'],
    ['novo', 'Revelação dos 3 primeiros colocados, do 3º ao 1º, com música própria para cada colocação.'],
    ['novo', 'Tela Líderes do mês, com o 1º de cada indicador.'],
    ['novo', 'Envie suas músicas (MP3 ou até vídeo MP4) e recorte o trecho, à mão ou no automático.'],
  ] },
  { id: '2026-11-09-performance', date: '2026-11-09', title: 'Performance, relatórios e temas', items: [
    ['novo', 'Performance da empresa: ritmo diário, faturamento mês a mês, metas da empresa com card de conquista e relatório em PDF.'],
    ['novo', 'Relatórios mensais: painel do mês em formato de infográfico, guardado por mês e em PDF.'],
    ['novo', 'Aba Temas: temas da temporada (Copa, aniversário da empresa…) e formatos do escudo do pódio.'],
    ['novo', 'Indicador Maior comanda do mês (destaque, não pontua).'],
    ['melhoria', 'Tela da loja se ajusta a qualquer TV ou computador, sem cortes.'],
    ['melhoria', 'Venda de produtos passa a contar a quantidade vendida.'],
  ] },
];
