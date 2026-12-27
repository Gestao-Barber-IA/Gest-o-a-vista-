# Supabase econômico

Conjunto de ajustes que reduz o consumo do Supabase para caber no plano gratuito
(saída de 5 GB/mês e cerca de 500 mil chamadas de função/mês). Está **ligado desde 27/12/2026**
e funciona igual em qualquer plano (grátis ou Pro).

## O que foi feito

| # | Onde | Antes | Agora | PR |
|---|------|-------|-------|----|
| 1 | Função `sync-servidor`: esperas longas (agenda online, totem, Instagram) | consultava o banco a cada 0,6 s, por 25 s | a cada 3 s, por até 50 s | #595 |
| 2 | Servidor do WhatsApp: pedidos de QR code e lista do WhatsApp das empresas | a cada 5 s | a cada 15 s | #595 (servidor 16.87) |
| 3 | App: mudança feita em outro aparelho | baixava todos os dados da empresa | aplica só a linha alterada (lançamentos, POP, planos, comandas, bônus) | #596 |
| 4 | App: agenda aberta | baixava o dia inteiro a cada 30 s | pergunta a versão do dia (RPC `ag_dia_versao`) a cada 30 s e baixa só quando muda | #596 |
| 5 | App: agenda na hora | — | gatilho `ag_aviso_agenda` manda o aviso "agenda" no canal da empresa a cada horário/bloqueio alterado; a agenda aberta confere a versão em ~1 s | #597, #598 |

## O que NÃO pode ser cortado

- **Agenda na hora.** Horário marcado (recepção, agenda online, Sofia) tem que aparecer em segundos nos outros aparelhos,
  senão a recepção pode pôr outro cliente no mesmo lugar. Os avisos de tempo real da agenda (item 5) e a conferência
  de 30 s ficam sempre ligados. Além disso, o banco recusa dois horários sobrepostos do mesmo profissional
  (trava `ag_sem_conflito`), exceto o encaixe feito de propósito.
- Códigos e confirmações da agenda online (até ~3 s), lembretes e mensagens da Sofia/Luna.

## Antes de voltar para o plano gratuito

1. Ver em Supabase › Organization › Usage o consumo dos últimos dias com o econômico ligado.
2. Meta: saída abaixo de ~150 MB/dia (≈ 4,5 GB/mês) e chamadas de função abaixo de ~15 mil/dia.
3. Se estiver acima, próximos cortes possíveis: ciclo de lembretes do servidor (hoje a cada 2 min),
   alertas do caixa (a cada 60 s) e a conferência de unidade (a cada 20 s).
4. Só então fazer o downgrade, de preferência logo depois da virada do ciclo de cobrança.
