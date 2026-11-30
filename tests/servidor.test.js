// Servidor (atendente IA): o contexto das ferramentas tem que ter todas as funções que elas usam.
// (Um comentário "//" no meio dessa linha já apagou registro/artes/enviarArte e fez o agendar falhar depois de marcar.)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('contexto da atendente IA tem registro, artes e enviarArte', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'integracoes', 'servidor', 'sofia.mjs'), 'utf8');
  const i = src.indexOf('const ctx = { ab, fone: c.fone');
  assert.ok(i > 0, 'linha do ctx não encontrada');
  const fim = src.indexOf('};', i), bloco = src.slice(i, fim);
  for (const linha of bloco.split('\n')) assert.ok(!/(^|[^:])\/\/(?!.*\*\/)/.test(linha.replace(/`[^`]*`/g, '').replace(/"[^"]*"/g, '')), 'comentário de linha dentro do ctx: ' + linha.slice(0, 80));
  for (const k of ['registro:', 'artes:', 'enviarArte:', 'falha:', 'pendencia:', 'carga:', 'fidelizacao:']) assert.ok(bloco.includes(k), 'falta ' + k);
});

// A API da Anthropic aceita no máximo 20 ferramentas com strict: true (a 21ª derrubou todas as conversas).
test('atendente IA tem no máximo 20 ferramentas estritas', async () => {
  const { TOOLS } = await import(path.join(__dirname, '..', 'integracoes', 'servidor', 'sofia.mjs'));
  const n = TOOLS.filter((t) => t.strict).length;
  assert.ok(n <= 20, `${n} ferramentas com strict: true (máximo 20)`);
});

// A instrução das mensagens automáticas traz textos que a atendente copia inteiros (ex.: o presente da reconquista);
// cortada em 600 caracteres, ela mandou o presente pela metade ("Você prefer").
test('mensagem automática entra inteira no contexto da atendente', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'integracoes', 'servidor', 'sofia.mjs'), 'utf8');
  const m = src.match(/anotar\(c, `Mensagem automática da barbearia[^\n]*?, (\d+)\);/);
  assert.ok(m && Number(m[1]) >= 3000, 'limite do contexto da mensagem automática menor que 3000');
});

// Relatório semanal da equipe: a comissão só aparece quando todas as comandas da semana vieram com ela.
test('relatório semanal do profissional mostra a comissão só quando completa', async () => {
  const { textoProfissional } = await import(path.join(__dirname, '..', 'integracoes', 'servidor', 'sofia.mjs'));
  const sem = (x) => ({ faturamento: 1000, clientes: 10, servicos: 12, produtos: 2, valor_produtos: 100, maior_comanda: 150, horas: 20, comissao: 400, ticket: 100, comissao_completa: true, ...x });
  const dados = { de: '2026-11-23', ate: '2026-11-29', barbearia: 'X' };
  const dicas = { destaque: 'd', sugestoes: ['a', 'b', 'c'], fechamento: 'f' };
  const p = { nome: 'igor silva', semana: sem(), semana_anterior: sem({ faturamento: 800 }), mes: sem(), meta_mes: { faturamento: 4000 }, elogios: [] };
  const t = textoProfissional(p, dados, dicas);
  assert.match(t, /Sua semana, Igor/); assert.match(t, /comissão: \*R\$ 400\*/); assert.match(t, /\+25% vs\. semana anterior/); assert.match(t, /25% da meta/);
  const t2 = textoProfissional({ ...p, semana: sem({ comissao_completa: false }) }, dados, dicas);
  assert.doesNotMatch(t2, /Sua comissão/);
});

test('convites: dia da semana e hora certa (cliente de sábado não é chamado na terça, nem 3 dias depois)', async () => {
  const m = await import('../integracoes/servidor/sofia.mjs');
  const v = [['2026-10-03', 600, 'Carlos', 'R'], ['2026-10-17', 600, 'Carlos', 'R'], ['2026-10-31', 600, 'Carlos', 'R'], ['2026-11-14', 600, 'Carlos', 'R'], ['2026-11-28', 600, 'Carlos', 'R']];
  assert.equal(m.combinaDia(v, '2026-12-01'), false); // terça
  assert.equal(m.combinaDia(v, '2026-12-11'), true);  // sexta (vizinho do sábado)
  const a = m.analisarCliente(v, '2026-11-30');
  assert.equal(m.naHora(a, '2026-12-01'), false);
  assert.equal(m.naHora(a, '2026-12-12'), true);
});
