// Travas do agente de tráfego: o que a IA sugerir só é aplicado se passar por estas regras.
import test from "node:test";
import assert from "node:assert/strict";
import { conferir, descrever, LIMITES } from "../integracoes/servidor/trafego.mjs";

const dados = { campanhas: [
  { id: "1", nome: "Centro", status: "ENABLED", orcamento_dia: 30, cpa_alvo: 20, lance: "MAXIMIZE_CONVERSIONS" },
  { id: "2", nome: "Natal", status: "PAUSED", orcamento_dia: 40 },
  { id: "3", nome: "Compart.", status: "ENABLED", orcamento_dia: 10, orcamento_compartilhado: true },
] };
const tudo = { lances: true, palavras: true, anuncios: true, campanhas: true };
const base = { dados, autonomia: tudo, teto: 2000, feitas: [], hoje: "2026-12-01", contagem: {} };
const ok = (a, o = {}) => conferir({ campanha_id: "1", ...a }, { ...base, ...o });

test("orçamento: aceita até +30% e recusa mais", () => {
  assert.equal(ok({ tipo: "orcamento", valor: 39 }), "");
  assert.match(ok({ tipo: "orcamento", valor: 45 }), /aumento/);
  assert.match(ok({ tipo: "orcamento", valor: 10 }), /redução/);
  assert.match(ok({ tipo: "orcamento", valor: 3 }), /abaixo/);
  assert.match(ok({ tipo: "orcamento", valor: 12, campanha_id: "3" }), /compartilhado/);
});
test("teto do mês: soma dos orçamentos × 30,4 não passa", () => {
  assert.match(ok({ tipo: "orcamento", valor: 39 }, { teto: 1000 }), /teto/);
  assert.match(ok({ tipo: "ativar_campanha", campanha_id: "2" }, { teto: 2000 }), /teto/);
  assert.equal(ok({ tipo: "ativar_campanha", campanha_id: "2" }, { teto: 3000 }), "");
  assert.match(ok({ tipo: "nova_campanha", campanha_id: null, valor: 30, nome: "X", palavras: ["corte"], titulos: ["a", "b", "c"], descricoes: ["d", "e"], url: "https://x.com" }, { teto: 2000 }), /teto/);
});
test("autonomia desligada no app bloqueia o tipo", () => {
  assert.match(ok({ tipo: "negativa", texto: "curso" }, { autonomia: { ...tudo, palavras: false } }), /não liberado/);
  assert.equal(ok({ tipo: "negativa", texto: "curso" }), "");
});
test("o mesmo item não muda de novo antes de 3 dias", () => {
  const feitas = [{ dia: "2026-11-30", tipo: "orcamento", alvo: "orcamento:1", status: "feita" }];
  assert.match(ok({ tipo: "orcamento", valor: 35 }, { feitas }), /3 dias/);
  assert.equal(ok({ tipo: "orcamento", valor: 35 }, { feitas: [{ ...feitas[0], dia: "2026-11-27" }] }), "");
});
test("anúncio novo: tamanhos do Google e página https", () => {
  const a = { tipo: "novo_anuncio", grupo_id: "9", titulos: ["Barbearia no Centro", "Agende pelo WhatsApp", "Corte e Barba"], descricoes: ["Agende seu horário online.", "Profissionais experientes."], url: "https://site.com" };
  assert.equal(ok(a), "");
  assert.match(ok({ ...a, titulos: ["x".repeat(31), "a", "b"] }), /títulos/);
  assert.match(ok({ ...a, url: "http://site.com" }), /destino/);
});
test("custo alvo, lance e horário dentro dos limites", () => {
  assert.equal(ok({ tipo: "cpa_alvo", valor: 24 }), "");
  assert.match(ok({ tipo: "cpa_alvo", valor: 30 }), /alvo/);
  assert.match(ok({ tipo: "lance_palavra", valor: LIMITES.lanceMaxReais + 1, grupo_id: "9", criterio_id: "8" }), /lance/);
  assert.equal(ok({ tipo: "horario", dia: "MONDAY", hora_inicio: 8, hora_fim: 12, valor: -0.3 }), "");
  assert.match(ok({ tipo: "horario", dia: "MONDAY", hora_inicio: 8, hora_fim: 12, valor: 0.8 }), /fora do limite/);
});
test("campanha desconhecida e 1 campanha nova por semana", () => {
  assert.match(ok({ tipo: "pausar_campanha", campanha_id: "99" }), /não encontrada/);
  const nova = { tipo: "nova_campanha", campanha_id: null, valor: 10, nome: "Natal", palavras: ["barbearia natal"], titulos: ["a", "b", "c"], descricoes: ["d", "e"], url: "https://x.com" };
  assert.equal(ok(nova), "");
  assert.match(ok(nova, { feitas: [{ dia: "2026-11-28", tipo: "nova_campanha", alvo: "campanha", status: "feita" }] }), /últimos 7 dias/);
});
test("descrição legível para o dono", () => {
  assert.equal(descrever({ tipo: "orcamento", valor: 36 }, { orcamento_dia: 30 }), "Orçamento por dia: R$ 30,00 → R$ 36,00");
  assert.equal(descrever({ tipo: "horario", dia: "SUNDAY", hora_inicio: 8, hora_fim: 12, valor: -1 }), "Horário domingo 8h–12h: não mostrar");
});

test("avaliações no Google: novas do mês pela diferença do total", async () => {
  const { avaliacoesPorMes } = await import("../integracoes/servidor/trafego.mjs");
  const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "av-"));
  avaliacoesPorMes(dir, { total: 400, nota: 4.9 }, "2026-12-03");
  avaliacoesPorMes(dir, { total: 410, nota: 4.9 }, "2026-12-31");
  const r = avaliacoesPorMes(dir, { total: 413, nota: 4.9 }, "2027-01-05");
  assert.deepEqual(r["2026-12"], { novas: 10, total: 410, nota: 4.9, desde: "2026-12-03" });
  assert.deepEqual(r["2027-01"], { novas: 3, total: 413, nota: 4.9, desde: null });
});
