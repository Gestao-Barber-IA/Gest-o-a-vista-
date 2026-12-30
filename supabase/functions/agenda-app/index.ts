// Gestão Barber IA — web app do cliente (agendar.html). Pública: { empresa, acao, dados, token }.
// Funil: mapa { de, ate, servicos } · cotar/agendar { …, extras, produtos, cupom, usar_credito } · oferta/aceitar_oferta/remover_oferta { id }
// Ações: info · codigo { … } · favorito { profissional } · avaliar { id, nota, comentario, publico } ·  { nome, sobrenome, fone } · verificar { fone, codigo } → token · eu · horarios { data, servicos, profissional }
//        · agendar { data, hora, servicos, profissional } · cancelar { id } · perfil { nome, sobrenome, email, nascimento } · sair
// O código de 4 dígitos sai pelo WhatsApp da barbearia (fila wa_saida, enviada pelo servidor). A sessão é um token
// aleatório (só o hash fica salvo), válido por 180 dias.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const erro = (m: string, status = 400) => json({ erro: m }, status);
async function sha256(t: string) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
const so = (t: unknown) => String(t ?? "").replace(/\D/g, "");
const foneBR = (t: unknown) => { let d = so(t); if (d.length > 11 && d.startsWith("55")) d = d.slice(2); d = d.replace(/^0+/, ""); return d.length === 10 || d.length === 11 ? d : ""; };
// Texto livre do cliente (comentário): guarda como foi escrito; as telas sempre mostram escapado.
const texto = (t: unknown, n: number) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const limpo = (t: unknown, n: number) => String(t ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const agoraMin = () => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":").map(Number); return p[0] * 60 + p[1]; };
const somaDias = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const mins = (h: string) => { const [a, b] = String(h || "0:0").split(":").map(Number); return (a || 0) * 60 + (b || 0); };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const minDe = (iso: string) => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)).split(":").map(Number); return p[0] * 60 + p[1]; };
const diaDe = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));
const quando = (data: string, m: number) => `${data}T${hhmm(m)}:00-03:00`;
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

// Horário da empresa num dia da semana (Configurações): "dias" guarda os dias com horário diferente do padrão.
const diaHor = (o: any, dow: number): [string, string] => { const d = ((o && o.dias) || {})[dow], ok = (v: unknown) => typeof v === "string" && /^\d{2}:\d{2}$/.test(v);
  return Array.isArray(d) && ok(d[0]) && ok(d[1]) && d[1] > d[0] ? [d[0], d[1]] : [ok(o && o.open) ? o.open : "09:00", ok(o && o.close) ? o.close : "20:00"]; };
// Horários livres de um profissional num dia (mesma regra do app da equipe).
function livres(p: any, data: string, dur: number, ocupados: [number, number][], cfg: any, fech: number[], padrao: any, desde: number) {
  const dow = new Date(data + "T12:00:00Z").getUTCDay();
  const hd = (p.horarios_dia || {})[data]; // horário só deste dia (hora extra) vence o da semana
  let faixas: [string, string][] = Array.isArray(hd) ? hd : Array.isArray((p.horarios || {})[dow]) ? p.horarios[dow] : null as any;
  if (!faixas) faixas = fech.includes(dow) ? [] : [diaHor(padrao, dow)];
  const passo = Math.max(5, Number(cfg.passo) || 20), out: number[] = [];
  for (const [a, b] of faixas) {
    const ini = mins(a), fim = mins(b);
    for (let t = Math.ceil(ini / passo) * passo; t + dur <= fim; t += passo) {
      if (t < desde) continue;
      if (ocupados.some(([x, y]) => t < y && t + dur > x)) continue;
      out.push(t);
    }
  }
  // Sem buraco: dentro de cada faixa livre, prefere horários que encostam ou deixam espaço para outro serviço.
  const min = Number(cfg.buraco_min) || 0; if (!min || !out.length) return out;
  const livre = (t: number) => faixas.some(([a, b]) => t >= mins(a) && t < mins(b)) && !ocupados.some(([x, y]) => t >= x && t < y) && t >= desde;
  const bons = out.filter((t) => { let antes = 0; for (let x = t - 5; livre(x) && antes < 600; x -= 5) antes += 5; let depois = 0; for (let x = t + dur; livre(x) && depois < 600; x += 5) depois += 5;
    return (antes === 0 || antes >= min) && (depois === 0 || depois >= min); });
  return bons.length ? bons : out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
async function appInstalavel(req: Request) {
  const u = new URL(req.url), q = u.searchParams, id = String(q.get("manifest") || q.get("icone") || "");
  if (!UUID.test(id)) return erro("Empresa inválida.", 404);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: co } = await db.from("companies").select("name, logo, settings").eq("id", id).maybeSingle();
  if (!co) return erro("Empresa não encontrada.", 404);
  const self = String(Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "") + "/functions/v1/agenda-app";
  if (q.get("manifest")) {
    const o = String(q.get("o") || ""), origem = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o) || /^http:\/\/localhost(:\d+)?$/.test(o) ? o : "https://gestaoperformance.vercel.app";
    const nome = String(co.name || "Agendar horário").slice(0, 60), curto = nome.replace(/\s+(barbearia|barber ?shop|sal[aã]o)\b.*$/i, "").slice(0, 24) || nome.slice(0, 24);
    const ic = (s: number) => ({ src: `${self}?icone=${id}&s=${s}`, sizes: `${s}x${s}`, type: "image/png", purpose: "any" });
    const m = { name: nome, short_name: curto, description: `Agende seu horário na ${nome}.`, lang: "pt-BR", id: `${origem}/agendar.html?app=${id}`,
      start_url: `${origem}/agendar.html?app=1#e=${id}`, scope: `${origem}/`, display: "standalone", orientation: "portrait", background_color: "#0c0c0e", theme_color: "#0c0c0e",
      icons: [ic(192), ic(512), { ...ic(512), purpose: "maskable" }] };
    return new Response(JSON.stringify(m), { headers: { ...CORS, "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
  }
  // Ícone quadrado (PNG) feito do logo da barbearia, centralizado num fundo escuro.
  const s = Math.max(48, Math.min(512, Number(q.get("s")) || 192)), logo = /^https:\/\/[^\s"'<>]+$/.test(String(co.logo || "")) ? String(co.logo) : "";
  try {
    const out = new Image(s, s); out.fill(0x0c0c0eff);
    if (logo) { const r = await fetch(logo); if (r.ok) { const im = await Image.decode(new Uint8Array(await r.arrayBuffer()));
      out.fill((im.getPixelAt(1, 1) | 0xff) >>> 0); // fundo da cor do canto do logo (sem moldura aparente)
      const lado = Math.round(s * 0.9), esc = Math.min(lado / im.width, lado / im.height); im.resize(Math.max(1, Math.round(im.width * esc)), Math.max(1, Math.round(im.height * esc)));
      out.composite(im, Math.round((s - im.width) / 2), Math.round((s - im.height) / 2)); } }
    return new Response(await out.encode(1), { headers: { ...CORS, "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
  } catch (_) { return erro("Ícone indisponível.", 500); }
}

// Senha do cliente: PBKDF2-SHA256 com sal (formato pbkdf2$iteracoes$sal$hash, em hex).
const hex = (u: Uint8Array) => [...u].map((x) => x.toString(16).padStart(2, "0")).join("");
async function pbkdf2(senha: string, sal: Uint8Array, it: number) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: it }, k, 256));
}
async function senhaHash(senha: string) { const sal = crypto.getRandomValues(new Uint8Array(16)), it = 100000; return `pbkdf2$${it}$${hex(sal)}$${hex(await pbkdf2(senha, sal, it))}`; }
async function senhaConfere(senha: string, guardado: string) {
  const [tipo, its, sh, hh] = String(guardado || "").split("$"); if (tipo !== "pbkdf2" || !sh || !hh) return false;
  const sal = new Uint8Array((sh.match(/../g) || []).map((x) => parseInt(x, 16))), calc = hex(await pbkdf2(senha, sal, Number(its) || 100000));
  let dif = calc.length ^ hh.length; for (let i = 0; i < Math.min(calc.length, hh.length); i++) dif |= calc.charCodeAt(i) ^ hh.charCodeAt(i); return dif === 0;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  // App na tela inicial do celular: manifesto e ícone de cada barbearia (GET ?manifest=<empresa>&o=<origem> · ?icone=<empresa>&s=<px>).
  if (req.method === "GET") return appInstalavel(req);
  if (req.method !== "POST") return erro("Use POST.", 405);
  let b: any; try { b = await req.json(); } catch { return erro("Pedido inválido."); }
  let empresa = String(b?.empresa || "");
  const acao = String(b?.acao || ""), d = (b && typeof b.dados === "object" && b.dados) || {};
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // Link personalizado (/agendar/<nome>): descobre a empresa pelo nome escolhido por ela.
  if (!empresa && /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(String(b?.slug || "").toLowerCase())) {
    const { data: sl } = await db.from("ag_config").select("company_id").eq("slug", String(b.slug).toLowerCase()).maybeSingle();
    if (sl) empresa = sl.company_id;
  }
  if (!/^[0-9a-f-]{36}$/i.test(empresa)) return erro("Link inválido. Peça o link certo para a barbearia.", 404);
  const [{ data: co }, { data: cfg0 }] = await Promise.all([
    db.from("companies").select("name, phone, logo, settings, sub_status, paid_until").eq("id", empresa).maybeSingle(),
    db.from("ag_config").select("*").eq("company_id", empresa).maybeSingle(),
  ]);
  const pago = co && ["active", "courtesy", "canceled"].includes(co.sub_status) && (co.paid_until ? new Date(co.paid_until + "T23:59:59Z").getTime() + 86400000 : 0) >= Date.now();
  if (!co || !cfg0 || !cfg0.ativo || !pago) return erro("O agendamento online desta barbearia não está ligado.", 403);
  const cfg = cfg0, o = (co.settings || {}).ocup || {}, padrao = { open: typeof o.open === "string" ? o.open : "09:00", close: typeof o.close === "string" ? o.close : "20:00", dias: o.dias || null };
  const fech = Array.isArray(o.closed) ? o.closed.map(Number) : [0];

  // Unidades irmãs: outras empresas do mesmo dono (gestor ativo).
  const irmasDe = async (id: string): Promise<string[]> => {
    const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", id).eq("role", "gestor").eq("status", "ativo");
    const { data: irm } = donos && donos.length ? await db.from("company_members").select("company_id").in("user_id", donos.map((d: any) => d.user_id)).eq("role", "gestor").eq("status", "ativo").neq("company_id", id) : { data: [] };
    return [...new Set((irm || []).map((x: any) => String(x.company_id)))].slice(0, 10);
  };
  // Sessão do cliente
  let cli: any = null;
  if (b.token && /^[0-9a-f]{64}$/.test(String(b.token))) {
    // Uma sessão por aparelho (ag_cli_sessoes); a coluna antiga sessao_hash continua valendo para quem já estava logado.
    const th = await sha256(String(b.token));
    const { data: ss } = await db.from("ag_cli_sessoes").select("cliente_id, expira").eq("company_id", empresa).eq("token_hash", th).maybeSingle();
    if (ss && new Date(ss.expira).getTime() > Date.now()) { const { data: c1 } = await db.from("ag_clientes").select("*").eq("id", ss.cliente_id).maybeSingle(); if (c1) cli = c1; }
    const { data: c } = cli ? { data: cli } : await db.from("ag_clientes").select("*").eq("company_id", empresa).eq("sessao_hash", th).maybeSingle();
    if (!cli && c && c.sessao_expira && new Date(c.sessao_expira).getTime() > Date.now()) cli = c;
    if (!cli && !c) {
      // Sessão aberta na unidade irmã (mesmo dono), pela tabela nova: vale aqui também.
      const irmas = await irmasDe(empresa);
      const { data: so2 } = irmas.length ? await db.from("ag_cli_sessoes").select("cliente_id, expira").in("company_id", irmas).eq("token_hash", th).gt("expira", new Date().toISOString()).limit(1).maybeSingle() : { data: null };
      const { data: o2 } = so2 ? await db.from("ag_clientes").select("fone, nome, sobrenome, senha_hash, senha_em").eq("id", so2.cliente_id).maybeSingle() : { data: null };
      if (so2 && o2 && o2.fone) {
        let { data: ja } = await db.from("ag_clientes").select("*").eq("company_id", empresa).eq("fone", o2.fone).maybeSingle();
        if (!ja) ({ data: ja } = await db.from("ag_clientes").insert({ company_id: empresa, fone: o2.fone, nome: o2.nome, sobrenome: o2.sobrenome, verificado_em: new Date().toISOString(), ...(o2.senha_hash ? { senha_hash: o2.senha_hash, senha_em: o2.senha_em } : {}) }).select("*").single());
        if (ja) { await db.from("ag_cli_sessoes").insert({ company_id: empresa, cliente_id: ja.id, token_hash: th, expira: so2.expira }); cli = ja; }
      }
    }
    // Já confirmou o número na unidade irmã (mesmo dono): vale aqui também, sem pedir código de novo.
    if (!cli && !c) {
      const h = await sha256(String(b.token)), irmas = await irmasDe(empresa);
      const { data: o } = irmas.length ? await db.from("ag_clientes").select("fone, nome, sobrenome, sessao_expira").in("company_id", irmas).eq("sessao_hash", h).limit(1).maybeSingle() : { data: null };
      if (o && o.fone && o.sessao_expira && new Date(o.sessao_expira).getTime() > Date.now()) {
        const sess = { sessao_hash: h, sessao_expira: o.sessao_expira, verificado_em: new Date().toISOString() };
        const { data: ja } = await db.from("ag_clientes").select("id, nome, sobrenome").eq("company_id", empresa).eq("fone", o.fone).maybeSingle();
        if (ja) await db.from("ag_clientes").update({ ...sess, ...(ja.nome ? {} : { nome: o.nome }), ...(ja.sobrenome ? {} : { sobrenome: o.sobrenome }) }).eq("id", ja.id);
        else await db.from("ag_clientes").insert({ company_id: empresa, fone: o.fone, nome: o.nome, sobrenome: o.sobrenome, ...sess });
        const { data: c2 } = await db.from("ag_clientes").select("*").eq("company_id", empresa).eq("sessao_hash", h).maybeSingle(); cli = c2 || null;
      }
    }
  }
  const precisaLogin = () => erro("Entre de novo com o seu WhatsApp, por favor.", 401);
  // Preço promocional por dia da semana (ag_servicos.precos.dias, menor que o preço base): [{ dias: [1,2,3], preco: 45 }].
  const promoDe = (s: any) => { const base = Number(s.preco) || 0, ds = (s.precos && s.precos.dias) || {}, g = new Map<number, number[]>();
    for (const [k, v] of Object.entries(ds)) { const n = Number(v), d = Number(k); if (v === null || v === "" || !isFinite(n) || !(n < base) || !(d >= 0 && d <= 6)) continue; if (!g.has(n)) g.set(n, []); g.get(n)!.push(d); }
    return [...g.entries()].map(([preco, dias]) => ({ preco, dias: dias.sort((a, b) => a - b) })).sort((a, b) => a.preco - b.preco); };
  const servicosAtivos = async () => ((await db.from("ag_servicos").select("id, nome, duracao, preco, precos, online, ativo, ordem, icone, descricao, categoria, extra_sem_tempo, recomenda, recomenda_produtos").eq("company_id", empresa).eq("ativo", true).order("ordem")).data || []).filter((s: any) => s.online);
  const profsAtivos = async () => {
    // Sem cadastro na agenda: entra com o horário da empresa (menos quem é da recepção), como no app da equipe.
    const [{ data: ps }, { data: bs }] = await Promise.all([db.from("ag_profissionais").select("*").eq("company_id", empresa), db.from("barbers").select("id, name, photo, active, role, unit").eq("company_id", empresa)]);
    const by = new Map((ps || []).map((p: any) => [p.barber_id, p]));
    return (bs || []).filter((b: any) => b.active !== false).map((b: any) => ({ ...(by.get(b.id) || { barber_id: b.id, ativo: !/recep/i.test(b.role || ""), online: true, servicos: [], horarios: {} }), nome: b.name, foto: b.photo || "", unidade: b.unit || "" }))
      .filter((p: any) => p.ativo && p.online).sort((a: any, b: any) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  };

  if (acao === "info") {
    // Regra da fonte da agenda: com um sistema externo conectado (ex.: AppBarber), o sistema usa só os dados dele e
    // esta agenda fica em modo teste; ela só vale como agenda da barbearia quando não há API conectada.
    const [servs, profs, { data: ext }, { count: nCupons }, { data: avs }] = await Promise.all([servicosAtivos(), profsAtivos(), db.from("integrations").select("est_code, active, zap_confirma").eq("company_id", empresa).maybeSingle(),
      db.from("ag_cupons").select("id", { count: "exact", head: true }).eq("company_id", empresa).eq("ativo", true),
      cfg.avaliacoes_on ? db.from("ag_avaliacoes").select("nota, comentario, publico, oculto, nome_publico, barber_id, criado_em").eq("company_id", empresa).order("criado_em", { ascending: false }).limit(500) : Promise.resolve({ data: [] })]);
    // Vitrine: só endereços https (imagens no armazenamento), textos limpos.
    const url = (u: unknown) => (/^https:\/\/[^\s"'<>]+$/.test(String(u || "")) ? String(u) : "");
    const st = co.settings || {}, units: string[] = Array.isArray(st.units) ? st.units.filter((x: any) => typeof x === "string" && x.trim()) : [];
    const uInfo = cfg.unidades || {}, pInfo = cfg.planos_info || {};
    const nomeP = new Map(profs.map((p: any) => [p.barber_id, p.nome]));
    const notas = (avs || []), media = notas.length ? Math.round(notas.reduce((t: number, a: any) => t + a.nota, 0) / notas.length * 10) / 10 : 0;
    return json({ ok: true, empresa, slug: cfg.slug || "", teste: !!(ext && ext.est_code && ext.active !== false), nome: co.name, logo: url(co.logo), marca: st.brand || "barber", aviso: cfg.aviso || "", tema: ["claro", "auto"].includes(cfg.tema) ? cfg.tema : "escuro", dias_max: cfg.dias_max, cancelar_horas: cfg.cancelar_horas, hoje: hojeSP(), fechados: fech,
      abre: padrao.open, fecha: padrao.close, semana: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].filter((d) => !fech.includes(d)).map((d) => [d, diaHor(padrao, d)])), chegar_antes: Number(cfg.chegar_antes) || 0, tem_cupom: (nCupons || 0) > 0,
      cashback: (cfg.cashback || {}).ativo && Number((cfg.cashback || {}).pct) > 0 ? { pct: Number(cfg.cashback.pct), minimo: Number(cfg.cashback.minimo) || 0, validade: Number(cfg.cashback.validade) || 0 } : null, capa: url(cfg.capa), banners: (Array.isArray(cfg.banners) ? cfg.banners : []).map((x: any) => url(x && x.url)).filter(Boolean).slice(0, 8),
      endereco: limpo(cfg.endereco, 200), mapa: url(cfg.mapa), whatsapp: so(cfg.whatsapp || co.phone).slice(0, 13), instagram: limpo(cfg.instagram, 60).replace(/^@/, "").replace(/[^\w.]/g, ""),
      faq: (Array.isArray(cfg.faq) ? cfg.faq : []).filter((x: any) => x && x.p && x.r).slice(0, 30).map((x: any) => ({ p: limpo(x.p, 200), r: String(x.r).replace(/[<>]/g, "").slice(0, 1500) })),
      termos: String(cfg.termos || "").replace(/[<>]/g, "").slice(0, 20000),
      planos: (Array.isArray(st.planos) ? st.planos : []).filter((p: any) => p && p.n && !(pInfo[p.id] || {}).ocultar).map((p: any) => ({ id: p.id, nome: limpo(p.n, 60), valor: Number(p.v) || 0, desc: String((pInfo[p.id] || {}).desc || "").replace(/[<>]/g, "").slice(0, 600) })),
      unidades: units.length > 1 ? units.map((n) => ({ nome: limpo(n, 60), endereco: limpo((uInfo[n] || {}).endereco, 200), mapa: url((uInfo[n] || {}).mapa), capa: url((uInfo[n] || {}).capa), whatsapp: so((uInfo[n] || {}).whatsapp).slice(0, 13) })) : [],
      avaliacoes: cfg.avaliacoes_on ? { media, total: notas.length, lista: notas.filter((a: any) => a.publico && !a.oculto && a.comentario).slice(0, 20).map((a: any) => ({ nota: a.nota, comentario: texto(a.comentario, 400), nome: limpo(a.nome_publico, 40), profissional: String(nomeP.get(a.barber_id) || "").split(" ")[0], em: String(a.criado_em).slice(0, 10) })) } : null,
      servicos: servs.map((s: any) => ({ id: s.id, nome: s.nome, duracao: s.duracao, preco: Number(s.preco) || 0, icone: /^[a-z]{2,20}$/.test(s.icone || "") ? s.icone : url(s.icone), descricao: limpo(s.descricao, 80), categoria: limpo(s.categoria, 40), sem_tempo: !!s.extra_sem_tempo, promo: promoDe(s) })),
      profissionais: profs.map((p: any) => ({ id: p.barber_id, nome: p.nome, foto: url(p.foto), servicos: p.servicos || [], unidade: units.length > 1 ? p.unidade : "" })),
      zap_confirma: !!(ext && ext.zap_confirma),
      cliente: cli ? { nome: cli.nome, sobrenome: cli.sobrenome, fone: cli.fone, email: cli.email, nascimento: cli.nascimento, favorito: cli.favorito || null } : null });
  }

  // Cadastro do número (nesta unidade ou numa irmã): quem já é cliente só confirma o número, sem digitar o nome.
  // Responde só sim/não (nada do cadastro aparece antes da confirmação do número).
  // O mesmo número com e sem o 9 (e com 55 na frente, de cadastros antigos).
  const varsFone = (f: string) => { const d = so(f).replace(/^55(?=\d{10,11}$)/, ""), v = [d, d.length === 11 ? d.slice(0, 2) + d.slice(3) : d.slice(0, 2) + "9" + d.slice(2)]; return [...v, ...v.map((x) => "55" + x)]; };
  const cadastroDe = async (fone: string) => {
    const vars = varsFone(fone);
    const ids = [empresa, ...(await irmasDe(empresa))];
    const { data } = await db.from("ag_clientes").select("company_id, nome, sobrenome").in("company_id", ids).in("fone", vars).not("nome", "is", null).limit(10);
    const l = (data || []).filter((x: any) => String(x.nome || "").trim());
    return l.find((x: any) => x.company_id === empresa) || l[0] || null;
  };
  if (acao === "fone_existe") {
    const fone = foneBR(d.fone);
    if (!fone) return erro("Confira o número de WhatsApp com DDD.");
    const { count } = await db.from("ag_codigos").select("id", { count: "exact", head: true }).eq("company_id", empresa).gte("criado_em", new Date(Date.now() - 3600000).toISOString());
    if ((count || 0) > 120) return erro("Muitos pedidos agora. Tente em alguns minutos.", 429);
    const irm = await irmasDe(empresa);
    const { data: cs } = await db.from("ag_clientes").select("id").in("company_id", [empresa, ...irm]).in("fone", varsFone(fone)).not("senha_hash", "is", null).limit(1);
    return json({ ok: true, cadastrado: !!(await cadastroDe(fone)), senha: !!(cs && cs.length) });
  }
  // Entrar com WhatsApp + senha (criada depois de confirmar o número pelo código). 5 erros: trava 15 minutos.
  if (acao === "entrar_senha") {
    const fone = foneBR(d.fone), senha = String(d.senha || "");
    if (!fone) return erro("Confira o número de WhatsApp com DDD.");
    if (!senha) return erro("Digite a sua senha.");
    const irm = await irmasDe(empresa);
    const { data: cs } = await db.from("ag_clientes").select("id, company_id, fone, nome, sobrenome, senha_hash, senha_em, senha_tent, senha_bloq_ate").in("company_id", [empresa, ...irm]).in("fone", varsFone(fone)).not("senha_hash", "is", null);
    if (!cs || !cs.length) return erro("Esse número ainda não tem senha. Entre pelo código no WhatsApp.");
    const travada = "Muitas tentativas com a senha errada. Entre pelo código no WhatsApp ou tente de novo em 15 minutos.";
    if (cs.some((x: any) => x.senha_bloq_ate && Date.parse(x.senha_bloq_ate) > Date.now())) return erro(travada, 429);
    let ok: any = null; for (const x of cs) if (await senhaConfere(senha, x.senha_hash)) { ok = x; break; }
    const ids = cs.map((x: any) => x.id);
    if (!ok) {
      const n = Math.max(...cs.map((x: any) => Number(x.senha_tent) || 0)) + 1;
      await db.from("ag_clientes").update(n >= 5 ? { senha_tent: 0, senha_bloq_ate: new Date(Date.now() + 15 * 60000).toISOString() } : { senha_tent: n }).in("id", ids);
      return n >= 5 ? erro(travada, 429) : erro("Senha errada. Confira e tente de novo.");
    }
    await db.from("ag_clientes").update({ senha_tent: 0, senha_bloq_ate: null }).in("id", ids);
    const aqui = cs.find((x: any) => x.company_id === empresa);
    return json({ ok: true, token: await abrirSessao(aqui ? aqui.fone : fone, ok) });
  }
  if (acao === "codigo" || acao === "codigo_zap") {
    const zapModo = acao === "codigo_zap";
    const fone = foneBR(d.fone); let nome = limpo(d.nome, 40), sobrenome = limpo(d.sobrenome, 60);
    if (!fone) return erro("Confira o número de WhatsApp com DDD.");
    // Cliente já cadastrado (aqui ou na unidade irmã) pode pedir sem o nome: usa o do cadastro.
    if (!nome) { const c = await cadastroDe(fone); if (c) { nome = limpo(c.nome, 40); sobrenome = sobrenome || limpo(c.sobrenome, 60) || ""; } }
    if (!nome) return erro("Informe o nome e o sobrenome.", 400);
    if (!sobrenome && d.nome) return erro("Informe o nome e o sobrenome.");
    const { data: ult } = await db.from("ag_codigos").select("criado_em").eq("company_id", empresa).eq("fone", fone).order("criado_em", { ascending: false }).limit(5);
    if (ult && ult[0] && Date.now() - new Date(ult[0].criado_em).getTime() < 60000) return erro("Aguarde 1 minuto para pedir outro código.", 429);
    if (ult && ult.filter((x: any) => Date.now() - new Date(x.criado_em).getTime() < 3600000).length >= 5) return erro("Muitos códigos pedidos. Tente de novo mais tarde.", 429);
    const { count } = await db.from("ag_codigos").select("id", { count: "exact", head: true }).eq("company_id", empresa).gte("criado_em", new Date(Date.now() - 3600000).toISOString());
    if ((count || 0) > 60) return erro("Muitos pedidos agora. Tente em alguns minutos.", 429);
    // Quem manda o código: o WhatsApp da própria unidade; se ele estiver desconectado, o de uma unidade irmã
    // (mesmo dono) que esteja no ar. A mensagem fica na fila da unidade que vai enviar.
    const vivo = (x: any) => x && x.ws_seen_at && Date.now() - new Date(x.ws_seen_at).getTime() <= 120000;
    const { data: it } = await db.from("integrations").select("ws_seen_at, wa_app_estado, wa_proprio, wa_limites").eq("company_id", empresa).maybeSingle();
    let envia = empresa;
    // Restringido pelo WhatsApp (não pode iniciar conversa): também manda pela unidade irmã.
    const restrito = !!(it && it.wa_limites && it.wa_limites.restrito_ate && Date.parse(it.wa_limites.restrito_ate) > Date.now());
    // Número em aquecimento (wa_limites.codigos_irma): os códigos saem pela unidade irmã e não gastam a cota pequena dele.
    const poupar = !!(it && it.wa_limites && it.wa_limites.codigos_irma);
    if (!vivo(it) || restrito || poupar || (it.wa_app_estado && it.wa_app_estado !== "conectado" && it.wa_proprio !== false)) {
      const ids = await irmasDe(empresa);
      const { data: alt } = ids.length ? await db.from("integrations").select("company_id, ws_seen_at, wa_app_estado").in("company_id", ids) : { data: [] };
      const ok = (alt || []).find((x: any) => vivo(x) && (!x.wa_app_estado || x.wa_app_estado === "conectado" || x.wa_app_estado === "desligado"));
      if (ok) envia = ok.company_id; else if (!vivo(it) || restrito) return erro("Não conseguimos enviar o código pelo WhatsApp agora. Tente em alguns minutos ou fale com a barbearia.", 503);
    }
    const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
    if (zapModo) {
      // O cliente manda a mensagem para o WhatsApp de quem envia (não gasta o limite de conversas novas do número).
      const [{ data: liga }, { data: ie }] = await Promise.all([db.from("integrations").select("zap_confirma").eq("company_id", empresa).maybeSingle(),
        db.from("integrations").select("wa_srv_numero, wa_app_estado").eq("company_id", envia).maybeSingle()]);
      const numero = so(ie && ie.wa_srv_numero);
      if (!liga || !liga.zap_confirma || numero.length < 12 || (ie && ie.wa_app_estado === "conectado")) return erro("Essa opção não está disponível agora. Use o código pelo WhatsApp.", 503);
      const chave = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("");
      await db.from("ag_codigos").insert({ company_id: empresa, fone, codigo_hash: await sha256(empresa + fone + codigo), nome, sobrenome, modo: "zap", via: envia, chave_hash: await sha256(chave), expira: new Date(Date.now() + 15 * 60000).toISOString() });
      return json({ ok: true, numero, texto: `Confirmar meu agendamento: ${codigo}`, chave });
    }
    await db.from("ag_codigos").insert({ company_id: empresa, fone, codigo_hash: await sha256(empresa + fone + codigo), nome, sobrenome, expira: new Date(Date.now() + 10 * 60000).toISOString() });
    await db.from("wa_saida").insert({ company_id: envia, fone, texto: `Seu código para agendar na ${co.name}${envia !== empresa && co.settings?.unidadeNome ? ` (${co.settings.unidadeNome})` : ""}: *${codigo}*\nEle vale por 10 minutos. Se não foi você, ignore esta mensagem.` });
    return json({ ok: true });
  }

  async function abrirSessao(fone: string, c: any) {
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, "0")).join("");
    const { data: ja } = await db.from("ag_clientes").select("id, nome, sobrenome").eq("company_id", empresa).eq("fone", fone).maybeSingle();
    const dados = { verificado_em: new Date().toISOString() }, expira = new Date(Date.now() + 180 * 86400000).toISOString();
    let id = ja && ja.id;
    if (ja) await db.from("ag_clientes").update({ ...dados, ...(ja.nome ? {} : { nome: c.nome }), ...(ja.sobrenome ? {} : { sobrenome: c.sobrenome }) }).eq("id", ja.id);
    else { const { data: novo } = await db.from("ag_clientes").insert({ company_id: empresa, fone, nome: c.nome, sobrenome: c.sobrenome, ...dados, ...(c.senha_hash ? { senha_hash: c.senha_hash, senha_em: c.senha_em } : {}) }).select("id").single(); id = novo && novo.id; }
    if (!id) throw new Error("não consegui abrir a sessão");
    // Um login por aparelho: os outros aparelhos continuam conectados (guarda os 10 mais recentes).
    await db.from("ag_cli_sessoes").delete().eq("cliente_id", id).lt("expira", new Date().toISOString());
    await db.from("ag_cli_sessoes").insert({ company_id: empresa, cliente_id: id, token_hash: await sha256(token), expira });
    const { data: todas } = await db.from("ag_cli_sessoes").select("id").eq("cliente_id", id).order("criado_em", { ascending: false });
    if (todas && todas.length > 10) await db.from("ag_cli_sessoes").delete().in("id", todas.slice(10).map((x: any) => x.id));
    return token;
  }

  if (acao === "verificar") {
    const fone = foneBR(d.fone), codigo = so(d.codigo).slice(0, 4);
    if (!fone || codigo.length !== 4) return erro("Digite o código de 4 números.");
    const { data: c } = await db.from("ag_codigos").select("*").eq("company_id", empresa).eq("fone", fone).eq("usado", false).is("modo", null).order("criado_em", { ascending: false }).limit(1).maybeSingle();
    if (!c || new Date(c.expira).getTime() < Date.now()) return erro("O código venceu. Peça outro.");
    if (c.tentativas >= 5) return erro("Muitas tentativas. Peça outro código.");
    if (c.codigo_hash !== await sha256(empresa + fone + codigo)) { await db.from("ag_codigos").update({ tentativas: c.tentativas + 1 }).eq("id", c.id); return erro("Código errado. Confira e tente de novo."); }
    await db.from("ag_codigos").update({ usado: true }).eq("id", c.id);
    return json({ ok: true, token: await abrirSessao(fone, c) });
  }

  // A página espera a confirmação feita pelo WhatsApp do cliente (só quem pediu tem a chave).
  if (acao === "checar_zap") {
    const fone = foneBR(d.fone), chave = String(d.chave || "");
    if (!fone || !/^[0-9a-f]{48}$/.test(chave)) return erro("Pedido inválido. Comece de novo.");
    // Pela chave (só quem pediu tem): o número pode ter sido corrigido para o do WhatsApp que mandou a mensagem.
    const { data: c } = await db.from("ag_codigos").select("*").eq("company_id", empresa).eq("modo", "zap").eq("chave_hash", await sha256(chave)).eq("usado", false).maybeSingle();
    if (!c) return erro("Pedido vencido. Comece de novo.");
    if (!c.confirmado_em) return new Date(c.expira).getTime() < Date.now() ? erro("O tempo acabou. Comece de novo.") : json({ ok: true, pendente: true });
    await db.from("ag_codigos").update({ usado: true }).eq("id", c.id);
    return json({ ok: true, fone: c.fone, token: await abrirSessao(String(c.fone), c) });
  }

  if (!cli) return precisaLogin();

  if (acao === "sair") {
    const th = await sha256(String(b.token || ""));
    await db.from("ag_cli_sessoes").delete().eq("token_hash", th);
    if (cli.sessao_hash === th) await db.from("ag_clientes").update({ sessao_hash: null, sessao_expira: null }).eq("id", cli.id);
    return json({ ok: true });
  }
  // Criar ou trocar a senha (cliente já entrou pelo código ou pela senha). Vale nas unidades irmãs também.
  if (acao === "senha_criar") {
    const senha = String(d.senha || "");
    if (senha.length < 6 || senha.length > 64) return erro("A senha precisa ter de 6 a 64 caracteres.");
    if (/^(.)\1+$/.test(senha) || ["123456", "1234567", "12345678", "123456789", "654321", "abcdef", "abc123"].includes(senha.toLowerCase())) return erro("Essa senha é fácil de adivinhar. Escolha outra.");
    const h = await senhaHash(senha), irm = await irmasDe(empresa);
    await db.from("ag_clientes").update({ senha_hash: h, senha_em: new Date().toISOString(), senha_tent: 0, senha_bloq_ate: null }).in("company_id", [empresa, ...irm]).in("fone", varsFone(cli.fone));
    return json({ ok: true });
  }

  // Visitas e horários marcados do cliente na AppBarber (ag_historico_ext, enviados pelo servidor), desta unidade e
  // das unidades irmãs (mesmo dono). Itens só de leitura; "Agendar de novo" usa os serviços e profissionais daqui.
  const chaveFone = (f: string) => { let d = String(f || "").replace(/\D/g, ""); if (d.length > 11 && d.startsWith("55")) d = d.slice(2); d = d.replace(/^0+/, ""); if (d.length === 11) d = d.slice(0, 2) + d.slice(3); return d.slice(-10); };
  const semAc = (t: string) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  async function historicoExterno(fone: string, nm: Map<any, any>) {
    const k = chaveFone(fone); if (!/^\d{10}$/.test(k)) return [];
    const { data: donos } = await db.from("company_members").select("user_id").eq("company_id", empresa).eq("role", "gestor").eq("status", "ativo");
    const { data: irm } = (donos || []).length ? await db.from("company_members").select("company_id").eq("role", "gestor").eq("status", "ativo").in("user_id", (donos || []).map((d: any) => d.user_id)) : { data: [] };
    const ids = [...new Set([empresa, ...(irm || []).map((x: any) => x.company_id)])];
    const { data: rows } = await db.from("ag_historico_ext").select("company_id, visitas, futuros").eq("fone_key", k).in("company_id", ids);
    if (!rows || !rows.length) return [];
    const [{ data: cos }, { data: sv }] = await Promise.all([db.from("companies").select("id, name, settings").in("id", rows.map((r: any) => r.company_id)), db.from("ag_servicos").select("id, nome").eq("company_id", empresa).eq("ativo", true)]);
    const unNome = new Map((cos || []).map((c: any) => [c.id, String(c.settings?.unidadeNome || c.name || "")]));
    const semNum = (t: string) => semAc(t).replace(/^\d+(\.\d+)*\s+/, ""), svN = new Map((sv || []).map((x: any) => [semNum(x.nome), x.id])), svNome = new Map((sv || []).map((x: any) => [x.id, x.nome])), profs = [...nm.entries()].map(([id, n]) => ({ id, n: semAc(n) }));
    const prof = (n: string) => { const a = semAc(n); return profs.find((p) => p.n === a) || profs.find((p) => p.n.split(" ")[0].slice(0, 4) === a.split(" ")[0].slice(0, 4) && p.n.split(" ").slice(-1)[0] === a.split(" ").slice(-1)[0]) || null; };
    const agora = Date.now(), out: any[] = [];
    for (const r of rows) for (const [lista, fut] of [[r.visitas, false], [r.futuros, true]] as any) for (const v of Array.isArray(lista) ? lista : []) {
      if (!Array.isArray(v) || !/^\d{4}-\d\d-\d\d$/.test(String(v[0]))) continue;
      const m = Number(v[1]) || 0, inicio = `${v[0]}T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00-03:00`;
      if (fut && new Date(inicio).getTime() < agora - 3600000) continue;
      const servs = String(v[3] || "").split(" + ").map((x) => x.trim()).filter(Boolean), p = prof(String(v[2] || ""));
      const ids2 = servs.map((x) => svN.get(semNum(x))).filter(Boolean);
      out.push({ id: `ext:${r.company_id.slice(0, 8)}:${v[0]}:${m}`, inicio, profissional: p ? nm.get(p.id) : String(v[2] || ""), servicos: servs.map((x) => svNome.get(svN.get(semNum(x))) || x), produtos: [], valor: 0, cashback: 0, status: fut ? "agendado" : "finalizado",
        profissional_id: p ? p.id : null, servico_ids: ids2.length === servs.length ? ids2 : [], avaliado: false, pode_avaliar: false, pode_cancelar: false, externo: true, unidade: r.company_id !== empresa ? unNome.get(r.company_id) || "" : "" });
    }
    return out;
  }
  if (acao === "eu") {
    const { data: ags } = await db.from("ag_agendamentos").select("id, barber_id, inicio, fim, servicos, produtos, valor, status, cashback, desconto, credito_usado").eq("company_id", empresa).eq("cliente_id", cli.id).gte("inicio", new Date(Date.now() - 365 * 86400000).toISOString()).order("inicio").limit(80);
    const [{ data: bs }, { data: avd }, { data: saldo }, { data: ext }] = await Promise.all([db.from("barbers").select("id, name").eq("company_id", empresa), db.from("ag_avaliacoes").select("agendamento_id").eq("cliente_id", cli.id),
      db.rpc("ag_saldo", { p_cliente: cli.id }), db.from("ag_cashback").select("tipo, valor, status, expira, criado_em").eq("cliente_id", cli.id).neq("status", "cancelado").order("criado_em", { ascending: false }).limit(30)]);
    const avaliado = new Set((avd || []).map((x: any) => x.agendamento_id));
    const nm = new Map((bs || []).map((x: any) => [x.id, x.name]));
    const lim = (Number(cfg.cancelar_horas) || 0) * 3600000;
    const proprios = (ags || []).map((a: any) => ({ id: a.id, inicio: a.inicio, profissional: nm.get(a.barber_id) || "", servicos: (a.servicos || []).map((s: any) => s.nome), produtos: (a.produtos || []).map((p: any) => (p.qtd > 1 ? p.qtd + "x " : "") + p.nome), valor: Number(a.valor) || 0, cashback: Number(a.cashback) || 0, status: a.status, profissional_id: a.barber_id, servico_ids: (a.servicos || []).filter((s: any) => !s.extra).map((s: any) => s.id).filter(Boolean),
        avaliado: avaliado.has(a.id), pode_avaliar: !!cfg.avaliacoes_on && a.status === "finalizado" && !avaliado.has(a.id),
        pode_cancelar: ["agendado", "confirmado"].includes(a.status) && new Date(a.inicio).getTime() - Date.now() > lim }));
    // Histórico da AppBarber (desta unidade e das outras unidades da mesma barbearia): visitas e horários marcados.
    const externos = await historicoExterno(cli.fone, nm).catch(() => []);
    const vistos = new Set(proprios.map((a: any) => new Date(a.inicio).getTime()));
    const todos = [...proprios, ...externos.filter((x: any) => !vistos.has(new Date(x.inicio).getTime()))].sort((x: any, y: any) => new Date(x.inicio).getTime() - new Date(y.inicio).getTime());
    return json({ ok: true, cliente: { nome: cli.nome, sobrenome: cli.sobrenome, fone: cli.fone, email: cli.email, nascimento: cli.nascimento, favorito: cli.favorito || null, tem_senha: !!cli.senha_hash },
      cashback: { saldo: Number(saldo) || 0, extrato: (ext || []).map((x: any) => ({ tipo: x.tipo, valor: Number(x.valor), status: x.status, expira: x.expira, em: String(x.criado_em).slice(0, 10) })) },
      agendamentos: todos });
  }

  if (acao === "favorito") {
    const id = d.profissional ? String(d.profissional).slice(0, 60) : null;
    if (id && !(await profsAtivos()).some((p: any) => p.barber_id === id)) return erro("Profissional não encontrado.");
    await db.from("ag_clientes").update({ favorito: id }).eq("id", cli.id);
    return json({ ok: true });
  }

  if (acao === "avaliar") {
    if (!cfg.avaliacoes_on) return erro("As avaliações estão desligadas.");
    const nota = Math.round(Number(d.nota)); if (!(nota >= 1 && nota <= 5)) return erro("Escolha de 1 a 5 estrelas.");
    const { data: a } = await db.from("ag_agendamentos").select("id, cliente_id, barber_id, status, inicio").eq("id", String(d.id || "")).eq("company_id", empresa).maybeSingle();
    if (!a || a.cliente_id !== cli.id) return erro("Atendimento não encontrado.", 404);
    if (a.status !== "finalizado" && !(a.status === "chegou" && new Date(a.inicio).getTime() < Date.now())) return erro("Dá para avaliar depois do atendimento.");
    const { error } = await db.from("ag_avaliacoes").insert({ company_id: empresa, agendamento_id: a.id, cliente_id: cli.id, barber_id: a.barber_id, nota, comentario: texto(d.comentario, 400), publico: !!d.publico,
      nome_publico: `${String(cli.nome || "").split(" ")[0]} ${String(cli.sobrenome || "").charAt(0)}${cli.sobrenome ? "." : ""}`.trim() });
    if (error) return erro(/duplicate|unique/i.test(error.message) ? "Esse atendimento já foi avaliado. Obrigado!" : "Não consegui salvar agora. Tente de novo.");
    return json({ ok: true });
  }

  if (acao === "perfil") {
    const up: any = {};
    if (d.nome !== undefined) up.nome = limpo(d.nome, 40);
    if (d.sobrenome !== undefined) up.sobrenome = limpo(d.sobrenome, 60);
    if (d.email !== undefined) { const e = String(d.email || "").trim().slice(0, 120); if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return erro("Confira o e-mail."); up.email = e; }
    if (d.nascimento !== undefined) { const n = String(d.nascimento || ""); if (n && (!/^\d{4}-\d{2}-\d{2}$/.test(n) || n > hojeSP() || n < "1910-01-01")) return erro("Confira a data de nascimento."); up.nascimento = n || null; }
    if (up.nome === "" || up.sobrenome === "") return erro("Nome e sobrenome não podem ficar vazios.");
    await db.from("ag_clientes").update(up).eq("id", cli.id);
    return json({ ok: true });
  }

  // ---------- Agendamento e funil de venda ----------
  const servs = await servicosAtivos(), porId = (id: string) => servs.find((s: any) => s.id === id);
  // Preço: próprio do profissional > do dia da semana > preço base.
  const precoDe = (s: any, pid: string | null, dia: string) => {
    const pr = (s.precos || {}) as any, num = (v: any) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? null : Number(v));
    const vp = pid && pr.prof ? num(pr.prof[pid]) : null; if (vp !== null) return vp;
    const vd = /^\d{4}-\d{2}-\d{2}$/.test(dia) && pr.dias ? num(pr.dias[String(new Date(dia + "T12:00:00Z").getUTCDay())]) : null; if (vd !== null) return vd;
    return Number(s.base ?? s.preco) || 0;
  };
  const reprecar = (pid: string | null, dia: string) => { let mudou = false; for (const s of servs) { if (s.base === undefined) s.base = s.preco; const v = precoDe(s, pid, dia); if (Number(s.preco) !== v) { s.preco = v; mudou = true; } } return mudou; };
  const escolhidos = (Array.isArray(d.servicos) ? d.servicos : []).slice(0, 6).map((id: string) => porId(id)).filter(Boolean);
  const durDe = (l: any[]) => l.reduce((t: number, s: any) => t + (Number(s.duracao) || 30), 0);
  const dur = durDe(escolhidos), data = String(d.data || "");
  const hoje = hojeSP(), limiteDia = somaDias(hoje, Math.max(1, Number(cfg.dias_max) || 30));
  const dataOk = /^\d{4}-\d{2}-\d{2}$/.test(data) && data >= hoje && data <= limiteDia;
  reprecar(null, data);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const un = d.unidade ? String(d.unidade) : "";
  // Ocupação (horários e bloqueios) de um período, carregada uma vez.
  async function ocupacao(de: string, ate: string) {
    const ini = quando(de, 0), fim = quando(ate, 24 * 60 - 1);
    const [{ data: ags }, { data: bls }] = await Promise.all([
      db.from("ag_agendamentos").select("id, barber_id, inicio, fim, status").eq("company_id", empresa).eq("venda", false).lt("inicio", fim).gt("fim", ini).not("status", "in", "(cancelado,faltou)").limit(5000),
      db.from("ag_bloqueios").select("barber_id, inicio, fim").eq("company_id", empresa).lt("inicio", fim).gt("fim", ini).limit(2000),
    ]);
    return { ags: ags || [], bls: bls || [] };
  }
  let profsCache: any[] | null = null;
  const profsDe = async (prefer: string | null, lista: any[]) => (profsCache = profsCache || await profsAtivos())
    .filter((p: any) => (!prefer || p.barber_id === prefer) && (!un || prefer || p.unidade === un) && (!(p.servicos || []).length || lista.every((s: any) => p.servicos.includes(s.id))));
  // Horários livres de cada profissional num dia. bruto = sem a preferência de "sem buraco" (para conferir um horário escolhido).
  async function disponiveis(dia: string, prefer: string | null, duracao = dur, lista = escolhidos, oc?: any, bruto = false, ignorar = "") {
    const profs = await profsDe(prefer, lista); if (!profs.length) return [];
    const { ags, bls } = oc || await ocupacao(dia, dia);
    const desde = dia === hoje ? agoraMin() + (Number(cfg.antecedencia) || 0) : 0;
    const noDia = (x: any) => diaDe(x.inicio) <= dia && diaDe(x.fim) >= dia;
    const faixa = (x: any): [number, number] => [diaDe(x.inicio) < dia ? 0 : minDe(x.inicio), diaDe(x.fim) > dia ? 24 * 60 : minDe(x.fim)];
    return profs.map((p: any) => {
      const deles = ags.filter((a: any) => a.barber_id === p.barber_id && a.id !== ignorar && noDia(a));
      const ocup = [...deles, ...bls.filter((x: any) => (!x.barber_id || x.barber_id === p.barber_id) && noDia(x))].map(faixa);
      const cfgX = bruto ? { ...cfg, buraco_min: 0 } : cfg;
      return { id: p.barber_id, nome: p.nome, foto: /^https:\/\//.test(p.foto) ? p.foto : "", carga: deles.length, horarios: livres(p, dia, duracao, ocup, cfgX, fech, padrao, desde).map(hhmm) };
    });
  }
  // Orçamento: serviços + extras + produtos, cupom, crédito de cashback e o cashback que ele vai ganhar.
  async function orcamento() {
    const recS = new Set<string>(), recP = new Set<string>();
    for (const s of escolhidos) { (s.recomenda || []).forEach((x: string) => recS.add(x)); (s.recomenda_produtos || []).forEach((x: string) => recP.add(x)); }
    const { data: prods } = await db.from("ag_produtos").select("id, nome, descricao, preco, foto").eq("company_id", empresa).eq("ativo", true).eq("online", true).order("ordem").limit(100);
    const extras = (Array.isArray(d.extras) ? d.extras : []).slice(0, 6).map((id: string) => porId(id)).filter((s: any) => s && !escolhidos.some((e: any) => e.id === s.id));
    const produtos = (Array.isArray(d.produtos) ? d.produtos : []).slice(0, 10).map((x: any) => { const p = (prods || []).find((y: any) => y.id === (x && x.id)); return p ? { id: p.id, nome: p.nome, preco: Number(p.preco) || 0, qtd: Math.max(1, Math.min(5, Math.round(Number(x.qtd) || 1))) } : null; }).filter(Boolean);
    const durTotal = dur + extras.reduce((t: number, s: any) => t + (s.extra_sem_tempo ? 0 : Number(s.duracao) || 30), 0);
    const vServ = escolhidos.reduce((t: number, s: any) => t + (Number(s.preco) || 0), 0), vExtra = extras.reduce((t: number, s: any) => t + (Number(s.preco) || 0), 0);
    const vProd = produtos.reduce((t: number, p: any) => t + p.preco * p.qtd, 0), subtotal = r2(vServ + vExtra + vProd);
    // Cupom
    let desconto = 0, cupom: any = null, cupomMsg = "";
    const codigo = String(d.cupom || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30);
    if (codigo) {
      const { data: c } = await db.from("ag_cupons").select("*").eq("company_id", empresa).eq("codigo", codigo).maybeSingle();
      if (!c || !c.ativo) cupomMsg = "Cupom não encontrado.";
      else if (c.validade && c.validade < hoje) cupomMsg = "Esse cupom venceu.";
      else if (subtotal < Number(c.minimo || 0)) cupomMsg = `Esse cupom vale a partir de R$ ${Number(c.minimo).toFixed(2).replace(".", ",")}.`;
      else {
        const [{ count: usos }, { count: meus }] = await Promise.all([
          db.from("ag_cupom_usos").select("id", { count: "exact", head: true }).eq("cupom_id", c.id),
          db.from("ag_cupom_usos").select("id", { count: "exact", head: true }).eq("cupom_id", c.id).eq("cliente_id", cli.id)]);
        if (c.limite && (usos || 0) >= c.limite) cupomMsg = "Esse cupom já esgotou.";
        else if (c.por_cliente && (meus || 0) > 0) cupomMsg = "Você já usou esse cupom.";
        else { cupom = c; desconto = r2(Math.min(subtotal, c.tipo === "pct" ? subtotal * Math.min(100, Number(c.valor) || 0) / 100 : Number(c.valor) || 0)); }
      }
    }
    // Crédito de cashback
    const cb = cfg.cashback || {}, { data: saldo0 } = await db.rpc("ag_saldo", { p_cliente: cli.id }), saldo = Number(saldo0) || 0;
    const teto = r2((subtotal - desconto) * Math.min(100, Math.max(0, Number(cb.max_uso ?? 100))) / 100);
    const credito = d.usar_credito ? r2(Math.min(saldo, teto)) : 0;
    const total = r2(Math.max(0, subtotal - desconto - credito));
    const pct = Math.max(0, Math.min(50, Number(cb.pct) || 0)), minimo = Math.max(0, Number(cb.minimo) || 0), ativo = !!cb.ativo && pct > 0;
    const ganho = ativo && total >= minimo ? r2(total * pct / 100) : 0;
    // Recomendados ("Aproveite também"): os escolhidos pela barbearia; sem escolha, extras que não ocupam tempo e os produtos.
    let rs = [...recS].map(porId).filter((s: any) => s && !escolhidos.some((e: any) => e.id === s.id));
    let rp = [...recP].map((id) => (prods || []).find((p: any) => p.id === id)).filter(Boolean);
    if (!recS.size && !recP.size) { rs = servs.filter((s: any) => s.extra_sem_tempo && !escolhidos.some((e: any) => e.id === s.id)).slice(0, 3); rp = (prods || []).slice(0, 3); }
    return { extras, produtos, durTotal, subtotal, vServ, vExtra, vProd, desconto, cupom, cupomMsg, codigo, saldo, credito, total, ganho, rs, rp, prods: prods || [],
      cashback: ativo ? { pct, minimo, ganho, falta: total < minimo ? r2(minimo - total) : 0, a_partir: r2(minimo * pct / 100), validade: Number(cb.validade) || 0 } : null };
  }
  const urlOk = (u: unknown) => (/^https:\/\/[^\s"'<>]+$/.test(String(u || "")) ? String(u) : "");

  if (acao === "horarios") {
    if (!escolhidos.length) return erro("Escolha pelo menos um serviço.");
    if (!dataOk) return erro("Escolha um dia dentro do período de agendamento.");
    const lista = await disponiveis(data, d.profissional ? String(d.profissional) : null);
    // Procurou e não achou horário (o barbeiro escolhido, ou todos, cheios num dia de funcionamento): conta no
    // boletim "Ficaram sem horário". Um registro por cliente (ou aparelho, sem login), dia e barbeiro.
    const alvo = d.profissional ? lista.filter((p: any) => String(p.id) === String(d.profissional)) : lista;
    if (!alvo.some((p: any) => (p.horarios || []).length) && !fech.includes(new Date(data + "T12:00:00Z").getUTCDay())) {
      const f8 = cli && cli.fone ? String(cli.fone).replace(/\D/g, "").slice(-8) : "";
      const quem = f8 || "ip" + (await sha256(String(req.headers.get("x-forwarded-for") || "").split(",")[0].trim() + empresa)).slice(0, 10);
      const pnome = d.profissional ? String(((alvo[0] || {}) as any).nome || d.profissional) : null;
      await db.from("ia_eventos").upsert([{ company_id: empresa, tipo: "sem_vaga", origem: "link", ref: `svl:${quem}:${data}:${String(d.profissional || "todos").slice(0, 20)}`,
        dados: { fone8: f8 || null, data, profissional: pnome, servicos: escolhidos.map((s: any) => s.nome).slice(0, 4) } }], { onConflict: "company_id,ref", ignoreDuplicates: true }).then(() => {}, () => {});
    }
    return json({ ok: true, data, duracao: dur, profissionais: lista.map(({ carga, ...x }: any) => x) });
  }

  // Calendário do mês: quantos horários livres em cada dia (verde = tem, vermelho = cheio/fechado).
  if (acao === "mapa") {
    if (!escolhidos.length) return erro("Escolha pelo menos um serviço.");
    const de = /^\d{4}-\d{2}-\d{2}$/.test(String(d.de || "")) && d.de > hoje ? String(d.de) : hoje;
    const ate0 = /^\d{4}-\d{2}-\d{2}$/.test(String(d.ate || "")) ? String(d.ate) : limiteDia, ate = ate0 < limiteDia ? ate0 : limiteDia;
    if (ate < de) return json({ ok: true, dias: {} });
    const oc = await ocupacao(de, ate), dias: Record<string, number> = {}, prefer = d.profissional ? String(d.profissional) : null;
    for (let dia = de, n = 0; dia <= ate && n < 62; dia = somaDias(dia, 1), n++) dias[dia] = (await disponiveis(dia, prefer, dur, escolhidos, oc)).reduce((t: number, p: any) => t + p.horarios.length, 0);
    return json({ ok: true, dias });
  }

  // Tela de confirmar: recomendados (com "cabe" para extras que ocupam tempo), totais, cupom, crédito e cashback.
  if (acao === "cotar" || acao === "agendar") {
    if (!escolhidos.length || !dataOk || !/^\d{2}:\d{2}$/.test(String(d.hora || ""))) return erro("Confira o serviço, o dia e o horário.");
    let o = await orcamento();
    const prefer = d.profissional ? String(d.profissional) : null, oc = await ocupacao(data, data);
    const candidatos = async (duracao: number) => (await disponiveis(data, prefer, duracao, [...escolhidos, ...o.extras], oc, true)).filter((p: any) => p.horarios.includes(d.hora)).sort((a: any, b: any) => a.carga - b.carga);
    // Quem vai atender define o preço (se tiver preço próprio).
    const cands0 = await candidatos(o.durTotal), pid = prefer || (cands0[0] && cands0[0].id) || null;
    if (pid && reprecar(pid, data)) o = await orcamento();
    if (acao === "cotar") {
      const cabe: Record<string, boolean> = {};
      for (const s of o.rs) cabe[s.id] = s.extra_sem_tempo ? true : (await candidatos(o.durTotal + (Number(s.duracao) || 30))).length > 0;
      return json({ ok: true, subtotal: o.subtotal, servicos: r2(o.vServ), extras: o.extras.map((s: any) => ({ id: s.id, nome: s.nome, preco: Number(s.preco) || 0 })), produtos: o.produtos, desconto: o.desconto,
        cupom: o.codigo ? { ok: !!o.cupom, codigo: o.codigo, msg: o.cupom ? `Cupom ${o.codigo} aplicado.` : o.cupomMsg } : null, saldo: o.saldo, credito: o.credito, total: o.total, duracao: o.durTotal, cashback: o.cashback,
        recomendados: [...o.rs.filter((s: any) => cabe[s.id]).map((s: any) => ({ tipo: "servico", id: s.id, nome: s.nome, descricao: limpo(s.descricao, 80), preco: Number(s.preco) || 0, icone: /^[a-z]{2,20}$/.test(s.icone || "") ? s.icone : urlOk(s.icone), sem_tempo: !!s.extra_sem_tempo, duracao: s.duracao })),
          ...o.rp.map((p: any) => ({ tipo: "produto", id: p.id, nome: p.nome, descricao: limpo(p.descricao, 80), preco: Number(p.preco) || 0, foto: urlOk(p.foto) }))] });
    }
    if (o.codigo && !o.cupom) return erro(o.cupomMsg || "Cupom inválido.");
    const { count: futuros } = await db.from("ag_agendamentos").select("id", { count: "exact", head: true }).eq("company_id", empresa).eq("cliente_id", cli.id).gte("inicio", new Date().toISOString()).in("status", ["agendado", "confirmado"]);
    if ((futuros || 0) >= 4) return erro("Você já tem 4 horários marcados. Para marcar mais, fale com a barbearia.");
    const cands = await candidatos(o.durTotal);
    if (!cands.length) return erro(o.extras.some((s: any) => !s.extra_sem_tempo) ? "Com o extra escolhido, o horário não cabe mais. Tire o extra ou escolha outro horário." : "Esse horário acabou de ser ocupado. Escolha outro, por favor.", 409);
    const p = cands.find((x: any) => x.id === pid) || cands[0], t = mins(d.hora);
    if (p.id !== pid && reprecar(p.id, data)) o = await orcamento();
    const linhas = [...escolhidos.map((s: any) => ({ id: s.id, nome: s.nome, duracao: s.duracao, preco: Number(s.preco) || 0 })),
      ...o.extras.map((s: any) => ({ id: s.id, nome: s.nome, duracao: s.extra_sem_tempo ? 0 : s.duracao, preco: Number(s.preco) || 0, extra: true }))];
    // Link do profissional (/agendar/<barbearia>/<profissional>): guarda de quem era o link, para o dono ver a origem.
    const linkId = typeof d.link === "string" && /^[A-Za-z0-9_-]{2,40}$/.test(d.link) ? d.link : "";
    const linkProf = linkId && (profsCache = profsCache || await profsAtivos()).some((x: any) => x.barber_id === linkId) ? linkId : null;
    const { data: ag, error } = await db.from("ag_agendamentos").insert({ company_id: empresa, barber_id: p.id, cliente_id: cli.id, cliente_nome: `${cli.nome} ${cli.sobrenome}`.trim(), cliente_fone: cli.fone,
      inicio: quando(data, t), fim: quando(data, t + o.durTotal), servicos: linhas, produtos: o.produtos, subtotal: o.subtotal, desconto: o.desconto, cupom: o.cupom ? o.codigo : "", credito_usado: o.credito, cashback: o.ganho, valor: o.total, origem: "app", sem_pref: !prefer, link_prof: linkProf }).select("id, sinal_valor").single();
    if (error) return erro(/ag_sem_conflito|exclusion/i.test(error.message) ? "Esse horário acabou de ser ocupado. Escolha outro, por favor." : "Não consegui marcar agora. Tente de novo.", 409);
    if (o.cupom) await db.from("ag_cupom_usos").insert({ cupom_id: o.cupom.id, company_id: empresa, cliente_id: cli.id, agendamento_id: ag.id });
    if (o.credito > 0) await db.from("ag_cashback").insert({ company_id: empresa, cliente_id: cli.id, agendamento_id: ag.id, tipo: "uso", valor: -o.credito, status: "liberado" });
    if (o.ganho > 0) await db.from("ag_cashback").insert({ company_id: empresa, cliente_id: cli.id, agendamento_id: ag.id, tipo: "ganho", valor: o.ganho, status: "pendente", expira: o.cashback && o.cashback.validade ? somaDias(data, o.cashback.validade) : null });
    const sc = (cfg.sinal || {}) as any, sinal = Number(ag.sinal_valor) > 0 ? { valor: Number(ag.sinal_valor), pix: String(sc.pix || "").slice(0, 120), titular: String(sc.titular || "").slice(0, 80) } : null;
    const dia = data === hoje ? "hoje" : data === somaDias(hoje, 1) ? "amanhã" : `${DIAS[new Date(data + "T12:00:00Z").getUTCDay()]}, ${data.split("-").reverse().slice(0, 2).join("/")}`;
    const brl = (v: number) => "R$ " + v.toFixed(2).replace(".", ",");
    await db.from("wa_saida").insert({ company_id: empresa, fone: cli.fone, texto: `✅ Horário marcado na ${co.name}${co.settings?.unidadeNome && !String(co.name).includes(co.settings.unidadeNome) ? `, unidade *${co.settings.unidadeNome}*` : ""}!\n${dia} às ${d.hora.replace(":", "h")} com ${String(p.nome).split(" ")[0]} (${linhas.map((s: any) => s.nome).join(" + ")}).` +
      (o.produtos.length ? `\n🛍️ Reservado para você: ${o.produtos.map((x: any) => (x.qtd > 1 ? x.qtd + "x " : "") + x.nome).join(", ")}.` : "") + `\nTotal: ${brl(o.total)}${o.desconto || o.credito ? ` (já com ${[o.desconto ? "cupom" : "", o.credito ? "crédito" : ""].filter(Boolean).join(" e ")})` : ""}.` +
      (o.ganho ? `\n💰 Você ganha ${brl(o.ganho)} de cashback depois do atendimento.` : "") +
      (sinal ? `\n\n💲 *Sinal para garantir o horário:* ${brl(sinal.valor)} no Pix${sinal.pix ? `\nChave Pix: *${sinal.pix}*${sinal.titular ? ` (${sinal.titular})` : ""}` : ""}\nO valor é descontado no dia do atendimento. Mande o comprovante respondendo esta mensagem.` : "") + (cfg.endereco ? `\n📍 Endereço: *${String(cfg.endereco).slice(0, 200)}*` : "") + `\nChegue com ${Number(cfg.chegar_antes) || 10} minutos de antecedência. Te esperamos! 😊` });
    return json({ ok: true, id: ag.id, profissional: p.nome, data, hora: d.hora, total: o.total, cashback: o.ganho, duracao: o.durTotal, sinal });
  }

  // ---------- Oferta especial depois de confirmar ----------
  async function ofertaDe(id: string) {
    const { data: a } = await db.from("ag_agendamentos").select("*").eq("id", id).eq("company_id", empresa).maybeSingle();
    if (!a || a.cliente_id !== cli.id || !["agendado", "confirmado"].includes(a.status) || new Date(a.inicio).getTime() < Date.now()) return { a, oferta: null };
    const ja = new Set((a.servicos || []).map((s: any) => s.id)), regras = Array.isArray(cfg.ofertas) ? cfg.ofertas : [];
    for (const r of regras) {
      if (!r || !r.oferece || (r.apos && !ja.has(r.apos)) || ja.has(r.oferece)) continue;
      const s = porId(r.oferece); if (!s) continue;
      const extra = s.extra_sem_tempo ? 0 : Number(s.duracao) || 30;
      if (extra) { // cabe logo depois do horário, com o mesmo profissional?
        const dia = diaDe(a.inicio), lista = await disponiveis(dia, a.barber_id, Math.round((new Date(a.fim).getTime() - new Date(a.inicio).getTime()) / 60000) + extra, [], undefined, true, a.id);
        if (!lista.length || !lista[0].horarios.includes(hhmm(minDe(a.inicio)))) continue;
      }
      const de = precoDe(s, a.barber_id, diaDe(a.inicio)), por = r2(de * (1 - Math.max(0, Math.min(90, Number(r.desconto) || 0)) / 100));
      return { a, oferta: { id: s.id, nome: s.nome, descricao: limpo(s.descricao, 80), de, por, duracao: extra, icone: /^[a-z]{2,20}$/.test(s.icone || "") ? s.icone : urlOk(s.icone) } };
    }
    return { a, oferta: null };
  }
  async function recalcular(a: any, servicos: any[], fimMs: number) {
    const vServ = servicos.reduce((t: number, s: any) => t + (Number(s.preco) || 0), 0), vProd = (a.produtos || []).reduce((t: number, p: any) => t + (Number(p.preco) || 0) * (Number(p.qtd) || 1), 0);
    const subtotal = r2(vServ + vProd), total = r2(Math.max(0, subtotal - (Number(a.desconto) || 0) - (Number(a.credito_usado) || 0)));
    const cb = cfg.cashback || {}, pct = Math.max(0, Math.min(50, Number(cb.pct) || 0)), ganho = cb.ativo && pct > 0 && total >= (Number(cb.minimo) || 0) ? r2(total * pct / 100) : 0;
    const { error } = await db.from("ag_agendamentos").update({ servicos, fim: new Date(fimMs).toISOString(), subtotal, valor: total, cashback: ganho, atualizado_em: new Date().toISOString() }).eq("id", a.id);
    if (error) return error;
    const { data: g } = await db.from("ag_cashback").select("id").eq("agendamento_id", a.id).eq("tipo", "ganho").maybeSingle();
    if (g) await db.from("ag_cashback").update({ valor: ganho }).eq("id", g.id);
    else if (ganho > 0) await db.from("ag_cashback").insert({ company_id: empresa, cliente_id: cli.id, agendamento_id: a.id, tipo: "ganho", valor: ganho, status: "pendente", expira: Number(cb.validade) ? somaDias(diaDe(a.inicio), Number(cb.validade)) : null });
    return { total, ganho };
  }
  if (acao === "oferta") {
    const { oferta } = await ofertaDe(String(d.id || ""));
    return json({ ok: true, oferta });
  }
  if (acao === "aceitar_oferta") {
    const { a, oferta } = await ofertaDe(String(d.id || ""));
    if (!oferta || oferta.id !== d.servico) return erro("Essa oferta não está mais disponível.", 409);
    const servicos = [...(a.servicos || []), { id: oferta.id, nome: oferta.nome, duracao: oferta.duracao, preco: oferta.por, extra: true, oferta: true }];
    const r: any = await recalcular(a, servicos, new Date(a.fim).getTime() + oferta.duracao * 60000);
    if (r && r.message) return erro(/ag_sem_conflito|exclusion/i.test(r.message) ? "Não cabe mais no seu horário. Seu agendamento continua como estava." : "Não consegui adicionar agora.", 409);
    return json({ ok: true, ...r });
  }
  if (acao === "remover_oferta") {
    const { data: a } = await db.from("ag_agendamentos").select("*").eq("id", String(d.id || "")).eq("company_id", empresa).maybeSingle();
    if (!a || a.cliente_id !== cli.id || !["agendado", "confirmado"].includes(a.status)) return erro("Horário não encontrado.", 404);
    const tirar = (a.servicos || []).filter((s: any) => s.oferta), servicos = (a.servicos || []).filter((s: any) => !s.oferta);
    if (!tirar.length) return json({ ok: true });
    const r: any = await recalcular(a, servicos, new Date(a.fim).getTime() - tirar.reduce((t: number, s: any) => t + (Number(s.duracao) || 0), 0) * 60000);
    if (r && r.message) return erro("Não consegui remover agora.");
    return json({ ok: true, ...r });
  }

  if (acao === "cancelar") {
    const { data: a } = await db.from("ag_agendamentos").select("id, inicio, status, cliente_id").eq("id", String(d.id || "")).eq("company_id", empresa).maybeSingle();
    if (!a || a.cliente_id !== cli.id) return erro("Horário não encontrado.", 404);
    if (!["agendado", "confirmado"].includes(a.status)) return erro("Esse horário não pode mais ser cancelado.");
    if (new Date(a.inicio).getTime() - Date.now() < (Number(cfg.cancelar_horas) || 0) * 3600000) return erro(`Pelo app, só dá para cancelar até ${cfg.cancelar_horas} hora(s) antes. Fale com a barbearia, por favor.`);
    await db.from("ag_agendamentos").update({ status: "cancelado", atualizado_em: new Date().toISOString(), obs: "Cancelado pelo cliente no app" }).eq("id", a.id);
    return json({ ok: true });
  }

  return erro("Ação desconhecida.");
});
