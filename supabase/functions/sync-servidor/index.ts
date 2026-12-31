// Gestão Barber IA — usada só pelo servidor de sincronização (IP fixo).
// Authorization: Bearer <SYNC_TOKEN>  (segredo da função no Supabase; nunca vai para o app)
// GET  → lista as barbearias com sincronização automática ligada e assinatura em dia.
// GET ?acao=lembretes → dados do dia para os lembretes no WhatsApp.
// POST { company_id, acao: 'wa_status' | 'cl_status' | 'fb_status' | 'wb_status' | 'rt_status' | 'bd_status' | 'ia_status', status } → grava o estado dos lembretes (equipe | clientes).
// GET ?acao=totem_espera&empresas=id1,id2 → espera até ~50 s por pedidos novos do totem da recepção e os devolve.
// POST { company_id, acao: 'totem_resposta', id, ok, resposta } → grava a resposta de um pedido do totem.
// POST { company_id, acao: 'ab_servicos', lista } → grava os serviços da AppBarber (para o app sugerir nas ofertas).
// POST { company_id, acao: 'ia_report', relatorio } → grava o relatório semanal da Sofia.
// POST { company_id, creditos, sem_saldo } (com qualquer ação, ou acao: 'ab_uso') → soma as consultas gastas na AppBarber.
// POST → { company_id, ok, mensagem } grava o resultado da última sincronização.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function igual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- Avisos pelo WhatsApp do salão (conectado por QR code no app) ----------
// Confirmação de presença na véspera e lembrete antes do horário, lidos da agenda do sistema e postos na fila wa_saida
// (a mesma do código do web app). Cada horário recebe cada aviso uma vez só (aviso_conf_em / aviso_lemb_em).
const SP = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(d).replace(",", ""); // "2026-12-10 14:05"
const DIAS_SEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const somaDiaIso = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const horaTxt = (hm: string) => { const [h, m] = hm.split(":"); return Number(h) + "h" + (m === "00" ? "" : m); };
const sorteia = (t: string) => { const v = t.split(/\n\s*-{3,}\s*\n/).map((x) => x.trim()).filter(Boolean); return v[Math.floor(Math.random() * v.length)] || ""; };
const CONF_PADRAO = "{Saudacao}, {cliente}! 😊\nPassando para confirmar seu horário de *{dia} às {hora}* com {profissional} ({servico}) aqui na {barbearia}.";
const CONF_RESP = "\n\nResponda *1* para confirmar ou *2* se precisar cancelar.";
const LEMB_PADRAO = "Olá, {cliente}! 👋 Passando para lembrar do seu horário hoje às {hora} com {profissional} ({servico}) na {barbearia}.\n\nTe esperamos! ✨ Se não puder vir, avise para liberarmos o horário.";
const ultimoAviso = new Map<string, number>();

const ultimoFin = new Map<string, number>();
async function sha256(t: string) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
async function avisosProprios(db: any, ids: string[]) {
  const agora = new Date(), agoraSP = SP(agora), hojeIso = agoraSP.slice(0, 10), hm = agoraSP.slice(11, 16);
  for (const cid of ids) {
    if (Date.now() - (ultimoAviso.get(cid) || 0) < 60000) continue; ultimoAviso.set(cid, Date.now());
    const { data: i } = await db.from("integrations").select("wa_app_estado, cf_on, cf_hour, cf_text, cl_on, cl_lead, cl_lead_pm, cl_pm_from, cl_text, wa_limites").eq("company_id", cid).maybeSingle();
    if (!i || i.wa_app_estado !== "conectado" || (!i.cf_on && !i.cl_on)) continue;
    // Número restringido pelo WhatsApp (não pode iniciar conversas): nada automático até wa_limites.restrito_ate.
    if (i.wa_limites && i.wa_limites.restrito_ate && Date.parse(i.wa_limites.restrito_ate) > Date.now()) continue;
    const { data: co } = await db.from("companies").select("name, settings").eq("id", cid).maybeSingle();
    const fechados: number[] = Array.isArray(co?.settings?.ocup?.closed) ? co.settings.ocup.closed.map(Number) : [];
    const { data: bs } = await db.from("barbers").select("id, name").eq("company_id", cid);
    const nomeB = new Map((bs || []).map((b: any) => [String(b.id), String(b.name || "").split(" ")[0]]));
    const { data: cfgE } = await db.from("ag_config").select("endereco").eq("company_id", cid).maybeSingle(), ender = String(cfgE?.endereco || "").trim();
    // Profissional que veio de outra unidade da mesma barbearia há pouco (até 60 dias): o cliente que já era de lá (horário
    // passado da AppBarber da outra unidade ou visitas lá) recebe no aviso onde ele atende agora.
    const mudou = new Set<string>(); let unAqui = "", irmIds: string[] = [];
    { const nn = (s: string) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
      const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", cid).eq("role", "gestor").eq("status", "ativo");
      const { data: irm } = (donos || []).length ? await db.from("company_members").select("company_id").eq("role", "gestor").eq("status", "ativo").in("user_id", (donos || []).map((d: any) => d.user_id)) : { data: [] as any[] };
      irmIds = [...new Set((irm || []).map((x: any) => x.company_id))].filter((x) => x !== cid);
      if (irmIds.length) {
        const [{ data: bAqui }, { data: bLa }] = await Promise.all([db.from("barbers").select("id, name, active, created_at").eq("company_id", cid), db.from("barbers").select("name").in("company_id", irmIds).eq("active", false)]);
        const inLa = new Set((bLa || []).map((b: any) => nn(b.name)));
        for (const b of bAqui || []) if (b.active && inLa.has(nn(b.name)) && Date.now() - new Date(b.created_at).getTime() < 60 * 86400000) mudou.add(String(b.id));
        unAqui = String(co?.settings?.unidadeNome || "").trim();
      } }
    const avisoMud = async (a: any, texto: string) => {
      if (!mudou.has(String(a.barber_id)) || !unAqui) return texto;
      let antigo = /Passado da AppBarber/i.test(String(a.obs || "")) || a.origem === "appbarber";
      if (!antigo) { const d = String(a.cliente_fone || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, ""), k = d.length === 11 ? d.slice(0, 2) + d.slice(3) : d;
        if (k.length === 10) { const { data: hx } = await db.from("ag_historico_ext").select("fone_key").in("company_id", irmIds).eq("fone_key", k).limit(1); antigo = !!(hx || []).length; } }
      if (!antigo) return texto;
      return texto + `\n\n📍 Atenção: ${nomeB.get(String(a.barber_id)) || "o profissional"} agora atende na nossa unidade ${unAqui}${ender && !texto.includes(ender) ? `: ${ender}` : ender ? " (endereço acima)" : ""}.`;
    };
    let nConf = 0, nLemb = 0; const h = Number(hm.slice(0, 2)), saud = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
    const montar = (t: string, a: any, diaTxt: string) => { const ini = SP(new Date(a.inicio)); return t.replace(/\{Saudacao\}/g, saud).replace(/\{cliente\}/g, String(a.cliente_nome || "").split(" ")[0] || "tudo bem")
      .replace(/\{dia\}/g, diaTxt).replace(/\{hora\}/g, horaTxt(ini.slice(11, 16))).replace(/\{profissional\}/g, nomeB.get(String(a.barber_id)) || "a profissional")
      .replace(/\{servico\}/g, (a.servicos || []).map((x: any) => x.nome).filter(Boolean).join(" + ") || "atendimento").replace(/\{barbearia\}/g, co?.name || "")
      .replace(/\{endereco\}/g, ender).replace(/^[ \t]*📍?[ \t]*$\n?/gm, "").replace(/\n{3,}/g, "\n\n"); };
    // Outros horários da mesma cliente no mesmo dia viram uma mensagem só (ex.: 9h, 9h15 e 9h30 seguidos).
    const juntar = async (a: any, col: string, status: string[]) => {
      const d = SP(new Date(a.inicio)).slice(0, 10);
      const { data: irmaos } = await db.from("ag_agendamentos").update({ [col]: agora.toISOString() }).eq("company_id", cid).eq("cliente_fone", a.cliente_fone).in("status", status).is(col, null)
        .gte("inicio", d + "T00:00:00-03:00").lte("inicio", d + "T23:59:59-03:00").select("inicio, servicos");
      const todos = [a, ...(irmaos || [])].sort((x: any, y: any) => (x.inicio < y.inicio ? -1 : 1)), nomes: string[] = [];
      for (const t of todos) for (const sv of t.servicos || []) if (sv && sv.nome && !nomes.includes(sv.nome)) nomes.push(sv.nome);
      return { ...todos[0], servicos: nomes.map((nome) => ({ nome })) };
    };
    const fila = async (a: any, texto: string) => { const fone = String(a.cliente_fone || "").replace(/\D/g, ""); if (fone.length < 10 || !texto) return; await db.from("wa_saida").insert({ company_id: cid, fone, texto: texto.slice(0, 2000), origem: "aviso" }); vagas--; };
    // Freio por hora (integrations.wa_limites.hora, número em aquecimento): lembretes e confirmações da última hora
    // contam no limite; códigos do web app e avisos para a equipe não contam. O que passar fica para o próximo minuto.
    const limHora = Math.round(Number(i.wa_limites && i.wa_limites.hora)) || 0;
    let vagas = 9999;
    if (limHora > 0) {
      // Só os avisos automáticos (lembrete/confirmação) contam; mensagens avulsas mandadas à parte não.
      const { data: ult } = await db.from("wa_saida").select("texto").eq("company_id", cid).eq("origem", "aviso").gte("criado_em", new Date(Date.now() - 3600000).toISOString()).neq("status", "erro").limit(500);
      vagas = limHora - (ult || []).length;
      if (vagas <= 0) continue;
    }
    // Lembrete antes do horário (vem antes da confirmação: no limite por hora, ele tem prioridade). Manhã e tarde podem ter antecedências diferentes, das 7h às 21h. Não manda para quem marcou há menos de 30 min.
    if (i.cl_on && hm >= "07:00" && hm <= "21:00") {
      const lead = Math.max(15, Number(i.cl_lead) || 60), leadPm = Number(i.cl_lead_pm) || lead, desde = /^\d{2}:\d{2}$/.test(i.cl_pm_from || "") ? i.cl_pm_from : "13:00";
      const { data: alvo } = await db.from("ag_agendamentos").select("id, inicio").eq("company_id", cid).in("status", ["agendado", "confirmado"]).is("aviso_lemb_em", null)
        .gt("inicio", new Date(Date.now() + 5 * 60000).toISOString()).lte("inicio", new Date(Date.now() + Math.max(lead, leadPm) * 60000).toISOString()).lt("criado_em", new Date(Date.now() - 30 * 60000).toISOString()).order("inicio").limit(40);
      for (const x of alvo || []) {
        if (vagas <= 0) break;
        const ini = SP(new Date(x.inicio)), l = ini.slice(11, 16) >= desde ? leadPm : lead;
        if (new Date(x.inicio).getTime() - Date.now() > l * 60000 || ini.slice(0, 10) !== hojeIso) continue;
        const { data: a } = await db.from("ag_agendamentos").update({ aviso_lemb_em: agora.toISOString() }).eq("id", x.id).is("aviso_lemb_em", null).select("inicio, cliente_nome, cliente_fone, barber_id, servicos, obs, origem").maybeSingle();
        if (a) { Object.assign(a, await juntar(a, "aviso_lemb_em", ["agendado", "confirmado"])); await fila(a, await avisoMud(a, montar(sorteia(i.cl_text || LEMB_PADRAO), a, "hoje"))); nLemb++; }
      }
      if (nLemb) await db.from("integrations").update({ cl_status: `ok: pelo WhatsApp do salão · último lembrete às ${hm}`, cl_status_at: agora.toISOString() }).eq("company_id", cid);
    }
    // Confirmação na véspera, a partir da hora escolhida e até 20h30, em dia aberto (horários depois de dias fechados saem junto).
    const hoje = new Date(hojeIso + "T12:00:00Z").getUTCDay();
    if (i.cf_on && hm >= (/^\d{2}:\d{2}$/.test(i.cf_hour || "") ? i.cf_hour : "17:00") && hm <= "20:30" && !fechados.includes(hoje)) {
      let fimIso = somaDiaIso(hojeIso, 1); for (let k = 0; k < 6 && fechados.includes(new Date(fimIso + "T12:00:00Z").getUTCDay()); k++) fimIso = somaDiaIso(fimIso, 1);
      const { data: alvo } = await db.from("ag_agendamentos").select("id").eq("company_id", cid).eq("status", "agendado").is("aviso_conf_em", null)
        .gte("inicio", somaDiaIso(hojeIso, 1) + "T00:00:00-03:00").lte("inicio", fimIso + "T23:59:59-03:00").lt("criado_em", new Date(Date.now() - 3 * 3600000).toISOString()).order("inicio").limit(80);
      // Número em aquecimento (limite por hora): uma confirmação por vez, espalhadas até 20h30 (intervalo de 6 a 30 min,
      // conforme quantas faltam), em vez de todas de uma vez na hora marcada.
      let maxConf = 9999;
      if (limHora > 0 && (alvo || []).length) {
        const { data: ultC } = await db.from("ag_agendamentos").select("aviso_conf_em").eq("company_id", cid).gte("aviso_conf_em", hojeIso + "T00:00:00-03:00").order("aviso_conf_em", { ascending: false }).limit(1);
        const resta = Math.max(10, (20 * 60 + 30) - (Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))));
        const gap = Math.min(30, Math.max(6, Math.floor(resta / (alvo || []).length))) * 60000;
        const ult = ultC && ultC[0] ? Date.parse(ultC[0].aviso_conf_em) : 0;
        maxConf = Date.now() - ult >= gap ? 1 : 0;
      }
      for (const x of alvo || []) {
        if (vagas <= 0 || nConf >= maxConf) break;
        const { data: a } = await db.from("ag_agendamentos").update({ aviso_conf_em: agora.toISOString() }).eq("id", x.id).is("aviso_conf_em", null).select("inicio, cliente_nome, cliente_fone, barber_id, servicos, obs, origem").maybeSingle();
        if (!a) continue; Object.assign(a, await juntar(a, "aviso_conf_em", ["agendado"])); const d = SP(new Date(a.inicio)).slice(0, 10), wd = new Date(d + "T12:00:00Z").getUTCDay();
        const dm = `${d.slice(8, 10)}/${d.slice(5, 7)}`, diaTxt = d === somaDiaIso(hojeIso, 1) ? `amanhã (${DIAS_SEM[wd]}, ${dm})` : `${DIAS_SEM[wd]} (${dm})`;
        await fila(a, (await avisoMud(a, montar(sorteia(i.cf_text || CONF_PADRAO), a, diaTxt))) + CONF_RESP); nConf++;
      }
      if (nConf) await db.from("integrations").update({ cf_status: `ok: pelo WhatsApp do salão · ${nConf} pedido(s) de confirmação enviados às ${hm}`, cf_status_at: agora.toISOString() }).eq("company_id", cid);
    }
  }
}
// Resposta da cliente ao pedido de confirmação (1 = confirma, 2 = cancela). Qualquer outra resposta fica para o salão ler no celular.
async function respostaPropria(db: any, cid: string, foneIn: string, textoIn: string) {
  const t = String(textoIn || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[!.,👍🙏😊❤️]+/gu, " ").trim();
  const sim = /^(1|sim|s|confirmo|confirmado|confirmada|confirmar|confirma|ok|pode confirmar|sim confirmo)$/.test(t), nao = /^(2|cancelar|cancela|cancelo|nao posso|nao vou poder|nao)$/.test(t);
  if (!sim && !nao) return { acao: "ignorada" };
  const f = String(foneIn || "").replace(/\D/g, ""); if (f.length < 10) return { acao: "ignorada" };
  const { data: lst } = await db.from("ag_agendamentos").select("id, inicio, status, obs, cliente_nome, cliente_fone").eq("company_id", cid).in("status", ["agendado", "confirmado"])
    .not("aviso_conf_em", "is", null).gt("inicio", new Date().toISOString()).gte("aviso_conf_em", new Date(Date.now() - 3 * 86400000).toISOString()).order("inicio").limit(50);
  const a = (lst || []).find((x: any) => { const g = String(x.cliente_fone || "").replace(/\D/g, ""); return g.length >= 10 && (f.endsWith(g.slice(-10)) || g.endsWith(f.slice(-10))) && f.slice(-8) === g.slice(-8); });
  if (!a) return { acao: "sem_horario" };
  // A confirmação junta os horários do mesmo dia: a resposta vale para todos eles.
  const dia = SP(new Date(a.inicio)).slice(0, 10), ids = (lst || []).filter((x: any) => x.cliente_fone === a.cliente_fone && SP(new Date(x.inicio)).slice(0, 10) === dia).map((x: any) => x.id);
  const ini = SP(new Date(a.inicio)), quando = `${ini.slice(8, 10)}/${ini.slice(5, 7)} às ${horaTxt(ini.slice(11, 16))}`, nome = String(a.cliente_nome || "").split(" ")[0];
  const fila = (texto: string) => db.from("wa_saida").insert({ company_id: cid, fone: f, texto });
  if (sim) {
    await db.from("ag_agendamentos").update({ status: "confirmado", atualizado_em: new Date().toISOString() }).in("id", ids).eq("status", "agendado");
    await fila(`Obrigada, ${nome}! Seu horário de ${quando} está confirmado. Te esperamos! ✨`); return { acao: "confirmado" };
  }
  const { data: cfg } = await db.from("ag_config").select("slug, cancelar_horas").eq("company_id", cid).maybeSingle();
  const link = cfg?.slug ? `${(Deno.env.get("SITE_URL") || "https://gestaoperformance.vercel.app").replace(/\/$/, "")}/agendar/${cfg.slug}` : "";
  if (new Date(a.inicio).getTime() - Date.now() < (Number(cfg?.cancelar_horas) || 0) * 3600000) { await fila(`${nome}, como falta pouco para o seu horário, já avisei aqui no salão. Vamos te responder por aqui. 😊`); return { acao: "cancelar_perto" }; }
  for (const x of (lst || []).filter((y: any) => ids.includes(y.id))) await db.from("ag_agendamentos").update({ status: "cancelado", atualizado_em: new Date().toISOString(), obs: [String(x.obs || "").trim(), "Cancelado pela cliente no WhatsApp (resposta à confirmação)"].filter(Boolean).join(" · ").slice(0, 500) }).eq("id", x.id).in("status", ["agendado", "confirmado"]);
  await fila(`Tudo bem, ${nome}! Cancelei seu horário de ${quando}.${link ? `\nQuando quiser remarcar, é só escolher um novo horário aqui: ${link}` : ""}`); return { acao: "cancelado" };
}
// Ofertas no final do agendamento (upsell): até 6, só com texto e serviço preenchidos.
const upsellCfg = (i: any) => (Array.isArray(i.upsell) ? i.upsell : []).filter((o: any) => o && o.texto && o.servicos).slice(0, 6)
  .map((o: any) => ({ texto: String(o.texto).slice(0, 60), valor: Math.max(0, Math.min(9999, Number(o.valor) || 0)), servicos: String(o.servicos).slice(0, 160), quando: String(o.quando || "").slice(0, 120), semTempo: o.semTempo === true }));
// Relatório semanal da equipe (cada profissional recebe o dele; o dono recebe o resumo). teste = "Enviar teste para mim".
const semanalCfg = (i: any) => {
  const teste = !!(i.rs_teste_req && (!i.rs_teste_done || new Date(i.rs_teste_req) > new Date(i.rs_teste_done)));
  if (!i.rs_on && !teste) return null;
  const dono = String(i.fb_dono || i.bo_phone || i.ia_report_phone || "").replace(/\D/g, "").slice(0, 15);
  return { ligado: !!i.rs_on, dia: Math.max(0, Math.min(6, Number(i.rs_dia) || 0)), hora: /^\d{2}:\d{2}$/.test(i.rs_hora || "") ? i.rs_hora : "19:00", dono, teste: teste ? String(i.rs_teste_req) : "" };
};
// Configuração da Sofia (atendente IA) que vai para o servidor.
const sofiaCfg = (i: any) => ({ nome: String(i.ia_name || "Sofia").slice(0, 40), modelo: i.ia_model || "claude-sonnet-5-5", janelas: i.ia_hours || null, pausa: Number(i.ia_pause) || 60,
  notas: String(i.ia_notes || "").slice(0, 8000), avisar: String(i.ia_report_phone || "").replace(/\D/g, "").slice(0, 15), alerta: String(i.ia_alert_phone || "").replace(/\D/g, "").slice(0, 15), lider: String(i.fb_lider || "").replace(/\D/g, "").slice(0, 15), critica: String(i.fb_dono || "").replace(/\D/g, "").slice(0, 15), semanal: semanalCfg(i), nomes: i.names || {},
  // Artes (imagens) que a Sofia pode enviar, com a pergunta depois e o retorno de 15 minutos.
  upsell: upsellCfg(i),
  artes: (Array.isArray(i.ia_arts) ? i.ia_arts : []).filter((a: any) => a && a.url && a.nome).slice(0, 6)
    .map((a: any) => ({ nome: String(a.nome).slice(0, 60), url: String(a.url), quando: String(a.quando || "").slice(0, 200), pergunta: String(a.pergunta || "").slice(0, 300), retorno: String(a.retorno || "").slice(0, 300) })) });

// Previsão do faturamento do mês: realizado + para cada dia aberto que falta, o maior entre o valor já marcado na
// agenda e a média daquele dia da semana nas últimas 4 semanas (hoje: o maior entre o que já entrou e a média).
function previsaoMes(fatPorDia: Record<string, number>, agenda: Record<string, number>, hoje: string, fechados: number[]) {
  const [y, m] = hoje.split("-").map(Number), fim = new Date(Date.UTC(y, m, 0)).getUTCDate(), dow = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
  const add = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const media: Record<number, number> = {}, cont: Record<number, number> = {};
  for (let i = 1; i <= 28; i++) { const d = add(hoje, -i), v = fatPorDia[d] || 0; if (v > 0) { media[dow(d)] = (media[dow(d)] || 0) + v; cont[dow(d)] = (cont[dow(d)] || 0) + 1; } }
  for (const k of Object.keys(media)) media[Number(k)] = media[Number(k)] / cont[Number(k)];
  let real = 0, resto = 0, diasAbertos = 0;
  for (let dd = 1; dd <= fim; dd++) {
    const d = `${hoje.slice(0, 8)}${String(dd).padStart(2, "0")}`;
    if (d < hoje) { real += fatPorDia[d] || 0; continue; }
    if (fechados.includes(dow(d))) continue;
    diasAbertos++;
    const md = media[dow(d)] || 0;
    if (d === hoje) { const v = fatPorDia[d] || 0; real += v; resto += Math.max(0, Math.max(md, agenda[d] || 0) - v); }
    else resto += Math.max(md, agenda[d] || 0);
  }
  return { real, prev: real + resto, diasAbertos };
}
// Relatório mensal: números do mês (e do anterior) para a análise com IA que o servidor faz.
async function dadosDoMes(db: any, cid: string, ym: string) {
  const prim = (m: string) => m + "-01", ult = (m: string) => { const [y, mm] = m.split("-").map(Number); return new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10); };
  const ant = (() => { const [y, mm] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, mm - 2, 1)); return d.toISOString().slice(0, 7); })();
  const [{ data: co }, { data: bs }, { data: ent }, { data: ev }] = await Promise.all([
    db.from("companies").select("name, settings").eq("id", cid).maybeSingle(),
    db.from("barbers").select("id, name, active").eq("company_id", cid),
    db.from("entries").select("barber_id, date, data").eq("company_id", cid).gte("date", prim(ant)).lte("date", ult(ym)).limit(50000),
    db.from("ia_eventos").select("em, tipo, origem, valor, compareceu").eq("company_id", cid).gte("em", prim(ant) + "T00:00:00-03:00").lte("em", ult(ym) + "T23:59:59-03:00").limit(50000),
  ]);
  const nome = new Map((bs || []).map((b: any) => [String(b.id), b.name]));
  const resumo = (m: string) => {
    const t: any = { faturamento: 0, clientes: 0, planos: 0, produtos: 0, dias_com_movimento: 0 }, porB: Record<string, any> = {}, dias = new Set();
    for (const e of ent || []) { if (String(e.date).slice(0, 7) !== m) continue; const d = e.data || {}, f = Number(d.fat) || 0, c = Number(d.cli) || 0;
      t.faturamento += f; t.clientes += c; t.planos += Number(d.planos) || 0; t.produtos += Number(d.prod) || 0; if (f) dias.add(e.date);
      const k = nome.get(String(e.barber_id)) || "?"; porB[k] = porB[k] || { faturamento: 0, clientes: 0 }; porB[k].faturamento += f; porB[k].clientes += c; }
    t.dias_com_movimento = dias.size; t.ticket = t.clientes ? Math.round(t.faturamento / t.clientes * 100) / 100 : 0; t.faturamento = Math.round(t.faturamento);
    const evm = (ev || []).filter((x: any) => new Date(x.em).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 7) === m);
    const n = (f: (x: any) => boolean) => evm.filter(f).length, v = (f: (x: any) => boolean) => Math.round(evm.filter(f).reduce((a: number, x: any) => a + (Number(x.valor) || 0), 0));
    const ag = evm.filter((x: any) => x.tipo === "agendamento"), conf = ag.filter((x: any) => x.compareceu !== null && x.compareceu !== undefined);
    const porO: Record<string, any> = {}; for (const x of ag) { const o = x.origem || "whatsapp"; porO[o] = porO[o] || { agendamentos: 0, valor: 0 }; porO[o].agendamentos++; porO[o].valor += Number(x.valor) || 0; }
    const atendente = { conversas: n((x) => x.tipo === "conversa"), agendamentos: ag.length, valor_agendado: v((x) => x.tipo === "agendamento"), compareceram_pct: conf.length ? Math.round(conf.filter((x: any) => x.compareceu).length / conf.length * 100) : null,
      adicionais: n((x) => x.tipo === "adicional"), para_recepcao: n((x) => x.tipo === "recepcao"), custo_usd: Math.round(evm.filter((x: any) => x.tipo === "uso").reduce((a: number, x: any) => a + (Number(x.valor) || 0), 0) * 100) / 100,
      por_origem: porO, confirmacao: { pedidos: n((x) => x.tipo === "confirmacao"), confirmaram: n((x) => x.tipo === "confirmado") }, planos_fechados: n((x) => x.tipo === "plano_fechado") };
    return { total: t, por_profissional: porB, atendente };
  };
  const st = co?.settings || {}, metaM = ((st.houseGoalsM || {})[ym] || {}).fat, meta = Number(metaM > 1000 ? metaM : (st.houseGoals || {}).fat) || null;
  return { barbearia: co?.name || "", mes: ym, mes_anterior: ant, meta_faturamento: meta, atual: resumo(ym), anterior: resumo(ant),
    equipe_ativa: (bs || []).filter((b: any) => b.active !== false).map((b: any) => b.name) };
}
// Relatório semanal da equipe: números de cada profissional na semana (7 dias até `ate`), na anterior e no mês,
// com a meta do mês, a posição na equipe (sem os nomes dos outros) e os elogios/críticas que a atendente registrou.
async function dadosDaSemana(db: any, cid: string, ate: string) {
  const dia = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const de = dia(ate, -6), deAnt = dia(ate, -13), ateAnt = dia(ate, -7), mes = ate.slice(0, 7) + "-01", ini = deAnt < mes ? deAnt : mes;
  const [{ data: co }, { data: bs }, { data: profs }, { data: ent }, { data: ev }, { data: it }] = await Promise.all([
    db.from("companies").select("name, settings").eq("id", cid).maybeSingle(),
    db.from("barbers").select("id, name, active, role").eq("company_id", cid),
    db.from("profiles").select("barber_id, phone, status").eq("company_id", cid),
    db.from("entries").select("barber_id, date, data").eq("company_id", cid).gte("date", ini).lte("date", ate).limit(20000),
    db.from("ia_eventos").select("em, tipo, dados").eq("company_id", cid).in("tipo", ["elogio", "critica", "critica_desfeita"]).gte("em", de + "T00:00:00-03:00").lte("em", ate + "T23:59:59-03:00").limit(500),
    db.from("integrations").select("rs_sem, rs_com").eq("company_id", cid).maybeSingle(),
  ]);
  const st: any = co?.settings || {}, goals = st.goals || {}, sem = new Set((Array.isArray(it?.rs_sem) ? it.rs_sem : []).map(String));
  const fone = new Map((profs || []).filter((p: any) => p.barber_id && p.phone && p.status !== "bloqueado").map((p: any) => [String(p.barber_id), String(p.phone).replace(/\D/g, "")]));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const soma = (id: string, a: string, b: string) => {
    const t = { faturamento: 0, clientes: 0, servicos: 0, produtos: 0, valor_produtos: 0, maior_comanda: 0, horas: 0, comissao: 0, dias: 0, dias_com_comissao: 0 };
    for (const e of ent || []) { if (String(e.barber_id) !== id || e.date < a || e.date > b) continue; const d: any = e.data || {}, f = Number(d.fat) || 0;
      t.faturamento += f; t.clientes += Number(d.cli) || 0; t.servicos += Number(d.serv) || 0; t.produtos += Number(d.prod) || 0; t.valor_produtos += Number(d.prodV) || 0;
      t.maior_comanda = Math.max(t.maior_comanda, Number(d.comanda) || 0); t.horas += Number(d.hOcup) || 0;
      if (f > 0) { t.dias++; if (d.comis !== undefined && d.comis !== null) { t.dias_com_comissao++; t.comissao += Number(d.comis) || 0; } } }
    return { ...t, faturamento: r2(t.faturamento), valor_produtos: r2(t.valor_produtos), horas: Math.round(t.horas * 10) / 10, comissao: r2(t.comissao),
      comissao_completa: t.dias > 0 && t.dias_com_comissao === t.dias, ticket: t.clientes ? r2(t.faturamento / t.clientes) : 0 };
  };
  const ativos = (bs || []).filter((b: any) => b.active !== false && !/recep/i.test(String(b.role || "")));
  const prim = (n: string) => String(n || "").trim().split(/\s+/)[0].toLowerCase();
  // Comissão informada pelo dono para a semana (vale se cobre os dias da semana do relatório, tirando o domingo da ponta).
  const rc: any = it?.rs_com || {}, rcOk = rc.valores && rc.de && rc.ate && rc.de <= dia(de, 1) && rc.de >= de && rc.ate <= ate && rc.ate >= dia(ate, -1);
  const mesAjuste = new Map<string, number>();
  const lista = ativos.map((b: any) => {
    const id = String(b.id), g = { ...(goals.team || {}), ...((goals.byBarber || {})[id] || {}) };
    const evs = (ev || []).filter((x: any) => prim(x.dados?.profissional) === prim(b.name));
    const semana: any = soma(id, de, ate);
    if (rcOk && !semana.comissao_completa && Number.isFinite(Number(rc.valores[id]))) { semana.comissao = r2(Number(rc.valores[id])); semana.comissao_completa = true; semana.comissao_fonte = "dono"; }
    // Faturamento da semana informado pelo dono ("Total realizado/vendido" da AppBarber): substitui o da sincronização
    // nesta semana (e ajusta o do mês pela mesma diferença), para o profissional ver o mesmo número da AppBarber.
    const fx = rcOk && rc.faturamento ? Number(rc.faturamento[id]) : NaN;
    if (Number.isFinite(fx) && fx > 0) { const dif = fx - semana.faturamento; semana.faturamento = r2(fx); semana.ticket = semana.clientes ? r2(fx / semana.clientes) : 0; mesAjuste.set(id, dif); }
    const mesS: any = soma(id, mes, ate); if (mesAjuste.has(id) && de >= mes) { mesS.faturamento = r2(mesS.faturamento + (mesAjuste.get(id) || 0)); mesS.ticket = mesS.clientes ? r2(mesS.faturamento / mesS.clientes) : 0; }
    return { id, nome: b.name, fone: fone.get(id) || "", recebe: !sem.has(id), semana, semana_anterior: soma(id, deAnt, ateAnt), mes: mesS,
      meta_mes: { faturamento: Number(g.fat) || null, clientes: Number(g.cli) || null, produtos: Number(g.prod) || null, ticket: Number(g.ticket) || null },
      elogios: evs.filter((x: any) => x.tipo === "elogio").map((x: any) => String(x.dados?.elogio || "").slice(0, 160)),
      criticas: Math.max(0, evs.filter((x: any) => x.tipo === "critica").length - evs.filter((x: any) => x.tipo === "critica_desfeita").length) };
  });
  // Posição na equipe (1 = melhor) em faturamento, ticket e produtos, só entre quem trabalhou na semana.
  const comMov = lista.filter((x: any) => x.semana.faturamento > 0);
  for (const k of ["faturamento", "ticket", "produtos"]) { const ord = [...comMov].sort((a: any, b: any) => b.semana[k] - a.semana[k]); ord.forEach((x: any, i: number) => { x.posicao = x.posicao || {}; x.posicao[k] = i + 1; }); }
  const [y, m] = ate.split("-").map(Number), fimMes = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { barbearia: co?.name || "", de, ate, de_anterior: deAnt, ate_anterior: ateAnt, dias_restantes_no_mes: fimMes - Number(ate.slice(8, 10)), equipe_com_movimento: comMov.length, profissionais: lista };
}
// Boletim do dono: texto do resumo do dia (faturamento lançado, atendente IA, confirmações, vagas, agenda cheia, planos).
const brl = (v: number) => "R$ " + Math.round(v || 0).toLocaleString("pt-BR");
async function boletimTexto(db: any, i: any, co: any, hoje: string, barbers: any[], entries: any[], partes = false, ocFonte = ""): Promise<any> {
  // (i traz fc_agenda; co traz settings com as metas da casa)
  const nomeB = new Map((barbers || []).map((b: any) => [String(b.id), String(b.name || "").split(" ")[0]]));
  const porB = new Map<string, number>(); let fat = 0, cli = 0;
  for (const e of entries || []) { const d = e.data || {}; const f = Number(d.fat) || 0; fat += f; cli += Number(d.cli) || 0; if (f) porB.set(String(e.barber_id), (porB.get(String(e.barber_id)) || 0) + f); }
  const { data: ev } = await db.from("ia_eventos").select("tipo, origem, valor, dados, ref").eq("company_id", i.company_id).gte("em", hoje + "T00:00:00-03:00").lt("em", hoje + "T23:59:59.999-03:00").limit(5000);
  const n = (f: (x: any) => boolean) => (ev || []).filter(f).length, soma = (f: (x: any) => boolean) => (ev || []).filter(f).reduce((t: number, x: any) => t + (Number(x.valor) || 0), 0);
  const ag = (o?: string) => (x: any) => x.tipo === "agendamento" && (!o || x.origem === o);
  const dt = new Date(hoje + "T12:00:00Z"), dia = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][dt.getUTCDay()] + ", " + hoje.slice(8, 10) + "/" + hoje.slice(5, 7);
  const L: string[] = [`📊 *Boletim de hoje* (${dia}) · ${co.name}`];
  if (fat || cli) L.push(`💰 Faturamento: *${brl(fat)}*${cli ? ` · ${cli} cliente${cli > 1 ? "s" : ""} · ticket ${brl(fat / cli)}` : ""}`);
  const top = [...porB.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([b, v]) => `${nomeB.get(b) || "?"} ${brl(v)}`);
  if (top.length) L.push(`🏆 ${top.join(" · ")}`);
  const conv = n((x) => x.tipo === "conversa"), nAg = n(ag()), custo = soma((x) => x.tipo === "uso") * 5.4;
  if (conv || nAg) L.push(`🤖 *Atendente IA*: ${conv} conversa${conv === 1 ? "" : "s"} · ${nAg} agendamento${nAg === 1 ? "" : "s"} (${brl(soma(ag()))})${n((x) => x.tipo === "adicional") ? ` · ${n((x) => x.tipo === "adicional")} adicional(is) (${brl(soma((x) => x.tipo === "adicional"))})` : ""}${n((x) => x.tipo === "recepcao") ? ` · ${n((x) => x.tipo === "recepcao")} para a recepção` : ""}${custo >= 0.01 ? ` · custo ≈ R$ ${custo.toFixed(2).replace(".", ",")}` : ""}`);
  const cfE = n((x) => x.tipo === "confirmacao"), cfOk = n((x) => x.tipo === "confirmado"), cfR = n((x) => x.tipo === "remarcacao" && x.origem === "confirmacao"), cfC = n((x) => x.tipo === "cancelamento" && x.origem === "confirmacao");
  if (cfE || cfOk) L.push(`✅ *Confirmação de presença*: ${cfE} pedido${cfE === 1 ? "" : "s"} · ${cfOk} confirmaram${cfR ? ` · ${cfR} remarcaram` : ""}${cfC ? ` · ${cfC} cancelaram (vaga liberada)` : ""}`);
  // Ficaram sem horário: cliente que procurou (WhatsApp ou link) e não achou vaga; conta quem não marcou nada depois.
  const sv = (ev || []).filter((x: any) => x.tipo === "sem_vaga");
  if (sv.length) {
    const quem = (x: any) => String((x.dados || {}).fone8 || String(x.ref || "").split(":")[1] || ""), pessoas = new Map<string, any[]>();
    for (const x of sv) (pessoas.get(quem(x)) || pessoas.set(quem(x), []).get(quem(x))!).push(x);
    const { data: novos } = await db.from("ag_agendamentos").select("cliente_fone").eq("company_id", i.company_id).gte("criado_em", hoje + "T00:00:00-03:00").neq("status", "cancelado").limit(3000);
    const marcou = new Set((novos || []).map((a: any) => String(a.cliente_fone || "").replace(/\D/g, "").slice(-8)).filter(Boolean));
    const perdidos = [...pessoas.entries()].filter(([k]) => !marcou.has(k)), porP = new Map<string, number>();
    for (const [, l] of perdidos) for (const p of new Set(l.map((x: any) => String((x.dados || {}).profissional || "qualquer barbeiro").split(" ")[0]))) porP.set(p, (porP.get(p) || 0) + 1);
    const top = [...porP.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, q]) => `${p} ${q}`).join(" · ");
    L.push(`🚫 *Ficaram sem horário*: ${pessoas.size} cliente${pessoas.size === 1 ? "" : "s"} procuraram e não acharam vaga · ${perdidos.length} não marcaram outro horário${top ? ` (${top})` : ""}`);
  }
  const extra: string[] = [];
  for (const [o, nome] of [["vaga", "⚡ Vagas preenchidas"], ["agenda", "📅 Agenda cheia"], ["retorno", "🔁 Retorno"], ["reconquista", "🎁 Reconquista"], ["totem", "🖥️ Totem"]]) {
    const c = n((x) => x.tipo === "convite" && x.origem === o), a = n(ag(o));
    if (c || a) extra.push(`${nome}: ${c ? `${c} convite${c === 1 ? "" : "s"}, ` : ""}${a} agendado${a === 1 ? "" : "s"}${a ? ` (${brl(soma(ag(o)))})` : ""}`);
  }
  L.push(...extra);
  const plC = n((x) => x.tipo === "convite" && x.origem === "plano"), plF = n((x) => x.tipo === "plano_fechado");
  if (plC || plF) L.push(`💎 *Planos*: ${plC} convite${plC === 1 ? "" : "s"}${plF ? ` · ${plF} fechado${plF === 1 ? "" : "s"} (${brl(soma((x) => x.tipo === "plano_fechado"))}/mês)` : ""}`);
  // Ocupação (da Agenda cheia): só os profissionais ativos desta unidade (a agenda de origem pode listar os da unidade
  // irmã e o "Sem preferência"). A da irmã não serve: ela mede outra agenda.
  const oc = (String(i.ac_status || ocFonte || "").match(/ocupação (.*?) · \d+ convite/) || [])[1];
  const am = oc ? oc.split(" · ").find((b) => !b.startsWith("hoje")) : "";
  const meus = new Set((barbers || []).filter((b: any) => b.active !== false).map((b: any) => String(b.name || "").split(" ")[0].toLowerCase()));
  const itens = am ? (am.split(": ")[1] || "").split(", ").filter((x) => meus.has(x.replace(/\s+\d+%$/, "").trim().toLowerCase())) : [];
  if (itens.length) L.push(`🔮 *Ocupação ${am.split(": ")[0]}*: ${itens.join(", ")}`);
  // Meta do mês e previsão.
  const ym = hoje.slice(0, 7), st = co.settings || {}, metaM = ((st.houseGoalsM || {})[ym] || {}).fat, meta = Number(metaM > 1000 ? metaM : (st.houseGoals || {}).fat) || 0;
  let mt: any = null; const nMeta = L.length;
  if (meta > 0) {
    const ini = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1)); ini.setUTCDate(ini.getUTCDate() - 28);
    const { data: ent } = await db.from("entries").select("date, data").eq("company_id", i.company_id).gte("date", ini.toISOString().slice(0, 10)).lte("date", hoje).limit(20000);
    const fpd: Record<string, number> = {}; for (const e of ent || []) fpd[e.date] = (fpd[e.date] || 0) + (Number((e.data || {}).fat) || 0);
    const fech = Array.isArray((st.ocup || {}).closed) ? st.ocup.closed.map(Number) : [0];
    const pv = previsaoMes(fpd, i.fc_agenda || {}, hoje, fech), pct = Math.round(pv.prev / meta * 100), falta = meta - pv.real;
    mt = { meta, real: pv.real, prev: pv.prev, dias: pv.diasAbertos };
    L.push(`🎯 *Meta do mês*: ${brl(pv.real)} de ${brl(meta)} (${Math.round(pv.real / meta * 100)}%) · previsão *${brl(pv.prev)}* (${pct}%)`);
    if (pv.prev < meta * 0.97 && falta > 0 && pv.diasAbertos > 0) L.push(`⚠️ Pela previsão faltam uns ${brl(meta - pv.prev)}. Para bater, são ${brl(falta / pv.diasAbertos)} por dia nos ${pv.diasAbertos} dia(s) que restam. Ideias: subir o limite da Agenda cheia automática, ligar mais convites de Retorno ou fazer uma campanha.`);
  }
  if (L.length === 1) L.push("Sem movimento registrado hoje.");
  if (partes) return { linhas: L.slice(1), metaN: mt ? L.length - nMeta : 0, mt, fat, cli, porB: [...porB.entries()].map(([b, v]) => [nomeB.get(b) || "?", v]), conv, nAg, vAg: soma(ag()),
    plF: n((x) => x.tipo === "plano_fechado"), semVaga: (L.find((l) => l.startsWith("🚫")) || "").match(/(\d+) cliente.*?(\d+) não marcaram/)?.slice(1).map(Number) || [0, 0] };
  L.push("", "Detalhes no app: Resultado da atendente IA.");
  return L.join("\n");
}
// Boletim único das unidades do mesmo dono (integrations.bo_juntar): cada unidade separada e, no fim, o resumo geral.
async function boletimJunto(db: any, i: any, co: any, hoje: string, barbers: any[], entries: any[]) {
  const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", i.company_id).eq("role", "gestor").eq("status", "ativo");
  const { data: irm } = donos && donos.length ? await db.from("company_members").select("company_id").in("user_id", donos.map((d: any) => d.user_id)).eq("role", "gestor").eq("status", "ativo").neq("company_id", i.company_id) : { data: [] };
  const ids = [...new Set((irm || []).map((x: any) => String(x.company_id)))].slice(0, 5);
  const un = (c: any) => String(c?.settings?.unidadeNome || c?.name || "Unidade");
  const partes = [{ nome: un(co), p: await boletimTexto(db, i, co, hoje, barbers, entries, true) }];
  for (const id of ids) {
    const [{ data: ci }, { data: cc }, { data: bs }, { data: es }] = await Promise.all([
      db.from("integrations").select("*").eq("company_id", id).maybeSingle(), db.from("companies").select("id, name, settings").eq("id", id).maybeSingle(),
      db.from("barbers").select("id, name, active").eq("company_id", id), db.from("entries").select("barber_id, date, data").eq("company_id", id).eq("date", hoje)]);
    if (cc) partes.push({ nome: un(cc), p: await boletimTexto(db, ci || { company_id: id }, cc, hoje, bs || [], es || [], true) });
  }
  if (partes.length < 2) return boletimTexto(db, i, co, hoje, barbers, entries);
  const dt = new Date(hoje + "T12:00:00Z"), dia = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][dt.getUTCDay()] + ", " + hoje.slice(8, 10) + "/" + hoje.slice(5, 7);
  const L: string[] = [`📊 *Boletim de hoje* (${dia}) · ${co.name}`];
  // Meta da loja compartilhada (todas as unidades com a mesma meta de faturamento): uma meta só, somando as unidades,
  // no resumo geral (cada unidade sozinha não é comparada com a meta inteira).
  const metas = partes.map((x) => x.p.mt && x.p.mt.meta), metaJunta = metas.every((m) => m && m === metas[0]);
  for (const x of partes) { const ls = metaJunta && x.p.metaN ? x.p.linhas.slice(0, x.p.linhas.length - x.p.metaN) : x.p.linhas;
    L.push("", `🏠 *${x.nome.toUpperCase()}*`, ...ls.filter((l: string) => l !== "")); }
  const s = (k: string) => partes.reduce((t, x) => t + (Number(x.p[k]) || 0), 0), fat = s("fat"), cli = s("cli");
  L.push("", "📈 *RESUMO GERAL* (" + partes.map((x) => x.nome).join(" + ") + ")");
  L.push(`💰 Faturamento: *${brl(fat)}*${cli ? ` · ${cli} cliente${cli > 1 ? "s" : ""} · ticket ${brl(fat / cli)}` : ""}`);
  L.push(partes.map((x) => `• ${x.nome}: ${brl(x.p.fat)}${fat ? ` (${Math.round(x.p.fat / fat * 100)}%)` : ""}`).join("\n"));
  const top = partes.flatMap((x) => x.p.porB.map(([n, v]: any) => [`${n} (${x.nome.split(" ").map((w: string) => w[0]).join("")})`, v])).sort((a: any, b: any) => b[1] - a[1]).slice(0, 5);
  if (top.length) L.push(`🏆 ${top.map(([n, v]: any) => `${n} ${brl(v)}`).join(" · ")}`);
  if (s("conv") || s("nAg")) L.push(`🤖 Atendentes IA: ${s("conv")} conversas · ${s("nAg")} agendamentos (${brl(s("vAg"))})`);
  if (s("plF")) L.push(`💎 Planos fechados: ${s("plF")}`);
  const sv = partes.reduce((t, x) => [t[0] + x.p.semVaga[0], t[1] + x.p.semVaga[1]], [0, 0]);
  if (sv[0]) L.push(`🚫 Ficaram sem horário: ${sv[0]} cliente${sv[0] === 1 ? "" : "s"} · ${sv[1]} não marcaram outro`);
  if (metaJunta) {
    const meta = metas[0], real = partes.reduce((t, x) => t + x.p.mt.real, 0), prev = partes.reduce((t, x) => t + x.p.mt.prev, 0), dias = Math.max(...partes.map((x) => x.p.mt.dias || 0)), falta = meta - real;
    L.push(`🎯 *Meta da loja* (${partes.map((x) => x.nome).join(" + ")}): ${brl(real)} de ${brl(meta)} (${Math.round(real / meta * 100)}%) · previsão *${brl(prev)}* (${Math.round(prev / meta * 100)}%)${real >= meta ? " · 🎉 meta batida!" : ""}`);
    L.push(partes.map((x) => `• ${x.nome}: ${brl(x.p.mt.real)}`).join("\n"));
    if (prev < meta * 0.97 && falta > 0 && dias > 0) L.push(`⚠️ Pela previsão faltam uns ${brl(meta - prev)}. Para bater, são ${brl(falta / dias)} por dia nos ${dias} dia(s) que restam.`);
  }
  L.push("", "Detalhes no app: Resultado da atendente IA.");
  return L.join("\n");
}
Deno.serve(async (req) => {
  const token = Deno.env.get("SYNC_TOKEN") || "";
  const enviado = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (token.length < 32 || !igual(enviado, token)) return json({ erro: "Não autorizado." }, 401);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const url = new URL(req.url);
  // Totem: o servidor espera pedidos novos (long polling). Marca que está no ar (o tablet mostra "sem conexão" se não estiver).
  // Instagram: o servidor espera mensagens novas (até 50 s, olhando a cada 3 s) das empresas com o Instagram ligado.
  if (req.method === "GET" && url.searchParams.get("acao") === "ig_espera") {
    const ids = String(url.searchParams.get("empresas") || "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 20);
    if (!ids.length) return json({ mensagens: [] });
    await db.from("integrations").update({ ig_seen_at: new Date().toISOString() }).in("company_id", ids);
    if (Math.random() < 0.05) await db.from("ig_mensagens").delete().lt("criado_em", new Date(Date.now() - 2 * 86400000).toISOString());
    const fim = Date.now() + 50000;
    while (Date.now() < fim) {
      const { data: novos } = await db.from("ig_mensagens").select("id").in("company_id", ids).eq("status", "novo").order("id").limit(20);
      if (novos && novos.length) {
        const { data: pegos } = await db.from("ig_mensagens").update({ status: "pego" }).in("id", novos.map((n: any) => n.id)).eq("status", "novo").select("id, company_id, sid, tipo, texto, mid, criado_em");
        if (pegos && pegos.length) return json({ mensagens: pegos.sort((a: any, b: any) => a.id - b.id) });
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    return json({ mensagens: [] });
  }
  // WhatsApp do salão conectado pelo app (QR code na tela): empresas que o servidor deve manter conectadas ou conectar agora.
  // Pedidos de QR code do WhatsApp da Sofia (número dos clientes), feitos no app.
  if (req.method === "GET" && url.searchParams.get("acao") === "cl_qr_lista") {
    const { data } = await db.from("integrations").select("company_id, cl_qr_estado, cl_qr_em").in("cl_qr_estado", ["pedido", "qr"]);
    return json({ pedidos: data || [] });
  }
  if (req.method === "GET" && url.searchParams.get("acao") === "wa_app_lista") {
    const { data } = await db.from("integrations").select("company_id, wa_app_estado, wa_app_em").in("wa_app_estado", ["pedido", "qr", "conectado", "sair"]);
    const { data: cos } = await db.from("companies").select("id, name").in("id", (data || []).map((x: any) => x.company_id));
    const nome = new Map((cos || []).map((c: any) => [c.id, c.name]));
    return json({ empresas: (data || []).map((x: any) => ({ company_id: x.company_id, estado: x.wa_app_estado, em: x.wa_app_em, nome: nome.get(x.company_id) || "" })) });
  }
  // Web app de agendamento: mensagens para mandar pelo WhatsApp (código de verificação e confirmação do horário).
  if (req.method === "GET" && url.searchParams.get("acao") === "saida_espera") {
    const ids = String(url.searchParams.get("empresas") || "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 20);
    if (!ids.length) return json({ mensagens: [] });
    await db.from("integrations").update({ ws_seen_at: new Date().toISOString() }).in("company_id", ids);
    await avisosProprios(db, ids).catch((e) => console.error("avisos: " + (e as Error).message));
    // Comanda esquecida aberta sem recepção: 20 min após o fim, WhatsApp para o profissional finalizar (uma vez por horário).
    { const fin = ids.filter((x) => Date.now() - (ultimoFin.get(x) || 0) > 60000); fin.forEach((x) => ultimoFin.set(x, Date.now()));
      if (fin.length) await db.rpc("ag_avisar_comandas_abertas", { p_ids: fin }).then((r: any) => r.error && console.error("comanda aberta: " + r.error.message)); }
    if (Math.random() < 0.05) { await db.from("wa_saida").delete().lt("criado_em", new Date(Date.now() - 7 * 86400000).toISOString()); await db.from("ag_codigos").delete().lt("criado_em", new Date(Date.now() - 86400000).toISOString()); }
    const fim = Date.now() + 50000;
    while (Date.now() < fim) {
      const { data: novos } = await db.from("wa_saida").select("id").in("company_id", ids).eq("status", "novo").gte("criado_em", new Date(Date.now() - 15 * 60000).toISOString()).order("id").limit(10);
      if (novos && novos.length) {
        const { data: pegos } = await db.from("wa_saida").update({ status: "pego" }).in("id", novos.map((n: any) => n.id)).eq("status", "novo").select("id, company_id, fone, texto");
        if (pegos && pegos.length) return json({ mensagens: pegos.sort((a: any, b: any) => a.id - b.id) });
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    return json({ mensagens: [] });
  }
  if (req.method === "GET" && url.searchParams.get("acao") === "totem_espera") {
    const ids = String(url.searchParams.get("empresas") || "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 20);
    if (!ids.length) return json({ pedidos: [] });
    await db.from("integrations").update({ tt_seen_at: new Date().toISOString() }).in("company_id", ids);
    // Limpeza: pedidos com mais de 1 hora (normalmente já apagados quando o tablet lê a resposta).
    if (Math.random() < 0.05) await db.from("totem_pedidos").delete().lt("criado_em", new Date(Date.now() - 3600000).toISOString());
    const fim = Date.now() + 50000;
    while (Date.now() < fim) {
      const { data: novos } = await db.from("totem_pedidos").select("id").in("company_id", ids).eq("status", "novo")
        .gte("criado_em", new Date(Date.now() - 25000).toISOString()).order("id").limit(10);
      if (novos && novos.length) {
        const { data: pegos } = await db.from("totem_pedidos").update({ status: "pego", pego_em: new Date().toISOString() })
          .in("id", novos.map((n) => n.id)).eq("status", "novo").select("id, company_id, acao, dados");
        if (pegos && pegos.length) return json({ pedidos: pegos });
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    return json({ pedidos: [] });
  }
  // Lembretes no WhatsApp: dados do dia de quem ligou os lembretes (checklist, agenda e telefones).
  if (req.method === "GET" && url.searchParams.get("acao") === "semana") {
    const cid = url.searchParams.get("empresa") || "", ate = url.searchParams.get("ate") || "";
    if (!/^[0-9a-f-]{36}$/i.test(cid) || !/^\d{4}-\d{2}-\d{2}$/.test(ate)) return json({ erro: "Pedido inválido." }, 400);
    return json({ ok: true, dados: await dadosDaSemana(db, cid, ate) });
  }
  if (req.method === "GET" && url.searchParams.get("acao") === "mensal") {
    const cid = String(url.searchParams.get("empresa") || ""), ym = String(url.searchParams.get("ym") || "");
    if (!/^[0-9a-f-]{36}$/i.test(cid) || !/^\d{4}-\d{2}$/.test(ym)) return json({ erro: "Pedido inválido." }, 400);
    return json({ ok: true, dados: await dadosDoMes(db, cid, ym) });
  }
  // Agente de tráfego: agendamentos que vieram do anúncio (atendente IA) e clientes novos por dia (últimos 35 dias).
  if (req.method === "GET" && url.searchParams.get("acao") === "trafego") {
    const cid = String(url.searchParams.get("empresa") || "");
    if (!/^[0-9a-f-]{36}$/i.test(cid)) return json({ erro: "Pedido inválido." }, 400);
    const desde = new Date(Date.now() - 35 * 86400000).toISOString();
    const [{ data: ev }, { data: ent }] = await Promise.all([
      db.from("ia_eventos").select("em, tipo, valor, compareceu").eq("company_id", cid).eq("origem", "google").gte("em", desde).limit(5000),
      db.from("entries").select("date, data").eq("company_id", cid).gte("date", desde.slice(0, 10)).limit(20000),
    ]);
    const dia = (x: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(x));
    const ag = new Map<string, { n: number; valor: number; conversas: number; vieram: number }>();
    for (const e of ev || []) { const k = dia(e.em), x = ag.get(k) || { n: 0, valor: 0, conversas: 0, vieram: 0 };
      if (e.tipo === "agendamento") { x.n++; x.valor += Number(e.valor) || 0; if (e.compareceu) x.vieram++; } else if (e.tipo === "conversa") x.conversas++; ag.set(k, x); }
    const nov = new Map<string, number>();
    for (const e of ent || []) { const n = Number((e.data as any)?.fnB) || 0; if (n) nov.set(e.date, (nov.get(e.date) || 0) + n); }
    return json({ ok: true, agAnuncio: [...ag].sort().map(([d, x]) => ({ dia: d, ...x, valor: Math.round(x.valor) })), novos: [...nov].sort().map(([d, n]) => ({ dia: d, n })) });
  }
  if (req.method === "GET" && url.searchParams.get("acao") === "lembretes") {
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const { data: ints, error } = await db.from("integrations")
      .select("company_id, wa_app_estado, cl_qr_estado, wa_numero_de, wa_proprio, copia_pedido, copia_feita, copia_ler, est_code, api_key, branch_code, pl_sem, oa_on, oa_daily, oa_text, cl_lead_pm, cl_pm_from, in_on, in_daily, in_min, in_beneficio, in_premio, in_text, ig_on, ig_token, rm_pedido, rv_pedido, fc_agenda, srv_update_req, srv_update_done, bo_on, bo_hour, bo_phone, bo_sent_on, bo_force, bo_juntar, ia_report_phone, ac_status, cf_status, ac_on, ac_limit, ac_daily, ac_days, ac_text, pl_on, pl_chat, pl_daily, pl_days, pl_plans, pl_text, cf_on, cf_hour, cf_second, cf_before, cf_text, cf_text2, fv_on, fv_per, fv_daily, fv_lead, fv_days, fv_text, wa_on, wa_hour, wa_min, wa_text, cl_on, cl_lead, cl_text, cl_reply, cl_numero, wa_limites, fb_on, fb_pela_irma, lemb_pela_irma, lemb_reserva_ate, lemb_feitos, fb_text, fb_reply, fb_pro_text, wb_on, wb_daily, wb_min_days, wb_max_days, wb_text, wb_gift, wb_gift_done, cl_status, cl_status_at, rt_on, rt_daily, rt_lead, rt_text, tt_on, tt_notify, tt_days, upsell, bd_on, bd_text, ia_on, ia_name, ia_model, ia_hours, ia_pause, ia_notes, ia_report_phone, ia_alert_phone, fb_dono, fb_lider, ia_arts, names, rs_on, rs_dia, rs_hora, rs_sem, rs_teste_req, rs_teste_done, ga_on, ga_customer, ga_teto, ga_auto, ga_pedido").or("wa_on.eq.true,cl_on.eq.true,fb_on.eq.true,wb_on.eq.true,rt_on.eq.true,tt_on.eq.true,bd_on.eq.true,ia_on.eq.true,ga_on.eq.true");
    if (error) return json({ erro: error.message }, 500);
    const { data: agc } = await db.from("ag_config").select("company_id, ativo");
    const agOn = new Set((agc || []).filter((x: any) => x.ativo).map((x: any) => x.company_id)), agUsa = new Set((agc || []).map((x: any) => x.company_id));
    // Fonte da agenda: a AppBarber, quando conectada; senão a agenda própria (que responde no formato da AppBarber).
    const base = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "") + "/functions/v1/agenda-api";
    const assinar = async (cid: string) => { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      return cid + "." + [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(cid)))].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 40); };
    // Unidades da mesma barbearia (empresas separadas com o mesmo dono, via company_members): cada uma sabe quem atende
    // na outra, e uma unidade pode usar o WhatsApp da outra (integrations.wa_numero_de).
    const { data: mem } = await db.from("company_members").select("user_id, company_id").eq("role", "gestor").eq("status", "ativo");
    const porDono = new Map<string, Set<string>>(); for (const m of mem || []) { if (!porDono.has(m.user_id)) porDono.set(m.user_id, new Set()); porDono.get(m.user_id)!.add(m.company_id); }
    const irmas = (cid: string) => { const out = new Set<string>(); for (const set of porDono.values()) if (set.has(cid)) for (const x of set) if (x !== cid) out.add(x); return [...out]; };
    const unCache = new Map<string, any>();
    const unidadeInfo = async (cid: string) => {
      if (unCache.has(cid)) return unCache.get(cid);
      const [{ data: c }, { data: bs }, { data: cfg }, { data: hs }] = await Promise.all([
        db.from("companies").select("name, settings").eq("id", cid).maybeSingle(),
        db.from("barbers").select("id, name, active, created_at").eq("company_id", cid),
        db.from("ag_config").select("endereco, mapa, slug").eq("company_id", cid).maybeSingle(),
        db.from("ag_profissionais").select("barber_id, horarios").eq("company_id", cid)]);
      const site = (Deno.env.get("SITE_URL") || "https://gestaoperformance.vercel.app").replace(/\/$/, "");
      const v = { id: cid, nome: String(c?.settings?.unidadeNome || c?.name || ""), endereco: String(cfg?.endereco || "").slice(0, 200), mapa: String(cfg?.mapa || "").slice(0, 300),
        link: cfg?.slug ? `${site}/agendar/${cfg.slug}` : "", barbers: bs || [], horarios: new Map((hs || []).map((h: any) => [h.barber_id, h.horarios || {}])) };
      unCache.set(cid, v); return v;
    };
    const normNome = (t: string) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const DIAS_N = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
    const diasDe = (h: any) => { const d = Object.keys(h || {}).filter((k) => Array.isArray(h[k]) && h[k].length).map(Number).sort(); return d.length && d.length < 6 ? d.map((x) => DIAS_N[x]).join(", ") : ""; };
    // Quem atende na outra unidade (e não nesta) e quem mudou há pouco (até 60 dias): vai para a Sofia e para o lembrete.
    async function mudancasDe(cid: string) {
      const ir = irmas(cid); if (!ir.length) return null;
      const aqui = await unidadeInfo(cid), out: any[] = [], recente = (b: any) => Date.now() - new Date(b.created_at).getTime() < 60 * 86400000;
      const ativosAqui = new Set(aqui.barbers.filter((b: any) => b.active).map((b: any) => normNome(b.name)));
      const inativosAqui = new Set(aqui.barbers.filter((b: any) => !b.active).map((b: any) => normNome(b.name)));
      for (const oid of ir) {
        const la = await unidadeInfo(oid);
        const inativosLa = new Set(la.barbers.filter((b: any) => !b.active).map((b: any) => normNome(b.name)));
        for (const b of la.barbers.filter((x: any) => x.active && !ativosAqui.has(normNome(x.name))))
          out.push({ nome: b.name, unidade: la.nome, endereco: la.endereco, mapa: la.mapa, link: la.link, dias: diasDe(la.horarios.get(b.id)), mudou: inativosAqui.has(normNome(b.name)) && recente(b), aqui: false, de: aqui.nome });
        for (const b of aqui.barbers.filter((x: any) => x.active && inativosLa.has(normNome(x.name)) && recente(x)))
          out.push({ nome: b.name, unidade: aqui.nome, endereco: aqui.endereco, mapa: aqui.mapa, link: aqui.link, dias: "", mudou: true, aqui: true, de: la.nome });
      }
      return { unidade: aqui.nome, endereco: aqui.endereco, mapa: aqui.mapa, irmas: await Promise.all(ir.map(async (x) => { const u = await unidadeInfo(x); return { nome: u.nome, endereco: u.endereco, mapa: u.mapa, link: u.link }; })), lista: out.slice(0, 40) };
    }
    const notaUnidades = (m: any) => {
      if (!m) return "";
      const la = m.lista.filter((x: any) => !x.aqui), outras = m.irmas, nomesOutras = outras.map((u: any) => u.nome).join(" / ");
      const und = (u: any) => `- Unidade ${u.nome}: ${u.endereco || "endereço com a recepção"}${u.mapa ? ` (mapa: ${u.mapa})` : ""}. Agenda separada, no sistema novo (NÃO é pela AppBarber). ${u.sofia ? `Você marca, remarca e cancela lá pelas mesmas ferramentas, depois de chamar escolher_unidade com "${u.nome}"; o cliente também pode agendar sozinho pelo link ${u.link || "(peça à recepção)"}.` : `Você não vê nem marca horários lá; o cliente agenda pelo link ${u.link || "(peça à recepção)"}.`}`;
      const equipe = la.map((x: any) => `- ${x.nome}${x.dias ? `: na unidade ${x.unidade} só às ${x.dias}; se também atende aqui, é só nos dias das informações da casa (não diga que atende aqui em outros dias)` : `: agora atende só na unidade ${x.unidade}${x.mudou ? " (mudou para lá há pouco)" : ""}; não ofereça horário com ele(a) aqui, mesmo que ainda apareça na agenda`}.`).join("\n");
      const pode = outras.some((u: any) => u.sofia);
      return `\n\nUNIDADES (a barbearia tem mais de uma unidade, com este mesmo WhatsApp):
- Unidade ${m.unidade} (esta): ${m.endereco || "endereço nas informações da casa"}${m.mapa ? ` (mapa: ${m.mapa})` : ""}. ${pode ? "As ferramentas começam na agenda desta unidade. Você atende as duas unidades por este WhatsApp: ao se apresentar, diga só o nome da barbearia, sem citar a unidade." : "É aqui que você marca, remarca e cancela pelas ferramentas."}
${outras.map(und).join("\n")}
Profissionais da unidade ${nomesOutras}:
${equipe || "- (equipe ainda não cadastrada)"}
Regras das unidades:
1. Quando o cliente quiser agendar e ainda não tiver dito a unidade, pergunte em qual unidade ele quer ser atendido: ${m.unidade} ou ${nomesOutras}. Se o profissional de costume dele agora atende na outra unidade, já avise a mudança nessa mesma mensagem e pergunte se ele quer agendar com esse profissional na unidade ${nomesOutras} ou ficar na ${m.unidade} com outro profissional.
${pode ? `2. Só chame escolher_unidade quando tiver certeza da unidade que o cliente quer (ele disse, ou respondeu sua pergunta). Na dúvida, pergunte antes de consultar horários ou marcar. Cliente escolheu a ${nomesOutras}: chame escolher_unidade com "${nomesOutras}" e siga o atendimento normal (ver_servicos, ver_horarios, agendar) na agenda de lá; ao confirmar, diga que é na unidade ${nomesOutras} e mande o endereço. Cliente escolheu a ${m.unidade}: siga normal aqui (se antes tinha escolhido a outra unidade, chame escolher_unidade com "${m.unidade}").
3. Cliente escolheu a ${m.unidade} e pediu um profissional que agora atende na ${nomesOutras}: avise com gentileza que ele(a) mudou para a unidade ${nomesOutras} e pergunte se quer agendar com ele(a) lá; se sim, chame escolher_unidade com "${nomesOutras}" e marque lá. Se ele pedir na ${nomesOutras} um profissional que só atende aqui, avise e pergunte se prefere agendar aqui com ele(a) ou com alguém da ${nomesOutras}. Respeite os dias de cada profissional em cada unidade.
4. Nunca diga que um profissional que mudou de unidade saiu da barbearia.
5. Remarcar, cancelar, confirmar ou atraso: use consultar_cliente; ele mostra os horários desta unidade e os de outra unidade (horarios_em_outra_unidade). Se o horário for da ${nomesOutras}, chame escolher_unidade com "${nomesOutras}", consulte de novo e remarque/cancele lá pelas ferramentas.` : `2. Cliente escolheu a ${m.unidade} e pediu um profissional que agora atende na ${nomesOutras}: avise com gentileza que ele(a) mudou para a unidade ${nomesOutras} e pergunte se quer agendar com ele(a) lá. Se sim, mande o endereço e o link de agendamento dessa unidade. Se não, ofereça horários aqui com outro profissional.
3. Cliente escolheu a ${nomesOutras}: mande o endereço e o link de agendamento de lá (ele marca pelo link, no sistema novo). Se ele pedir um profissional que não é da equipe da ${nomesOutras} (atende aqui), avise que esse profissional atende na unidade ${m.unidade} e pergunte se prefere agendar com ele(a) aqui (aí você marca normalmente) ou com alguém da ${nomesOutras} pelo link.
4. Nunca diga que um profissional que mudou de unidade saiu da barbearia.
5. Horário marcado na ${nomesOutras} (remarcar, cancelar, atraso) ou dúvida de em qual unidade é o horário do cliente: confira com consultar_cliente; se o horário não estiver aqui, use chamar_recepcao (você não vê a agenda de lá).`}`;
    };
    const empresas = [], fbIrma: any[] = [];
    for (const i of ints || []) {
      const { data: co } = await db.from("companies").select("id, name, settings, sub_status, paid_until").eq("id", i.company_id).maybeSingle();
      if (!co) continue;
      const paidUntil = co.paid_until ? new Date(co.paid_until + "T23:59:59Z").getTime() + 86400000 : 0;
      if (!(["active", "courtesy", "canceled"].includes(co.sub_status) && paidUntil >= Date.now())) continue;
      const fonte: any = i.est_code && i.api_key ? { codigo_estabelecimento: i.est_code, codigo_filial: i.branch_code || "", appbarber_api_key: i.api_key }
        : !i.est_code && agUsa.has(i.company_id) ? { codigo_estabelecimento: i.company_id, codigo_filial: "", appbarber_api_key: await assinar(i.company_id), api_base: base, propria: true } : null;
      const [{ data: barbers }, { data: profs }, { data: pop }, { data: entries }] = await Promise.all([
        db.from("barbers").select("id, name, active").eq("company_id", co.id),
        db.from("profiles").select("barber_id, phone, status").eq("company_id", co.id),
        db.from("pop_records").select("barber_id, day, data").eq("company_id", co.id).eq("day", hoje),
        db.from("entries").select("barber_id, date, source, data").eq("company_id", co.id).eq("date", hoje),
      ]);
      // Taxa de fidelização de cada profissional (clientes novos que voltaram com ele em até 45 dias, últimos 180 dias):
      // a atendente IA usa como desempate quando o cliente não tem preferência de profissional.
      const fid = new Map<string, number>();
      if (i.ia_on) {
        const desde = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
        const { data: hist } = await db.from("entries").select("barber_id, data").eq("company_id", co.id).gte("date", desde).limit(20000);
        const soma = new Map<string, { b: number; v: number; c: number; r: number }>();
        for (const e of hist || []) {
          const d: any = e.data || {}, x = soma.get(String(e.barber_id)) || { b: 0, v: 0, c: 0, r: 0 };
          x.b += Number(d.fnB) || 0; x.v += Number(d.fnV) || 0; x.c += Number(d.cli) || 0; x.r += Number(d.ret) || 0; soma.set(String(e.barber_id), x);
        }
        for (const [k, x] of soma) { const t = x.b >= 5 ? x.v / x.b : x.c >= 20 && x.r > 0 ? x.r / x.c : null; if (t != null) fid.set(k, Math.round(t * 1000) / 10); }
      }
      // Correções de memória feitas no app nos últimos 7 dias (o servidor aplica sobre o arquivo dele).
      let memorias: unknown[] = [];
      if (i.ia_on) {
        const { data: mem } = await db.from("ia_memorias").select("chave, notas, app_em").eq("company_id", co.id).gte("app_em", new Date(Date.now() - 7 * 86400000).toISOString()).limit(500);
        memorias = (mem || []).map((m: any) => ({ chave: m.chave, em: m.app_em, notas: m.notas || [] }));
      }
      const fone = new Map((profs || []).filter((p) => p.barber_id && p.phone && p.status !== "bloqueado").map((p) => [String(p.barber_id), p.phone]));
      empresas.push({
        company_id: co.id, nome: co.name, hoje,
        numero: i.cl_numero === "principal" ? "principal" : "chip", // número que fala com os clientes
        feedback: i.fb_on ? { texto: i.fb_text || "", resposta: String(i.fb_reply || "").slice(0, 1200), parabens: String(i.fb_pro_text || "").slice(0, 800) } : null,
        // Parabéns aos aniversariantes do dia (lista de aniversariantes da AppBarber, 1 crédito por dia).
        aniversario: i.bd_on && fonte ? { texto: i.bd_text || "" } : null,
        // Sofia, a atendente IA: dias e horários em que ela responde o WhatsApp dos clientes.
        sofia: i.ia_on && fonte ? sofiaCfg(i) : null,
        // Mesma configuração, mesmo com a Sofia desligada: só para a conversa de teste no terminal (gbia-sofia-teste).
        sofia_teste: fonte ? sofiaCfg(i) : null,
        appbarber: fonte ? { ...fonte } : null,
        // Reconquista de clientes sumidos (lista de clientes da AppBarber, 1 crédito por página).
        reconquista: i.wb_on && fonte ? { porDia: Math.max(1, Math.min(40, Number(i.wb_daily) || 15)), minDias: Math.max(30, Number(i.wb_min_days) || 90), maxDias: Math.max(60, Number(i.wb_max_days) || 365), texto: i.wb_text || "", presente: String(i.wb_gift || "").slice(0, 1500), presenteFinal: String(i.wb_gift_done || "").slice(0, 1000), ...fonte } : null,
        // Retorno no tempo certo: convite N dias antes do prazo de costume de cada cliente (agenda da AppBarber).
        // Indicação premiada (a atendente IA confere o código do amigo).
        indicacao: i.in_on && i.ia_on && fonte ? { porDia: Math.max(1, Math.min(20, Number(i.in_daily) || 3)), minVisitas: Math.max(2, Math.min(20, Number(i.in_min) || 4)),
          beneficio: String(i.in_beneficio || "20% de desconto no primeiro atendimento").slice(0, 120), premio: String(i.in_premio || "um corte grátis").slice(0, 120), texto: String(i.in_text || "").slice(0, 2000),
          ...fonte } : null,
        // Agenda sem buracos (a atendente IA remarca se o cliente aceitar).
        otimizar: i.oa_on && i.ia_on && fonte ? { porDia: Math.max(1, Math.min(30, Number(i.oa_daily) || 6)), texto: String(i.oa_text || "").slice(0, 1500),
          ...fonte } : null,
        // Previsão do mês: o servidor soma o valor marcado na agenda até o fim do mês.
        previsao: fonte ? { ...fonte } : null,
        // Agenda cheia automática: convites para os clientes do profissional com pouca ocupação.
        agendaCheia: i.ac_on && fonte ? { limite: Math.max(20, Math.min(95, Number(i.ac_limit) || 60)), porDia: Math.max(1, Math.min(40, Number(i.ac_daily) || 10)), dias: Number(i.ac_days) === 2 ? 2 : 1,
          texto: String(i.ac_text || "").slice(0, 2000), ...fonte } : null,
        // Venda de planos: oferta para clientes frequentes (na conversa e/ou convite por dia).
        planos: i.pl_on && fonte && Array.isArray(i.pl_plans) && i.pl_plans.length ? { chat: i.pl_chat !== false, porDia: Math.max(0, Math.min(10, Number(i.pl_daily) || 0)),
          dias: (Array.isArray(i.pl_days) ? i.pl_days : [1, 2, 3, 4]).map(Number).filter((d: number) => d >= 0 && d <= 6),
          semPlano: (Array.isArray(i.pl_sem) ? i.pl_sem : []).map((n: any) => String(n || "").slice(0, 60)).filter(Boolean).slice(0, 30),
          planos: i.pl_plans.slice(0, 6).map((p: any) => ({ nome: String(p.nome || "").slice(0, 40), preco: Number(p.preco) || 0, avulso: Number(p.avulso) || 0, visitas: Math.max(1, Math.min(8, Number(p.visitas) || 4)), quando: String(p.quando || "").slice(0, 80) })).filter((p: any) => p.nome && p.preco && p.avulso > p.preco),
          texto: String(i.pl_text || "").slice(0, 2000), ...fonte } : null,
        // Confirmação de presença: pedido na véspera e 2º aviso no dia (a atendente IA confirma, remarca ou cancela).
        confirmacao: i.cf_on && fonte && i.wa_app_estado !== "conectado" ? { hora: /^\d{2}:\d{2}$/.test(String(i.cf_hour || "")) ? i.cf_hour : "17:00", segundo: i.cf_second !== false,
          antes: Math.max(60, Math.min(360, Number(i.cf_before) || 180)), texto: String(i.cf_text || "").slice(0, 2000), texto2: String(i.cf_text2 || "").slice(0, 1000),
          ...fonte } : null,
        // Preencher vagas: cancelamento de hoje/amanhã vira convite para clientes do mesmo profissional no prazo de voltar.
        vagas: i.fv_on && fonte ? { porVaga: Math.max(1, Math.min(3, Number(i.fv_per) || 2)), porDia: Math.max(1, Math.min(30, Number(i.fv_daily) || 8)),
          antecedencia: Math.max(30, Math.min(240, Number(i.fv_lead) || 90)), dias: Number(i.fv_days) === 1 ? 1 : 2, texto: String(i.fv_text || "").slice(0, 2000),
          ...fonte } : null,
        retorno: i.rt_on && fonte ? { porDia: Math.max(1, Math.min(30, Number(i.rt_daily) || 10)), antes: i.rt_lead == null || !Number.isFinite(Number(i.rt_lead)) ? 2 : Math.max(-3, Math.min(7, Math.round(Number(i.rt_lead)))), texto: i.rt_text || "", ...fonte } : null,
        // Totem de autoatendimento na recepção (check-in e agendamento na hora).
        totem: i.tt_on && fonte ? { avisar: i.tt_notify !== false, dias: Math.max(1, Math.min(30, Number(i.tt_days) || 7)), upsell: upsellCfg(i) } : null,
        // Estado do número dos clientes: o programa da equipe (outro número) avisa quando ele desconecta.
        wa_clientes: i.cl_on || i.ia_on || i.wb_on || i.bd_on || i.fb_on || i.rt_on || i.fv_on || i.cf_on || i.pl_on || i.ac_on ? { status: i.cl_status || "", em: i.cl_status_at, numero: i.cl_numero === "principal" ? "principal" : "chip", sofia: !!i.ia_on, limites: i.wa_limites || null, alerta: String(i.ia_alert_phone || i.ia_report_phone || "").replace(/\D/g, "") } : null,
        // Telefones da equipe (só os 8 últimos dígitos): avisos para a equipe não contam no limite de conversas novas do número.
        equipe_fones: [...new Set((profs || []).map((p: any) => String(p.phone || "").replace(/\D/g, "").slice(-8)).filter((x: string) => x.length === 8))],
        cfg: { ligado: !!i.wa_on, hora: i.wa_hour || "13:00", minimo: Number(i.wa_min) || 0, texto: i.wa_text || "" },
        // Lembrete de agendamento para os clientes (o servidor consulta a agenda da AppBarber).
        clientes: i.cl_on && fonte && i.wa_app_estado !== "conectado" ? { numero: i.cl_numero === "principal" ? "principal" : "chip", antecedencia: Number(i.cl_lead) || 60, antecedenciaTarde: Number(i.cl_lead_pm) || null, tardeDesde: /^\d{2}:\d{2}$/.test(String(i.cl_pm_from || "")) ? i.cl_pm_from : "13:00", texto: i.cl_text || "", resposta: i.cl_reply || "", ...fonte } : null,
        brand: co.settings?.brand || "barber", popCfg: co.settings?.pop || null,
        // Horário de funcionamento (Configurações): fora dele e nos dias fechados não consulta a AppBarber nem manda lembrete.
        horario: (() => { const o = co.settings?.ocup || {}, ok = (v: unknown, d: string) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : d);
          // abertura/fechamento = os de hoje (São Paulo); "semana" tem o horário de cada dia aberto (sábado pode fechar mais cedo).
          const fechados = Array.isArray(o.closed) ? o.closed.map(Number) : [], dia = (d: number) => { const x = (o.dias || {})[d]; return Array.isArray(x) && ok(x[0], "") && ok(x[1], "") ? [x[0], x[1]] : [ok(o.open, "09:00"), ok(o.close, "20:00")]; };
          const hoje = dia(new Date(Date.now() - 3 * 3600000).getUTCDay()), semana: Record<number, string[]> = {}; for (let d = 0; d < 7; d++) if (!fechados.includes(d)) semana[d] = dia(d);
          return { abertura: hoje[0], fechamento: hoje[1], fechados, semana }; })(),
        barbers: (barbers || []).filter((b) => b.active !== false).map((b) => ({ id: b.id, name: b.name, phone: fone.get(String(b.id)) || "", ...(fid.has(String(b.id)) ? { fid: fid.get(String(b.id)) } : {}) })),
        pop: (pop || []).map((r) => ({ barberId: r.barber_id, day: r.day, ...(r.data || {}) })),
        entries: (entries || []).map((e) => ({ barberId: e.barber_id, date: e.date, source: e.source, ...(e.data || {}) })),
        memorias,
        // Agente de tráfego do Google Ads: teto, autonomia, "Analisar agora" e os ajustes que o gestor pediu para desfazer.
        trafego: i.ga_on ? { cliente: String(i.ga_customer || "").replace(/\D/g, "") || null, teto: Math.max(50, Math.min(100000, Number(i.ga_teto) || 2000)),
          auto: i.ga_auto && typeof i.ga_auto === "object" ? i.ga_auto : {}, pedido: i.ga_pedido || null,
          desfazer: ((await db.from("ads_acoes").select("id, desfazer").eq("company_id", i.company_id).eq("status", "desfazer").limit(20)).data || []) } : null,
        agendaApp: agOn.has(i.company_id) && !["pedido", "qr", "conectado"].includes(String(i.wa_app_estado || "")), // (empresa com o WhatsApp conectado pelo app usa a sessão própria)
        // web app de agendamento: o servidor manda os códigos e confirmações pelo WhatsApp
        instagram: i.ig_on && i.ig_token && i.ia_on ? { ligado: true } : null, // a atendente IA responde o Direct
        // "Gerar a análise agora" pelo app: rm_pedido = "AAAA-MM@quando" (o "quando" separa um pedido do outro).
        // Revisão das conversas de um dia (pedido do gestor): rv_pedido = "AAAA-MM-DD@quando".
        revisao_pedido: /^\d{4}-\d{2}-\d{2}(@|$)/.test(String(i.rv_pedido || "")) ? String(i.rv_pedido) : null,
        mensal_pedido: /^\d{4}-\d{2}(@|$)/.test(String(i.rm_pedido || "")) ? String(i.rm_pedido).slice(0, 7) : null, mensal_pedido_em: String(i.rm_pedido || ""),
        // Botão "Atualizar servidor agora" do app (até o servidor responder com a versão).
        atualizar: !!(i.srv_update_req && (!i.srv_update_done || i.srv_update_done < i.srv_update_req) && Date.now() - new Date(i.srv_update_req).getTime() < 30 * 60000),
        // Boletim do dono: pronto a partir do horário escolhido, uma vez por dia (o servidor manda e avisa bo_enviado).
        boletim: await (async () => {
          if (!i.bo_on || (i.bo_sent_on === hoje && !i.bo_force)) return null;
          const agora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
          if (!i.bo_force && agora < (/^\d{2}:\d{2}$/.test(String(i.bo_hour || "")) ? i.bo_hour : "20:30")) return null;
          const fone = String(i.bo_phone || i.ia_report_phone || "").replace(/\D/g, "").slice(0, 15); if (fone.length < 10) return null;
          return { fone, texto: await (i.bo_juntar ? boletimJunto : boletimTexto)(db, i, co, hoje, barbers || [], entries || []) };
        })(),
      });
      // Os números do servidor (principal e 2º chip) são da empresa dona do servidor: a que conectou o número pelo app ou
      // usa a atendente IA ou os lembretes da equipe. Outra empresa só fala com os clientes pelo WhatsApp próprio (conectado
      // pelo app); se ele cair, as mensagens dela esperam a reconexão, nunca saem pelo número de outra empresa.
      const emp: any = empresas[empresas.length - 1], mud = await mudancasDe(co.id);
      if (mud) {
        emp.unidade = mud.unidade; emp.mudancas = mud.lista; emp.endereco = (await unidadeInfo(co.id)).endereco; emp.agendaLink = (await unidadeInfo(co.id)).link; emp.nome = `${co.name} (${mud.unidade})`;
        // A Sofia desta unidade também marca na agenda própria das outras unidades (quando o cliente escolhe a unidade),
        // com a AppBarber ou já na agenda própria (Nova América depois da virada).
        const unSofia = emp.sofia && fonte ? await Promise.all(irmas(co.id).filter((x) => agUsa.has(x) && !(ints || []).some((y: any) => y.company_id === x && y.est_code)).map(async (x) => { const u = await unidadeInfo(x);
          return { id: x, nome: u.nome, endereco: u.endereco, mapa: u.mapa, link: u.link, equipe: u.barbers.filter((b: any) => b.active).map((b: any) => b.name), cfg: { codigo_estabelecimento: x, codigo_filial: "", appbarber_api_key: await assinar(x), api_base: base, propria: true } }; })) : [];
        const ids = new Set(unSofia.map((u: any) => u.nome)); mud.irmas = mud.irmas.map((u: any) => ({ ...u, sofia: ids.has(u.nome) }));
        if (emp.sofia) emp.sofia = { ...emp.sofia, notas: (emp.sofia.notas + notaUnidades(mud)).slice(0, 10000), mudancas: mud.lista, unidades: unSofia, ...(unSofia.length ? { barbearia: co.name } : {}) };
      }
      // Link de avaliação no Google de cada unidade (fb_reply): elogio espontâneo a um profissional recebe o da unidade dele.
      if (emp.sofia) {
        const ids = [co.id, ...irmas(co.id)], av: any[] = [];
        const { data: fr } = await db.from("integrations").select("company_id, fb_reply").in("company_id", ids);
        for (const r of fr || []) { const resp = String(r.fb_reply || "").trim(); if (!resp) continue; const u = await unidadeInfo(r.company_id);
          av.push({ unidade: u.nome, aqui: r.company_id === co.id, profs: u.barbers.filter((b: any) => b.active).map((b: any) => b.name), resposta: resp.slice(0, 1200) }); }
        // Celulares da equipe das unidades irmãs: quem escreve desse número é da equipe, não cliente.
        const eqIr: any[] = [];
        for (const x of irmas(co.id)) { const u = await unidadeInfo(x), ativos = new Map(u.barbers.filter((b: any) => b.active).map((b: any) => [String(b.id), b.name]));
          const { data: pf } = await db.from("profiles").select("barber_id, phone, status").eq("company_id", x).not("phone", "is", null);
          for (const p of pf || []) if (p.barber_id && p.phone && p.status !== "bloqueado" && ativos.has(String(p.barber_id))) eqIr.push({ nome: ativos.get(String(p.barber_id)), fone: String(p.phone), unidade: u.nome }); }
        emp.sofia = { ...emp.sofia, avaliacao: av, equipeIrmas: eqIr.slice(0, 60) };
      }
      // Unidade que usa o WhatsApp de outra unidade da mesma barbearia (wa_numero_de): fala pelos números dela.
      // Unidade com WhatsApp próprio (wa_proprio): o servidor abre um processo só para ela. Até o número dela ser
      // conectado pelo QR code (cl_qr_estado = ok), continua falando pelo número da unidade irmã.
      // Pagamento antecipado para quem faltou sem avisar (ag_config.sinal): a atendente cobra o Pix antes de marcar.
      if (emp.sofia) {
        const { data: sc } = await db.from("ag_config").select("sinal").eq("company_id", co.id).maybeSingle();
        const s = (sc && sc.sinal) || {};
        emp.sofia = { ...emp.sofia, antecipado: s.on && String(s.pix || "").trim() ? { faltas: Math.max(1, Number(s.faltas) || 2), modo: s.modo === "fixo" ? "fixo" : "total", valor: Number(s.valor) || 0,
          pix: String(s.pix).slice(0, 120), titular: String(s.titular || "").slice(0, 80) } : null };
      }
      emp.numeroProprio = !!i.wa_proprio; emp.proprioOk = !!i.wa_proprio && i.cl_qr_estado === "ok";
      if (emp.numeroProprio && !emp.proprioOk) emp.sofia = null; // a Sofia desta unidade só liga no número dela
      const numeroDaIrma = !emp.proprioOk && !!(i.wa_numero_de && irmas(co.id).includes(i.wa_numero_de) && (ints || []).some((x: any) => x.company_id === i.wa_numero_de && (x.cl_qr_estado || x.ia_on || x.wa_on)));
      if (numeroDaIrma) emp.numeroDe = i.wa_numero_de;
      // Cópia única dos serviços e clientes da AppBarber para outra unidade (copia_pedido = "<empresa destino>@<quando>").
      // Agendamentos da AppBarber que passaram para a agenda própria de outra unidade (ab_id = comanda de origem):
      // esta unidade não manda lembrete/confirmação nem conta na previsão deles (a outra unidade cuida).
      if (fonte && !fonte.propria && irmas(co.id).length) {
        const { data: mv } = await db.from("ag_agendamentos").select("ab_id").in("company_id", irmas(co.id)).not("ab_id", "is", null).gte("inicio", new Date(Date.now() - 86400000).toISOString()).limit(5000);
        (emp as any).abMovidos = [...new Set((mv || []).map((x: any) => String(x.ab_id)))];
      }
      const cp = String(i.copia_pedido || "").match(/^([0-9a-f-]{36})@([^#]+)(#precos(?::([0-9,-]+))?|#agenda|#bloqueios|#assinantes|#comissoes(?::produtos)?|#auditoria:(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})(?:,(\d+))?)?$/);
      if (cp && fonte && !fonte.propria && (irmas(co.id).includes(cp[1]) || cp[1] === co.id /* a própria: passagem para a agenda própria */) && (!i.copia_feita || new Date(i.copia_feita).getTime() < new Date(cp[2]).getTime())) emp.copia = { para: cp[1], em: cp[2], ...(cp[3] && cp[3].startsWith("#comissoes") ? { modo: "comissoes", soProdutos: cp[3] === "#comissoes:produtos", nomes: ((await db.from("barbers").select("name").eq("company_id", cp[1])).data || []).map((x: any) => String(x.name || "")).filter(Boolean) } : cp[3] === "#agenda" ? { modo: "agenda" } : cp[3] === "#bloqueios" ? { modo: "bloqueios" } : cp[3] === "#assinantes" ? { modo: "assinantes" } : cp[3] && cp[3].startsWith("#auditoria") ? { modo: "auditoria", ini: cp[5], fim: cp[6], minimo: Number(cp[7]) || 100, ler: Array.isArray(i.copia_ler) ? i.copia_ler.map(String).filter((x: string) => /^\d{3,15}$/.test(x)).slice(0, 300) : [] } : cp[3] ? { modo: "precos", dias: String(cp[4] || "").split(",").filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, 4) } : {}) };
      // Auditoria de comissões de uma unidade que já passou para a agenda própria: lê a AppBarber antiga (código guardado
      // em settings.appbarber_antigo e a chave que ficou na integração), só leitura, sem religar a agenda da AppBarber.
      if (cp && cp[3] && cp[3].startsWith("#auditoria") && fonte && fonte.propria && cp[1] === co.id && i.api_key && co.settings?.appbarber_antigo?.est_code && (!i.copia_feita || new Date(i.copia_feita).getTime() < new Date(cp[2]).getTime()))
        emp.copia = { para: cp[1], em: cp[2], modo: "auditoria", ini: cp[5], fim: cp[6], minimo: Number(cp[7]) || 100, ler: Array.isArray(i.copia_ler) ? i.copia_ler.map(String).filter((x: string) => /^\d{3,15}$/.test(x)).slice(0, 300) : [], cfg: { codigo_estabelecimento: String(co.settings.appbarber_antigo.est_code), codigo_filial: String(co.settings.appbarber_antigo.branch_code || ""), appbarber_api_key: i.api_key } };
      if (!(i.cl_qr_estado || i.ia_on || i.wa_on || numeroDaIrma)) Object.assign(empresas[empresas.length - 1], { feedback: null, aniversario: null, sofia: null, reconquista: null,
        retorno: null, indicacao: null, otimizar: null, agendaCheia: null, planos: null, confirmacao: null, vagas: null, clientes: null, agendaApp: false, wa_clientes: null });
      // Feedback pela unidade irmã (fb_pela_irma): o pedido de feedback sai pelo número da Sofia da irmã, e o número
      // desta unidade fica só com lembretes e códigos (menos mensagens num número em aquecimento).
      const eu: any = empresas[empresas.length - 1];
      if (i.fb_pela_irma && eu.company_id === co.id && eu.feedback && irmas(co.id).length) {
        if (url.searchParams.get("avisos") === "1") fbIrma.push({ company_id: co.id, nome: eu.nome, unidade: eu.unidade, feedback: eu.feedback, appbarber: eu.appbarber, soFeedback: true, cfg: { ligado: false } });
        eu.feedback = null;
      }
      // Lembretes e confirmações pela unidade irmã (lemb_pela_irma): número em aquecimento fica só com as respostas aos
      // clientes e os avisos da equipe; lembrete e confirmação saem pelo número da Sofia da irmã (já conhecido dos clientes).
      // Lembretes já mandados hoje por qualquer um dos números (para o outro não repetir).
      if (eu.company_id === co.id && eu.clientes) { const lf = i.lemb_feitos || {}; eu.clientes = { ...eu.clientes, feitos: lf.dia === new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()) && Array.isArray(lf.cods) ? lf.cods.slice(-3000) : [] }; }
      // Reserva: o número da Sofia da irmã está no limite; por 30 min os lembretes ficam com o número desta unidade.
      const reserva = !!(i.lemb_reserva_ate && Date.parse(i.lemb_reserva_ate) > Date.now());
      if (i.lemb_pela_irma && eu.company_id === co.id && (eu.clientes || eu.confirmacao) && irmas(co.id).length) {
        if (url.searchParams.get("avisos") === "1") {
          const extra = { endereco: eu.endereco, mudancas: eu.mudancas, abMovidos: eu.abMovidos, clientes: reserva ? null : eu.clientes, confirmacao: eu.confirmacao, numeroDe: i.wa_numero_de || irmas(co.id)[0] };
          const ja = fbIrma.find((x: any) => x.company_id === co.id); // feedback pela irmã já criou a entrada: junta
          if (ja) Object.assign(ja, extra); else fbIrma.push({ company_id: co.id, nome: eu.nome, unidade: eu.unidade, appbarber: eu.appbarber, ...extra, soFeedback: true, cfg: { ligado: false } });
        }
        if (!reserva) eu.clientes = null;
        eu.confirmacao = null;
      }
    }
    for (const x of fbIrma) empresas.push(x); // só o programa principal (número da Sofia) recebe
    // WhatsApp do salão desconectado há mais de 3 minutos: avisa o número escolhido pela empresa (uma vez por queda).
    // Quem pega o aviso primeiro (programa da equipe ou dos clientes) manda; se não conseguir, devolve (wa_app_avisado).
    let avisosWaApp: unknown[] = [];
    if (url.searchParams.get("avisos") === "1") {
      // Avisa 3 min depois de cair; no 1º dia repete a cada 4 horas (8h às 21h); depois, só 1 vez por dia, às 9h.
      const hSP = (new Date().getUTCHours() + 21) % 24, agoraMs = Date.now(), iso = (h: number) => new Date(agoraMs - h * 3600000).toISOString();
      const repete = [hSP >= 8 && hSP < 21 ? `and(wa_app_avisado_em.lt.${iso(4)},wa_app_em.gt.${iso(24)})` : "", hSP === 9 ? `and(wa_app_avisado_em.lt.${iso(20)},wa_app_em.lte.${iso(24)})` : ""].filter(Boolean).join(",");
      const { data: av } = await db.from("integrations").update({ wa_app_avisado_em: new Date().toISOString() }).eq("wa_app_estado", "desconectado").not("wa_app_alerta", "is", null)
        .or(`wa_app_avisado_em.is.null${repete ? "," + repete : ""}`).lt("wa_app_em", new Date(Date.now() - 3 * 60000).toISOString()).select("company_id, wa_app_alerta, wa_app_numero, wa_app_em");
      for (const a of av || []) {
        // wa_app_alerta pode ter mais de um número (separados por vírgula).
        const fones = String(a.wa_app_alerta || "").split(/[,;\/\n]+/).map((x) => x.replace(/\D/g, "")).filter((x) => x.length >= 10).slice(0, 5); if (!fones.length) continue;
        const { data: c } = await db.from("companies").select("name, settings").eq("id", a.company_id).maybeSingle();
        const fim = String(a.wa_app_numero || "").slice(-4), un = String(c?.settings?.unidadeNome || "").trim();
        const fmt = (o: any) => new Date(a.wa_app_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", ...o });
        const desde = a.wa_app_em ? (fmt({ day: "2-digit", month: "2-digit" }) === new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) ? "" : fmt({ day: "2-digit", month: "2-digit" }) + " às ") + fmt({ hour: "2-digit", minute: "2-digit" }) : "";
        for (const fone of fones) avisosWaApp.push({ company_id: a.company_id, fone, texto: `⚠️ Gestão Barber IA: o WhatsApp da ${c?.name || "empresa"}${un ? ` (${un})` : ""}${fim ? ` (final ${fim})` : ""} se desconectou do sistema${desde ? ` (desde ${desde})` : ""}.\n\nEnquanto ele estiver desconectado, os clientes não recebem lembretes, confirmações nem o código para agendar pelo link.\n\nPara religar: abra o app › Configurações › WhatsApp do salão › Conectar WhatsApp e leia o QR code com o celular do salão.` });
      }
    }
    return json({ hoje, empresas, avisosWaApp });
  }

  if (req.method === "GET") {
    const { data: ints, error } = await db.from("integrations")
      .select("company_id, provider, est_code, api_key, branch_code, names, fb_on, ab_diag, cmd_excluir").eq("active", true);
    if (error) return json({ erro: error.message }, 500);
    const ids = (ints || []).filter((i) => i.est_code && i.api_key).map((i) => i.company_id);
    if (!ids.length) return json({ empresas: [] });
    const [{ data: cos }, { data: keys }, { data: plans }] = await Promise.all([
      db.from("companies").select("id, name, sub_status, paid_until, plan_id").in("id", ids),
      db.from("api_keys").select("company_id, key").in("company_id", ids),
      db.from("plans").select("id, api"),
    ]);
    const keyOf = new Map((keys || []).map((k) => [k.company_id, k.key]));
    const apiPlan = new Map((plans || []).map((p) => [p.id, !!p.api]));
    const empresas = [];
    for (const i of ints || []) {
      const co = (cos || []).find((c) => c.id === i.company_id);
      if (!co || !keyOf.get(i.company_id)) continue;
      // Mesma regra da função lancamentos: plano pago com API (ou cortesia) e assinatura em dia.
      const paidUntil = co.paid_until ? new Date(co.paid_until + "T23:59:59Z").getTime() + 86400000 : 0;
      const pago = ["active", "courtesy", "canceled"].includes(co.sub_status) && paidUntil >= Date.now();
      if (!pago || !(apiPlan.get(co.plan_id) || co.sub_status === "courtesy")) continue;
      empresas.push({
        company_id: i.company_id, nome: co.name, provider: i.provider,
        codigo_estabelecimento: i.est_code, appbarber_api_key: i.api_key,
        codigo_filial: i.branch_code || undefined, nomes: i.names || {},
        gestao_api_key: keyOf.get(i.company_id),
        feedback: !!i.fb_on, // a sincronização separa as comandas pagas de clientes novos para o pedido de feedback
        ...(/^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}/.test(String(i.ab_diag || "")) ? { diagnostico: String(i.ab_diag) } : {}),
        ...(Array.isArray(i.cmd_excluir) && i.cmd_excluir.length ? { comanda_excluir: i.cmd_excluir.map((x: unknown) => String(x).slice(0, 60)).slice(0, 30) } : {}), // não contam para a maior comanda // conferência das comandas pedida pelo app
      });
    }
    return json({ empresas });
  }

  if (req.method === "POST") {
    let b: any;
    try { b = await req.json(); } catch { return json({ erro: "JSON inválido." }, 400); }
    if (!b?.company_id) return json({ erro: "Falta company_id." }, 400);
    // Consultas à AppBarber feitas pelo servidor (cada uma gasta 1 crédito) e aviso de saldo esgotado.
    const usoN = Math.max(0, Math.min(5000, Number(b.creditos) || 0)), zero = b.sem_saldo === true;
    if (usoN || zero) await db.rpc("ab_add_uso", { p_company: b.company_id, p_n: usoN, p_zero: zero });
    // Por função (para o levantamento do consumo): sem "acao" = status da sincronização (sincronizar.mjs).
    if (usoN) await db.rpc("ab_uso_fonte", { p_company: b.company_id, p_fonte: String(b.fonte || (b.acao ? "sem_fonte" : "sincronizacao")).slice(0, 40), p_n: usoN });
    if (b.acao === "ab_uso") return json({ ok: true });
    // Resumo de vendas do cliente (produtos que já comprou, extras que já fez, o que ainda não vendeu) para o aviso de chegada.
    if (b.acao === "vendas_resumo") {
      const { data, error } = await db.rpc("ag_vendas_resumo", { cid: b.company_id, f: String(b.fone || "").slice(0, 20) });
      return json({ ok: !error, texto: error ? "" : String(data || "") });
    }
    // Diagnóstico: cabeçalhos e campos da última resposta da AppBarber (para achar o saldo de créditos).
    if (b.acao === "ab_info") {
      const info = b.info && typeof b.info === "object" && JSON.stringify(b.info).length < 8000 ? b.info : null;
      if (info) await db.from("integrations").update({ ab_info: info }).eq("company_id", b.company_id);
      return json({ ok: true });
    }
    // Lista de serviços da AppBarber (código e nome) para o app sugerir os nomes ao montar as ofertas.
    // Visitas dos clientes nesta unidade (histórico da AppBarber) para as outras unidades da barbearia com agenda
    // própria (mesmo dono): lá quem já veio aqui não aparece como "primeira vez".
    if (b.acao === "jornada_ab") { // quem atende em cada dia (horários livres da AppBarber): folga automática no checklist
      const dias = (Array.isArray(b.dias) ? b.dias : []).slice(0, 14).filter((d: any) => d && /^\d{4}-\d\d-\d\d$/.test(String(d.dia)))
        .map((d: any) => ({ dia: String(d.dia), profs: (Array.isArray(d.profs) ? d.profs : []).slice(0, 60).map((p: any) => ({ nome: String(p && p.nome || "").slice(0, 80), completo: String(p && p.completo || "").slice(0, 120) })) }));
      // Junta com as leituras anteriores (até 4 semanas): uma semana só pode ter feriado ou alguém com a agenda cheia.
      const { data: ant } = await db.from("integrations").select("jornada_ab").eq("company_id", b.company_id).maybeSingle();
      const lim = new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10), por = new Map();
      for (const d of [...((ant && ant.jornada_ab && Array.isArray(ant.jornada_ab.dias)) ? ant.jornada_ab.dias : []), ...dias]) if (d && String(d.dia) >= lim) por.set(String(d.dia), d);
      const todos = [...por.values()].sort((x: any, y: any) => String(x.dia).localeCompare(String(y.dia))).slice(-42);
      await db.from("integrations").update({ jornada_ab: { em: new Date().toISOString(), dias: todos } }).eq("company_id", b.company_id);
      return json({ ok: true, n: todos.length });
    }
    if (b.acao === "historico_web") { // visitas e horários marcados na AppBarber, para o Web App do cliente
      const tipo = b.tipo === "futuros" ? "futuros" : "visitas", agora = new Date().toISOString();
      const linha = (v: any) => Array.isArray(v) ? [String(v[0] || "").slice(0, 10), Math.max(0, Math.min(1439, Number(v[1]) || 0)), String(v[2] || "").slice(0, 80), String(v[3] || "").slice(0, 200)] : null;
      const lista = (Array.isArray(b.lista) ? b.lista : []).slice(0, 500).filter((x: any) => Array.isArray(x) && /^\d{10}$/.test(String(x[0])) && Array.isArray(x[1]))
        .map((x: any) => ({ company_id: b.company_id, fone_key: String(x[0]), [tipo]: x[1].slice(0, 15).map(linha).filter((v: any) => v && /^\d{4}-\d\d-\d\d$/.test(v[0])), atualizado: agora }));
      // Marcados: a lista nova substitui a anterior (quem desmarcou some).
      if (tipo === "futuros" && b.primeira) await db.from("ag_historico_ext").update({ futuros: null }).eq("company_id", b.company_id).not("futuros", "is", null);
      if (lista.length) { const { error } = await db.from("ag_historico_ext").upsert(lista, { onConflict: "company_id,fone_key" }); if (error) return json({ erro: error.message }, 500); }
      return json({ ok: true, n: lista.length });
    }
    if (b.acao === "visitas_irmas") {
      const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", b.company_id).eq("role", "gestor").eq("status", "ativo");
      const { data: irm } = await db.from("company_members").select("company_id").eq("role", "gestor").eq("status", "ativo").in("user_id", (donos || []).map((d: any) => d.user_id)).neq("company_id", b.company_id);
      const ids = [...new Set((irm || []).map((x: any) => x.company_id))];
      const { data: comAg } = ids.length ? await db.from("ag_config").select("company_id").in("company_id", ids) : { data: [] };
      const { data: co } = await db.from("companies").select("name, settings").eq("id", b.company_id).maybeSingle();
      const fonte = String(co?.settings?.unidadeNome || co?.name || "outra unidade").slice(0, 60);
      const lista = (Array.isArray(b.lista) ? b.lista : []).slice(0, 20000).filter((x: any) => Array.isArray(x) && /^\d{10}$/.test(String(x[0])))
        .map((x: any) => [String(x[0]), Math.max(0, Math.min(9999, Number(x[1]) || 0)), String(x[2] || "").slice(0, 10), String(x[3] || "").slice(0, 10)]);
      let n = 0;
      for (const c of comAg || []) { const { data, error } = await db.rpc("ag_visitas_unidade", { p_para: c.company_id, p_lista: lista, p_fonte: fonte }); if (error) return json({ erro: error.message }, 500); n += Number(data) || 0; }
      return json({ ok: true, n });
    }
    // Cópia para outra unidade da mesma barbearia (só para uma empresa irmã, com o mesmo dono).
    if (b.acao === "copia_servicos" || b.acao === "copia_clientes" || b.acao === "copia_feita" || b.acao === "copia_erro" || b.acao === "copia_precos" || b.acao === "copia_agenda" || b.acao === "copia_bloqueios" || b.acao === "copia_comissoes" || b.acao === "auditoria_res" || b.acao === "copia_assinantes") {
      const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", b.company_id).eq("role", "gestor").eq("status", "ativo");
      const { data: ok } = await db.from("company_members").select("company_id").eq("company_id", String(b.para || "")).eq("role", "gestor").eq("status", "ativo").in("user_id", (donos || []).map((d: any) => d.user_id)).limit(1);
      if (!ok || !ok.length) return json({ erro: "A empresa de destino não é outra unidade desta barbearia." }, 403);
      const para = String(b.para);
      if (b.acao === "copia_erro") { await db.from("integrations").update({ copia_resumo: String(b.erro || "erro").slice(0, 300) }).eq("company_id", b.company_id); return json({ ok: true }); }
      if (b.acao === "copia_bloqueios") { // bloqueios e jornada lidos da AppBarber (lançados na outra unidade depois, com conferência)
        const l = b.lista && typeof b.lista === "object" ? b.lista : {}, tam = JSON.stringify(l).length;
        if (tam > 4000000) return json({ erro: "Lista grande demais." }, 400);
        await db.from("integrations").update({ copia_agenda: l, copia_feita: new Date().toISOString(), copia_resumo: `${(l.bloqueios || []).length} bloqueio(s) e a jornada de ${(l.dispo || []).length} consulta(s) lidos da AppBarber` }).eq("company_id", b.company_id);
        return json({ ok: true });
      }
      if (b.acao === "copia_assinantes") { // assinantes dos planos da AppBarber (para lançar os planos na agenda própria, com conferência)
        const lista = (Array.isArray(b.lista) ? b.lista : []).slice(0, 3000).filter((x: any) => x && typeof x === "object" && JSON.stringify(x).length < 2000);
        await db.from("integrations").update({ copia_assinantes: lista, copia_feita: new Date().toISOString(), copia_resumo: `${lista.length} assinante(s) lidos da AppBarber` }).eq("company_id", b.company_id);
        return json({ ok: true, n: lista.length });
      }
      if (b.acao === "auditoria_res") { // auditoria de comissões lida da AppBarber (só leitura; analisada depois)
        const l = b.lista && typeof b.lista === "object" ? b.lista : {};
        if (JSON.stringify(l).length > 4000000) return json({ erro: "Lista grande demais." }, 400);
        await db.from("integrations").update({ copia_auditoria: l, copia_feita: new Date().toISOString(), copia_resumo: `auditoria de comissões: ${Number(l.lidas) || 0} comanda(s) de ${Number(l.caixas) || 0} caixa(s)` }).eq("company_id", b.company_id);
        return json({ ok: true });
      }
      if (b.acao === "copia_comissoes") { // % de comissão por profissional, serviço e produto lidos da AppBarber (aplicados depois, com conferência)
        let l = b.lista && typeof b.lista === "object" ? b.lista : {};
        if (JSON.stringify(l).length > 2000000) return json({ erro: "Lista grande demais." }, 400);
        if (l.soProdutos) { const { data: ant } = await db.from("integrations").select("copia_comissoes").eq("company_id", b.company_id).maybeSingle(); l = { ...((ant && ant.copia_comissoes) || {}), produtos: l.produtos || [], erroProd: l.erroProd || null }; }
        await db.from("integrations").update({ copia_comissoes: l, copia_feita: new Date().toISOString(), copia_resumo: `comissões lidas da AppBarber: ${(l.itens || []).length} item(ns) de ${Number(l.comandas) || 0} comanda(s) e ${(l.produtos || []).length} produto(s)${l.erroProd ? " · produtos: " + l.erroProd : ""}` }).eq("company_id", b.company_id);
        return json({ ok: true });
      }
      if (b.acao === "copia_agenda") { // agendamentos futuros da AppBarber (lançados na outra unidade depois, com conferência)
        const lista = (Array.isArray(b.lista) ? b.lista : []).slice(0, 3000).filter((x: any) => x && typeof x === "object" && JSON.stringify(x).length < 4000);
        await db.from("integrations").update({ copia_agenda: lista, copia_feita: new Date().toISOString(), copia_resumo: `${lista.length} agendamento(s) lidos da AppBarber` }).eq("company_id", b.company_id);
        return json({ ok: true, n: lista.length });
      }
      if (b.acao === "copia_precos") { // tabela de preços por profissional e dia lida da AppBarber (aplicada depois, com conferência)
        const lista = (Array.isArray(b.lista) ? b.lista : []).slice(0, 3000).map((x: any) => ({ servico: String(x.servico || "").slice(0, 80), dia: String(x.dia || "").slice(0, 10), prof: String(x.prof || "").slice(0, 80), valor: Number(x.valor) || 0, desconto: Number(x.desconto) || 0 }));
        await db.from("integrations").update({ copia_precos: lista, copia_feita: new Date().toISOString(), copia_resumo: `${lista.length} preço(s) lidos da AppBarber` }).eq("company_id", b.company_id);
        return json({ ok: true, n: lista.length });
      }
      if (b.acao === "copia_servicos") {
        const { data: ex } = await db.from("ag_servicos").select("nome").eq("company_id", para);
        const tem = new Set((ex || []).map((x: any) => String(x.nome).toLowerCase().trim()));
        const novos = (Array.isArray(b.lista) ? b.lista : []).slice(0, 400).map((x: any, k: number) => ({ company_id: para, nome: String(x.nome || "").trim().slice(0, 80), duracao: Math.max(5, Math.min(600, Number(x.minutos) || 30)),
          preco: Number(x.preco) >= 0 ? Number(x.preco) : 0, ativo: true, online: true, ordem: k, descricao: String(x.obs || "").slice(0, 500) })).filter((x: any) => x.nome && !tem.has(x.nome.toLowerCase()));
        if (novos.length) { const { error } = await db.from("ag_servicos").insert(novos); if (error) return json({ erro: error.message }, 500); }
        return json({ ok: true, novos: novos.length });
      }
      if (b.acao === "copia_clientes") {
        const nasc = (t: any) => { const v = String(t || ""), m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/) || v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const iso = m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]}-${m[1]}`; return /^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(iso) ? iso : null; };
        const vistos = new Set<string>(), rows: any[] = [];
        for (const x of (Array.isArray(b.lista) ? b.lista : []).slice(0, 2000)) {
          let f = String(x.fone || "").replace(/\D/g, ""); if (f.length > 11 && f.startsWith("55")) f = f.slice(2); if (f.length < 10 || f.length > 11 || vistos.has(f)) continue; vistos.add(f);
          const nome = String(x.nome || "").trim().replace(/\s+/g, " "), k = nome.indexOf(" ");
          rows.push({ company_id: para, nome: (k > 0 ? nome.slice(0, k) : nome).slice(0, 40) || "Cliente", sobrenome: k > 0 ? nome.slice(k + 1).slice(0, 60) : "", fone: f, nascimento: nasc(x.nascimento),
            historico: { origem: "appbarber_unidade", importado_em: new Date().toISOString() } });
        }
        let n = 0; for (let k = 0; k < rows.length; k += 500) { const { data, error } = await db.from("ag_clientes").upsert(rows.slice(k, k + 500), { onConflict: "company_id,fone", ignoreDuplicates: true }).select("id"); if (error) return json({ erro: error.message }, 500); n += (data || []).length; }
        return json({ ok: true, novos: n });
      }
      await db.from("integrations").update({ copia_feita: new Date().toISOString(), copia_resumo: String(b.resumo || "").slice(0, 300) }).eq("company_id", b.company_id);
      return json({ ok: true });
    }
    if (b.acao === "ab_servicos") {
      const lista = (Array.isArray(b.lista) ? b.lista : []).slice(0, 400).map((x: any) => ({ codigo: Number(x.codigo) || 0, nome: String(x.nome || "").slice(0, 80), preco: Number(x.preco) || null, minutos: Number(x.minutos) || null })).filter((x: any) => x.nome);
      const { error } = await db.from("integrations").update({ ab_services: lista }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    // Resultado da atendente IA e do totem: eventos (agendamentos, custo…) e o comparecimento conferido depois.
    if (b.acao === "ia_eventos") {
      const lista = (Array.isArray(b.eventos) ? b.eventos : []).slice(0, 200).map((x: any) => ({
        company_id: b.company_id, em: typeof x.em === "string" ? x.em : new Date().toISOString(), tipo: String(x.tipo || "").slice(0, 20),
        origem: x.origem ? String(x.origem).slice(0, 20) : null, valor: Number.isFinite(Number(x.valor)) ? Number(x.valor) : null,
        ref: x.ref ? String(x.ref).slice(0, 80) : null, dados: x.dados && typeof x.dados === "object" ? x.dados : {} })).filter((x: any) => x.tipo);
      if (!lista.length) return json({ ok: true });
      const { error } = await db.from("ia_eventos").upsert(lista, { onConflict: "company_id,ref", ignoreDuplicates: true });
      return error ? json({ erro: error.message }, 500) : json({ ok: true, n: lista.length });
    }
    // Memória do cliente (atendente IA): a cópia do servidor, para a equipe ver no app. Não mexe em app_em.
    if (b.acao === "ia_memoria") {
      const chave = String(b.chave || "").replace(/[^a-f0-9]/g, "").slice(0, 32);
      if (!chave) return json({ erro: "Chave inválida." }, 400);
      const notas = (Array.isArray(b.notas) ? b.notas : []).slice(-10).map((n: any) => ({ t: String(n && n.t || "").slice(0, 120), em: String(n && n.em || "").slice(0, 10) })).filter((n: any) => n.t);
      const { error } = await db.from("ia_memorias").upsert({ company_id: b.company_id, chave, nome: String(b.nome || "").slice(0, 60), fone4: String(b.fone4 || "").replace(/\D/g, "").slice(-4), notas, atualizado: new Date().toISOString() }, { onConflict: "company_id,chave" });
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    // Agente de tráfego do Google Ads.
    // Clientes do mês para o fechamento (novos = 1ª visita; únicos), calculados pelo servidor a partir da agenda.
    if (b.acao === "fc_clientes") {
      const { data: g } = await db.from("integrations").select("fc_clientes").eq("company_id", b.company_id).maybeSingle();
      const atual: any = (g && g.fc_clientes) || {};
      for (const x of (Array.isArray(b.meses) ? b.meses : []).slice(0, 3)) if (/^\d{4}-\d{2}$/.test(String(x.ym))) atual[x.ym] = { unicos: Math.round(Number(x.unicos) || 0), novos: x.novos == null ? null : Math.round(Number(x.novos) || 0), em: new Date().toISOString() };
      for (const k of Object.keys(atual).sort().slice(0, -24)) delete atual[k];
      const { error } = await db.from("integrations").update({ fc_clientes: atual }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    // Avaliações no Google por mês (fechamento): { AAAA-MM: { novas, total, nota, desde } }.
    if (b.acao === "fc_google") {
      const { data: g } = await db.from("integrations").select("fc_google").eq("company_id", b.company_id).maybeSingle();
      const atual: any = (g && g.fc_google) || {};
      for (const x of (Array.isArray(b.meses) ? b.meses : []).slice(0, 3)) if (/^\d{4}-\d{2}$/.test(String(x.ym))) atual[x.ym] = { novas: Math.max(0, Math.round(Number(x.novas) || 0)), total: Math.round(Number(x.total) || 0), nota: Number(x.nota) || null, desde: /^\d{4}-\d{2}-\d{2}$/.test(String(x.desde || "")) ? x.desde : null, em: new Date().toISOString() };
      for (const k of Object.keys(atual).sort().slice(0, -24)) delete atual[k];
      const { error } = await db.from("integrations").update({ fc_google: atual }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "ga_status") {
      const { error } = await db.from("integrations").update({ ga_status: String(b.status || "").slice(0, 500), ga_status_at: new Date().toISOString() }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "ga_dados") {
      if (JSON.stringify(b.resumo || {}).length > 200000) return json({ erro: "Grande demais." }, 400);
      const dias = (Array.isArray(b.dias) ? b.dias : []).slice(0, 3000).filter((x: any) => /^\d{4}-\d{2}-\d{2}$/.test(String(x.dia)) && x.campanha_id).map((x: any) => ({
        company_id: b.company_id, dia: x.dia, campanha_id: String(x.campanha_id).slice(0, 30), campanha: String(x.campanha || "").slice(0, 120), custo: Number(x.custo) || 0,
        cliques: Math.round(Number(x.cliques) || 0), impressoes: Math.round(Number(x.impressoes) || 0), conversoes: Number(x.conversoes) || 0, valor: Number(x.valor) || 0 }));
      if (dias.length) { const { error } = await db.from("ads_dias").upsert(dias, { onConflict: "company_id,dia,campanha_id" }); if (error) return json({ erro: error.message }, 500); }
      const { error } = await db.from("integrations").update({ ga_resumo: b.resumo || null }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "ga_acao") {
      const st = ["feita", "erro", "desfeita"].includes(b.status) ? b.status : "feita";
      if (b.id) { const { error } = await db.from("ads_acoes").update({ status: st, ...(b.erro ? { erro: String(b.erro).slice(0, 300) } : {}) }).eq("company_id", b.company_id).eq("id", Number(b.id)); return error ? json({ erro: error.message }, 500) : json({ ok: true }); }
      const lim = (v: unknown) => (v && JSON.stringify(v).length < 8000 ? v : null);
      const { error } = await db.from("ads_acoes").insert({ company_id: b.company_id, tipo: String(b.tipo || "").slice(0, 30), campanha: String(b.campanha || "").slice(0, 120), alvo: String(b.alvo || "").slice(0, 120),
        detalhe: String(b.detalhe || "").slice(0, 300), motivo: String(b.motivo || "").slice(0, 600), antes: lim(b.antes), depois: lim(b.depois), desfazer: lim(b.desfazer), sistema: !!b.sistema, status: st, erro: b.erro ? String(b.erro).slice(0, 300) : null });
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "ga_analise") {
      if (JSON.stringify(b.dados || {}).length > 40000) return json({ erro: "Grande demais." }, 400);
      const { error } = await db.from("ads_analises").insert({ company_id: b.company_id, resumo: String(b.resumo || "").slice(0, 3000), dados: b.dados || {} });
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "ia_revisao") {
      const dia = String(b.dia || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return json({ erro: "Dia inválido." }, 400);
      // Texto cortado no meio de um emoji (metade de um par) ou com \u0000 faz o Postgres recusar o JSON inteiro
      // ("Empty or invalid json"): limpa antes de gravar.
      const limpa = (v: any): any => typeof v === "string" ? v.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]|\u0000/g, "")
        : Array.isArray(v) ? v.map(limpa) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpa(x)])) : v;
      const conv = Array.isArray(b.conversas) ? limpa(b.conversas.slice(0, 300)) : [];
      if (JSON.stringify(conv).length > 1500000) return json({ erro: "Grande demais." }, 400);
      await db.from("ia_revisoes").delete().eq("company_id", b.company_id).lt("dia", new Date(Date.now() - 15 * 86400000).toISOString().slice(0, 10));
      const { error } = await db.from("ia_revisoes").upsert({ company_id: b.company_id, dia, conversas: conv, criado_em: new Date().toISOString() }, { onConflict: "company_id,dia" });
      await db.from("integrations").update({ rv_pedido: null, rv_status: (error ? "erro: " + error.message : "ok: " + conv.length + " conversa(s) de " + dia).slice(0, 200) }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "relatorio_mensal") {
      const ym = String(b.ym || "");
      if (!/^\d{4}-\d{2}$/.test(ym)) return json({ erro: "Mês inválido." }, 400);
      if (b.erro) { await db.from("integrations").update({ rm_pedido: null, rm_status: "erro: " + String(b.erro).slice(0, 200), rm_status_at: new Date().toISOString() }).eq("company_id", b.company_id); return json({ ok: true }); }
      if (JSON.stringify(b.analise || {}).length > 40000) return json({ erro: "Relatório grande demais." }, 400);
      const { error } = await db.from("ia_relatorios").upsert({ company_id: b.company_id, ym, dados: b.dados || {}, analise: b.analise || {}, criado_em: new Date().toISOString() }, { onConflict: "company_id,ym" });
      await db.from("integrations").update({ rm_pedido: null, rm_status: "ok: análise de " + ym + " pronta", rm_status_at: new Date().toISOString() }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    // Instagram: a resposta da atendente sai pela API do Instagram com o token da empresa (renovado a cada ~30 dias).
    if (b.acao === "ig_enviar") {
      const { data: g } = await db.from("integrations").select("ig_on, ig_user_id, ig_token, ig_token_at").eq("company_id", b.company_id).maybeSingle();
      if (!g || !g.ig_on || !g.ig_token) return json({ erro: "Instagram desligado." }, 400);
      let token = g.ig_token;
      if (!g.ig_token_at || Date.now() - new Date(g.ig_token_at).getTime() > 30 * 86400000) {
        try { const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`); const j = await r.json();
          if (j && j.access_token) { token = j.access_token; await db.from("integrations").update({ ig_token: token, ig_token_at: new Date().toISOString() }).eq("company_id", b.company_id); } } catch { /* usa o atual */ }
      }
      const para = String(b.para || "").replace(/[^0-9]/g, "").slice(0, 64), texto = String(b.texto || "").slice(0, 1000), imagem = /^https:\/\//.test(String(b.imagem || "")) ? String(b.imagem) : "";
      if (!para || (!texto && !imagem)) return json({ erro: "Mensagem vazia." }, 400);
      const message = imagem ? { attachment: { type: "image", payload: { url: imagem } } } : { text: texto };
      const r = await fetch(`https://graph.instagram.com/v21.0/${encodeURIComponent(g.ig_user_id || "me")}/messages`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ recipient: { id: para }, message }) });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok || !j.message_id) {
        const erro = (j && j.error && j.error.message) || `HTTP ${r.status}`;
        await db.from("integrations").update({ ig_status: "erro: " + String(erro).slice(0, 200), ig_status_at: new Date().toISOString() }).eq("company_id", b.company_id);
        return json({ erro }, 502);
      }
      return json({ ok: true, mid: j.message_id });
    }
    if (b.acao === "indicacao") {
      const codigo = String(b.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
      if (!codigo) return json({ erro: "Código inválido." }, 400);
      const { error } = await db.from("ia_indicacoes").upsert({ company_id: b.company_id, codigo, nome: String(b.nome || "").slice(0, 60), fone4: String(b.fone4 || "").replace(/\D/g, "").slice(-4),
        convidado_em: /^\d{4}-\d{2}-\d{2}$/.test(String(b.convidado_em || "")) ? b.convidado_em : null, agendados: Number(b.agendados) || 0, vieram: Number(b.vieram) || 0, atualizado: new Date().toISOString() }, { onConflict: "company_id,codigo" });
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "previsao") {
      const ag: Record<string, number> = {};
      for (const [d, v] of Object.entries(b.agenda && typeof b.agenda === "object" ? b.agenda : {}).slice(0, 40)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Number(v))) ag[d] = Number(v);
      const { error } = await db.from("integrations").update({ fc_agenda: ag, fc_at: new Date().toISOString() }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "srv_versao") {
      const v = `${String(b.versao || "").slice(0, 30)}${b.sofia ? ` · atendente ${String(b.sofia).slice(0, 10)}` : ""}`;
      const { data: at } = await db.from("integrations").select("srv_update_req").eq("company_id", b.company_id).maybeSingle();
      const upd: any = { srv_version: v, srv_version_at: new Date().toISOString(), srv_msg: String(b.msg || "").slice(0, 200) || null };
      if (at && at.srv_update_req) upd.srv_update_done = new Date().toISOString();
      const { error } = await db.from("integrations").update(upd).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "rs_status") {
      const up: any = { rs_status: String(b.status || "").slice(0, 400), rs_status_at: new Date().toISOString() };
      if (b.teste) up.rs_teste_done = new Date().toISOString();
      const { error } = await db.from("integrations").update(up).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "bo_enviado") {
      const hojeSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
      const { error } = await db.from("integrations").update(b.ok ? { bo_sent_on: hojeSP, bo_force: false, bo_status: "ok: enviado às " + new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date()), bo_status_at: new Date().toISOString() }
        : { bo_sent_on: hojeSP, bo_force: false, bo_status: "erro: " + String(b.erro || "não enviado").slice(0, 200), bo_status_at: new Date().toISOString() }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "ia_compareceu") {
      for (const x of (Array.isArray(b.itens) ? b.itens : []).slice(0, 300)) {
        if (!x || !x.ref) continue;
        await db.from("ia_eventos").update({ compareceu: !!x.ok }).eq("company_id", b.company_id).eq("ref", String(x.ref).slice(0, 80));
      }
      return json({ ok: true });
    }
    // Aviso de WhatsApp do salão desconectado que o servidor não conseguiu mandar: volta para a fila.
    if (b.acao === "wa_app_avisado") {
      if (!b.ok) await db.from("integrations").update({ wa_app_avisado_em: null }).eq("company_id", b.company_id).eq("wa_app_estado", "desconectado");
      return json({ ok: true });
    }
    if (b.acao === "wa_app_evento") {
      const agora = new Date().toISOString(), t = String(b.tipo || "");
      const { data: it } = await db.from("integrations").select("wa_app_estado").eq("company_id", b.company_id).maybeSingle();
      const est = String(it?.wa_app_estado || "desligado");
      let up: Record<string, unknown> | null = null;
      if (t === "qr" && ["pedido", "qr"].includes(est)) up = { wa_app_estado: "qr", wa_app_qr: String(b.qr || "").slice(0, 1000), wa_app_qr_em: agora, wa_app_msg: null };
      else if (t === "conectado" && est !== "sair" && est !== "desligado") up = { wa_app_estado: "conectado", wa_app_qr: null, wa_app_numero: String(b.numero || "").replace(/\D/g, "").slice(0, 15) || null, wa_app_msg: null, ws_seen_at: agora };
      else if (t === "expirou" && ["pedido", "qr"].includes(est)) up = { wa_app_estado: "desligado", wa_app_qr: null, wa_app_msg: "O QR code venceu sem ser lido. Toque em Conectar WhatsApp de novo." };
      else if (t === "desconectado" && est === "conectado") up = { wa_app_estado: "desconectado", wa_app_qr: null, wa_app_msg: String(b.msg || "O WhatsApp foi desconectado no celular.").slice(0, 200) };
      else if (t === "saiu") up = { wa_app_estado: "desligado", wa_app_qr: null, wa_app_numero: null, wa_app_msg: null };
      else if (t === "erro") up = { wa_app_msg: String(b.msg || "").slice(0, 200) };
      if (up) await db.from("integrations").update({ ...up, wa_app_em: agora, ...(up.wa_app_estado ? { wa_app_avisado_em: null } : {}) }).eq("company_id", b.company_id);
      return json({ ok: true });
    }
    if (b.acao === "cl_qr_evento") {
      const agora = new Date().toISOString(), t = String(b.tipo || "");
      const { data: it } = await db.from("integrations").select("cl_qr_estado").eq("company_id", b.company_id).maybeSingle();
      const est = String(it?.cl_qr_estado || "");
      let up: Record<string, unknown> | null = null;
      if (t === "qr" && ["pedido", "qr"].includes(est)) up = { cl_qr_estado: "qr", cl_qr: String(b.qr || "").slice(0, 1000), cl_qr_msg: null };
      else if (t === "conectado") up = { cl_qr_estado: "ok", cl_qr: null, cl_qr_msg: "Conectado" + (b.numero ? ` (final ${String(b.numero).replace(/\D/g, "").slice(-4)})` : "") + "." };
      else if (t === "expirou" && ["pedido", "qr"].includes(est)) up = { cl_qr_estado: null, cl_qr: null, cl_qr_msg: String(b.msg || "O QR code venceu sem ser lido. Toque em Conectar de novo.").slice(0, 200) };
      if (up) await db.from("integrations").update({ ...up, cl_qr_em: agora }).eq("company_id", b.company_id);
      return json({ ok: true });
    }
    if (b.acao === "wa_app_resposta") return json({ ok: true, ...(await respostaPropria(db, String(b.company_id || ""), String(b.fone || ""), String(b.texto || "").slice(0, 60))) });
    // Número do WhatsApp do servidor (para o link mostrar onde o cliente manda a confirmação).
    if (b.acao === "srv_numero") {
      const n = String(b.numero || "").replace(/\D/g, "");
      if (!/^\d{12,13}$/.test(n)) return json({ erro: "Número inválido." }, 400);
      await db.from("integrations").update({ wa_srv_numero: n }).eq("company_id", b.company_id);
      return json({ ok: true });
    }
    // Cliente mandou "Confirmar meu agendamento: 1234" para o WhatsApp do servidor: confere o código e se veio do número informado.
    // Mensagem de confirmação que chegou só com o código interno do WhatsApp (@lid), sem o número: o servidor pede os
    // números dos pedidos pendentes com esse código e confere no próprio WhatsApp se o @lid é desse número.
    if (b.acao === "zap_diag") {
      await db.from("ag_log").insert({ company_id: b.company_id, acao: "confirmação pelo WhatsApp", detalhe: "diagnóstico: " + String(b.texto || "").slice(0, 400) });
      return json({ ok: true });
    }
    if (b.acao === "zap_candidatos") {
      const cod = String(b.codigo || "").replace(/\D/g, "").slice(0, 4);
      if (cod.length !== 4) return json({ fones: [] });
      const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", b.company_id).eq("role", "gestor").eq("status", "ativo");
      const { data: irm } = donos && donos.length ? await db.from("company_members").select("company_id").in("user_id", donos.map((d: any) => d.user_id)).eq("role", "gestor").eq("status", "ativo") : { data: [] };
      const vias = [...new Set([String(b.company_id), ...(irm || []).map((x: any) => String(x.company_id))])].slice(0, 10);
      const { data: pend } = await db.from("ag_codigos").select("company_id, fone, codigo_hash").in("via", vias).eq("modo", "zap").eq("usado", false)
        .is("confirmado_em", null).gt("expira", new Date().toISOString()).limit(200);
      const fones: string[] = [];
      for (const c of pend || []) if (c.codigo_hash === await sha256(c.company_id + c.fone + cod) && !fones.includes(String(c.fone))) fones.push(String(c.fone));
      return json({ fones: fones.slice(0, 5) });
    }
    if (b.acao === "zap_confirma") {
      let f = String(b.fone || "").replace(/\D/g, ""); if (f.length > 11 && f.startsWith("55")) f = f.slice(2);
      const cod = String(b.codigo || "").replace(/\D/g, "").slice(0, 4);
      const reg = (r: string, n = 0) => db.from("ag_log").insert({ company_id: b.company_id, acao: "confirmação pelo WhatsApp", detalhe: `final ${f.slice(-4)} · ${r}${n ? ` · ${n} pendente(s)` : ""}` }).then(() => {}, () => {});
      if (f.length < 10 || cod.length !== 4) { await reg("inválido (" + String(b.fone || "").replace(/\D/g, "").length + " dígitos)" + (b.diag ? " · " + String(b.diag).slice(0, 220) : "")); return json({ ok: false, motivo: "invalido" }); }
      const vars = new Set([f, f.length === 11 ? f.slice(0, 2) + f.slice(3) : f.slice(0, 2) + "9" + f.slice(2)]);
      // O servidor atende as unidades irmãs (mesmo dono): o pedido pode estar em nome de qualquer uma delas.
      const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", b.company_id).eq("role", "gestor").eq("status", "ativo");
      const { data: irm } = donos && donos.length ? await db.from("company_members").select("company_id").in("user_id", donos.map((d: any) => d.user_id)).eq("role", "gestor").eq("status", "ativo") : { data: [] };
      const vias = [...new Set([String(b.company_id), ...(irm || []).map((x: any) => String(x.company_id))])].slice(0, 10);
      const { data: pend, error: ePend } = await db.from("ag_codigos").select("id, company_id, fone, codigo_hash, tentativas").in("via", vias).eq("modo", "zap").eq("usado", false)
        .is("confirmado_em", null).gt("expira", new Date().toISOString()).order("criado_em", { ascending: false }).limit(200);
      if (ePend) { await reg("erro: " + ePend.message.slice(0, 120)); return json({ ok: false, motivo: "erro" }); }
      for (const c of pend || []) {
        if (c.codigo_hash !== await sha256(c.company_id + c.fone + cod)) continue;
        // Veio de outro número (o cliente digitou errado na página): quem mandou a mensagem é o dono do WhatsApp que a
        // página abriu com o código, então o acesso fica com o número que mandou (a página recebe o número certo).
        const troca = !vars.has(String(c.fone));
        await db.from("ag_codigos").update({ confirmado_em: new Date().toISOString(), ...(troca ? { fone: f.length === 10 && /[6-9]/.test(f[2]) ? f.slice(0, 2) + "9" + f.slice(2) : f } : {}) }).eq("id", c.id);
        await reg(troca ? "confirmado com o número que mandou (digitado final " + String(c.fone).slice(-4) + ")" : "confirmado");
        const { data: e } = await db.from("companies").select("name, settings").eq("id", c.company_id).maybeSingle();
        return json({ ok: true, empresa: e ? e.name + (e.settings?.unidadeNome ? ` (${e.settings.unidadeNome})` : "") : "" });
      }
      await reg("não achou", (pend || []).length); return json({ ok: false, motivo: "nao_achou" });
    }
    // Lembretes mandados (códigos dos horários): junta com os de hoje, para o outro número da unidade não repetir.
    if (b.acao === "lemb_feitos") {
      const dia = String(b.dia || ""), cods = (Array.isArray(b.cods) ? b.cods : []).map(String).slice(0, 500);
      if (!/^\d{4}-\d\d-\d\d$/.test(dia) || !cods.length) return json({ ok: true });
      const { data: it } = await db.from("integrations").select("lemb_feitos").eq("company_id", b.company_id).maybeSingle();
      const lf = it && it.lemb_feitos && it.lemb_feitos.dia === dia && Array.isArray(it.lemb_feitos.cods) ? it.lemb_feitos.cods : [];
      await db.from("integrations").update({ lemb_feitos: { dia, cods: [...new Set([...lf, ...cods])].slice(-3000) } }).eq("company_id", b.company_id);
      return json({ ok: true });
    }
    // Número da Sofia no limite com lembretes de uma unidade que usa ele (lemb_pela_irma): a reserva é o número dela, por 30 min.
    if (b.acao === "lemb_lotado") {
      await db.from("integrations").update({ lemb_reserva_ate: new Date(Date.now() + 30 * 60000).toISOString() }).eq("company_id", b.company_id).eq("lemb_pela_irma", true);
      return json({ ok: true });
    }
    if (b.acao === "saida_ok") {
      const { error } = await db.from("wa_saida").update({ status: b.ok ? "enviado" : "erro", enviado_em: new Date().toISOString(), ...(b.ok ? {} : { erro: String(b.motivo || "").slice(0, 200) || null }) }).eq("id", Number(b.id)).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (b.acao === "totem_resposta") {
      const resp = b.resposta && typeof b.resposta === "object" ? b.resposta : {};
      if (JSON.stringify(resp).length > 60000) return json({ erro: "Resposta grande demais." }, 400);
      const { error } = await db.from("totem_pedidos").update({ status: b.ok ? "feito" : "erro", resposta: resp, feito_em: new Date().toISOString() })
        .eq("id", Number(b.id)).eq("company_id", b.company_id).in("status", ["pego", "expirado"]);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    // Relatório semanal da Sofia (atendente IA): números, motivos e sugestões para o dono aprovar no app.
    if (b.acao === "ia_report") {
      const rel = b.relatorio && typeof b.relatorio === "object" ? b.relatorio : null;
      if (!rel || JSON.stringify(rel).length > 30000) return json({ erro: "Relatório inválido." }, 400);
      const { error } = await db.from("integrations").update({ ia_report: rel, ia_report_at: new Date().toISOString() }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    if (["wa_status", "cl_status", "fb_status", "wb_status", "rt_status", "tt_status", "bd_status", "ia_status", "fv_status", "cf_status", "pl_status", "ac_status", "ig_status", "in_status", "oa_status"].includes(b.acao)) {
      const k = String(b.acao).slice(0, 2);
      const { error } = await db.from("integrations").update({ [k + "_status"]: String(b.status || "").slice(0, 500), [k + "_status_at"]: new Date().toISOString() }).eq("company_id", b.company_id);
      return error ? json({ erro: error.message }, 500) : json({ ok: true });
    }
    const msg = String(b.mensagem || "").slice(0, 500);
    const diag = b.diag && typeof b.diag === "object" && JSON.stringify(b.diag).length < 200000 ? { ab_diag_res: { ...b.diag, em: new Date().toISOString() }, ab_diag: null } : {};
    const { error } = await db.from("integrations")
      .update({ last_sync_at: new Date().toISOString(), last_status: (b.ok ? "ok: " : "erro: ") + msg, ...diag })
      .eq("company_id", b.company_id);
    return error ? json({ erro: error.message }, 500) : json({ ok: true });
  }
  return json({ erro: "Use GET ou POST." }, 405);
});
