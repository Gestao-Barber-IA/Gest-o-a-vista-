// Gestão Barber IA — lembretes no WhatsApp (roda no servidor de sincronização, IP fixo liberado na AppBarber).
// Conecta um número de WhatsApp (como o WhatsApp Web, pelo motor Baileys, sem Docker e sem banco de dados) e manda:
//  • Equipe: no horário escolhido (ex.: 13h), lembrete a quem está trabalhando hoje e fez pouco do Checklist Agenda Cheia.
//  • Clientes: lembrete do horário marcado na AppBarber, com a antecedência escolhida (ex.: 1 hora antes).
// Uma mensagem por pessoa/agendamento, com intervalo entre os envios. Nome e telefone dos clientes não são guardados.
//
// Uso:
//   node whatsapp.mjs --conectar            mostra o QR code para ligar o número (WhatsApp › Aparelhos conectados)
//   node whatsapp.mjs --codigo 5511999998888  liga pelo código de 8 letras (Conectar com número de telefone)
//   node whatsapp.mjs --teste 5511999998888   envia uma mensagem de teste para esse número
//   + --clientes (ou WA_PAPEL=clientes): usa o segundo número, só para o lembrete de agendamento dos clientes
//   node whatsapp.mjs --clientes --sofia     conversa com a Sofia (atendente IA) no terminal, sem marcar nada de verdade
//   node whatsapp.mjs --clientes --sofia-relatorio   gera agora o relatório semanal da Sofia
//   node whatsapp.mjs                        serviço (systemd gbia-whatsapp)
// Variáveis (em /etc/gbia-sync.env): SYNC_TOKEN (obrigatória), SYNC_URL, SITE_URL, ANTHROPIC_API_KEY (Sofia, atendente IA).
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, renameSync, statSync, copyFileSync, symlinkSync, readdirSync } from "node:fs";
import { spawnSync, spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const VERSAO = "16.89";
const DIR = dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? (process.argv[i + 1] || "") : null; };
// Papel do número: "equipe" (lembrete do checklist, chip 1) ou "clientes" (lembrete de agendamento, chip 2).
// Cada papel roda como um serviço separado, com a sua própria sessão (QR code).
const PAPEL = (process.argv.includes("--clientes") || process.env.WA_PAPEL === "clientes") ? "clientes" : "equipe";
const CLI = PAPEL === "clientes";
// Unidade com WhatsApp próprio (integrations.wa_proprio): o programa dos clientes abre um 2º processo só para ela, numa
// pasta própria (sessão, Sofia, lembretes e limites do número separados). WA_EMPRESA = a unidade que este processo atende.
const EMPRESA = CLI ? String(process.env.WA_EMPRESA || "") : "";
const RAIZ = EMPRESA ? join(dirname(fileURLToPath(import.meta.url)), "..") : dirname(fileURLToPath(import.meta.url));
// Lembrete dos clientes: sai pelo 2º chip ("chip") ou pelo WhatsApp principal da barbearia ("principal").
// As duas sessões ficam guardadas; o dono escolhe no app qual usar (o 2º chip fica de reserva).
const pasta = (n) => join(DIR, !CLI ? "sessao" : n === "principal" ? "sessao-principal" : "sessao-clientes");
const cmdDe = (n) => (!CLI ? "gbia-whatsapp-conectar" : n === "principal" ? "gbia-whatsapp-conectar-principal" : "gbia-whatsapp-conectar-clientes");
let NUMERO = CLI ? (arg("--sessao") || process.env.WA_SESSAO || "") : "";
let AUTH = pasta(NUMERO), CMD = cmdDe(NUMERO);
const ENVIADOS = join(DIR, "enviados.json");
const ENV_CLI = join(DIR, "enviados-clientes.json");
const HIST = join(DIR, "historico-recente.json");
// Proteção do número dos clientes contra restrição do WhatsApp por "envio em massa": no máximo NOVAS_HORA conversas novas
// por hora e NOVAS_DIA por dia, somando tudo o que o servidor manda (lembretes, confirmações, convites) e o que a recepção
// começa pelo celular. Conversa nova = cliente sem nenhuma mensagem trocada nas últimas 24 h. Respostas não contam.
const NOVAS = join(DIR, "conversas-novas.json"); let NOVAS_HORA = 15, NOVAS_DIA = 80;
let novasEst = (() => { try { const x = JSON.parse(readFileSync(NOVAS, "utf8")); return { envios: x.envios || [], vistos: x.vistos || {} }; } catch { return { envios: [], vistos: {} }; } })();
const ehPessoa = (j) => /@(s\.whatsapp\.net|lid)$/.test(String(j || ""));
function novasGravar() {
  const lim = Date.now() - 86400000; novasEst.envios = novasEst.envios.filter((t) => t > lim);
  for (const [j, t] of Object.entries(novasEst.vistos)) if (t < lim) delete novasEst.vistos[j];
  try { writeFileSync(NOVAS, JSON.stringify(novasEst), { mode: 0o600 }); } catch { /* opcional */ }
}
// Código de verificação e confirmação do horário que o próprio cliente acabou de pedir no link: passam na frente do limite
// (contam nele, mas não ficam barrados; sem o código o cliente não consegue agendar).
let prioridade = false;
const PED_SALVAR = join(DIR, "pediu-salvar.json");
let pedSalvar = (() => { try { return JSON.parse(readFileSync(PED_SALVAR, "utf8")) || {}; } catch { return {}; } })();
function pedSalvarGravar() { const lim = Date.now() - 90 * 86400000; for (const [k, v] of Object.entries(pedSalvar)) if (v < lim) delete pedSalvar[k]; try { writeFileSync(PED_SALVAR, JSON.stringify(pedSalvar), { mode: 0o600 }); } catch { /* opcional */ } }
const conversaAtiva = (j) => (novasEst.vistos[j] || 0) > Date.now() - 86400000;
// Equipe (barbeiros e recepção, telefones do cadastro): avisos para eles não contam como conversa nova nem ficam barrados
// pelo limite de proteção. O limite continua valendo para os clientes.
let EQUIPE = new Set();
const ehEquipe = (j) => { const m = /^(\d{8,15})(?::\d+)?@s\.whatsapp\.net$/.exec(String(j || "")); return !!m && EQUIPE.has(m[1].slice(-8)); };
function marcarConversa(msg) { const k = (msg && msg.key) || {}; for (const j of [k.remoteJid, k.remoteJidAlt, k.senderPn]) if (ehPessoa(j)) novasEst.vistos[String(j).replace(/:\d+@/, "@")] = Date.now(); }
function limiteNovas() { const h = novasEst.envios.filter((t) => t > Date.now() - 3600000).length, d = novasEst.envios.filter((t) => t > Date.now() - 86400000).length;
  return h >= NOVAS_HORA ? `${h} conversas novas na última hora` : d >= NOVAS_DIA ? `${d} conversas novas nas últimas 24 h` : ""; }
const TOKEN = process.env.SYNC_TOKEN || "";
const SYNC_URL = process.env.SYNC_URL || "https://sekkmnkajnaqubyhpxvd.supabase.co/functions/v1/sync-servidor";
const SITE = (process.env.SITE_URL || "https://gestaoperformance.vercel.app").replace(/\/$/, "");
const log = (m) => console.log(`[${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}] ${m}`);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const so = (t) => String(t || "").replace(/\D/g, "");

// Versão da biblioteca do WhatsApp (Baileys). A 7.0.1 (03/12/2026) confirma as atualizações de Status no formato novo
// do WhatsApp: sem isso, o WhatsApp para de entregar ao servidor todas as mensagens e recibos que vêm depois de um
// Status (era o que deixava a Sofia "surda" minutos depois de cada reinício). Atualiza sozinho ao iniciar.
const BAILEYS_VERSAO = "7.0.1";
try {
  const atual = JSON.parse(readFileSync(join(DIR, "node_modules", "baileys", "package.json"), "utf8")).version;
  if (atual !== BAILEYS_VERSAO) {
    const LOCK = join(DIR, "npm-baileys.lock"), ocupado = () => { try { return Date.now() - Number(readFileSync(LOCK, "utf8")) < 6 * 60000; } catch { return false; } };
    if (!ocupado()) {
      writeFileSync(LOCK, String(Date.now()));
      console.log(`Atualizando a biblioteca do WhatsApp de ${atual} para ${BAILEYS_VERSAO}…`);
      const r = spawnSync("npm", ["install", `baileys@${BAILEYS_VERSAO}`, "--omit=dev", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: DIR, stdio: "inherit", timeout: 300000 });
      rmSync(LOCK, { force: true });
      console.log(r.status === 0 ? "Biblioteca do WhatsApp atualizada." : "Não consegui atualizar a biblioteca do WhatsApp (segue com a atual).");
    } else { for (let i = 0; i < 60 && ocupado(); i++) spawnSync("sleep", ["5"]); } // o outro programa está atualizando: espera
  }
} catch (e) { console.log("Biblioteca do WhatsApp: " + e.message); }
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, downloadMediaMessage, isJidBroadcast } = await import("baileys");
const BAILEYS_ATUAL = (() => { try { return JSON.parse(readFileSync(join(DIR, "node_modules", "baileys", "package.json"), "utf8")).version; } catch { return "?"; } })();
console.log(`Biblioteca do WhatsApp em uso: ${BAILEYS_ATUAL}`);
const pino = (await import("pino")).default;

// Sofia, a atendente IA (sofia.mjs, ao lado deste arquivo). Se ainda não estiver no servidor, baixa do site.
async function carregarSofiaMod() {
  const f = join(DIR, "sofia.mjs");
  if (!existsSync(f)) { try { const r = await fetch(`${SITE}/integracoes/servidor/sofia.mjs`, { cache: "no-store" }); if (r.ok) writeFileSync(f, await r.text()); } catch { /* sem internet: tenta depois */ } }
  try { return await import("./sofia.mjs"); } catch (e) { console.log("Sofia indisponível: " + e.message); return null; }
}
const SOFIA = CLI ? await carregarSofiaMod() : null;
if (SOFIA && SOFIA.carregarCacheAB) { SOFIA.carregarCacheAB(DIR); setInterval(() => SOFIA.gravarCacheAB(DIR), 5 * 60000); }
// Agente de tráfego do Google Ads (trafego.mjs, ao lado deste arquivo): baixa do site se ainda não estiver no servidor.
async function carregarTrafegoMod() {
  const f = join(DIR, "trafego.mjs");
  if (!existsSync(f)) { try { const r = await fetch(`${SITE}/integracoes/servidor/trafego.mjs`, { cache: "no-store" }); if (r.ok) writeFileSync(f, await r.text()); } catch { /* sem internet: tenta depois */ } }
  try { return await import("./trafego.mjs"); } catch (e) { console.log("Agente de tráfego indisponível: " + e.message); return null; }
}
const TRAFEGO = CLI ? await carregarTrafegoMod() : null;
let trafego = null;
const boletimEm = {};
// Instagram (Direct): conversas "ig_<id>@instagram" passam pela mesma atendente; o envio sai pela API do Instagram
// (sync-servidor › ig_enviar). sockMisto() é o WhatsApp de sempre, mas manda as conversas do Instagram para lá.
let igEmpresa = null, igRodando = false;
const ehIg = (jid) => /@instagram$/.test(String(jid || ""));
async function igEnviar(jid, m) {
  if (!igEmpresa) throw new Error("Instagram desligado");
  const para = String(jid).split("@")[0].replace(/^ig_/, "");
  const r = await api("POST", { company_id: igEmpresa, acao: "ig_enviar", para, texto: m && m.image ? "" : (m && (m.text || m.caption)) || "", imagem: (m && m.image && m.image.url) || "" });
  if (m && m.image && m.caption) await api("POST", { company_id: igEmpresa, acao: "ig_enviar", para, texto: m.caption }).catch(() => {});
  return { key: { id: r && r.mid, remoteJid: jid, fromMe: true } };
}
function sockMisto() {
  const s = aberto ? sock : null;
  if (!s && !igEmpresa) return null;
  return new Proxy(s || {}, { get(alvo, k) {
    if (k === "sendMessage") return (jid, m, o) => (ehIg(jid) ? igEnviar(jid, m) : s ? alvo.sendMessage(jid, m, o) : Promise.reject(new Error("WhatsApp desconectado")));
    if (k === "presenceSubscribe") return (jid) => (ehIg(jid) || !s ? Promise.resolve() : alvo.presenceSubscribe(jid));
    if (k === "sendPresenceUpdate") return (tipo, jid) => (ehIg(jid) || !s ? Promise.resolve() : alvo.sendPresenceUpdate(tipo, jid));
    if (k === "chatModify") return (mod, jid) => (ehIg(jid) || !s ? Promise.resolve() : alvo.chatModify(mod, jid));
    if (k === "onWhatsApp") return (...a) => (s ? alvo.onWhatsApp(...a) : Promise.resolve([]));
    const v = s ? alvo[k] : undefined; return typeof v === "function" ? v.bind(alvo) : v;
  } });
}
async function igLaco() {
  igRodando = true; log("Instagram: atendente ligada no Direct.");
  while (igEmpresa) {
    try {
      const r = await api("GET", null, `?acao=ig_espera&empresas=${encodeURIComponent(igEmpresa)}`);
      for (const x of r.mensagens || []) {
        if (!sofia) continue;
        const ts = Math.floor(new Date(x.criado_em).getTime() / 1000) || Math.floor(Date.now() / 1000);
        await sofia.aoReceber({ type: "notify", messages: [{ key: { remoteJid: `ig_${x.sid}@instagram`, fromMe: x.tipo === "eco", id: x.mid || `ig${x.id}` }, messageTimestamp: ts, message: { conversation: x.texto } }] });
      }
    } catch (err) { log("Instagram: " + err.message); await espera(15000); }
  }
  igRodando = false;
}
// Web app de agendamento: o servidor manda pelo WhatsApp o código de verificação e a confirmação do horário.
let saidaEmpresas = [], saidaRodando = false;
async function saidaLaco() {
  saidaRodando = true; log("Agenda online: envio de códigos e confirmações ligado.");
  while (saidaEmpresas.length) {
    try {
      const r = await api("GET", null, `?acao=saida_espera&empresas=${encodeURIComponent(saidaEmpresas.join(","))}`);
      for (const x of r.mensagens || []) {
        let ok = false, motivo = "";
        try { if (!sock || !aberto) throw new Error("WhatsApp desconectado"); prioridade = /^(Seu código|✅ Horário marcado|🔓 \*Agendamento liberado\*)/.test(String(x.texto || "")); try { await enviar(x.fone, x.texto); } finally { prioridade = false; } ok = true; log(`Agenda online: mensagem enviada (final ${String(x.fone).slice(-4)}).`); }
        catch (err) { motivo = String((err && (err.message || err)) || "erro").slice(0, 200) + (err && err.output && err.output.statusCode ? ` (${err.output.statusCode})` : ""); log("Agenda online: não enviada: " + motivo); }
        await api("POST", { company_id: x.company_id, acao: "saida_ok", id: x.id, ok, motivo }).catch(() => {});
      }
    } catch (err) { log("Agenda online: " + err.message); await espera(15000); }
  }
  saidaRodando = false;
}
let sofia = null, retorno = null, totem = null, vagas = null, confirmacao = null, planos = null, agendaCheia = null, previsao = null, indicacao = null, otimizar = null;

// ---------- conexão ----------
let sock = null, aberto = false, saiu = false, geracao = 0, qrApp = null; // qrApp: { cid, qrs } enquanto conecta pelo QR code do app
// Avisos e erros da biblioteca do WhatsApp (só o programa dos clientes): ficam em baileys-erros.log para diagnóstico
// (a revisão do dia pedida pelo app leva as últimas linhas, sem números de telefone). Arquivo zerado ao passar de 5 MB.
let _logB = null;
function logBaileys() {
  if (_logB) return _logB;
  const f = join(DIR, "baileys-erros.log");
  try { if (statSync(f).size > 5 * 1024 * 1024) writeFileSync(f, ""); } catch { /* ainda não existe */ }
  _logB = pino({ level: "warn", timestamp: pino.stdTimeFunctions.isoTime }, pino.destination({ dest: f, sync: false, mkdir: true }));
  return _logB;
}
// Vigia de recebimento (programa dos clientes): o WhatsApp às vezes fica "conectado", enviando normalmente, mas para de
// entregar as mensagens recebidas para o programa. Reconectar não resolveu; reiniciar o programa resolve (e o WhatsApp
// entrega na volta o que ficou pendente; a Sofia responde, pedindo desculpa, o que tiver até 2 horas).
const inicioProg = Date.now(); let ultimoCliente = Date.now(), enviosSemResposta = 0, ultimoRecibo = Date.now(), enviosSemRecibo = 0, ultimoEnvio = 0;
// Contador de tentativas de reenvio (formato de cache que a biblioteca do WhatsApp espera) e mensagens enviadas recentes.
const tentativasReenvio = (() => { const m = new Map(); return { get: (k) => m.get(k), set: (k, v) => { m.set(k, v); if (m.size > 2000) m.delete(m.keys().next().value); }, del: (k) => { m.delete(k); }, flushAll: () => m.clear() }; })();
const enviadasRecentes = new Map();
async function conectar({ qr = false, codigo = "", app = "" } = {}) {
  const minha = ++geracao; // ao trocar de número, as conexões antigas param de reagir
  // Fecha a conexão anterior (se ainda estiver aberta ou conectando): duas conexões ao mesmo tempo
  // recebem a mesma mensagem duas vezes, e a Sofia respondia em dobro.
  if (sock) { const velho = sock; try { velho.end(undefined); } catch { /* já fechado */ } }
  mkdirSync(AUTH, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  sock = makeWASocket({ auth: state, version, logger: CLI ? logBaileys() : pino({ level: "silent" }), browser: Browsers.ubuntu("Gestão Barber IA"), markOnlineOnConnect: false, syncFullHistory: false,
    // Status/Stories e listas de transmissão não interessam: ignorá-los evita a queda da conexão a cada ~50 min
    // ("stream errored out" no recibo de mídia de status), que deixava o número sem receber mensagens.
    shouldIgnoreJid: (jid) => !!jid && (jid === "status@broadcast" || (isJidBroadcast ? isJidBroadcast(jid) : /@broadcast$/.test(jid))) });
  // (Sem msgRetryCounterCache/getMessage próprios: desde que foram ligados (12.7), o número principal passou a ficar
  // horas sem receber mensagens de clientes; voltou ao padrão da biblioteca.)
  sock.ev.on("creds.update", saveCreds);
  // Guarda os ids do que este programa manda: assim a Sofia sabe quando foi a recepção que respondeu pelo celular.
  const envia = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...a) => {
    const nova = CLI && ehPessoa(a[0]) && !(a[1] && a[1].delete) && !ehEquipe(a[0]) && !conversaAtiva(String(a[0]).replace(/:\d+@/, "@"));
    if (nova) { const m = prioridade ? "" : limiteNovas(); if (m) { const err = new Error(`limite de proteção do número (${m}); fica para depois`); err.limite = true; throw err; }
      novasEst.vistos[String(a[0]).replace(/:\d+@/, "@")] = Date.now(); } // antes de enviar: o eco da própria mensagem não conta como conversa da recepção
    const r = await envia(...a); if (sofia) sofia.marcarMinha(r && r.key && r.key.id);
    if (CLI && ehPessoa(a[0]) && !(a[1] && a[1].delete)) { if (nova) novasEst.envios.push(Date.now()); novasEst.vistos[String(a[0]).replace(/:\d+@/, "@")] = Date.now(); novasGravar(); }
    if (/@(s\.whatsapp\.net|lid)$/.test(String(a[0] || "")) && !(a[1] && a[1].delete)) { enviosSemResposta++; enviosSemRecibo++; ultimoEnvio = Date.now(); }
    if (r && r.key && r.key.id && r.message) { enviadasRecentes.set(r.key.id, r.message); if (enviadasRecentes.size > 1000) enviadasRecentes.delete(enviadasRecentes.keys().next().value); }
    return r; };
  // Conversas que o celular manda ao conectar (histórico): guarda as das últimas 3 horas para a Sofia ver quem ficou
  // sem resposta enquanto o servidor estava desconectado (ela responde as que ainda estiverem sem resposta, até 2 h).
  if (CLI) sock.ev.on("messaging-history.set", ({ messages = [] } = {}) => {
    try {
      const lim = Date.now() / 1000 - 3 * 3600, tsDe = (x) => Number(x && x.low !== undefined ? x.low : x) || 0;
      const novas = messages.filter((x) => x && x.key && /@(s\.whatsapp\.net|lid)$/.test(x.key.remoteJid || "") && tsDe(x.messageTimestamp) > lim);
      if (!novas.length) return;
      let ant = []; try { ant = JSON.parse(readFileSync(HIST, "utf8")); } catch { /* primeiro lote */ }
      const vistos = new Set(ant.map((x) => x.key.id)), tudo = ant.concat(novas.filter((x) => !vistos.has(x.key.id))).filter((x) => tsDe(x.messageTimestamp) > lim);
      writeFileSync(HIST, JSON.stringify(tudo), { mode: 0o600 }); log(`Histórico: ${novas.length} mensagem(ns) recente(s) guardada(s) para a Sofia conferir.`);
    } catch (e) { log("Histórico não guardado: " + e.message); }
  });
  // Recibo de entrega/leitura das mensagens que este número mandou: prova de que o WhatsApp está entregando ao servidor
  // o que chega (se o recebimento travar, os recibos também param de chegar).
  sock.ev.on("messages.update", (l) => { if (minha !== geracao) return; if ((l || []).some((u) => u && u.key && u.key.fromMe && u.update && Number(u.update.status) >= 3)) { ultimoRecibo = Date.now(); enviosSemRecibo = 0; } });
  sock.ev.on("message-receipt.update", (l) => { if (minha === geracao && (l || []).length) { ultimoRecibo = Date.now(); enviosSemRecibo = 0; } });
  sock.ev.on("messages.upsert", (m) => { if (minha !== geracao) return;
    // Conversa começada pela recepção no celular também conta no limite; qualquer mensagem marca a conversa como ativa.
    if (CLI) { let mudou = false; for (const x of m.messages || []) { const k = x.key || {}; if (!ehPessoa(k.remoteJid)) continue;
      if (k.fromMe && m.type === "notify" && !enviadasRecentes.has(k.id) && !conversaAtiva(String(k.remoteJid).replace(/:\d+@/, "@"))) novasEst.envios.push(Date.now());
      marcarConversa(x); mudou = true; } if (mudou) novasGravar(); }
    if ((m.messages || []).some((x) => x.key && !x.key.fromMe && /@(s\.whatsapp\.net|lid)$/.test(x.key.remoteJid || ""))) { ultimoCliente = Date.now(); enviosSemResposta = 0; }
    m = filtrarSentinela(m); m = filtrarConfirmaZap(m); if (!m.messages.length) return; responder(m).catch(() => {}); if (sofia) sofia.aoReceber(m).catch(() => {}); });
  let pediuCodigo = false;
  return new Promise((ok) => {
    sock.ev.on("connection.update", async (u) => {
      if (minha !== geracao) return;
      // Conectar pelo app: o QR code vai para a tela da Sofia (Integração › Atendente IA). Para depois de ~3 minutos sem leitura.
      if (u.qr && app) {
        if (!qrApp || qrApp.cid !== app) return;
        if (++qrApp.qrs > 9) { qrApp = null; geracao++; try { sock.end(undefined); } catch { /* já fechado */ } log("Conectar pelo app: o QR code venceu sem ser lido.");
          await api("POST", { company_id: app, acao: "cl_qr_evento", tipo: "expirou" }).catch(() => {}); ok(false); return; }
        await api("POST", { company_id: app, acao: "cl_qr_evento", tipo: "qr", qr: u.qr }).catch((e) => log("QR code para o app: " + e.message));
      }
      if (u.qr && qr) { const qrt = (await import("qrcode-terminal")).default; console.log("\nAbra o WhatsApp do número que vai enviar › Aparelhos conectados › Conectar um aparelho e leia o QR code:\n"); qrt.generate(u.qr, { small: true }); }
      if (u.qr && codigo && !pediuCodigo) { pediuCodigo = true; const c = await sock.requestPairingCode(so(codigo)); console.log(`\nNo WhatsApp do chip: Aparelhos conectados › Conectar um aparelho › Conectar com número de telefone e digite: ${c}\n`); }
      if (u.qr && !qr && !codigo && !app) { aberto = false; await status(`desconectado: o número precisa ser conectado de novo (no app: Integração › Atendente IA › Conectar pelo QR code; ou no servidor: ${CMD}).`); log(`Sem sessão: conecte pelo app ou rode ${CMD} no servidor.`); }
      // Ao conectar (ou reconectar sozinho), o app volta a mostrar "conectado" e uma nova queda é avisada na hora.
      if (u.connection === "open") { if (CLI) { srvNumero = so(String((sock && sock.user && sock.user.id) || "").split(/[:@]/)[0]); srvNumeroEnviado = new Set(); setTimeout(() => informarNumero().catch(() => {}), 15000); try { writeFileSync(join(DIR, "meu-numero.json"), JSON.stringify({ numero: so(String((sock && sock.user && sock.user.id) || "").split(/[:@]/)[0]) })); } catch { /* opcional */ } } aberto = true; avisarConectado = true; avisouOff = 0; saiu = false; log(`WhatsApp conectado (${PAPEL}).`);
        if (app && qrApp && qrApp.cid === app) { qrApp = null; const n = so(String((sock.user && sock.user.id) || "").split(":")[0].split("@")[0]);
          await api("POST", { company_id: app, acao: "cl_qr_evento", tipo: "conectado", numero: n }).catch(() => {}); log(`Conectado pelo app (final ${n.slice(-4)}).`); }
        ok(true); }
      if (u.connection === "close") {
        aberto = false;
        const code = u.lastDisconnect?.error?.output?.statusCode;
        if (app && (!qrApp || qrApp.cid !== app)) { ok(aberto); return; } // cancelado ou vencido
        if (code === DisconnectReason.loggedOut) { saiu = true; log("O número foi desconectado no celular."); await status(`desconectado: o número foi removido em Aparelhos conectados (ou bloqueado). Os envios pararam. Conecte de novo pelo app (Integração › Atendente IA › Conectar pelo QR code) ou no servidor: ${CMD}.`); rmSync(AUTH, { recursive: true, force: true }); ok(false); return; }
        if (code === DisconnectReason.restartRequired || qr || codigo || app) { conectar({ qr, codigo, app }).then(ok); return; }
        log(`Conexão caiu (${code || "?"}); tentando de novo em 30 s.`); await espera(30000); conectar().then(ok);
      }
    });
  });
}

// ---------- estado no app (Integração › Lembretes no WhatsApp) ----------
let empresasConhecidas = [], avisouOff = 0;
// Créditos da AppBarber: em vez de um envio por consulta (que se perdia quando falhava), junta por empresa e
// função e manda a cada 30 s; se o envio falhar, guarda e manda de novo depois.
const usoFila = new Map();
let usoEnviando = false;
async function enviarUso() {
  if (usoEnviando || !usoFila.size) return; usoEnviando = true;
  const itens = [...usoFila.values()]; usoFila.clear();
  for (const x of itens) {
    try { await apiDireto("POST", { company_id: x.company_id, acao: "ab_uso", fonte: x.fonte, creditos: x.n, ...(x.zero ? { sem_saldo: true } : {}) }); }
    catch { const k = x.company_id + "|" + x.fonte, y = usoFila.get(k); usoFila.set(k, y ? { ...y, n: y.n + x.n, zero: y.zero || x.zero } : x); }
  }
  usoEnviando = false;
}
setInterval(() => { enviarUso().catch(() => {}); }, 30000);
async function api(method, body, q = "") {
  if (body && body.acao === "ab_uso" && body.company_id && !q) {
    const fonte = String(body.fonte || "sem_fonte"), k = body.company_id + "|" + fonte, y = usoFila.get(k) || { company_id: body.company_id, fonte, n: 0, zero: false };
    y.n += Math.max(0, Number(body.creditos) || 0); y.zero = y.zero || body.sem_saldo === true; usoFila.set(k, y);
    if (body.sem_saldo === true) enviarUso().catch(() => {}); // "saldo insuficiente": avisa na hora
    return { ok: true };
  }
  return apiDireto(method, body, q);
}
async function apiDireto(method, body, q = "") {
  const r = await fetch(SYNC_URL + q, { method, headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(180000) }); // sem resposta em 3 min: desiste (não trava o ciclo)
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `HTTP ${r.status}`);
  return j;
}
async function status(msg, ids = empresasConhecidas) {
  for (const id of ids) await api("POST", { company_id: id, acao: CLI ? "cl_status" : "wa_status", status: msg }).catch(() => {});
}
let avisarConectado = false;
let abInfoEnviada = 0;

// ---------- regras do checklist: as mesmas do app (js/data.js do site) ----------
let GB = null, gbEm = 0;
async function regras() {
  if (GB && Date.now() - gbEm < 6 * 3600000) return GB;
  const src = await (await fetch(`${SITE}/js/data.js`, { cache: "no-store" })).text();
  const store = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
  const window = { localStorage: store(), sessionStorage: store(), location: { search: "", pathname: "/", hash: "" }, history: { replaceState() {} } };
  vm.runInContext(src, vm.createContext({ window, console, Date, Math, JSON, Intl }));
  GB = window.GB; gbEm = Date.now();
  return GB;
}
const TEXTO = "Oi, {nome}! 👋 Já são {hora} e o seu Checklist Agenda Cheia de hoje está com {pontos} de {maximo} pts.\n\nCada story, convite, avaliação e retorno agendado é o que enche a sua agenda nos próximos dias. É o nosso plano estratégico para você crescer e faturar mais.\n\nAinda dá tempo! Abra o checklist e bora: {link} 💪\n\n{barbearia}";
const fmt = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
async function quemRecebe(e) {
  const G = await regras();
  const cfg = e.popCfg && Array.isArray(e.popCfg.items) ? e.popCfg : G.popCfgOf({ brand: e.brand });
  const max = G.popDayMax(cfg, e.hoje), out = [];
  for (const b of e.barbers) {
    if (so(b.phone).length < 10) continue;
    const rec = e.pop.find((r) => r.barberId === b.id);
    if (rec && rec.folga) continue; // dia de folga marcado no checklist: não recebe lembrete
    const temEv = rec && rec.ev && Object.values(rec.ev).some((l) => Array.isArray(l) && l.length);
    const atendeu = e.entries.some((x) => x.barberId === b.id && (Number(x.cli) > 0 || Number(x.fat) > 0));
    if (!temEv && !atendeu) continue; // sem sinal de que está trabalhando hoje (folga): não manda
    const pts = rec ? G.popDayPts(cfg, rec) + G.popDayPts(cfg, rec, true) : 0;
    if (pts >= Number(e.cfg.minimo || 0)) continue;
    const texto = (e.cfg.texto || TEXTO).replace(/\{nome\}/g, b.name.split(" ")[0]).replace(/\{pontos\}/g, fmt(pts)).replace(/\{maximo\}/g, fmt(max))
      .replace(/\{hora\}/g, e.cfg.hora.replace(":00", "h").replace(":", "h")).replace(/\{link\}/g, `${SITE}/#checklist`).replace(/\{barbearia\}/g, e.nome);
    out.push({ b, pts, texto });
  }
  return out;
}

// ---------- envio ----------
const lerEnviados = () => { try { return JSON.parse(readFileSync(ENVIADOS, "utf8")); } catch { return {}; } };
async function enviar(numero, texto) {
  const n = so(numero), cand = n.length <= 11 ? "55" + n : n;
  // Celular do Brasil: o WhatsApp pode estar registrado sem o 9 da frente (cadastros antigos) ou com ele; tenta os dois.
  const alt = /^55\d{2}9\d{8}$/.test(cand) ? cand.slice(0, 4) + cand.slice(5) : /^55\d{2}[6-9]\d{7}$/.test(cand) ? cand.slice(0, 4) + "9" + cand.slice(4) : "";
  let r = null, falha = "";
  for (const c of [cand, alt].filter(Boolean)) {
    try { const [x] = await sock.onWhatsApp(c); if (x && x.exists) { r = x; break; } }
    catch (err) { falha = String((err && err.message) || err); }
  }
  if (!r && falha) r = { jid: cand + "@s.whatsapp.net", exists: true }; // a consulta falhou (limite do WhatsApp): tenta mandar mesmo assim
  if (!r || !r.exists) throw new Error("número sem WhatsApp" + (alt ? " (com e sem o 9)" : ""));
  await sock.presenceSubscribe(r.jid).catch(() => {});
  await sock.sendPresenceUpdate("composing", r.jid).catch(() => {});
  await espera(2500 + Math.random() * 2500);
  await sock.sendPresenceUpdate("paused", r.jid).catch(() => {});
  const m = await sock.sendMessage(r.jid, { text: texto });
  return { jid: r.jid, id: m && m.key && m.key.id };
}
const agoraSP = () => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()); const [h, m] = p.split(":").map(Number); return h * 60 + m; };
const min = (t) => { const [h, m] = String(t || "13:00").split(":").map(Number); return (h || 0) * 60 + (m || 0); };

// ---------- clientes: lembrete do horário marcado na AppBarber ----------
// GET com os cabeçalhos exatamente como escritos e sempre pelo IPv4 (o IP liberado na AppBarber).
async function getExato(url, headers) {
  const u = new URL(url), mod = await import("node:https");
  return new Promise((ok, fail) => {
    const req = mod.request(u, { method: "GET", headers, family: 4 }, (res) => {
      let b = ""; res.setEncoding("utf8"); res.on("data", (c) => (b += c));
      res.on("end", () => ok({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, text: b }));
    });
    req.on("error", fail); req.setTimeout(60000, () => req.destroy(new Error("a AppBarber não respondeu em 60 segundos.")));
    req.end();
  });
}
// Motivo legível de um erro da AppBarber (sem dados de clientes): mensagem do JSON ou o título da página de bloqueio.
function motivo(t) {
  try { const j = JSON.parse(t); const m = j.message || j.erro || j.error || j.mensagem || (j.errors && JSON.stringify(j.errors)); if (m) return ": " + String(m).slice(0, 160); } catch { /* não é JSON */ }
  const tit = (String(t).match(/<title>([^<]*)<\/title>/i) || [])[1];
  if (tit || /cloudflare|attention required|blocked/i.test(t)) return `: bloqueio no firewall da AppBarber (${(tit || "acesso negado").trim().slice(0, 80)})`;
  return t ? ": " + String(t).replace(/\s+/g, " ").slice(0, 120) : "";
}
// "21/12/2026 14:30" → minutos desde 00:00 do dia, e o dia em ISO
const hm = (s) => { const m = String(s || "").match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/); return m ? { dia: `${m[3]}-${m[2]}-${m[1]}`, min: +m[4] * 60 + +m[5] } : null; };
const hhmm = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}h${String(n % 60).padStart(2, "0")}`.replace(/h00$/, "h");
const semAc = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// Mesmo profissional com o nome escrito diferente na AppBarber e no Gestão (ex.: "Nicolas Anthony" e "Nicolas Antony").
const lev = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, k) => k); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
const parecido = (a, b, n) => !!a && !!b && (a.slice(0, n) === b.slice(0, n) || lev(a, b) <= 2);
const mesmoProf = (a, b) => { const x = semAc(a).split(/\s+/), y = semAc(b).split(/\s+/); return parecido(x[0], y[0], 4) && (x.length < 2 || y.length < 2 || parecido(x[1], y[1], 3)); };
const primeiro = (n) => { const w = String(n || "").trim().split(/\s+/)[0] || ""; return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""; };
const TEXTO_CLI = "Olá, {cliente}! 👋 Passando para lembrar do seu horário hoje às {hora} com {profissional} ({servico}) na {barbearia}.\n\nTe esperamos! 💈 Se não puder vir, avise a barbearia para liberarmos o horário.";
// Versões do texto padrão, sorteadas a cada envio (mensagens idênticas em série parecem spam).
const VERSOES_CLI = [TEXTO_CLI,
  "Oi, {cliente}! Tudo certo? 😊 Seu horário na {barbearia} é hoje às {hora}, com {profissional} ({servico}).\n\nEstamos te esperando! Se surgir algum imprevisto, é só avisar por aqui.",
  "{cliente}, bom te ver por aqui! ✂️ Lembrete: hoje às {hora} você tem {servico} com {profissional} na {barbearia}.\n\nAté já! Se precisar remarcar, responda esta mensagem.",
  "Fala, {cliente}! 💈 Só confirmando: seu atendimento com {profissional} é hoje às {hora} ({servico}).\n\nTe aguardamos na {barbearia}. Qualquer coisa, chama a gente aqui."];
// Proteções no WhatsApp principal: ritmo mais lento, limite por hora e por dia, sem links e freio automático.
const LIMITE = { principal: { hora: 20, dia: 150, de: 40000, ate: 90000 }, chip: { hora: 40, dia: 300, de: 20000, ate: 40000 } };
let ritmo = { dia: "", envios: [] }, erroSeguido = 0, pausadoDia = "";
const agendaCache = {};
async function agendaHoje(e, hoje) {
  const c = e.clientes, k = e.company_id, cache = agendaCache[k];
  if (cache && cache.dia === hoje && Date.now() - cache.em < 15 * 60000) return cache.lista; // AppBarber: no máximo 1 consulta a cada 15 min (cada consulta gasta crédito)
  // AppBarber: usa a mesma leitura da agenda de hoje da Sofia, do totem e do aviso de chegada (se tiver até 15 min).
  if (!c.api_base && SOFIA && SOFIA.ferramentasAppBarber) {
    const ab = SOFIA.ferramentasAppBarber({ cfg: c, creditos: (n, z) => api("POST", { company_id: k, acao: "ab_uso", fonte: "lembrete", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) });
    const movidosA = new Set((e.abMovidos || []).map(String));
    const lista = (await ab.agenda(hoje, hoje, "1", 15 * 60000)).filter((a) => (!a.scheduling_status || /agendad|confirmad/i.test(a.scheduling_status)) && !movidosA.has(String(a.invoice_code)));
    agendaCache[k] = { dia: hoje, em: Date.now(), lista }; return lista;
  }
  const q = new URLSearchParams({ establishment_code: String(c.codigo_estabelecimento), start_date: hoje, end_date: hoje, status_type: "1" });
  if (c.codigo_filial) q.set("branch_code", String(c.codigo_filial));
  // Mesmo cabeçalho da sincronização (que a AppBarber já aceita neste IP).
  const r = await getExato((c.api_base || "https://api.appbarber.com") + "/v1/appointments/history?" + q, { "X-API-Key": c.appbarber_api_key, Accept: "application/json", "User-Agent": "GestaoBarberIA-Sync/2.8" });
  // Créditos: cada consulta bem-sucedida gasta 1; o total vai para o contador do app.
  if (c.api_base) { /* agenda própria: sem créditos */ } else if (r.ok) api("POST", { company_id: k, acao: "ab_uso", fonte: "lembrete", creditos: 1 }).catch(() => {});
  else if (/saldo insuficiente/i.test(r.text)) api("POST", { company_id: k, acao: "ab_uso", creditos: 0, sem_saldo: true }).catch(() => {});
  if (!r.ok) throw new Error(`AppBarber respondeu ${r.status}${motivo(r.text)}`);
  const movidos = new Set((e.abMovidos || []).map(String)); // passaram para a agenda da outra unidade: ela manda o lembrete
  const lista = ((JSON.parse(r.text).data) || []).filter((a) => (!a.scheduling_status || /agendad|confirmad/i.test(a.scheduling_status)) && !movidos.has(String(a.invoice_code)));
  agendaCache[k] = { dia: hoje, em: Date.now(), lista };
  return lista;
}
// Um lembrete por cliente para cada bloco de horários seguidos (ex.: corte 14h + barba 14h30 = uma mensagem às 13h).
function blocos(lista, hoje) {
  const porCli = new Map();
  for (const a of lista) {
    const t = hm(a.scheduling_start), fone = so(a.client_phone);
    if (!t || t.dia !== hoje || fone.length < 10) continue;
    const reg = hm(a.scheduling_registration_date);
    const x = { cod: String(a.appointment_code || a.scheduling_code), min: t.min, prof: primeiro(a.employee_name), serv: String(a.service_description || "").trim(), nome: primeiro(a.client_name), fone, reg: reg && reg.dia === hoje ? reg.min : -1 };
    (porCli.get(fone) || porCli.set(fone, []).get(fone)).push(x);
  }
  const out = [];
  for (const arr of porCli.values()) {
    arr.sort((a, b) => a.min - b.min);
    let cur = null;
    for (const x of arr) {
      if (cur && x.min - cur.fim <= 60) { cur.cods.push(x.cod); cur.fim = x.min; if (x.serv && !cur.servs.includes(x.serv)) cur.servs.push(x.serv); if (x.prof && !cur.profs.includes(x.prof)) cur.profs.push(x.prof); continue; }
      cur = { cods: [x.cod], min: x.min, fim: x.min, reg: x.reg, nome: x.nome, fone: x.fone, servs: x.serv ? [x.serv] : [], profs: x.prof ? [x.prof] : [] };
      out.push(cur);
    }
  }
  return out;
}
const junta = (l) => (l.length <= 1 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1]);
const lerCli = () => { try { return JSON.parse(readFileSync(ENV_CLI, "utf8")); } catch { return {}; } };
// Dia fechado (ex.: domingo) ou fora do horário: não consulta a AppBarber.
const diaSemanaSP = () => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short" }).format(new Date()));
const fechadoHoje = (e) => !!(e.horario && Array.isArray(e.horario.fechados) && e.horario.fechados.includes(diaSemanaSP()));
async function lembretesClientes(e, hoje) {
  const c = e.clientes, leadManha = Math.max(15, Math.min(240, Number(c.antecedencia) || 60)), agora = agoraSP();
  // Horários a partir de "tardeDesde" (ex.: 13h) podem ter outra antecedência (ex.: 2 horas antes).
  const leadTarde = c.antecedenciaTarde ? Math.max(15, Math.min(240, Number(c.antecedenciaTarde))) : leadManha, corte = min(c.tardeDesde || "13:00");
  const leadDe = (b) => (b.min >= corte ? leadTarde : leadManha), lead = Math.max(leadManha, leadTarde);
  if (fechadoHoje(e)) return;
  // Janela: da abertura menos a antecedência (lembrete do primeiro horário) até o fechamento.
  if (e.horario && (agora < min(e.horario.abertura) - leadManha - 15 || agora > min(e.horario.fechamento))) return;
  const env = lerCli(); for (const d of Object.keys(env)) if (d < hoje) delete env[d];
  const feitos = new Set((env[hoje] = env[hoje] || {})[e.company_id] || []);
  for (const k of (Array.isArray(c.feitos) ? c.feitos : [])) feitos.add(String(k)); // mandados pelo outro número da unidade
  const novosFeitos = [];
  const lista = blocos(await agendaHoje(e, hoje), hoje);
  // Hora de mandar: faltam no máximo `lead` minutos (e ainda falta pelo menos 10).
  // Quem agendou em cima da hora (depois desse momento) recebe 20 minutos antes, se agendou com pelo menos 20 minutos.
  const hora = (b) => { const l = leadDe(b), falta = b.min - agora, cedo = b.reg < 0 || b.min - b.reg >= l;
    return cedo ? falta <= l && falta >= 10 : b.min - b.reg >= 20 && falta <= 20 && falta >= 5; };
  const fila = lista.filter((b) => !b.cods.some((k) => feitos.has(k)) && hora(b));
  const principal = NUMERO === "principal", L = LIMITE[principal ? "principal" : "chip"];
  if (ritmo.dia !== hoje) { ritmo = { dia: hoje, envios: [] }; erroSeguido = 0; }
  const versoes = (c.texto ? c.texto.split(/\n\s*-{3,}\s*\n/) : VERSOES_CLI).map((t) => t.trim()).filter(Boolean);
  let n = 0;
  for (const [i, b] of fila.entries()) {
    if (pausadoDia === hoje) break;
    const ultHora = ritmo.envios.filter((t) => Date.now() - t < 3600000).length;
    if (ultHora >= L.hora || ritmo.envios.length >= L.dia) { log(`${e.nome}: limite de envios atingido (${ultHora}/h, ${ritmo.envios.length}/dia); o resto fica para o próximo ciclo.`); break; }
    let texto = versoes[Math.floor(Math.random() * versoes.length)].replace(/\{cliente\}/g, b.nome || "tudo bem").replace(/\{hora\}/g, hhmm(b.min)).replace(/\{profissional\}/g, junta(b.profs) || "a nossa equipe")
      .replace(/\{servico\}/g, junta(b.servs) || "seu atendimento").replace(/\{barbearia\}/g, e.nome + (e.soFeedback && e.unidade && !String(e.nome).includes(e.unidade) ? ` (${e.unidade})` : "")).replace(/ \(\)/g, "")
      .replace(/\{endereco\}/g, e.endereco || "").replace(/^[ \t]*📍?[ \t]*$\n?/gm, "").replace(/\n{3,}/g, "\n\n");
    // Profissional que mudou de unidade há pouco: o lembrete avisa onde ele atende agora.
    const mud = (e.mudancas || []).find((x) => x.mudou && b.profs.some((p) => mesmoProf(p, x.nome)));
    // Vem PRIMEIRO, em destaque: no fim da mensagem o cliente não lia e ia na unidade antiga.
    if (mud) texto = `⚠️ *ATENÇÃO: MUDANÇA DE ENDEREÇO* ⚠️\n${primeiro(mud.nome)} agora atende na nossa unidade *${mud.unidade}*${mud.endereco ? `:\n📍 *${mud.endereco}*` : "."}${mud.mapa ? `\n🗺️ ${mud.mapa}` : ""}\nSeu horário de hoje é *nesse endereço*, não na unidade ${mud.de && mud.de !== mud.unidade ? `*${mud.de}*` : "antiga"}.\n\n` + texto;
    // Primeira mensagem para o cliente neste número (sem conversa recente e sem pedido nos últimos 90 dias): pede para
    // salvar o contato. Contato salvo quase nunca vira denúncia, o que protege o número.
    const fk = so(b.fone).length <= 11 ? "55" + so(b.fone) : so(b.fone);
    if (CLI && !conversaAtiva(fk + "@s.whatsapp.net") && !((pedSalvar[fk] || 0) > Date.now() - 90 * 86400000)) { texto += "\n\n📲 Salve este número nos seus contatos: assim você recebe nossos avisos certinho."; pedSalvar[fk] = Date.now(); pedSalvarGravar(); }
    if (principal) texto = texto.replace(/https?:\/\/\S+/gi, "").replace(/[ \t]+\n/g, "\n").replace(/:\s*$/gm, ".").trim(); // sem links no número principal
    try {
      const env1 = await enviar(b.fone, texto); n++; erroSeguido = 0; ritmo.envios.push(Date.now());
      // A Sofia fica sabendo do lembrete: se o cliente responder ("bom dia", 👍, "vou atrasar"), ela sabe do horário de hoje.
      if (sofia && sofia.conviteEnviado && env1) {
        const q = `hoje às ${hhmm(b.min)}${b.profs.length ? ` com ${junta(b.profs)}` : ""}${b.servs.length ? ` (${junta(b.servs)})` : ""}`;
        sofia.conviteEnviado(env1.jid, env1.id, { fone: so(b.fone).length <= 11 ? "55" + so(b.fone) : so(b.fone), nome: b.nome || "", texto, horas: Math.max(1, (b.min - agora) / 60 + 1), origem: "lembrete",
          tipo: `lembrete do horário marcado ${q}`,
          detalhe: `[${e.unidade ? `Este horário é na unidade ${e.unidade}${e.numeroDe ? ` (agenda própria dessa unidade: para consultar, remarcar ou cancelar, chame antes escolher_unidade com "${e.unidade}")` : ""}. ` : ""}${mud ? `${mud.nome} agora atende na unidade ${mud.unidade}${mud.endereco ? ` (${mud.endereco})` : ""}. ` : ""}O cliente já tem horário marcado ${q}. Se ele só cumprimentar, agradecer ou confirmar (ex.: "bom dia", "ok", 👍), responda curto e simpático lembrando que o esperamos hoje às ${hhmm(b.min)}; NÃO ofereça outro agendamento. Se avisar que vai atrasar, lembre a tolerância com gentileza. Se não puder vir, ofereça 2 ou 3 horários próximos com o mesmo profissional.]` });
      }
    }
    catch (err) {
      if (err.limite) { log(`${e.nome}: lembretes esperando — ${err.message}.`);
        // Lembretes de outra unidade por este número: com ele no limite, o número da própria unidade assume (reserva).
        if (e.soFeedback) await api("POST", { company_id: e.company_id, acao: "lemb_lotado" }).catch(() => {});
        break; }
      log(`${e.nome}: lembrete de cliente não enviado (${err.message}).`);
      // "número sem WhatsApp" é do cliente; outros erros seguidos podem ser o WhatsApp barrando: freio automático.
      if (!/sem WhatsApp/.test(err.message) && ++erroSeguido >= 3) { pausadoDia = hoje; await status(`erro: pausado até amanhã por segurança — 3 envios seguidos falharam (${err.message}). Confira o WhatsApp no celular.`, [e.company_id]); break; }
    }
    b.cods.forEach((k) => { feitos.add(k); novosFeitos.push(String(k)); }); env[hoje][e.company_id] = [...feitos]; writeFileSync(ENV_CLI, JSON.stringify(env));
    if (i < fila.length - 1) await espera(L.de + Math.random() * (L.ate - L.de));
  }
  if (novosFeitos.length) await api("POST", { company_id: e.company_id, acao: "lemb_feitos", dia: hoje, cods: novosFeitos }).catch(() => {});
  if (pausadoDia === hoje) return;
  if (n || !cliStatusEm[e.company_id] || Date.now() - cliStatusEm[e.company_id] > 3600000) {
    cliStatusEm[e.company_id] = Date.now();
    const total = (env[hoje][e.company_id] || []).length, prox = lista.filter((b) => !b.cods.some((k) => feitos.has(k)) && b.min > agora).sort((a, b) => a.min - b.min)[0];
    const quando = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    await api("POST", { company_id: e.company_id, acao: "cl_status", status: `ok: ${quando} · ${principal ? "WhatsApp principal" : "2º chip"} · ${total ? `${total} agendamento(s) lembrado(s) hoje` : "nenhum lembrete enviado hoje ainda"}${prox ? ` · próximo horário às ${hhmm(prox.min)}` : ""}.` }).catch(() => {});
  }
}
const cliStatusEm = {};
// ---------- pedido de feedback: cliente novo com comanda paga (fila gravada pela sincronização) ----------
const TEXTO_FB = "Olá {cliente}, {saudacao}!\nVenho através dessa mensagem lhe pedir a gentileza de nos enviar um feedback🙏🏾\n\nO que achou do atendimento do barbeiro {profissional}?";
const ENV_FB = join(DIR, "enviados-feedback.json");
const saudacao = () => { const h = Math.floor(agoraSP() / 60); return h < 12 ? "bom dia" : h < 18 ? "boa tarde" : "boa noite"; };
const fbStatusEm = {};
async function feedbacks(e, hoje) {
  const agora = agoraSP();
  if (agora < 8 * 60 || agora > 21 * 60) return; // só entre 8h e 21h (o que ficar para depois sai na manhã seguinte)
  let fila = { itens: [] };
  const ap = e.appbarber && e.appbarber.propria ? e.appbarber : null;
  if (ap) { // agenda própria: a fila vem das comandas fechadas no dia (agenda-api)
    const r = await getExato(`${ap.api_base}/v1/feedback?date=${hoje}`, { "X-API-Key": ap.appbarber_api_key, Accept: "application/json" });
    if (!r.ok) throw new Error(`agenda respondeu ${r.status}`);
    fila = { itens: (JSON.parse(r.text).data) || [] };
  } else { try { fila = JSON.parse(readFileSync(join(DIR, "..", "dados", e.company_id.replace(/[^a-zA-Z0-9-]/g, ""), "feedback-fila.json"), "utf8")); } catch { return; } }
  let env = {}; try { env = JSON.parse(readFileSync(ENV_FB, "utf8")); } catch { /* primeira vez */ }
  const feitos = new Set(env[e.company_id] || []);
  const principal = NUMERO === "principal", L = LIMITE[principal ? "principal" : "chip"];
  if (ritmo.dia !== hoje) { ritmo = { dia: hoje, envios: [] }; erroSeguido = 0; }
  const fila2 = (fila.itens || []).filter((x) => !feitos.has(x.cod) && Date.now() - x.em < 20 * 3600000);
  const versoes = (e.feedback.texto ? e.feedback.texto.split(/\n\s*-{3,}\s*\n/) : [TEXTO_FB]).map((t) => t.trim()).filter(Boolean);
  let n = 0;
  for (const [i, x] of fila2.entries()) {
    if (pausadoDia === hoje) break;
    const ultHora = ritmo.envios.filter((t) => Date.now() - t < 3600000).length;
    if (ultHora >= L.hora || ritmo.envios.length >= L.dia) break;
    let texto = versoes[Math.floor(Math.random() * versoes.length)].replace(/\{cliente\}/g, x.nome || "tudo bem").replace(/\{saudacao\}/g, saudacao())
      .replace(/\{profissional\}/g, x.prof || "da nossa equipe").replace(/\{barbearia\}/g, e.nome);
    if (principal) texto = texto.replace(/https?:\/\/\S+/gi, "").trim();
    feitos.add(x.cod); env[e.company_id] = [...feitos].slice(-3000); writeFileSync(ENV_FB, JSON.stringify(env));
    try {
      const env1 = await enviar(x.fone, texto); n++; erroSeguido = 0; ritmo.envios.push(Date.now());
      // Com a resposta de elogio configurada, a atendente IA responde o feedback (até 24 h) e parabeniza o profissional.
      const fb = e.feedback;
      // Pedido de feedback de outra unidade (sai pelo número da Sofia): sem resposta pronta, a atendente ainda precisa
      // saber de quem é o feedback, para não confundir com o barbeiro de costume do cliente.
      const ondeFb = e.soFeedback && e.unidade ? ` na unidade ${e.unidade}` : "";
      if (!fb.resposta && sofia && sofia.conviteEnviado && env1) sofia.conviteEnviado(env1.jid, env1.id, { fone: so(x.fone).length <= 11 ? "55" + so(x.fone) : so(x.fone), nome: x.nome || "", texto, horas: 24, origem: "feedback",
        tipo: `pedido de feedback do atendimento de ${x.prof || "um profissional"}${ondeFb}`,
        detalhe: `[Este é um pedido de feedback do atendimento de hoje com ${x.prof || "o profissional"}${ondeFb}. A resposta do cliente é sobre ESSE atendimento e ESSE profissional, não sobre o barbeiro de costume dele. Se for elogio, agradeça curto e use parabenizar_profissional com o profissional "${x.prof || ""}" e as palavras do cliente; não ofereça horário, não fale de mudança de unidade nem de outro profissional. Se for crítica ou reclamação, agradeça a sinceridade, peça desculpas e use registrar_critica.]` });
      if (fb.resposta && sofia && sofia.conviteEnviado && env1) {
        const resp = fb.resposta.replace(/\{cliente\}/g, x.nome || "").replace(/\{profissional\}/g, x.prof || "").replace(/\s+!/g, "!").replace(/\(\s*\)/g, "").trim();
        sofia.conviteEnviado(env1.jid, env1.id, { fone: so(x.fone).length <= 11 ? "55" + so(x.fone) : so(x.fone), nome: x.nome || "", texto, horas: 24, origem: "feedback", tipo: `pedido de feedback do atendimento de ${x.prof || "um profissional"}${ondeFb}${x.tipo === "novo_profissional" ? " (o cliente já é da casa, mas foi a 1ª vez com esse profissional)" : " (cliente novo na barbearia)"}`,
          detalhe: `[Se o cliente responder com um elogio ou avaliação boa do atendimento (ex.: "muito boa", "excelente", "top", "gostei", 👍), responda exatamente com esta mensagem, sem mudar o conteúdo e sem acrescentar perguntas (nada de data de nascimento, horário ou oferta nessa resposta):\n${resp}\nE use parabenizar_profissional com o profissional "${x.prof || ""}" e as palavras do cliente. Se for crítica ou reclamação, agradeça a sinceridade, peça desculpas e use registrar_critica com o profissional "${x.prof || ""}" e as palavras do cliente (não parabenize o profissional). Se for só uma resposta neutra, agradeça em uma frase.]` });
      }
    }
    catch (err) { log(`${e.nome}: feedback não enviado (${err.message}).`); if (!/sem WhatsApp/.test(err.message) && ++erroSeguido >= 3) { pausadoDia = hoje; break; } }
    if (i < fila2.length - 1) await espera(L.de + Math.random() * (L.ate - L.de));
  }
  if (n || !fbStatusEm[e.company_id] || Date.now() - fbStatusEm[e.company_id] > 3600000) {
    fbStatusEm[e.company_id] = Date.now();
    const hojeN = (fila.itens || []).filter((x) => x.dia === hoje && feitos.has(x.cod)).length;
    const quando = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    await api("POST", { company_id: e.company_id, acao: "fb_status", status: `ok: ${quando} · ${hojeN ? `${hojeN} pedido(s) de feedback enviado(s) hoje` : "nenhum cliente novo com comanda paga hoje ainda"}.` }).catch(() => {});
  }
}

// ---------- reconquista de clientes sumidos (3 a 12 meses sem vir) ----------
// Lista de clientes da AppBarber (com a data do último agendamento) baixada 1 vez por mês (1 crédito por página).
// Cada dia, até N mensagens entre 10h e 18h, começando por quem sumiu há menos tempo. Antes de cada envio,
// confere o cliente na AppBarber (1 crédito) para não mandar a quem já marcou. Cada cliente: no máximo 1 vez a cada 6 meses.
const TEXTOS_WB = [
  "{Saudacao}, {cliente}! Tudo bem? 😊\nAqui é da {barbearia}. Sentimos sua falta por aqui! Faz um tempinho que você não aparece…\nPosso te enviar um presente de retorno? 🎁",
  "{Saudacao}, {cliente}! Como você está? 😊\nAqui é da {barbearia}. Faz um tempo que a gente não te vê por aqui e sentimos sua falta!\nTenho um presente de retorno separado pra você. Posso te enviar? 🎁",
  "{Saudacao}, {cliente}! Tudo certo por aí? 😊\nPassando pra dizer que a {barbearia} sentiu sua falta!\nPreparamos um presente especial para o seu retorno. Quer que eu te mande? 🎁"];
const WB_CLI = join(DIR, "reconquista-clientes.json"), WB_ENV = join(DIR, "reconquista-enviados.json"), WB_SAIR = join(DIR, "reconquista-sair.json"), WB_REC = join(DIR, "reconquista-recentes.json");
const chaveFone = (f) => { let d = so(f); if (d.length > 11 && d.startsWith("55")) d = d.slice(2); if (d.length === 11) d = d.slice(0, 2) + d.slice(3); return d.slice(-10); }; // DDD + 8 dígitos
const lerJ = (f, pad) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return pad; } };
// A AppBarber manda a data como "10/03/2026" (dia/mês/ano) — a documentação dizia "2026-03-10". Aceita os dois.
const isoData = (t) => { const v = String(t || "").trim(), m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : v.slice(0, 10); };
const diasDesde = (isoD, hoje) => Math.round((new Date(hoje + "T12:00:00") - new Date(String(isoD).slice(0, 10) + "T12:00:00")) / 86400000);
async function abGet(e, caminho) {
  const c = e.appbarber || e.reconquista;
  const r = await getExato(`${c.api_base || "https://api.appbarber.com"}${caminho}${caminho.includes("?") ? "&" : "?"}establishment_code=${encodeURIComponent(c.codigo_estabelecimento)}`, { "X-API-Key": c.appbarber_api_key, Accept: "application/json", "User-Agent": "GestaoBarberIA-Sync/2.8" });
  if (c.api_base) { /* agenda própria: sem créditos */ } else if (r.ok) api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "aniversario_reconquista", creditos: 1 }).catch(() => {});
  else if (/saldo insuficiente/i.test(r.text)) api("POST", { company_id: e.company_id, acao: "ab_uso", creditos: 0, sem_saldo: true }).catch(() => {});
  if (!r.ok) throw new Error(`AppBarber respondeu ${r.status}${motivo(r.text)}`);
  return (JSON.parse(r.text).data) || [];
}
let copiando = false; const copiasTentadas = new Set(); // uma tentativa por pedido (erro: o dono pede de novo)
// Lê da AppBarber o preço de cada serviço por profissional numa segunda e numa quinta (promoção x preço cheio).
async function copiarPrecos(e) {
  const ab = SOFIA && SOFIA.ferramentasAppBarber ? SOFIA.ferramentasAppBarber({ cfg: e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "copia_unidade", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) }) : null;
  if (!ab) throw new Error("Sofia não carregada");
  const hoje = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()) + "T12:00:00Z");
  const prox = (dow) => { const d = new Date(hoje); d.setUTCDate(d.getUTCDate() + 1 + ((dow - d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const dias = e.copia.dias && e.copia.dias.length ? e.copia.dias : [prox(1), prox(4)], lista = [];
  const servs = (await ab.servicos()).filter((x) => x.tipo === 1 || !x.tipo);
  for (const s of servs) for (const dia of dias) {
    try { for (const p of await ab.horarios(dia, s.codigo)) { const v = Object.values(p.precos || {})[0]; if (v) lista.push({ servico: s.nome, dia, prof: p.completo || p.nome, valor: Number(String(v[0]).replace(",", ".")) || 0, desconto: Number(String(v[1] ?? 0).replace(",", ".")) || 0 }); } } catch (err) { if (/saldo/i.test(err.message)) throw err; }
    await espera(1200);
  }
  // Também o valor cobrado de verdade na agenda (últimos 90 dias e próximos 30), para quem não abre horário online.
  const vistos = new Set(), soma = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }, h0 = hoje.toISOString().slice(0, 10);
  for (const [ini, fim, st] of [[soma(h0, -90), soma(h0, -61), "2"], [soma(h0, -60), soma(h0, -31), "2"], [soma(h0, -30), h0, "2"], [h0, soma(h0, 30), "1"]]) {
    try { for (const a of await ab.agenda(ini, fim, st)) { const m = String(a.scheduling_start || "").match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (!m) continue;
      const v = Number(String(a.service_value ?? "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")) || 0;
      const x = { servico: String(a.service_description || "").trim(), dia: `${m[3]}-${m[2]}-${m[1]}`, prof: String(a.employee_name || "").trim(), valor: v, desconto: 0 }, k = JSON.stringify(x);
      if (x.servico && x.prof && v > 0 && !vistos.has(k)) { vistos.add(k); lista.push(x); } } } catch (err) { if (/saldo/i.test(err.message)) throw err; }
    await espera(1200);
  }
  await api("POST", { company_id: e.company_id, acao: "copia_precos", para: e.copia.para, lista });
  log(`${e.nome}: ${lista.length} preço(s) lidos da AppBarber para a outra unidade.`);
}
// Agendamentos futuros da AppBarber (hoje a 60 dias), brutos, para passar os de quem mudou de unidade para a agenda de lá.
async function copiarAgenda(e) {
  const ab = SOFIA && SOFIA.ferramentasAppBarber ? SOFIA.ferramentasAppBarber({ cfg: e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "copia_unidade", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) }) : null;
  if (!ab) throw new Error("Sofia não carregada");
  const h0 = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()), soma = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const lista = [];
  for (const [ini, fim] of [[h0, soma(h0, 30)], [soma(h0, 31), soma(h0, 60)]]) { for (const a of await ab.agenda(ini, fim, "1")) lista.push(a); await espera(1500); }
  await api("POST", { company_id: e.company_id, acao: "copia_agenda", para: e.copia.para, lista: lista.slice(0, 3000) });
  log(`${e.nome}: ${lista.length} agendamento(s) futuros lidos da AppBarber para a outra unidade.`);
}
// Bloqueios (status "Bloqueado") dos próximos 60 dias e os horários livres de uma semana inteira (3 a 4 semanas à
// frente, quando a agenda ainda está vazia): o almoço da jornada aparece como um buraco nos livres. ~14 créditos.
async function copiarBloqueios(e) {
  const ab = SOFIA && SOFIA.ferramentasAppBarber ? SOFIA.ferramentasAppBarber({ cfg: e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "copia_unidade", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) }) : null;
  if (!ab) throw new Error("Sofia não carregada");
  const h0 = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()), soma = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const bloqueios = [], ocupados = [], dispo = [];
  for (const [ini, fim] of [[h0, soma(h0, 30)], [soma(h0, 31), soma(h0, 60)]]) { for (const a of await ab.agenda(ini, fim, "4")) bloqueios.push(a); await espera(1500); }
  const servs = (await ab.servicos()).filter((x) => x.tipo === 1 && Number(x.minutos) > 0), corte = servs.find((x) => /corte/i.test(x.nome)) || servs[0];
  const curto = servs.slice().sort((x, y) => x.minutos - y.minutos)[0];
  const ini = soma(h0, 21), dias = []; for (let i = 0; dias.length < 6 && i < 8; i++) { const d = soma(ini, i); if (new Date(d + "T12:00:00Z").getUTCDay() !== 0) dias.push(d); }
  for (const a of await ab.agenda(dias[0], dias[dias.length - 1], "1")) ocupados.push(a);
  for (const d of dias) for (const sv of [...new Set([corte, curto].filter(Boolean))]) { dispo.push({ dia: d, servico: sv.nome, minutos: sv.minutos, profs: await ab.horarios(d, sv.codigo) }); await espera(800); }
  await api("POST", { company_id: e.company_id, acao: "copia_bloqueios", para: e.copia.para, lista: { bloqueios: bloqueios.slice(0, 3000), ocupados: ocupados.slice(0, 3000), dispo } });
  log(`${e.nome}: ${bloqueios.length} bloqueio(s) e a jornada de ${dias.length} dias lidos da AppBarber para a outra unidade.`);
}
// Lê da AppBarber as comissões (uma vez, a pedido do dono): o % vigente de cada profissional em cada serviço e produto,
// tirado das comandas realizadas dos últimos 90 dias (uma comanda por profissional e serviço), e a comissão de cada
// produto no catálogo. Nada de cliente vai junto. Aplicado depois na outra unidade, com conferência.
async function copiarComissoes(e) {
  const ab = SOFIA && SOFIA.ferramentasAppBarber ? SOFIA.ferramentasAppBarber({ cfg: e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "copia_unidade", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) }) : null;
  if (!ab || !ab.ler) throw new Error("Sofia não carregada");
  const nm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().split(/\s+/)[0] || "";
  const alvo = new Set((e.copia.nomes || []).map(nm).filter(Boolean));
  const h0 = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()), soma = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const porPar = new Map(), soProd = !!e.copia.soProdutos;
  for (let i = 0; i < (soProd ? 0 : 3); i++) {
    const fim = soma(h0, -1 - 30 * i), ini = soma(fim, -29);
    for (const a of await ab.agenda(ini, fim, "2")) {
      if (!a.invoice_code || (alvo.size && !alvo.has(nm(a.employee_name)))) continue;
      const k = `${nm(a.employee_name)}|${a.service_code || a.service_description}`;
      if (!porPar.has(k)) porPar.set(k, String(a.invoice_code));
    }
    await espera(1500);
  }
  const comandas = [...new Set(porPar.values())].slice(0, 120), itens = [], R = (v) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(",", ".")));
  for (const c of comandas) {
    try {
      const inv = ((await ab.ler(`/v1/invoice/${encodeURIComponent(c)}`)).data) || {};
      for (const it of inv.items || []) {
        if (Number(it.product_is_tip) === 1 || Number(it.product_is_cashback) === 1) continue;
        itens.push({ prof: String(it.employee_name || "").trim(), produto: !!it.product_code && !it.service_code, codigo: String(it.service_code || it.product_code || ""), nome: String(it.product_description || it.service_description || "").trim().slice(0, 80),
          valor: R(it.item_value), com: R(it.item_commission), pct: R(it.item_current_commission), pctu: R(it.item_commission_percentage), plano: Number(it.has_subscription) === 1 || undefined, dia: String(inv.invoice_date || "").slice(0, 10) });
      }
    } catch (err) { if (/saldo/i.test(err.message)) throw err; }
    await espera(1200);
  }
  let produtos = [], erroProd = "";
  if (!soProd) await espera(20000); // a AppBarber limita chamadas seguidas
  try { const rp = await ab.ler("/v1/products"); const lp = Array.isArray(rp.data) ? rp.data : Array.isArray(rp.data && rp.data.products) ? rp.data.products : Array.isArray(rp) ? rp : [];
    if (!lp.length) erroProd = "catálogo vazio (" + Object.keys(rp || {}).join(",").slice(0, 60) + ")";
    produtos = lp.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => /code|descr|name|commis|value|categ/i.test(k) && !/bar_code/i.test(k)))); } catch (err) { erroProd = err.message; log("Comissões: catálogo de produtos: " + err.message); }
  await api("POST", { company_id: e.company_id, acao: "copia_comissoes", para: e.copia.para, lista: { ...(soProd ? { soProdutos: true } : { itens: itens.slice(0, 3000), comandas: comandas.length }), produtos: produtos.slice(0, 1000), ...(erroProd ? { erroProd: String(erroProd).slice(0, 200) } : {}) } });
  log(`${e.nome}: comissões lidas da AppBarber (${comandas.length} comanda(s), ${itens.length} item(ns), ${produtos.length} produto(s)).`);
}
// Assinantes dos planos da AppBarber (planos da unidade e da organização): para lançar os planos na agenda própria. 2 créditos.
async function copiarAssinantes(e) {
  const ab = SOFIA && SOFIA.ferramentasAppBarber ? SOFIA.ferramentasAppBarber({ cfg: e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "copia_unidade", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) }) : null;
  if (!ab || !ab.ler) throw new Error("Sofia não carregada");
  const lista = [];
  for (const escopo of ["single", "multi_unit"]) {
    try { const r = await ab.ler(`/v1/establishment/subscribers?scope=${escopo}`); for (const x of (Array.isArray(r.data) ? r.data : [])) lista.push({ escopo, nome: String(x.person_name || "").trim(), plano: String(x.subscription_name || "").trim(), codigo: x.subscription_person_code ?? null, pessoa: x.person_code ?? null, contratacao: x.contracting_date || null, vencimento: x.due_date || null, situacao: x.subscription_status || null, fone: String(x.person_cellphone || ""), tipo: x.subscription_type || null }); }
    catch (err) { lista.push({ escopo, erro: String(err.message || err).slice(0, 200) }); }
    await espera(1500);
  }
  await api("POST", { company_id: e.company_id, acao: "copia_assinantes", para: e.copia.para, lista });
  log(`${e.nome}: ${lista.filter((x) => !x.erro).length} assinante(s) lidos da AppBarber.`);
}
// Auditoria de comissões (a pedido do dono, só leitura): caixas do período -> movimentações -> comandas de valor alto
// (planos e produtos caros), com os itens, o profissional, o valor e a comissão de cada um. ~1 crédito por caixa e por comanda.
async function auditarComissoes(e) {
  const ab = SOFIA && SOFIA.ferramentasAppBarber ? SOFIA.ferramentasAppBarber({ cfg: e.copia.cfg || e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "auditoria", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) }) : null;
  if (!ab || !ab.ler) throw new Error("Sofia não carregada");
  const anda = (m) => api("POST", { company_id: e.company_id, acao: "copia_erro", para: e.copia.para, erro: `andamento da auditoria (${new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })}): ${m}` }).catch(() => {});
  anda("começou; lendo os caixas do período…"); log(`${e.nome}: auditoria de comissões começou.`);
  // A AppBarber aceita 40 consultas por minuto por IP: espera e tenta de novo quando passa do limite.
  const ler = async (c) => { for (let k = 0; ; k++) { try { return await ab.ler(c); } catch (err) { if (k < 3 && /429|limite/i.test(err.message)) { await espera(65000); continue; } throw err; } } };
  const R = (v) => (v === null || v === undefined || v === "" ? null : Number(String(v).replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")));
  const ini = e.copia.ini, fim = e.copia.fim, minimo = Number(e.copia.minimo) || 100, teto = Math.min(Number(e.copia.teto) || 300, 400);
  const soLista = Array.isArray(e.copia.ler) && e.copia.ler.length > 0; // lista pedida: não relê os caixas
  const caixas = soLista ? [] : (await ler(`/v1/establishment/cash/history?start_date=${ini}&end_date=${fim}`)).data || [];
  await espera(1500);
  const porCmd = new Map(), erros = [], movs = [];
  for (const cx of caixas) {
    try { for (const m of ((await ler(`/v1/establishment/cash/transactions?cash_code=${encodeURIComponent(cx.cash_code)}`)).data || [])) {
      if (movs.length < 6000) movs.push({ cx: cx.cash_code, dia: String(m.cash_transaction_register_date || ""), desc: String(m.cash_transaction_description || "").slice(0, 120), rec: String(m.revenue_description || "").slice(0, 80), desp: String(m.expense_description || "").slice(0, 80),
        v: R(m.cash_transaction_value), tipo: m.cash_transaction_type, pg: String(m.payment_type_description || "").slice(0, 30), cmd: m.invoice_code || null, prof: Number(m.expense_to_professional) || 0 });
      if (!m.invoice_code) continue; const k = String(m.invoice_code), v = R(m.cash_transaction_value) || 0;
      porCmd.set(k, (porCmd.get(k) || 0) + v); } } catch (err) { if (/saldo/i.test(err.message)) throw err; erros.push(String(err.message).slice(0, 120)); }
    await espera(1200);
  }
  // Comandas ainda abertas no período (1 consulta): número, data, cliente, profissional e valor.
  let abertas = [];
  if (!soLista) try { abertas = (((await ler(`/v1/invoice?start_date=${ini}T00:00:00Z&end_date=${fim}T23:59:59Z`)).data) || []).map((x) => ({ cod: String(x.invoice_code || ""), dia: String(x.invoice_date || ""),
    cli: String(x.person_name || "").trim().slice(0, 80), prof: String(x.invoice_professional || "").trim().slice(0, 60), valor: R(x.invoice_value), obs: String(x.invoice_observation || "").slice(0, 120), criada: String(x.invoice_insert_date || "") })); }
  catch (err) { if (/saldo/i.test(err.message)) throw err; erros.push("abertas: " + String(err.message).slice(0, 120)); }
  anda(`${caixas.length} caixa(s) lidos, ${porCmd.size} comanda(s) no período, ${abertas.length} aberta(s); abrindo as de valor alto…`);
  // Lista pedida (copia_ler): só essas comandas; senão, as do caixa com valor >= mínimo.
  const alvos = (Array.isArray(e.copia.ler) && e.copia.ler.length ? e.copia.ler.map(String) : [...porCmd].filter(([, v]) => v >= minimo).map(([k]) => k)).slice(0, teto), cmds = [];
  for (const c of alvos) {
    try {
      const inv = ((await ler(`/v1/invoice/${encodeURIComponent(c)}`)).data) || {};
      cmds.push({ cod: c, dia: String(inv.invoice_date || ""), st: String(inv.invoice_status || ""), cli: String(inv.person_name || inv.client_name || "").trim().slice(0, 80), pessoa: inv.person_code || null, cel: String(inv.person_cellphone || inv.person_phone || "").replace(/\D/g, "").slice(-13), ag: (inv.items || []).map((it) => [it.scheduling_code || null, it.scheduling_start || null, it.scheduling_end || null]).filter((x) => x[0]), fone: String(inv.person_phone || inv.client_phone || "").replace(/\D/g, "").slice(-11), total: R(inv.invoice_value), pago: R(inv.invoice_payed_value),
        itens: (inv.items || []).map((it) => ({ prof: String(it.employee_name || "").trim(), nome: String(it.service_descripton || it.service_description || it.product_description || "").trim().slice(0, 80), assin: it.subscription_code || undefined, prod: !!it.product_code && !it.service_code,
          valor: R(it.item_value), qtd: R(it.item_quantity), com: R(it.item_commission), pct: R(it.item_current_commission), pctu: R(it.item_commission_percentage), plano: Number(it.has_subscription) === 1 || undefined,
          gorjeta: Number(it.product_is_tip) === 1 || undefined, reg: String(it.registration_date || "") })) });
    } catch (err) { if (/saldo/i.test(err.message)) throw err; erros.push(String(err.message).slice(0, 120)); }
    if (cmds.length % 25 === 0 && cmds.length) anda(`${cmds.length} de ${alvos.length} comanda(s) lidas…`);
    await espera(1800);
  }
  // Lista pedida: o histórico de agendamentos traz o nome e o celular do cliente que a comanda não traz (até 6 consultas).
  const clientes = [], agenda = [], viu = new Set();
  if (soLista) {
    const quer = new Set(alvos), ags = new Set(cmds.flatMap((c) => (c.ag || []).map((x) => String(x[0])))), achou = new Set();
    for (const st of ["", "1", "2", "3", "4", "5"]) {
      if (cmds.every((c) => achou.has(String(c.cod)))) break;
      try {
        const l = ((await ler(`/v1/appointments/history?start_date=${ini}&end_date=${fim}${st ? "&status_type=" + st : ""}`)).data) || [];
        for (const a of l) {
          const cod = String(a.invoice_code || ""), ag = String(a.appointment_code || a.scheduling_code || "");
          // Agenda inteira do período (compacta): acha comandas que não passaram pelo caixa (sessão de plano sem valor, comanda pendente).
          if (agenda.length < 4000 && !viu.has(ag + "|" + cod)) { viu.add(ag + "|" + cod); agenda.push({ cod, ag, prof: String(a.employee_name || "").trim().slice(0, 60), cli: String(a.client_name || "").trim().slice(0, 60), st: String(a.scheduling_status || ""), ini: String(a.scheduling_start || ""), svc: String(a.service_description || "").slice(0, 60), v: String(a.service_value || ""), pg: String(a.invoice_payment_type || "").slice(0, 30), assin: a.subscription_association || a.bundle_association || null }); }
          if (!quer.has(cod) && !ags.has(ag)) continue;
          if (quer.has(cod)) achou.add(cod);
          clientes.push({ cod, ag, nome: String(a.client_name || "").trim().slice(0, 80), fone: String(a.client_phone || "").replace(/\D/g, "").slice(-13), st: String(a.scheduling_status || ""), ini: String(a.scheduling_start || ""), obs: String(a.scheduling_observation || "").slice(0, 200), quem: String(a.scheduling_registration_user || "").slice(0, 60), em: String(a.scheduling_registration_date || ""), svc: String(a.service_description || "").slice(0, 80) });
        }
      } catch (err) { if (/saldo/i.test(err.message)) throw err; erros.push("historico " + st + ": " + String(err.message).slice(0, 120)); }
    }
  }
  await api("POST", { company_id: e.company_id, acao: "auditoria_res", para: e.copia.para, lista: { ini, fim, minimo, caixas: caixas.length, comandas_periodo: porCmd.size, lidas: cmds.length, erros: erros.slice(0, 20), cmds, movs, abertas, clientes, agenda } });
  log(`${e.nome}: auditoria de comissões: ${caixas.length} caixa(s), ${cmds.length} comanda(s) lidas.`);
}
async function copiarUnidade(e) {
  if (e.copia.modo === "comissoes") return copiarComissoes(e);
  if (e.copia.modo === "auditoria") return auditarComissoes(e);
  if (e.copia.modo === "precos") return copiarPrecos(e);
  if (e.copia.modo === "bloqueios") return copiarBloqueios(e);
  if (e.copia.modo === "agenda") return copiarAgenda(e);
  if (e.copia.modo === "assinantes") return copiarAssinantes(e);
  const para = e.copia.para; log(`${e.nome}: copiando serviços e clientes da AppBarber para a outra unidade…`);
  let servs = 0, clis = 0;
  if (SOFIA && SOFIA.ferramentasAppBarber) {
    const ab = SOFIA.ferramentasAppBarber({ cfg: e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", fonte: "copia_unidade", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) });
    const lista = (await ab.servicos()).filter((x) => x.tipo === 1 || !x.tipo).map((x) => ({ nome: x.nome, minutos: x.minutos, preco: Number(x.preco) || 0, obs: x.obs || "" }));
    const r = await api("POST", { company_id: e.company_id, acao: "copia_servicos", para, lista }); servs = (r && r.novos) || 0;
  }
  api("POST", { company_id: e.company_id, acao: "copia_erro", para, erro: `andamento: ${servs} serviço(s) copiados; buscando os clientes…` }).catch(() => {});
  let lote = [];
  const manda = async () => { if (!lote.length) return; const r = await api("POST", { company_id: e.company_id, acao: "copia_clientes", para, lista: lote }); clis += (r && r.novos) || 0; lote = []; };
  for (let pg = 0, total = 1; pg < total && pg < 400; pg++) {
    const d = await abGet(e, `/v1/establishment/clients?pages=${pg}`);
    if (!d.length) break;
    total = Number(d[0].total_pages) || total;
    for (const x of d) { const f = so(x.person_cellphone || x.person_phone); if (f.length >= 10) lote.push({ nome: String(x.person_name || "").trim(), fone: f, nascimento: x.person_birth_date || x.birth_date || "" }); }
    if (lote.length >= 1500) await manda();
    await espera(2500);
  }
  await manda();
  await api("POST", { company_id: e.company_id, acao: "copia_feita", para, resumo: `${servs} serviço(s) e ${clis} cliente(s) copiados` });
  log(`${e.nome}: cópia para a outra unidade concluída (${servs} serviço(s), ${clis} cliente(s)).`);
}
async function baixarClientes(e, hoje) {
  const lista = [];
  for (let pg = 0, total = 1; pg < total && pg < 400; pg++) {
    const d = await abGet(e, `/v1/establishment/clients?pages=${pg}`);
    if (!d.length) break;
    total = Number(d[0].total_pages) || total;
    for (const x of d) { const f = so(x.person_cellphone || x.person_phone); if (f.length >= 10 && x.last_scheduling) lista.push([f, primeiro(x.person_name), isoData(x.last_scheduling)]); }
    await espera(2500);
  }
  // O mesmo telefone pode ter mais de um cadastro (ex.: um antigo e um novo): vale a data mais recente.
  const porFone = new Map();
  for (const x of lista) { const k = chaveFone(x[0]), y = porFone.get(k); if (!y || x[2] > y[2]) porFone.set(k, x); }
  lista.length = 0; lista.push(...porFone.values());
  const env = lerJ(WB_ENV, {});
  // Quem recebeu a mensagem e marcou horário depois dela: "voltou".
  for (const [f, , last] of lista) { const k = chaveFone(f); if (env[k] && !env[k].voltou && last >= env[k].em) env[k].voltou = last; }
  writeFileSync(WB_ENV, JSON.stringify(env));
  writeFileSync(WB_CLI, JSON.stringify({ em: hoje, lista }), { mode: 0o600 });
  log(`${e.nome}: reconquista — ${lista.length} clientes baixados da AppBarber.`);
}
let wbUltimo = 0;
const wbStatusEm = {};
// Telefones com atendimento realizado nos últimos N dias ou horário marcado nos próximos 30 (agenda da AppBarber).
// Baixado 1 vez por dia (1 crédito a cada 31 dias de agenda): é a trava que garante que quem veio há pouco não recebe.
async function recentes(e, hoje, dias) {
  const cache = lerJ(WB_REC, null);
  if (cache && cache.dia === hoje && cache.dias === dias) return new Set(cache.fones);
  const fones = new Set(), c = e.appbarber || e.reconquista;
  const pega = async (ini, fim, st) => {
    const q = new URLSearchParams({ start_date: ini, end_date: fim, status_type: st }); if (c.codigo_filial) q.set("branch_code", String(c.codigo_filial));
    for (const a of await abGet(e, "/v1/appointments/history?" + q)) { const f = so(a.client_phone); if (f.length >= 10) fones.add(chaveFone(f)); }
  };
  const mais = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  for (let fim = hoje, falta = dias; falta > 0; falta -= 31) { const ini = mais(fim, -Math.min(30, falta - 1)); await pega(ini, fim, "2"); fim = mais(ini, -1); }
  await pega(hoje, mais(hoje, 30), "1");
  writeFileSync(WB_REC, JSON.stringify({ dia: hoje, dias, fones: [...fones] }), { mode: 0o600 });
  return fones;
}
async function reconquista(e, hoje) {
  const c = e.reconquista, agora = agoraSP();
  if (fechadoHoje(e) || agora < 10 * 60 || agora > 18 * 60) return;
  let base = lerJ(WB_CLI, null);
  if (!base || diasDesde(base.em, hoje) >= 30) { await baixarClientes(e, hoje); base = lerJ(WB_CLI, { lista: [] }); }
  for (const x of base.lista) x[2] = isoData(x[2]); // lista baixada antes da correção da data
  const env = lerJ(WB_ENV, {}), sair = new Set(lerJ(WB_SAIR, []));
  let rec; try { rec = await recentes(e, hoje, c.minDias); } catch (err) { log(`${e.nome}: reconquista — não consegui conferir a agenda (${err.message}); envio pausado.`); return; }
  const hojeEnv = Object.values(env).filter((x) => x.em === hoje).length;
  const fila = base.lista.filter(([f, , last]) => { const k = chaveFone(f), d = diasDesde(last, hoje);
    return d >= c.minDias && d <= c.maxDias && !sair.has(k) && !rec.has(k) && !(env[k] && diasDesde(env[k].em, hoje) < 180); })
    .sort((a, b) => (a[2] < b[2] ? 1 : a[2] > b[2] ? -1 : 0)); // quem sumiu há menos tempo primeiro
  const intervalo = (8 * 60 / c.porDia) * 60000; // espalha as N mensagens entre 10h e 18h
  if (hojeEnv < c.porDia && fila.length && Date.now() - wbUltimo >= intervalo && pausadoDia !== hoje) {
    for (const [f, nome] of fila.slice(0, 5)) {
      // Confere na hora: se o cliente já marcou horário, não manda.
      const atual = await abGet(e, `/v1/establishment/clients?cellphone=${so(f).replace(/^55(?=\d{10,11}$)/, "")}`).catch(() => null);
      const k = chaveFone(f);
      // Todos os cadastros com esse telefone: vale o atendimento mais recente.
      const last = (atual || []).filter((x) => chaveFone(x.person_cellphone || x.person_phone) === k && x.last_scheduling).map((x) => isoData(x.last_scheduling)).sort().pop() || null;
      if (last && diasDesde(last, hoje) < c.minDias) { env[k] = { em: hoje, pulado: true }; writeFileSync(WB_ENV, JSON.stringify(env)); continue; }
      const h = Math.floor(agora / 60), sd = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
      const versoes = (c.texto ? c.texto.split(/\n\s*-{3,}\s*\n/) : TEXTOS_WB).map((t) => t.trim()).filter(Boolean);
      let texto = versoes[Math.floor(Math.random() * versoes.length)].replace(/\{Saudacao\}/g, sd).replace(/\{saudacao\}/g, sd.toLowerCase())
        .replace(/\{cliente\}/g, nome || "tudo bem").replace(/\{barbearia\}/g, e.nome).replace(/https?:\/\/\S+/gi, "").trim();
      env[k] = { em: hoje }; writeFileSync(WB_ENV, JSON.stringify(env)); wbUltimo = Date.now();
      try {
        const env1 = await enviar(f, texto); erroSeguido = 0; log(`${e.nome}: reconquista enviada (${nome || "cliente"}).`);
        // Com o texto do presente configurado, a Sophia responde quem aceitar (até 24 h depois do convite).
        if (c.presente && sofia && sofia.conviteEnviado && env1) {
          const troca = (t) => String(t || "").replace(/\{cliente\}/g, nome || "").replace(/,\s*!/g, "!").replace(/\s+!/g, "!").trim();
          const presente = troca(c.presente), final = troca(c.presenteFinal);
          sofia.conviteEnviado(env1.jid, env1.id, { fone: so(f).length <= 11 ? "55" + so(f) : so(f), nome, texto, tipo: "reconquista: convite com presente de retorno para quem não vem há meses", horas: 24, origem: "reconquista",
            detalhe: `[Se o cliente aceitar o presente (ex.: "sim", "pode", "quero"), responda com exatamente esta mensagem, sem mudar o conteúdo (se ele também cumprimentou ou perguntou como vocês estão, responda isso numa frase curta antes, na mesma mensagem):\n${presente}\nDepois siga para agendar normalmente e coloque na observação do agendamento "Presente de retorno (reconquista)" e o presente em poucas palavras.${final ? ` Quando o horário for marcado, na mensagem que confirma o agendamento (dia, hora e profissional), inclua no final, separado por uma linha em branco, exatamente este texto:\n${final}\nNesse agendamento não ofereça adicional (upsell).` : ""} Se ele recusar ou disser SAIR, agradeça em uma frase e não insista.]` });
        }
      }
      catch (err) { log(`${e.nome}: reconquista não enviada (${err.message}).`); if (!/sem WhatsApp/.test(err.message) && ++erroSeguido >= 3) pausadoDia = hoje; }
      break; // uma por vez; a próxima no próximo intervalo
    }
  }
  if (!wbStatusEm[e.company_id] || Date.now() - wbStatusEm[e.company_id] > 1800000) {
    wbStatusEm[e.company_id] = Date.now();
    const env2 = lerJ(WB_ENV, {}), vals = Object.values(env2).filter((x) => !x.pulado);
    const quando = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    await api("POST", { company_id: e.company_id, acao: "wb_status", status: `ok: ${quando} · ${vals.filter((x) => x.em === hoje).length} de ${c.porDia} enviadas hoje · ${fila.length} na fila · ${vals.length} enviadas no total · ${vals.filter((x) => x.voltou).length} voltaram a agendar.` }).catch(() => {});
  }
}
// ---------- parabéns aos aniversariantes do dia ----------
// 1 consulta por dia à lista de aniversariantes da AppBarber (próximos 7 dias); manda para quem faz aniversário hoje,
// a partir das 9h, com o ritmo e as proteções de sempre. Cada cliente recebe no máximo 1 vez por ano.
const TEXTO_BD = "🎉💈 Feliz Aniversário {cliente}! 💈🎉\nHoje é um dia especial, e nós, da {barbearia}, queremos desejar a você um novo ciclo repleto de saúde, felicidade, sucesso e muitas conquistas! 🙏🏻🎂\nQue Deus abençoe sua vida, ilumine seus caminhos e que não faltem motivos para sorrir e comemorar! 🥳✨\n\nCaso você venha realizar um serviço de corte ou barba hoje, daremos um serviço extra de cortesia pra você! Gostaria de saber as opções de serviços extras?";
// Quem faz aniversário num dia em que a barbearia fecha (ex.: domingo) recebe o parabéns antecipado no último dia aberto antes.
const TEXTO_BD_VESPERA = "🎉💈 Feliz Aniversário antecipado, {cliente}! 💈🎉\nAmanhã é o seu dia especial, e nós, da {barbearia}, queremos desejar a você um novo ciclo repleto de saúde, felicidade, sucesso e muitas conquistas! 🙏🏻🎂\nQue Deus abençoe sua vida, ilumine seus caminhos e que não faltem motivos para sorrir e comemorar! 🥳✨\n\nComo amanhã a barbearia não abre, caso você venha realizar um serviço de corte ou barba hoje, daremos um serviço extra de cortesia pra você! Gostaria de saber as opções de serviços extras?";
const BD_HOJE = join(DIR, "aniversario-hoje.json"), BD_ENV = join(DIR, "aniversario-enviados.json");
const bdStatusEm = {};
async function aniversarios(e, hoje) {
  const agora = agoraSP();
  if (fechadoHoje(e) || agora < 9 * 60 || agora > 19 * 60) return; // a mensagem convida para vir hoje: só em dia aberto
  let base = lerJ(BD_HOJE, null);
  if (!base || base.dia !== hoje || base.cid !== e.company_id) {
    const d = await abGet(e, "/v1/establishment/birthday");
    // Dias cobertos hoje: o próprio dia e os dias fechados logo em seguida (ex.: sábado cobre o domingo).
    const fech = (e.horario && e.horario.fechados) || [], dias = { [hoje.slice(5)]: "hoje" };
    for (let k = 1; k <= 6; k++) { const x = new Date(hoje + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); if (!fech.includes(x.getUTCDay())) break; dias[x.toISOString().slice(5, 10)] = "vespera"; }
    const lista = d.map((x) => { const m = String(x.birth_date || "").match(/^(\d{2})\/(\d{2})/); return [so(x.person_cell_phone || x.person_cellphone || x.person_phone), primeiro(x.person_name), m ? dias[`${m[2]}-${m[1]}`] : null]; })
      .filter(([f, , tipo]) => tipo && f.length >= 10);
    base = { dia: hoje, cid: e.company_id, lista };
    writeFileSync(BD_HOJE, JSON.stringify(base), { mode: 0o600 });
    log(`${e.nome}: ${lista.length} aniversariante(s) hoje.`);
  }
  const env = lerJ(BD_ENV, {}), ano = hoje.slice(0, 4);
  const fila = base.lista.filter(([f]) => env[chaveFone(f)] !== ano);
  const principal = NUMERO === "principal", L = LIMITE[principal ? "principal" : "chip"];
  if (ritmo.dia !== hoje) { ritmo = { dia: hoje, envios: [] }; erroSeguido = 0; }
  const versoes = (e.aniversario.texto ? e.aniversario.texto.split(/\n\s*-{3,}\s*\n/) : [TEXTO_BD]).map((t) => t.trim()).filter(Boolean);
  for (const [i, [f, nome, tipo]] of fila.entries()) {
    if (pausadoDia === hoje) break;
    const ultHora = ritmo.envios.filter((t) => Date.now() - t < 3600000).length;
    if (ultHora >= L.hora || ritmo.envios.length >= L.dia) break;
    let texto = (tipo === "vespera" ? TEXTO_BD_VESPERA : versoes[Math.floor(Math.random() * versoes.length)]).replace(/\{cliente\}/g, nome || "").replace(/\{barbearia\}/g, e.nome).replace(/ !/g, "!");
    if (principal) texto = texto.replace(/https?:\/\/\S+/gi, "").trim();
    env[chaveFone(f)] = ano; writeFileSync(BD_ENV, JSON.stringify(env));
    try { await enviar(f, texto); erroSeguido = 0; ritmo.envios.push(Date.now()); log(`${e.nome}: parabéns enviado (${nome || "cliente"}).`); }
    catch (err) { log(`${e.nome}: parabéns não enviado (${err.message}).`); if (!/sem WhatsApp/.test(err.message) && ++erroSeguido >= 3) { pausadoDia = hoje; break; } }
    if (i < fila.length - 1) await espera(L.de + Math.random() * (L.ate - L.de));
  }
  if (!bdStatusEm[e.company_id] || Date.now() - bdStatusEm[e.company_id] > 1800000) {
    bdStatusEm[e.company_id] = Date.now();
    const env2 = lerJ(BD_ENV, {}), feitos = base.lista.filter(([f]) => env2[chaveFone(f)] === ano).length;
    const quando = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    await api("POST", { company_id: e.company_id, acao: "bd_status", status: `ok: ${quando} · ${base.lista.length ? `${feitos} de ${base.lista.length} aniversariante(s) de hoje parabenizado(s)` : "nenhum aniversariante hoje"}.` }).catch(() => {});
  }
}

// A mensagem não oferece o SAIR, mas se alguém responder SAIR, a reconquista não manda mais para ele.
async function sairDaLista(msg) {
  if (!msg || !msg.key || msg.key.fromMe) return;
  const t = String((msg.message && (msg.message.conversation || (msg.message.extendedTextMessage && msg.message.extendedTextMessage.text))) || "").trim();
  if (!/^sair\b/i.test(t) || t.length > 30) return;
  const jid = [msg.key.remoteJid, msg.key.remoteJidAlt, msg.key.senderPn, msg.key.participantPn].find((j) => j && /@s\.whatsapp\.net$/.test(j));
  if (!jid) return;
  const lista = new Set(lerJ(WB_SAIR, [])); const k = chaveFone(jid.split("@")[0]);
  if (lista.has(k)) return;
  lista.add(k); writeFileSync(WB_SAIR, JSON.stringify([...lista]));
  await espera(4000 + Math.random() * 4000);
  await sock.sendMessage(msg.key.remoteJid, { text: "Pronto! Você não vai mais receber essas mensagens. Se precisar, é só chamar a gente por aqui. 😊" }).catch(() => {});
}

// Resposta automática: este número só envia lembretes. Quem responder recebe, uma vez por dia, o recado do dono.
let respostas = [], respondidos = {};
async function responder(m) {
  if (m.type === "notify") for (const msg of m.messages || []) await sairDaLista(msg).catch(() => {});
  if (m.type !== "notify" || !respostas.length || NUMERO === "principal") return; // no principal, quem responde é a recepção
  if (sofia && sofia.ativaAgora()) return; // no horário da Sofia, quem responde é ela
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  if (respondidos.dia !== hoje) respondidos = { dia: hoje };
  for (const msg of m.messages || []) {
    const jid = msg.key && msg.key.remoteJid;
    if (!jid || msg.key.fromMe || !/@(s\.whatsapp\.net|lid)$/.test(jid) || respondidos[jid]) continue;
    respondidos[jid] = 1;
    await espera(3000 + Math.random() * 4000);
    await sock.sendMessage(jid, { text: respostas[0] }).catch(() => {});
  }
}

// Atualização automática: a cada 6 horas baixa a versão nova do site; se mudar, sai e o systemd reinicia.
let atualizouEm = 0;
// Pedido do app (botão "Atualizar servidor agora"): atualiza na hora, sem esperar as 6 horas.
async function atualizar(forcar = false, empresas = []) {
  if (EMPRESA) return; // o processo principal atualiza e reinicia todos
  if (!forcar && Date.now() - atualizouEm < 6 * 3600000) return; atualizouEm = Date.now();
  const jaEsta = async (msg) => { if (forcar && CLI) for (const e of empresas) await api("POST", { company_id: e.company_id, acao: "srv_versao", versao: `${VERSAO} (wa ${BAILEYS_ATUAL})`, sofia: sofiaVersao(), papel: PAPEL, msg }).catch(() => {}); };
  try {
    const r = await fetch(`${SITE}/integracoes/servidor/whatsapp.mjs?v=${Date.now()}`, { cache: "no-store" }); if (!r.ok) return jaEsta("não consegui baixar a versão nova (o site não respondeu)");
    const novo = await r.text(), v = (novo.match(/const VERSAO = "([^"]+)"/) || [])[1];
    if (!v || v === VERSAO || novo.length < 1000) return jaEsta("já estava na versão mais nova");
    const eu = fileURLToPath(import.meta.url), tmp = eu.replace(/\.mjs$/, ".novo.mjs");
    writeFileSync(tmp, novo); if (spawnSync(process.execPath, ["--check", tmp]).status !== 0) return;
    // A Sofia (sofia.mjs) atualiza junto.
    const rs = await fetch(`${SITE}/integracoes/servidor/sofia.mjs?v=${Date.now()}`, { cache: "no-store" });
    if (rs.ok) { const ns = await rs.text(), ts = join(DIR, "sofia.novo.mjs"); writeFileSync(ts, ns); if (ns.length > 1000 && spawnSync(process.execPath, ["--check", ts]).status === 0) renameSync(ts, join(DIR, "sofia.mjs")); else rmSync(ts, { force: true }); }
    // O WhatsApp das empresas conectado pelo app (empresas-wa.mjs) também.
    const re = await fetch(`${SITE}/integracoes/servidor/empresas-wa.mjs?v=${Date.now()}`, { cache: "no-store" }).catch(() => null);
    if (re && re.ok) { const ne = await re.text(), te = join(DIR, "empresas-wa.novo.mjs"); writeFileSync(te, ne); if (ne.length > 1000 && spawnSync(process.execPath, ["--check", te]).status === 0) renameSync(te, join(DIR, "empresas-wa.mjs")); else rmSync(te, { force: true }); }
    // O agente de tráfego (trafego.mjs) também.
    const rt = await fetch(`${SITE}/integracoes/servidor/trafego.mjs?v=${Date.now()}`, { cache: "no-store" }).catch(() => null);
    if (rt && rt.ok) { const nt = await rt.text(), tt = join(DIR, "trafego.novo.mjs"); writeFileSync(tt, nt); if (nt.length > 1000 && spawnSync(process.execPath, ["--check", tt]).status === 0) renameSync(tt, join(DIR, "trafego.mjs")); else rmSync(tt, { force: true }); }
    renameSync(tmp, eu); log(`Atualizado para a versão ${v}. Reiniciando…`); if (sofia && sofia.salvar) sofia.salvar(); await enviarUso().catch(() => {}); process.exit(0);
  } catch { /* sem internet: tenta depois */ }
}

// Lembrete dos clientes: usa o número escolhido no app (principal ou 2º chip) e troca sozinho quando o dono muda.
async function escolherNumero(minhas) {
  if (qrApp) return; // conectando pelo QR code do app: não mexe na conexão
  const m0 = minhas[0] || {}, quer = (m0.numero || (m0.clientes && m0.clientes.numero)) === "principal" ? "principal" : "chip";
  if (quer === NUMERO && (aberto || !existsSync(join(AUTH, "creds.json")))) return;
  if (quer !== NUMERO) {
    if (sock) { geracao++; try { sock.end(undefined); } catch { /* já fechado */ } }
    aberto = false; saiu = false; avisouOff = 0; NUMERO = quer; AUTH = pasta(quer); CMD = cmdDe(quer);
    log(`Lembrete dos clientes agora pelo ${quer === "principal" ? "WhatsApp principal" : "2º chip"}.`);
  }
  if (!aberto && existsSync(join(AUTH, "creds.json"))) { await Promise.race([conectar(), espera(30000)]); if (aberto) avisarConectado = true; }
}

const sofiaVersao = () => (SOFIA && SOFIA.SOFIA_VERSAO) || "";
let versaoAvisada = false;
async function ciclo() {
  await atualizar();
  let { empresas = [], hoje, avisosWaApp = [] } = await api("GET", null, EMPRESA ? "?acao=lembretes" : "?acao=lembretes&avisos=1");
  { const eq = new Set(); for (const e of empresas) for (const f of e.equipe_fones || []) if (/^\d{8}$/.test(String(f))) eq.add(String(f)); if (eq.size) EQUIPE = eq; }
  if (CLI && !EMPRESA) { unidadesProprias(empresas); proprias = new Set(empresas.filter((e) => e.numeroProprio).map((e) => e.company_id)); empresas = empresas.filter((e) => !e.proprioOk); }
  if (EMPRESA) { empresas = empresas.filter((e) => e.company_id === EMPRESA && !e.soFeedback); empresasConhecidas = empresas.map((e) => e.company_id);
    if (!empresas.length || !empresas[0].proprioOk) return; // ainda não conectou o número: só atende o QR code do app
    // Limite próprio do número da unidade (ex.: aquecimento de número novo, definido em integrations.wa_limites).
    const lim = (empresas[0].wa_clientes && empresas[0].wa_clientes.limites) || null, nn = (v, d, a, b) => Math.max(a, Math.min(b, Math.round(Number(v)) || d));
    NOVAS_HORA = lim ? nn(lim.hora, 15, 1, 40) : 15; NOVAS_DIA = lim ? nn(lim.dia, 80, 1, 300) : 80;
    LIMITE.principal.hora = Math.min(20, NOVAS_HORA); LIMITE.principal.dia = Math.min(150, NOVAS_DIA); }
  // WhatsApp do salão de uma empresa caiu: avisa o número que ela escolheu (o servidor entrega cada aviso uma vez).
  for (const a of avisosWaApp) {
    let ok = false; try { if (!sock || !aberto) throw new Error("desconectado"); await enviar(a.fone, a.texto); ok = true; log(`Aviso de WhatsApp do salão desconectado enviado (final ${String(a.fone).slice(-4)}).`); } catch (err) { log("Aviso de WhatsApp do salão: não enviado: " + err.message); }
    if (!ok) await api("POST", { company_id: a.company_id, acao: "wa_app_avisado", ok: false }).catch(() => {});
  }
  // Versão em uso (aparece no app); e o botão "Atualizar servidor agora" do app.
  if (CLI && !versaoAvisada && empresas.length) { versaoAvisada = true; for (const e of empresas) await api("POST", { company_id: e.company_id, acao: "srv_versao", versao: `${VERSAO} (wa ${BAILEYS_ATUAL})`, sofia: sofiaVersao(), papel: PAPEL }).catch(() => {}); }
  const pedidas = empresas.filter((e) => e.atualizar);
  if (pedidas.length) { log("Atualização pedida pelo app."); await atualizar(true, pedidas); }
  // Cada número cuida só das empresas com o seu tipo de lembrete ligado.
  const minhas = empresas.filter((e) => (CLI ? !!(e.clientes || e.feedback || e.reconquista || e.retorno || e.vagas || e.confirmacao || e.planos || e.agendaCheia || e.indicacao || e.otimizar || e.totem || e.aniversario || e.sofia || e.agendaApp || e.trafego) : e.cfg.ligado !== false));
  empresasConhecidas = minhas.map((e) => e.company_id);
  if (CLI) await escolherNumero(minhas);
  // Sofia: atende o número dos clientes da primeira barbearia com a atendente IA ligada.
  if (SOFIA && SOFIA.definirMovidos) SOFIA.definirMovidos([].concat(...minhas.map((e) => e.abMovidos || [])));
  if (CLI && SOFIA && SOFIA.enviarJornadaAB) { const eJ = minhas.find((e) => e.appbarber); if (eJ) await SOFIA.enviarJornadaAB(eJ, DIR, api, log).catch((err) => log("Jornada da AppBarber: " + err.message)); }
  if (CLI && SOFIA && SOFIA.enviarHistoricoWeb) { for (const eH of minhas.filter((e) => e.appbarber && !e.appbarber.api_base)) await SOFIA.enviarHistoricoWeb(eH, DIR, api, log).catch((err) => log("Histórico do Web App: " + err.message)); }
  if (CLI && SOFIA && SOFIA.enviarVisitasIrmas) { const eM = minhas.find((e) => Array.isArray(e.abMovidos)); if (eM) await SOFIA.enviarVisitasIrmas(eM, DIR, api, log).catch((err) => log("Visitas para a outra unidade: " + err.message)); }
  if (CLI && SOFIA) { if (!sofia) sofia = SOFIA.criarSofia({ dir: DIR, log, api, sock: () => sockMisto(), ignorar: numerosDoServidor, resultados: SOFIA.resultadosDe ? SOFIA.resultadosDe(DIR, api, log) : null, conectado: () => aberto, cmdConectar: () => CMD,
    baixarMidia: (msg) => downloadMediaMessage(msg, "buffer", {}, { logger: pino({ level: "silent" }), reuploadRequest: sock.updateMediaMessage }) }); await sofia.configurar(minhas.find((e) => e.sofia)).catch((err) => log("Sofia: " + err.message)); }
  if (CLI) { saidaEmpresas = minhas.filter((e) => e.agendaApp).map((e) => e.company_id); if (saidaEmpresas.length && !saidaRodando) saidaLaco(); }
  // Instagram (Direct) com a atendente IA: funciona mesmo com o WhatsApp desconectado.
  if (CLI && sofia) { const eIg = minhas.find((e) => e.instagram && e.sofia); igEmpresa = eIg ? eIg.company_id : null; if (igEmpresa && !igRodando) igLaco(); }
  // Serviços da AppBarber para o app sugerir os nomes nas ofertas (upsell): 1 vez a cada 6 horas.
  if (CLI && SOFIA && SOFIA.publicarServicos) { const eA = minhas.find((e) => e.appbarber && (e.sofia || e.totem)); if (eA) SOFIA.publicarServicos(eA, api).catch((err) => log("Serviços da AppBarber: " + err.message)); }
  // Diagnóstico do saldo: manda a última resposta da AppBarber (cabeçalhos, sem a chave) 1 vez por hora.
  if (CLI && SOFIA && SOFIA.abInfoUltima && Date.now() - abInfoEnviada > 3600000) { const info = SOFIA.abInfoUltima(), eA = minhas.find((e) => e.appbarber); if (info && eA) { abInfoEnviada = Date.now(); api("POST", { company_id: eA.company_id, acao: "ab_info", info }).catch(() => {}); } }
  // Resultado da atendente IA e do totem: confere o comparecimento na agenda da empresa.
  if (CLI && SOFIA && SOFIA.resultadosDe) { const eR = minhas.find((e) => e.appbarber && (e.sofia || e.totem)); if (eR) SOFIA.resultadosDe(DIR, api, log).configurar(eR); }
  // Totem da recepção: funciona mesmo com o WhatsApp desconectado (só o aviso ao profissional usa o WhatsApp).
  if (CLI && SOFIA && SOFIA.criarTotem) { if (!totem) totem = SOFIA.criarTotem({ dir: DIR, log, api, sock: () => (aberto ? sock : null), resultados: SOFIA.resultadosDe ? SOFIA.resultadosDe(DIR, api, log) : null }); try { totem.configurar(minhas.find((e) => e.totem)); } catch (err) { log("Totem: " + err.message); } }
  // Agente de tráfego do Google Ads: não depende do WhatsApp (roda em segundo plano, sem travar os lembretes).
  if (CLI && TRAFEGO) { const eG = minhas.find((e) => e.trafego); if (eG && SOFIA) { if (!trafego) trafego = TRAFEGO.criarTrafego({ dir: DIR, log, api, carregarSDK: SOFIA.carregarSDK }); trafego.rodar(eG).catch(() => {}); } }
  // Nova unidade da barbearia: copia uma vez os serviços e clientes da AppBarber para ela (em segundo plano).
  if (CLI) { const eCp = minhas.find((e) => e.copia && e.appbarber && !copiasTentadas.has(e.copia.em)); if (eCp && !copiando) { copiando = true; copiasTentadas.add(eCp.copia.em); copiarUnidade(eCp).catch((err) => { log("Cópia para a unidade: " + err.message); api("POST", { company_id: eCp.company_id, acao: "copia_erro", para: eCp.copia.para, erro: String(err.message || err).slice(0, 250) }).catch(() => {}); }).finally(() => { copiando = false; }); } }
  if (CLI) await sentinelaPrincipal().catch((err) => log("Sentinela: " + err.message));
  if (CLI) await vigiaRecebimento();
  // Chaves para os clientes abrirem conversa com este aparelho ("pre-keys"): cada cliente novo gasta uma. A biblioteca só
  // repõe 5 por vez, e com o movimento da barbearia elas acabavam em minutos: o WhatsApp parava de entregar as mensagens
  // ao servidor até o próximo reinício. Agora repõe em lote: 150 ao conectar e mais 60 a cada 30 minutos.
  if (CLI && aberto && sock && sock.uploadPreKeys) {
    const prim = !globalThis.__preKeyLote || globalThis.__preKeySock !== sock;
    if (prim || Date.now() - globalThis.__preKeyLote > 30 * 60000) {
      globalThis.__preKeyLote = Date.now(); globalThis.__preKeySock = sock;
      sock.uploadPreKeys(prim ? 150 : 60).then(() => log(`Chaves de criptografia repostas (${prim ? 150 : 60}).`)).catch((e) => log("Chaves de criptografia: " + e.message));
    }
  }
  if (!aberto) { if (Date.now() - avisouOff > 3600000) { avisouOff = Date.now(); await status(`desconectado: conecte o número no servidor (${CMD}).`); } return; }
  if (avisarConectado) { avisarConectado = false; await status(CLI ? `ok: ${NUMERO === "principal" ? "WhatsApp principal" : "2º chip"} conectado, aguardando os horários.` : "conectado: aguardando o horário dos lembretes."); }
  if (CLI) {
    respostas = minhas.map((e) => e.clientes && e.clientes.resposta).filter(Boolean);
    for (const e of minhas) if (e.clientes) await lembretesClientes(e, hoje).catch((err) => { log(`${e.nome}: lembretes de clientes: ${err.message}`); status("erro: " + err.message, [e.company_id]); });
    for (const e of minhas) if (e.feedback) await feedbacks(e, hoje).catch((err) => log(`${e.nome}: feedback: ${err.message}`));
    for (const e of minhas) if (e.aniversario && e.appbarber) await aniversarios(e, hoje).catch((err) => { log(`${e.nome}: aniversário: ${err.message}`); api("POST", { company_id: e.company_id, acao: "bd_status", status: "erro: " + err.message }).catch(() => {}); });
    for (const e of minhas) if (e.reconquista) await reconquista(e, hoje).catch((err) => { log(`${e.nome}: reconquista: ${err.message}`); api("POST", { company_id: e.company_id, acao: "wb_status", status: "erro: " + err.message }).catch(() => {}); });
    // Retorno no tempo certo: convite alguns dias antes do prazo de costume de cada cliente (aprendido da agenda).
    const eRt = minhas.find((e) => e.retorno);
    if (eRt && SOFIA && SOFIA.criarRetorno) {
      if (!retorno) retorno = SOFIA.criarRetorno({ dir: DIR, log, api, sock: () => (aberto ? sock : null), sofia: () => sofia, pode: () => pausadoDia !== hoje });
      await retorno.rodar(eRt, hoje).catch((err) => { log(`${eRt.nome}: retorno: ${err.message}`); api("POST", { company_id: eRt.company_id, acao: "rt_status", status: "erro: " + err.message }).catch(() => {}); });
    }
    // Clientes do mês (fechamento): novos (1ª visita) e únicos, do histórico da agenda. A cada 6 horas.
    if (eRt && SOFIA && SOFIA.clientesDoMes && Date.now() - (globalThis.__fcCliEm || 0) > 6 * 3600000) {
      globalThis.__fcCliEm = Date.now();
      const ym = hoje.slice(0, 7), [y, m] = ym.split("-").map(Number), ant = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
      const meses = [SOFIA.clientesDoMes(DIR, ant), SOFIA.clientesDoMes(DIR, ym)].filter(Boolean);
      if (meses.length) api("POST", { company_id: eRt.company_id, acao: "fc_clientes", meses }).catch((err) => log("Clientes do mês: " + err.message));
    }
    // Avaliações no Google (fechamento): total do perfil anotado a cada 6 horas; novas por mês = diferença.
    if (TRAFEGO && TRAFEGO.avaliacoesGoogle && process.env.GPLACES_KEY && minhas[0] && Date.now() - (globalThis.__gAvEm || 0) > 6 * 3600000) {
      globalThis.__gAvEm = Date.now();
      try { const l = await TRAFEGO.avaliacoesGoogle(); const por = TRAFEGO.avaliacoesPorMes(DIR, l, hoje);
        await api("POST", { company_id: minhas[0].company_id, acao: "fc_google", meses: Object.entries(por).slice(-3).map(([ym, x]) => ({ ym, ...x })) }); }
      catch (err) { log("Avaliações no Google: " + err.message); }
    }
    // Confirmação de presença: na véspera pede a confirmação; no dia, 2º aviso para quem não respondeu.
    for (const eCf of minhas.filter((e) => e.confirmacao)) if (SOFIA && SOFIA.criarConfirmacao) { // cada unidade com a sua confirmação
      if (!confirmacao) confirmacao = SOFIA.criarConfirmacao({ dir: DIR, log, api, sock: () => (aberto ? sock : null), sofia: () => sofia, resultados: SOFIA.resultadosDe ? SOFIA.resultadosDe(DIR, api, log) : null, pode: () => pausadoDia !== hoje });
      await confirmacao.rodar(eCf, hoje).catch((err) => { log(`${eCf.nome}: confirmação: ${err.message}`); api("POST", { company_id: eCf.company_id, acao: "cf_status", status: "erro: " + err.message }).catch(() => {}); });
    }
    // Venda de planos: convite para clientes frequentes (a oferta na conversa fica com a atendente IA).
    const ePl = minhas.find((e) => e.planos);
    if (ePl && SOFIA && SOFIA.criarPlanos) {
      if (!planos) planos = SOFIA.criarPlanos({ dir: DIR, log, api, sock: () => (aberto ? sock : null), sofia: () => sofia, resultados: SOFIA.resultadosDe ? SOFIA.resultadosDe(DIR, api, log) : null, pode: () => pausadoDia !== hoje });
      await planos.rodar(ePl, hoje).catch((err) => { log(`${ePl.nome}: planos: ${err.message}`); api("POST", { company_id: ePl.company_id, acao: "pl_status", status: "erro: " + err.message }).catch(() => {}); });
    }
    // Indicação premiada: convite com código para clientes fiéis; confere quando o amigo indicado vem.
    const eIn = minhas.find((e) => e.indicacao);
    if (eIn && SOFIA && SOFIA.criarIndicacao) {
      if (!indicacao) indicacao = SOFIA.criarIndicacao({ dir: DIR, log, api, sock: () => (aberto ? sock : null), sofia: () => sofia, resultados: SOFIA.resultadosDe ? SOFIA.resultadosDe(DIR, api, log) : null, pode: () => pausadoDia !== hoje });
      await indicacao.rodar(eIn, hoje).catch((err) => { log(`${eIn.nome}: indicação: ${err.message}`); api("POST", { company_id: eIn.company_id, acao: "in_status", status: "erro: " + err.message }).catch(() => {}); });
    }
    // Agenda sem buracos: sugere ao cliente vir um pouco antes/depois quando o horário dele deixou buraco na agenda.
    const eOa = minhas.find((e) => e.otimizar);
    if (eOa && SOFIA && SOFIA.criarOtimizar) {
      if (!otimizar) otimizar = SOFIA.criarOtimizar({ dir: DIR, log, api, sock: () => (aberto ? sock : null), sofia: () => sofia, pode: () => pausadoDia !== hoje });
      await otimizar.rodar(eOa, hoje).catch((err) => { log(`${eOa.nome}: agenda sem buracos: ${err.message}`); api("POST", { company_id: eOa.company_id, acao: "oa_status", status: "erro: " + err.message }).catch(() => {}); });
    }
    // Previsão do mês: valor marcado na agenda até o fim do mês (a cada 3 horas).
    const ePv = minhas.find((e) => e.previsao);
    if (ePv && SOFIA && SOFIA.criarPrevisao) { if (!previsao) previsao = SOFIA.criarPrevisao({ log, api }); await previsao.rodar(ePv, hoje).catch(() => {}); }
    // Boletim do dono: a função manda o texto pronto a partir do horário escolhido; envia uma vez e avisa.
    for (const e of minhas) if (e.boletim && aberto && Date.now() - (boletimEm[e.company_id] || 0) > 5 * 60000) {
      boletimEm[e.company_id] = Date.now(); // a função só manda de novo depois de bo_enviado (ou do "mandar agora")
      try { await enviar(e.boletim.fone, e.boletim.texto); await api("POST", { company_id: e.company_id, acao: "bo_enviado", ok: true }); log(`${e.nome}: boletim do dono enviado.`); }
      catch (err) { log(`${e.nome}: boletim não enviado (${err.message}).`); await api("POST", { company_id: e.company_id, acao: "bo_enviado", ok: false, erro: err.message }).catch(() => {}); }
    }
    // Agenda cheia automática: profissional com pouca ocupação amanhã → convites para os clientes dele no prazo.
    const eAc = minhas.find((e) => e.agendaCheia);
    if (eAc && SOFIA && SOFIA.criarAgendaCheia) {
      if (!agendaCheia) agendaCheia = SOFIA.criarAgendaCheia({ dir: DIR, log, api, sock: () => (aberto ? sock : null), sofia: () => sofia, pode: () => pausadoDia !== hoje });
      await agendaCheia.rodar(eAc, hoje).catch((err) => { log(`${eAc.nome}: agenda cheia: ${err.message}`); api("POST", { company_id: eAc.company_id, acao: "ac_status", status: "erro: " + err.message }).catch(() => {}); });
    }
    // Preencher vagas: horário cancelado hoje/amanhã vira convite para clientes do mesmo profissional no prazo de voltar.
    const eFv = minhas.find((e) => e.vagas);
    if (eFv && SOFIA && SOFIA.criarVagas) {
      if (!vagas) vagas = SOFIA.criarVagas({ dir: DIR, log, api, sock: () => (aberto ? sock : null), sofia: () => sofia, pode: () => pausadoDia !== hoje });
      await vagas.rodar(eFv, hoje).catch((err) => { log(`${eFv.nome}: vagas: ${err.message}`); api("POST", { company_id: eFv.company_id, acao: "fv_status", status: "erro: " + err.message }).catch(() => {}); });
    }
    return;
  }
  // O número da equipe (conectado) avisa quando o WhatsApp dos clientes cai.
  await avisarDesconectado(empresas).catch((err) => log("Aviso de desconexão: " + err.message));
  await sentinelaEquipe(empresas).catch((err) => log("Sentinela: " + err.message));
  const env = lerEnviados(); for (const d of Object.keys(env)) if (d < hoje) delete env[d];
  env[hoje] = env[hoje] || {};
  for (const e of minhas) {
    if (fechadoHoje(e)) continue; // barbearia fechada hoje: sem lembrete para a equipe
    const ini = min(e.cfg.hora), agora = agoraSP();
    // Só na janela de 3 horas a partir do horário escolhido (se o servidor ficar fora do ar, não manda tarde demais).
    if (agora < ini || agora > ini + 180 || env[hoje][e.company_id]) continue;
    const lista = await quemRecebe(e);
    const ok = [], erros = [];
    for (const [i, x] of lista.entries()) {
      try { await enviar(x.b.phone, x.texto); ok.push(x.b.name.split(" ")[0]); log(`${e.nome}: lembrete para ${x.b.name} (${fmt(x.pts)} pts).`); }
      catch (err) { erros.push(`${x.b.name.split(" ")[0]} (${err.message})`); log(`${e.nome}: não enviei para ${x.b.name}: ${err.message}`); }
      if (i < lista.length - 1) await espera(25000 + Math.random() * 20000); // intervalo entre mensagens: menos risco de bloqueio
    }
    env[hoje][e.company_id] = ok; writeFileSync(ENVIADOS, JSON.stringify(env));
    const quando = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    await status(`ok: ${quando} · ${ok.length ? `lembrete enviado para ${ok.join(", ")}` : "todos já tinham feito o mínimo, ninguém precisou de lembrete"}${erros.length ? ` · não enviado: ${erros.join(", ")}` : ""}.`, [e.company_id]);
  }
}

// ---------- sentinela: o WhatsApp principal está RECEBENDO mensagens? ----------
// Já aconteceu de o número principal ficar "conectado" (enviando normalmente), mas sem receber nenhuma mensagem de
// cliente por horas, e a Sofia ficava muda sem ninguém saber. O programa da equipe (2º número) manda a cada 45 minutos,
// no horário de atendimento, uma mensagem de teste para o principal; o principal confirma num arquivo do servidor.
// Não chegou em 4 minutos → o principal reconecta sozinho; falhou de novo → aviso no WhatsApp de avisos urgentes.
// As mensagens de teste são apagadas dos dois lados (não aparecem para a recepção).
const SENT_P = join(DIR, "sentinela-principal.json"), SENT_PONG = join(DIR, "sentinela-pong.json"), SENT_SURDO = join(DIR, "sentinela-surdo.json"), SENT_EQ = join(DIR, "sentinela-equipe.json");
const TESTE_RE = /^🔄 GBIA-TESTE ([A-Z0-9]{6})\b/;
// Confirmação do agendamento online: o cliente manda "Confirmar meu agendamento: 1234" (texto pronto do link).
// O servidor confere no sistema (código + número de quem mandou) e responde; a Sofia não trata essa mensagem.
const ZAP_RE = /confirmar meu agendamento\D{0,6}(\d{4})\b/i;
let srvNumero = "", srvNumeroEnviado = new Set();
async function informarNumero() {
  if (!CLI || !srvNumero) return;
  for (const id of empresasConhecidas) if (!srvNumeroEnviado.has(id)) { const r = await api("POST", { company_id: id, acao: "srv_numero", numero: srvNumero }).catch(() => null); if (r && r.ok) srvNumeroEnviado.add(id); }
}
setInterval(() => informarNumero().catch(() => {}), 60000).unref?.();
function filtrarConfirmaZap(m) {
  if (!CLI || !m || m.type !== "notify") return m;
  const fica = [];
  for (const msg of m.messages || []) {
    const k = msg.key || {}, t = (msg.message && (msg.message.conversation || (msg.message.extendedTextMessage && msg.message.extendedTextMessage.text))) || "";
    const x = !k.fromMe && /@(s\.whatsapp\.net|lid)$/.test(k.remoteJid || "") && ZAP_RE.exec(t);
    if (!x) { fica.push(msg); continue; }
    confirmaZap(msg, x[1]).catch((e) => log("Confirmação do agendamento: " + e.message));
  }
  return { ...m, messages: fica };
}
async function confirmaZap(msg, cod) {
  const k = msg.key, jid = k.remoteJid;
  let fone = so(String([k.remoteJid, k.remoteJidAlt, k.senderPn, k.participantPn].find((j) => j && /@s\.whatsapp\.net$/.test(j)) || "").split(/[:@]/)[0]);
  if (!fone && /@lid$/.test(jid)) { try { const lm = sock.signalRepository && sock.signalRepository.lidMapping; const pn = lm && (await (lm.getPNForLID || lm.getPnForLid).call(lm, jid)); fone = so(String(pn || "").split(/[:@]/)[0]); } catch { /* sem mapa */ } }
  // Só o código interno (@lid), sem o número: pega os números dos pedidos pendentes com este código e pergunta ao
  // WhatsApp qual é o @lid de cada um. Só vale se for o mesmo @lid de quem mandou (a mensagem saiu daquele número).
  if (!fone && /@lid$/.test(jid || "")) {
    const usuario = (j) => String(j || "").split(/[:@]/)[0], meuLid = usuario(jid), lm = sock.signalRepository && sock.signalRepository.lidMapping;
    const lidDe = async (pn) => { let l = "";
      try { l = String((lm && (await (lm.getLIDForPN || lm.getLidForPn || (() => null)).call(lm, pn + "@s.whatsapp.net"))) || ""); } catch { /* segue */ }
      if (!l) try { const [w] = (await sock.onWhatsApp(pn)) || []; l = String((w && w.lid) || "");
        if (!l && w && w.exists && lm) l = String((await (lm.getLIDForPN || lm.getLidForPn || (() => null)).call(lm, String(w.jid || pn + "@s.whatsapp.net"))) || ""); } catch { /* segue */ }
      return usuario(l); };
    for (const id of empresasConhecidas.slice(0, 1)) {
      const c = await api("POST", { company_id: id, acao: "zap_candidatos", codigo: cod }).catch(() => null);
      for (const f0 of (c && c.fones) || []) {
        const f = so(f0), cands = [f, f.length === 11 ? f.slice(0, 2) + f.slice(3) : f.slice(0, 2) + "9" + f.slice(2)];
        for (const v of cands) if (!fone && meuLid && (await lidDe("55" + v)) === meuLid) fone = "55" + v;
      }
    }
  }
  let r = null;
  // Sem o número (contato só com LID e sem mapa): registra a tentativa no sistema mesmo assim, para dar para ver o que houve.
  if (!fone) { const t = [k.remoteJid, k.remoteJidAlt, k.senderPn, k.participantPn, k.addressingMode].map((x) => String(x || "").replace(/\d{6,}(\d{4})/g, "…$1")).join(" | ");
    for (const id of empresasConhecidas.slice(0, 1)) await api("POST", { company_id: id, acao: "zap_confirma", fone: "", codigo: cod, diag: "sem número: " + t.slice(0, 200) }).catch(() => null); }
  const falhas = [];
  if (fone) for (const id of empresasConhecidas) { r = await api("POST", { company_id: id, acao: "zap_confirma", fone, codigo: cod }).catch((e) => { falhas.push(String(e && e.message || e).slice(0, 120)); return null; }); if (r && (r.ok || r.motivo === "fone_diferente")) break; }
  // Diagnóstico: o que aconteceu nesta confirmação (quantas unidades, falhas da consulta), por um caminho separado.
  if (!(r && r.ok)) { const diag = `final ${fone.slice(-4) || "?"} · jid ${String(jid || "").split("@")[1] || "?"} · unidades ${empresasConhecidas.length} · ${r ? "resposta " + (r.motivo || "?") : "sem resposta"}${falhas.length ? " · falhas: " + falhas.join(" | ") : ""}`;
    const dests = empresasConhecidas.length ? empresasConhecidas.slice(0, 1) : ["15c4cec0-3a23-4c05-ba00-4bfc2c86adaa"];
    for (const id of dests) await apiDireto("POST", { company_id: id, acao: "zap_diag", texto: diag }).catch((e) => log("Diagnóstico da confirmação não enviado: " + e.message)); }
  const texto = r && r.ok ? `✅ Número confirmado${r.empresa ? ` na ${r.empresa}` : ""}! Pode voltar para a página do agendamento e escolher o seu horário.`
    : r && r.motivo === "fone_diferente" ? "Esta mensagem veio de um WhatsApp diferente do número digitado no agendamento. Volte para a página, confira o número e tente de novo."
    : !fone ? "Não consegui identificar o seu número. Volte para a página do agendamento e use a opção de receber o código."
    : "Esse pedido de confirmação venceu ou já foi usado. Volte para a página do agendamento e tente de novo.";
  log(`Confirmação do agendamento (final ${fone.slice(-4) || "?"}): ${r && r.ok ? "confirmado" : (r && r.motivo) || "sem resposta"}.`);
  await espera(1200 + Math.random() * 1500);
  await sock.sendMessage(jid, { text: texto }).catch(() => {});
}
function filtrarSentinela(m) {
  const fica = [];
  for (const msg of (m && m.messages) || []) {
    const t = (msg.message && (msg.message.conversation || (msg.message.extendedTextMessage && msg.message.extendedTextMessage.text))) || "";
    const x = CLI && !(msg.key && msg.key.fromMe) && TESTE_RE.exec(t);
    if (!x) { fica.push(msg); continue; }
    try { writeFileSync(SENT_PONG, JSON.stringify({ id: x[1], em: Date.now() })); } catch { /* tenta no próximo */ }
    sock.chatModify({ delete: true, lastMessages: [{ key: msg.key, messageTimestamp: msg.messageTimestamp }] }, msg.key.remoteJid).catch(() => {});
  }
  return { ...m, messages: fica };
}
let surdoVisto = 0, reconectouEm = 0;
// DESLIGADA a pedido do dono (as mensagens de teste apareciam no celular da barbearia quando o servidor não recebia).
// Apagar o arquivo do principal faz o programa da equipe (mesmo que ainda na versão antiga) parar de mandar testes.
const SENTINELA_LIGADA = false;
async function sentinelaPrincipal() { // roda no programa dos clientes (principal)
  if (!SENTINELA_LIGADA) { for (const f of [SENT_P, SENT_EQ, SENT_SURDO, SENT_PONG]) rmSync(f, { force: true }); return; }
  if (NUMERO !== "principal") return;
  const eu = so(String((sock && sock.user && sock.user.id) || "").split(/[:@]/)[0]);
  try { writeFileSync(SENT_P, JSON.stringify({ numero: eu, aberto, em: Date.now() })); } catch { /* segue */ }
  const sd = lerJ(SENT_SURDO, null);
  if (aberto && sd && sd.em > surdoVisto && Date.now() - sd.em < 15 * 60000 && Date.now() - reconectouEm > 60 * 60000) {
    surdoVisto = sd.em; reconectouEm = Date.now(); // no máximo 1 reconexão por hora (reconectar demais também atrapalha) log("Sentinela: o teste de recebimento não chegou; reconectando o WhatsApp principal.");
    await Promise.race([conectar(), espera(30000)]);
  } else if (sd && sd.em > surdoVisto) surdoVisto = sd.em;
}
async function sentinelaEquipe(empresas) { // roda no programa da equipe (2º número)
  if (!SENTINELA_LIGADA) return;
  const e = empresas.find((x) => x.wa_clientes && x.wa_clientes.sofia && x.wa_clientes.numero === "principal"); if (!e || !aberto) return;
  const w = e.wa_clientes, p = lerJ(SENT_P, null), h = agoraSP();
  if (!p || !p.numero || !p.aberto || Date.now() - p.em > 10 * 60000 || h < 7 * 60 || h > 22 * 60) return;
  const st = lerJ(SENT_EQ, {});
  if (st.id) {
    if (Date.now() - st.em < 4 * 60000) return;
    const pong = lerJ(SENT_PONG, {}), chegou = pong.id === st.id;
    if (st.key) sock.chatModify({ delete: true, lastMessages: [{ key: st.key, messageTimestamp: st.ts }] }, st.key.remoteJid).catch(() => {});
    if (chegou) {
      if (st.avisado && w.alerta) await enviar(w.alerta, `✅ Gestão Barber IA: o WhatsApp principal da ${e.nome} voltou a receber mensagens. A Sofia está respondendo de novo.`).catch(() => {});
      st.falhas = 0; st.avisado = 0; st.okEm = Date.now();
    } else {
      st.falhas = (st.falhas || 0) + 1; writeFileSync(SENT_SURDO, JSON.stringify({ em: Date.now(), falhas: st.falhas }));
      log(`Sentinela: o WhatsApp principal não recebeu o teste (${st.falhas}ª vez).`);
      if (st.falhas >= 2 && !st.avisado && w.alerta) {
        await enviar(w.alerta, `⚠️ Gestão Barber IA: o WhatsApp principal da ${e.nome} está conectado, mas NÃO está recebendo as mensagens dos clientes (o teste automático não chegou ${st.falhas} vezes, mesmo depois de reconectar). A Sofia não está respondendo.\n\nNo celular da barbearia: WhatsApp › Dispositivos conectados › desconecte o aparelho do servidor. Depois, no servidor rode:\ngbia-whatsapp-conectar-principal\ne leia o QR code, deixando o WhatsApp do celular aberto até aparecer "Pronto".`).then(() => { st.avisado = Date.now(); }).catch((err) => log("Sentinela: aviso não enviado: " + err.message));
      }
    }
    delete st.id; delete st.key; st.proxima = Date.now() + (chegou ? 45 : 6) * 60000; writeFileSync(SENT_EQ, JSON.stringify(st)); return;
  }
  if (Date.now() < (st.proxima || 0)) return;
  const id = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
  const r = await sock.sendMessage(p.numero + "@s.whatsapp.net", { text: `🔄 GBIA-TESTE ${id} · teste automático de conexão do servidor (pode ignorar, é apagado sozinho)` });
  writeFileSync(SENT_EQ, JSON.stringify({ ...st, id, em: Date.now(), key: r && r.key, ts: r && r.messageTimestamp }));
}

// Das 8h às 21h: 35 minutos sem nenhuma mensagem de cliente chegar, mesmo depois de 6 ou mais envios para clientes
// (lembretes, convites, respostas) → reinicia o programa (o systemd sobe de novo em segundos). No máximo 1 vez a cada 40 min.
const VIGIA = join(DIR, "vigia-recebimento.json");
async function vigiaRecebimento() {
  const h = agoraSP(), semReceber = Date.now() - ultimoCliente;
  // Sinal 2 (mais rápido, também de madrugada/cedo): mandou 3+ mensagens e há 20 min não chega nenhum recibo de entrega.
  const semRecibo = aberto && enviosSemRecibo >= 3 && Date.now() - ultimoRecibo > 20 * 60000 && Date.now() - ultimoEnvio > 5 * 60000 && Date.now() - inicioProg > 20 * 60000;
  const semClientes = aberto && h >= 7 * 60 && h <= 22 * 60 && semReceber >= 35 * 60000 && enviosSemResposta >= 6 && Date.now() - inicioProg >= 35 * 60000;
  if (!semRecibo && !semClientes) return;
  const v = lerJ(VIGIA, { reinicios: [] }); if (v.reinicios.some((t) => Date.now() - t < 40 * 60000)) return;
  v.reinicios = v.reinicios.filter((t) => Date.now() - t < 7 * 86400000).concat(Date.now()); writeFileSync(VIGIA, JSON.stringify(v));
  const min = Math.round(semReceber / 60000), hoje = v.reinicios.filter((t) => new Date(t).toDateString() === new Date().toDateString()).length;
  log(semRecibo && !semClientes ? `Vigia: ${enviosSemRecibo} mensagens enviadas sem nenhum recibo de entrega há ${Math.round((Date.now() - ultimoRecibo) / 60000)} min; reiniciando o programa.` : `Vigia: ${min} min sem receber mensagem de cliente depois de ${enviosSemResposta} envios; reiniciando o programa.`);
  await status(`ok: o WhatsApp principal ficou ${min} min sem entregar mensagens de clientes ao servidor; o programa foi reiniciado sozinho para voltar a receber (${hoje}ª vez hoje).`).catch(() => {});
  if (sofia && sofia.salvar) sofia.salvar();
  await enviarUso().catch(() => {});
  process.exit(0);
}

// ---------- aviso: WhatsApp dos clientes desconectado ----------
// Roda no programa da equipe, que usa outro número e continua conectado. Se o número dos clientes (lembretes, Sofia,
// parabéns, reconquista) ficar desconectado por 10 minutos, manda um aviso para o WhatsApp de avisos urgentes
// (Integração › Atendente IA) com o comando para reconectar; quando voltar, avisa que voltou.
const AV_OFF = join(DIR, "aviso-desconectado.json");
async function avisarDesconectado(empresas) {
  const av = lerJ(AV_OFF, {}); let mudou = false;
  for (const e of empresas) {
    const w = e.wa_clientes; if (!w || !w.alerta) continue;
    const off = /^desconectado/.test(w.status || ""), x = av[e.company_id];
    if (off && !x) { av[e.company_id] = { desde: Date.now() }; mudou = true; continue; }
    if (off && !x.avisado && Date.now() - x.desde >= 10 * 60000) {
      const qual = w.numero === "principal" ? "WhatsApp principal" : "2º chip (lembretes dos clientes)";
      const cmd = w.numero === "principal" ? "gbia-whatsapp-conectar-principal" : "gbia-whatsapp-conectar-clientes";
      const parado = ["lembretes de agendamento", ...(w.sofia ? ["a Sofia"] : []), "parabéns", "reconquista", "retorno", "vagas", "confirmação", "planos", "agenda cheia"].join(", ");
      const t = `⚠️ Gestão Barber IA: o ${qual} da ${e.nome} desconectou do servidor. Estão parados: ${parado}.\n\nPara reconectar: no console da Vultr, rode\n${cmd}\ne leia o QR code no celular desse número (WhatsApp › Aparelhos conectados › Conectar um aparelho).`;
      try { await enviar(w.alerta, t); x.avisado = Date.now(); mudou = true; log(`${e.nome}: avisei que o ${qual} desconectou.`); }
      catch (err) { log(`${e.nome}: não consegui avisar a desconexão (${err.message}).`); }
      continue;
    }
    if (!off && x) {
      if (x.avisado) { try { await enviar(w.alerta, `✅ Gestão Barber IA: o ${w.numero === "principal" ? "WhatsApp principal" : "2º chip"} da ${e.nome} está conectado de novo. Tudo voltou a funcionar.`); } catch { /* tenta só uma vez */ } }
      delete av[e.company_id]; mudou = true;
    }
  }
  if (mudou) writeFileSync(AV_OFF, JSON.stringify(av));
}

// ---------- início ----------
if (TOKEN.length < 32) { log("ERRO: falta o SYNC_TOKEN em /etc/gbia-sync.env."); process.exit(1); }
if (process.argv.includes("--conectar") || arg("--codigo") !== null) {
  rmSync(AUTH, { recursive: true, force: true });
  const ok = await conectar({ qr: process.argv.includes("--conectar"), codigo: arg("--codigo") || "" });
  if (ok) {
    // Logo depois de ler o QR code, o celular ainda está mandando as conversas para o novo aparelho ("Mantenha o app aberto
    // nos dois dispositivos"). Sair na hora deixava a conexão pela metade e o serviço pedia QR code de novo.
    console.log("\nConectado! Aguarde: sincronizando com o celular (deixe o WhatsApp do celular aberto, com a tela ligada)…");
    let ultimo = Date.now(), pendentes = false; const ini = Date.now();
    sock.ev.on("messaging-history.set", () => { ultimo = Date.now(); });
    sock.ev.on("connection.update", (u) => { if (u.receivedPendingNotifications) pendentes = true; });
    while (Date.now() - ini < 150000 && !(Date.now() - ini > 45000 && pendentes && Date.now() - ultimo > 20000)) await espera(2000);
    console.log("\nPronto! Número conectado. O serviço volta a funcionar sozinho em seguida.\n"); await espera(3000);
  }
  process.exit(ok ? 0 : 1);
}
// Diagnóstico da agenda: mostra quantos agendamentos de hoje a AppBarber devolve (sem nomes nem telefones).
if (process.argv.includes("--agenda")) {
  const { empresas = [], hoje } = await api("GET", null, "?acao=lembretes");
  let ip = "?"; try { ip = (await (await fetch("https://api.ipify.org")).text()).trim(); } catch { /* sem IP */ }
  console.log(`IP deste servidor: ${ip} · hoje: ${hoje}`);
  for (const e of empresas.filter((x) => x.clientes)) {
    try { const l = await agendaHoje(e, hoje); console.log(`${e.nome}: ${l.length} agendamento(s) com status Agendado hoje; ${blocos(l, hoje).length} lembrete(s) a enviar no dia.`); }
    catch (err) { console.log(`${e.nome}: ERRO ${err.message}`); }
  }
  process.exit(0);
}
// Relatório semanal da Sofia agora (sem esperar o domingo): gera, manda para o app e mostra aqui.
if (process.argv.includes("--sofia-relatorio")) {
  if (!SOFIA || !process.env.ANTHROPIC_API_KEY) { console.log("Falta a Sofia ou a chave da Anthropic (gbia-sofia-chave)."); process.exit(1); }
  const { empresas = [] } = await api("GET", null, "?acao=lembretes");
  const e = empresas.find((x) => x.sofia); if (!e) { console.log("A atendente IA não está ligada no app."); process.exit(1); }
  const Anthropic = await SOFIA.carregarSDK(DIR, log), client = new Anthropic();
  const rel = await SOFIA.gerarRelatorio({ client, modelo: e.sofia.modelo || SOFIA.MODELO_PADRAO, registros: SOFIA.lerRegistros(DIR), notas: e.sofia.notas || "", nome: e.sofia.nome || "Sofia", barbearia: e.nome });
  await api("POST", { company_id: e.company_id, acao: "ia_report", relatorio: rel });
  console.log(JSON.stringify(rel, null, 2)); console.log("\nRelatório enviado para o app (Integração › Atendente IA).");
  process.exit(0);
}
// Conversa com a Sofia no terminal: usa a AppBarber de verdade para serviços e horários, mas não marca nem cancela nada.
if (process.argv.includes("--sofia")) {
  if (!SOFIA) process.exit(1);
  if (!process.env.ANTHROPIC_API_KEY) { console.log("Falta a chave da Anthropic. Rode: gbia-sofia-chave"); process.exit(1); }
  const { empresas = [] } = await api("GET", null, "?acao=lembretes");
  const e = empresas.find((x) => x.sofia && x.appbarber) || empresas.find((x) => x.sofia_teste && x.appbarber) || empresas.find((x) => x.appbarber);
  if (!e) { console.log("Nenhuma barbearia com a AppBarber ligada."); process.exit(1); }
  e.sofia = e.sofia || e.sofia_teste; // o teste usa o nome, o modelo e as informações do app mesmo com a Sofia desligada
  const Anthropic = await SOFIA.carregarSDK(DIR, log), client = new Anthropic();
  const s = e.sofia || {}, modelo = s.modelo || SOFIA.MODELO_PADRAO;
  const ab = SOFIA.ferramentasAppBarber({ cfg: e.appbarber, creditos: (n, z) => api("POST", { company_id: e.company_id, acao: "ab_uso", creditos: n, ...(z ? { sem_saldo: true } : {}) }).catch(() => {}) });
  const artes = Array.isArray(s.artes) ? s.artes.filter((a) => a && a.url && a.nome) : [];
  const sistema = SOFIA.promptSistema({ nome: s.nome || "Sofia", barbearia: e.nome, notas: s.notas || "", brand: e.brand, artes, horario: e.horario, upsell: s.upsell || [], equipe: (e.barbers || []).map((b) => b.name).filter(Boolean), aniversario: (e.aniversario && e.aniversario.texto) || "" });
  const conv = { mensagens: [] }, stats = { agendados: 0, remarcados: 0, cancelados: 0, recepcao: 0 };
  const fone = arg("--fone") ? SOFIA.normFone(arg("--fone")) : "";
  const ctx = { ab, fone, stats, simular: true, artes, falha: (t) => console.log("  [falha: " + t + "]"), registro: (t) => console.log("  [" + t + "]"), pendencia: (t) => console.log("  [recepção: " + t + "]") };
  console.log(`Teste da ${s.nome || "Sofia"} (${modelo}) — ${e.nome}. Nada é marcado de verdade. Escreva como cliente; "sair" para terminar.\n`);
  const rl = (await import("node:readline")).createInterface({ input: process.stdin });
  let total = 0; process.stdout.write("Você: ");
  for await (const linha of rl) {
    if (/^sair$/i.test(linha.trim())) break;
    if (!linha.trim()) { process.stdout.write("Você: "); continue; }
    const cad = conv.mensagens.length ? "" : (await SOFIA.verificarCadastro(ab, fone, conv)) + "\n";
    if (cad) console.log("  " + cad.trim());
    conv.mensagens.push({ role: "user", content: SOFIA.agoraTexto(fone) + "\n" + cad + linha });
    const r = await SOFIA.rodada({ client, modelo, sistema, conv, ctx }).catch((err) => ({ texto: "[erro: " + err.message + "]", gasto: 0 }));
    total += r.gasto; console.log(`${s.nome || "Sofia"}: ${r.texto}\n  (custo até agora ≈ US$ ${total.toFixed(3)})\n`); process.stdout.write("Você: ");
  }
  process.exit(0);
}
if (arg("--teste") !== null) {
  if (!existsSync(AUTH)) { console.log(`Conecte o número primeiro: ${CMD}`); process.exit(1); }
  await conectar(); await enviar(arg("--teste"), CLI ? "Teste do Gestão Barber IA: o lembrete de agendamento dos clientes está funcionando. ✅" : "Teste do Gestão Barber IA: os lembretes do checklist no WhatsApp estão funcionando. ✅");
  console.log("Mensagem de teste enviada."); await espera(2000); process.exit(0);
}
log(`Lembretes no WhatsApp ${VERSAO} iniciado (número da ${CLI ? "agenda dos clientes" : "equipe"}).`);
// WhatsApp de cada empresa conectado pelo app (QR code na tela): roda no serviço dos clientes (um só por servidor;
// é o que atende na hora o botão "Atualizar servidor agora").
if (CLI && !process.env.GBIA_SEM_EMPRESAS_WA) {
  try {
    if (!existsSync(join(DIR, "empresas-wa.mjs"))) { const r = await fetch(`${SITE}/integracoes/servidor/empresas-wa.mjs?v=${Date.now()}`, { cache: "no-store" }); const t = r.ok ? await r.text() : ""; if (t.length > 1000) writeFileSync(join(DIR, "empresas-wa.mjs"), t); }
    const EW = await import("./empresas-wa.mjs");
    EW.iniciarEmpresasWa({ dir: DIR, log, api, baileys: await import("baileys"), pino });
  } catch (e) { log("WhatsApp das empresas indisponível: " + e.message); }
}
if (!CLI) {
  if (existsSync(join(AUTH, "creds.json"))) conectar().then((ok) => { if (ok) avisarConectado = true; });
  else log(`Sem número conectado: rode ${CMD} no servidor.`);
}
// Números dos clientes conectados neste servidor (todas as unidades): a Sofia de uma unidade não responde a outra.
function numerosDoServidor() {
  const l = [join(RAIZ, "meu-numero.json")];
  try { for (const d of readdirSync(RAIZ)) if (d.startsWith("unidade-")) l.push(join(RAIZ, d, "meu-numero.json")); } catch { /* sem pastas */ }
  const set = new Set(); for (const f of l) { try { const n = so(JSON.parse(readFileSync(f, "utf8")).numero); if (n.length >= 10) set.add(n); } catch { /* ainda não conectou */ } }
  return set;
}
// Processo de cada unidade com WhatsApp próprio: copia os programas para a pasta dela e mantém rodando.
const filhos = new Map();
let proprias = new Set(); // unidades com WhatsApp próprio: o QR code delas é do processo de cada uma, nunca deste
function unidadesProprias(empresas) {
  for (const e of empresas.filter((x) => x.numeroProprio)) {
    const f = filhos.get(e.company_id); if (f && (f.exitCode === null || Date.now() - f.em < 60000)) continue;
    const d = join(DIR, "unidade-" + e.company_id.replace(/[^0-9a-f-]/gi, ""));
    try {
      mkdirSync(d, { recursive: true });
      for (const n of ["whatsapp.mjs", "sofia.mjs", "trafego.mjs"]) if (existsSync(join(DIR, n))) copyFileSync(join(DIR, n), join(d, n));
      if (!existsSync(join(d, "node_modules"))) symlinkSync(join(DIR, "node_modules"), join(d, "node_modules"), "dir");
      const nome = e.unidade || e.nome, p = spawn(process.execPath, [join(d, "whatsapp.mjs")], { cwd: d, stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, WA_PAPEL: "clientes", WA_SESSAO: "principal", WA_EMPRESA: e.company_id, GBIA_SEM_EMPRESAS_WA: "1" } });
      const pre = (b) => process.stdout.write(String(b).replace(/^(?=.)/gm, `[${nome}] `));
      p.stdout.on("data", pre); p.stderr.on("data", pre);
      p.on("exit", (c) => log(`WhatsApp próprio da ${nome}: processo parou (código ${c}); volta em 1 minuto.`));
      p.em = Date.now(); filhos.set(e.company_id, p); log(`WhatsApp próprio da ${nome}: processo iniciado.`);
    } catch (err) { log(`WhatsApp próprio da ${nome || e.company_id}: ${err.message}`); filhos.set(e.company_id, { exitCode: 1, em: Date.now() }); }
  }
}
// Conectar o número dos clientes pelo app: confere a cada 15 s se alguém tocou em "Conectar pelo QR code" na tela da Sofia.
async function qrLaco() {
  for (;;) {
    await espera(15000);
    try {
      const { pedidos = [] } = await api("GET", null, "?acao=cl_qr_lista");
      const meus = pedidos.filter((p) => empresasConhecidas.includes(p.company_id) && !proprias.has(p.company_id));
      if (qrApp) {
        if (!meus.some((p) => p.company_id === qrApp.cid)) { log("Conectar pelo app: cancelado."); qrApp = null; geracao++; try { if (sock) sock.end(undefined); } catch { /* já fechado */ } aberto = false; }
        continue;
      }
      const p = meus.find((x) => x.cl_qr_estado === "pedido");
      for (const x of meus.filter((y) => y.cl_qr_estado === "qr")) await api("POST", { company_id: x.company_id, acao: "cl_qr_evento", tipo: "expirou", msg: "O servidor reiniciou enquanto o QR code estava na tela. Toque em Conectar de novo." }).catch(() => {});
      if (!p) continue;
      log(`Conectar pelo app: gerando o QR code do ${NUMERO === "principal" ? "WhatsApp principal" : "2º chip"}.`);
      qrApp = { cid: p.company_id, qrs: 0 }; geracao++;
      if (sock) { try { sock.end(undefined); } catch { /* já fechado */ } }
      aberto = false; saiu = false; rmSync(AUTH, { recursive: true, force: true });
      conectar({ app: p.company_id }).catch((e) => { log("Conectar pelo app: " + e.message); qrApp = null; });
    } catch { /* sem internet: tenta de novo */ }
  }
}
if (CLI) qrLaco();
// Parada do serviço (reinício, instalador, atualização): grava as conversas da Sofia antes de sair.
for (const sinal of ["SIGTERM", "SIGINT"]) process.on(sinal, () => { try { if (sofia && sofia.salvar) sofia.salvar(); } catch { /* sai assim mesmo */ } try { if (SOFIA && SOFIA.gravarCacheAB) SOFIA.gravarCacheAB(DIR); } catch { /* idem */ } process.exit(0); });
for (;;) {
  await ciclo().catch((e) => log("ERRO no ciclo: " + e.message));
  if (saiu) { await espera(600000); continue; }
  await espera(120000);
}
