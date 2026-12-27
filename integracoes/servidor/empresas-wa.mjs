// Gestão Salão IA — WhatsApp de cada empresa conectado pelo app (QR code na tela de Integração & API).
// Roda dentro do serviço de WhatsApp do servidor (gbia-whatsapp), que carrega este arquivo e o atualiza junto.
// Para cada empresa que pediu a conexão no app: abre uma sessão própria (pasta sessoes-empresas/<empresa>),
// manda o QR code para o app, avisa quando conectou e envia os códigos e as confirmações da agenda online.
// Não guarda as conversas: das mensagens recebidas, só as respostas curtas ao pedido de confirmação (1, 2, sim…) vão para o app.
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";

export const EMPRESAS_WA_VERSAO = "1.1";

export function iniciarEmpresasWa({ dir, log, api, baileys, pino }) {
  const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, isJidBroadcast } = baileys;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const so = (t) => String(t || "").replace(/\D/g, "");
  const base = join(dir, "sessoes-empresas");
  const pastaDe = (cid) => join(base, cid.replace(/[^0-9a-f-]/gi, ""));
  const S = new Map(); // empresa -> { sock, aberto, geracao, qrModo, nome }
  const evento = (cid, tipo, extra = {}) => api("POST", { company_id: cid, acao: "wa_app_evento", tipo, ...extra }).catch(() => {});
  let versaoWa = null;

  async function abrir(cid, nome, qrModo) {
    const s = S.get(cid) || { geracao: 0 }; S.set(cid, s);
    const minha = ++s.geracao; s.qrModo = qrModo; s.nome = nome; s.aberto = false; s.qrs = 0;
    if (s.sock) { try { s.sock.end(undefined); } catch { /* já fechado */ } s.sock = null; }
    mkdirSync(pastaDe(cid), { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(pastaDe(cid));
    if (!versaoWa) versaoWa = (await fetchLatestBaileysVersion().catch(() => ({ version: undefined }))).version;
    const sock = makeWASocket({ auth: state, version: versaoWa, logger: pino({ level: "silent" }), browser: Browsers.ubuntu("Gestão Salão IA"), markOnlineOnConnect: false,
      syncFullHistory: false, shouldSyncHistoryMessage: () => false,
      shouldIgnoreJid: (jid) => !!jid && (jid === "status@broadcast" || (isJidBroadcast ? isJidBroadcast(jid) : /@broadcast$/.test(jid))) });
    s.sock = sock;
    sock.ev.on("creds.update", saveCreds);
    // Resposta da cliente ao pedido de confirmação: "1"/"sim" confirma, "2"/"cancelar" cancela (o app decide e responde).
    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify" || minha !== s.geracao) return;
      for (const m of messages || []) {
        try {
          const k = m.key || {}; if (k.fromMe) continue;
          const jid = [k.remoteJidAlt, k.senderPn, k.remoteJid].find((j) => typeof j === "string" && /@s\.whatsapp\.net$/.test(j)); if (!jid) continue;
          const msg = m.message || {}, texto = String(msg.conversation || (msg.extendedTextMessage && msg.extendedTextMessage.text) || "").trim();
          if (!texto || texto.length > 40 || !/^\s*(1|2|sim|s|ok|n[aã]o|confirmo|confirmado|confirmada|confirmar|confirma|cancelar|cancela|cancelo|pode confirmar|sim confirmo|n[aã]o posso|n[aã]o vou poder)[\s!.,👍🙏😊❤️]*$/iu.test(texto)) continue;
          const r = await api("POST", { company_id: cid, acao: "wa_app_resposta", fone: so(jid.split("@")[0].split(":")[0]), texto });
          if (r && r.acao && r.acao !== "ignorada" && r.acao !== "sem_horario") log(`WhatsApp da ${s.nome}: resposta à confirmação (${r.acao}).`);
        } catch (err) { log("WhatsApp das empresas: resposta não lida: " + err.message); }
      }
    });
    sock.ev.on("connection.update", async (u) => {
      if (minha !== s.geracao) return;
      if (u.qr) {
        if (!s.qrModo) { // sessão salva que perdeu a validade: precisa de QR novo, pedido pelo app
          s.aberto = false; try { sock.end(undefined); } catch { /* */ } s.sock = null; S.delete(cid);
          await evento(cid, "desconectado", { msg: "O WhatsApp pediu para conectar de novo. Toque em Conectar WhatsApp e leia o QR code." }); return;
        }
        s.qrs++; await evento(cid, "qr", { qr: u.qr }); log(`WhatsApp da ${nome}: QR code ${s.qrs} enviado ao app.`);
      }
      if (u.connection === "open") {
        s.aberto = true; s.qrModo = false; const numero = so(String((sock.user && sock.user.id) || "").split(":")[0].split("@")[0]);
        await evento(cid, "conectado", { numero }); log(`WhatsApp da ${nome} conectado.`);
      }
      if (u.connection === "close") {
        s.aberto = false; const code = u.lastDisconnect && u.lastDisconnect.error && u.lastDisconnect.error.output && u.lastDisconnect.error.output.statusCode;
        if (code === DisconnectReason.loggedOut) {
          rmSync(pastaDe(cid), { recursive: true, force: true }); s.sock = null; S.delete(cid);
          if (!s.saindo) await evento(cid, "desconectado", { msg: "O WhatsApp foi desconectado no celular (Aparelhos conectados). Toque em Conectar WhatsApp para ligar de novo." });
          log(`WhatsApp da ${nome}: desconectado no celular.`); return;
        }
        if (code === DisconnectReason.restartRequired) { abrir(cid, nome, false).catch((e) => log(`WhatsApp da ${nome}: ${e.message}`)); return; }
        if (s.qrModo) { // QR não lido a tempo
          s.sock = null; S.delete(cid); rmSync(pastaDe(cid), { recursive: true, force: true });
          await evento(cid, "expirou"); log(`WhatsApp da ${nome}: QR code venceu sem ser lido.`); return;
        }
        log(`WhatsApp da ${nome}: conexão caiu (${code || "?"}); tentando de novo em 30 s.`);
        await espera(30000); if (minha === s.geracao && S.get(cid) === s) abrir(cid, nome, false).catch((e) => log(`WhatsApp da ${nome}: ${e.message}`));
      }
    });
  }

  async function sair(cid) {
    const s = S.get(cid);
    if (s && s.sock) { s.saindo = true; s.geracao++; try { await s.sock.logout(); } catch { /* sem conexão */ } try { s.sock.end(undefined); } catch { /* */ } }
    S.delete(cid); rmSync(pastaDe(cid), { recursive: true, force: true });
    await evento(cid, "saiu"); log("WhatsApp de uma empresa desconectado pelo app.");
  }

  async function enviar(sock, numero, texto) {
    const n = so(numero), cand = n.length <= 11 ? "55" + n : n;
    // Celular do Brasil registrado com ou sem o 9 da frente: tenta os dois; se a consulta falhar, manda mesmo assim.
    const alt = /^55\d{2}9\d{8}$/.test(cand) ? cand.slice(0, 4) + cand.slice(5) : /^55\d{2}[6-9]\d{7}$/.test(cand) ? cand.slice(0, 4) + "9" + cand.slice(4) : "";
    let r = null, falha = "";
    for (const c of [cand, alt].filter(Boolean)) {
      try { const [x] = await sock.onWhatsApp(c); if (x && x.exists) { r = x; break; } } catch (err) { falha = String((err && err.message) || err); }
    }
    if (!r && falha) r = { jid: cand + "@s.whatsapp.net", exists: true };
    if (!r || !r.exists) throw new Error("número sem WhatsApp" + (alt ? " (com e sem o 9)" : ""));
    await sock.sendPresenceUpdate("composing", r.jid).catch(() => {});
    await espera(1500 + Math.random() * 1500);
    await sock.sendPresenceUpdate("paused", r.jid).catch(() => {});
    await sock.sendMessage(r.jid, { text: texto });
  }

  // Lista do app a cada 15 s: novos pedidos de QR, pedidos de desconectar e as sessões a manter.
  async function lista() {
    for (;;) {
      try {
        const { empresas = [] } = await api("GET", null, "?acao=wa_app_lista");
        const vistos = new Set();
        for (const e of empresas) {
          const cid = e.company_id; if (!/^[0-9a-f-]{36}$/i.test(cid)) continue; vistos.add(cid);
          const s = S.get(cid);
          if (e.estado === "sair") { await sair(cid); continue; }
          if (e.estado === "pedido" && !(s && s.qrModo)) { rmSync(pastaDe(cid), { recursive: true, force: true }); await abrir(cid, e.nome, true); continue; }
          if (e.estado === "qr" && !s) { await evento(cid, "expirou"); continue; } // servidor reiniciou com o QR na tela
          if (e.estado === "conectado" && !s && existsSync(join(pastaDe(cid), "creds.json"))) await abrir(cid, e.nome, false);
          else if (e.estado === "conectado" && !s) await evento(cid, "desconectado", { msg: "A conexão do WhatsApp se perdeu no servidor. Toque em Conectar WhatsApp e leia o QR code de novo." });
        }
        // Empresa que não está mais na lista (desligou pelo app): fecha a sessão.
        for (const [cid, s] of S) if (!vistos.has(cid)) { s.geracao++; try { s.sock && s.sock.end(undefined); } catch { /* */ } S.delete(cid); }
      } catch (err) { log("WhatsApp das empresas: " + err.message); await espera(15000); }
      await espera(15000);
    }
  }

  // Códigos e confirmações da agenda online de cada empresa conectada.
  async function saida() {
    for (;;) {
      const ids = [...S].filter(([, s]) => s.aberto).map(([cid]) => cid);
      if (!ids.length) { await espera(5000); continue; }
      try {
        const r = await api("GET", null, `?acao=saida_espera&empresas=${encodeURIComponent(ids.join(","))}`);
        for (const x of r.mensagens || []) {
          const s = S.get(x.company_id); let ok = false;
          try { if (!s || !s.aberto || !s.sock) throw new Error("WhatsApp desconectado"); await enviar(s.sock, x.fone, x.texto); ok = true; log(`WhatsApp da ${s.nome}: mensagem da agenda online enviada (final ${String(x.fone).slice(-4)}).`); }
          catch (err) { log("WhatsApp das empresas: não enviada: " + err.message); }
          await api("POST", { company_id: x.company_id, acao: "saida_ok", id: x.id, ok }).catch(() => {});
        }
      } catch (err) { log("WhatsApp das empresas: " + err.message); await espera(15000); }
    }
  }

  mkdirSync(base, { recursive: true });
  log(`WhatsApp das empresas (pelo app) ${EMPRESAS_WA_VERSAO} ligado.`);
  lista(); saida();
}
