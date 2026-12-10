// Gestão Barber IA — conexão com o Gendo (sistema de agenda), chamada pelo app, só pela gestão.
// Ação "testar": confere o subdomínio e o token salvos em Integração & API e guarda um retrato do FORMATO
// das respostas (nomes dos campos e tipos; nomes, telefones e textos livres são escondidos) para montar a sincronização.
// A API do Gendo: https://SUBDOMINIO.adm.gendo.app/api, cabeçalho Authorization: Bearer TOKEN.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const isoSP = (dias = 0) => new Date(Date.now() - 3 * 3600000 + dias * 86400000).toISOString().slice(0, 10);

// Mantém só o que serve para entender o formato: números, booleanos, datas, horários e campos técnicos (id, status, valores).
const MANTER = /^(id|id_.*|.*_id|status.*|tipo.*|data.*|.*data|horario.*|hora.*|inicio.*|fim.*|tempo.*|duracao.*|total.*|valor.*|preco.*|desconto.*|.*pagamento.*|forma.*|ativo|removido.*|situacao.*|canal.*|origem.*|qtd.*|quantidade.*|comissao.*|gorjeta.*|parcela.*|bandeira.*)$/i;
function retrato(v: unknown, k = "", n = 0): unknown {
  if (v === null || v === undefined) return v ?? null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "string") {
    if (MANTER.test(k) || /^\d{4}-\d{2}-\d{2}|^\d{2}\/\d{2}\/\d{4}|^\d{1,2}:\d{2}/.test(v)) return v.slice(0, 40);
    return `«texto ${v.length}»`;
  }
  if (n >= 4) return Array.isArray(v) ? `[${v.length} itens]` : "{…}";
  if (Array.isArray(v)) return { _itens: v.length, _exemplos: v.slice(0, 2).map((x) => retrato(x, k, n + 1)) };
  const o: Record<string, unknown> = {};
  for (const [kk, vv] of Object.entries(v as Record<string, unknown>).slice(0, 80)) o[kk] = retrato(vv, kk, n + 1);
  return o;
}

async function explorar(db: any) {
  const { data: rows } = await db.from("integrations").select("company_id, gendo_sub, gendo_token, gendo_amostra").not("gendo_sub", "is", null);
  for (const it of rows || []) {
    const sub = String(it.gendo_sub || "").toLowerCase(), tok = String(it.gendo_token || "");
    if (!/^[a-z0-9-]{2,60}$/.test(sub) || tok.length < 10) continue;
    const base = `https://${sub}.adm.gendo.app/api`, R: Record<string, unknown> = {};
    const get = async (rota: string) => { try { const r = await fetch(base + rota, { headers: { Authorization: `Bearer ${tok}`, Accept: "application/json" }, signal: AbortSignal.timeout(25000) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* */ } return { http: r.status, j, t: t.slice(0, 100) }; } catch (e) { return { http: 0, j: null, t: String(e).slice(0, 100) }; } };
    const conta = (l: any[], f: (x: any) => string) => l.reduce((m: Record<string, number>, x) => { const k = f(x); m[k] = (m[k] || 0) + 1; return m; }, {});
    const soma = (l: any[], f: (x: any) => string, v: (x: any) => number) => l.reduce((m: Record<string, number>, x) => { const k = f(x); m[k] = Math.round(((m[k] || 0) + v(x)) * 100) / 100; return m; }, {});
    const parse = (v: unknown) => { if (typeof v !== "string") return v; try { return JSON.parse(v); } catch { return null; } };
    // Comandas: variações de filtro por data e ordem.
    for (const [k, q] of [["padrao", "limit=50&offset=0"], ["ordem", "limit=50&offset=0&order=data-desc"], ["inicio_fim", `limit=50&offset=0&inicio=${isoSP(-30)}&fim=${isoSP(0)}`], ["Inicio_Fim", `limit=50&offset=0&Inicio=${isoSP(-30)}&Fim=${isoSP(0)}`], ["busca", `limit=50&offset=0&inicio_busca=${isoSP(-30)}&fim_busca=${isoSP(0)}`]]) {
      const r = await get(`/comandas?${q}`), l: any[] = Array.isArray(r.j?.data) ? r.j.data : [];
      const datas = l.map((x) => String(x.data || "")).filter(Boolean).sort();
      const sv = l.map((x) => parse(x.servicos)).filter((x) => x && typeof x === "object");
      const pg = l.map((x) => parse(x.pagamento_detalhes)).filter((x) => x && typeof x === "object");
      R["comandas_" + k] = { http: r.http, itens: l.length, total_reg: r.j?.total ?? r.j?.recordsTotal ?? null, chaves_topo: r.j ? Object.keys(r.j) : [], datas: datas.length ? [datas[0], datas[datas.length - 1]] : [], status: conta(l, (x) => String(x.status)), liberada: conta(l, (x) => String(x.liberada)), pre_pago: conta(l, (x) => String(x.pre_pago)),
        com_pagamento: pg.length, soma_total_por_status: soma(l, (x) => String(x.status), (x) => Number(x.total) || 0), servicos_formato: sv.length ? retrato(sv[0]) : (l[0] ? String(l[0].servicos || "").replace(/[A-Za-zÀ-ÿ]{3,}/g, "x").slice(0, 160) : null), pagamento_formato: pg.length ? retrato(pg[0]) : null,
        taxas_ex: l.slice(0, 3).map((x) => [x.taxas, x.taxa_cartao, x.saldo]) };
    }
    // Detalhe de uma comanda (rota não documentada: tenta as mais prováveis).
    const c0 = ((await get("/comandas?limit=1&offset=0&order=data-desc")).j?.data || [])[0];
    if (c0) for (const rota of [`/comanda/${c0.id}`, `/comanda-dados/${c0.id}`, `/comanda-itens/${c0.id}`, `/comanda-pagamentos/${c0.id}`]) { const r = await get(rota); R["det " + rota.replace(/\d+$/, "{id}")] = { http: r.http, formato: r.j ? retrato(r.j) : r.t }; }
    // Agenda (30 dias, paginada).
    let ag: any[] = [];
    for (let off = 0; off < 1000; off += 200) { const r = await get(`/agenda-listagem?inicio_busca=${isoSP(-30)}&fim_busca=${isoSP(0)}&limit=200&offset=${off}`); const l = Array.isArray(r.j?.data) ? r.j.data : []; ag = ag.concat(l); if (l.length < 200) { R.agenda_total_reg = r.j?.total ?? null; break; } }
    const sa = ag.map((x) => parse(x.servicos_adicionais)).filter((x) => x && typeof x === "object");
    R.agenda = { itens: ag.length, por_status: conta(ag, (x) => String(x.status)), por_status_pagamento: conta(ag, (x) => String(x.status_pagamento)), valor_por_status: soma(ag, (x) => String(x.status), (x) => Number(x.valor_toral) || 0),
      com_id_pagamento: ag.filter((x) => String(x.id_pagamento || "0") !== "0").length, responsaveis: conta(ag, (x) => String(x.id_responsavel)), canal: conta(ag, (x) => String(x.canal_origem || "vazio")), por_dia: conta(ag.filter((x) => x.status === "3"), (x) => String(x.data)),
      adicionais: sa.length, adicionais_formato: sa.length ? retrato(sa[0]) : null };
    // Outras rotas possíveis de caixa/pagamentos.
    for (const rota of ["/caixa", "/caixas", "/pagamentos", "/formas-pagamento", "/financeiro", "/produtos", "/pacotes"]) { const r = await get(rota); R["rota " + rota] = { http: r.http, formato: r.j ? retrato(r.j) : r.t }; }
    await db.from("integrations").update({ gendo_amostra: { ...(it.gendo_amostra || {}), explorar: { em: new Date().toISOString(), ...R } } }).eq("company_id", it.company_id);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body0 = await req.clone().json().catch(() => ({}));
    // "explorar" (rodado pelo agendador do banco): levanta totais e formatos (sem dados pessoais) e guarda em gendo_amostra.explorar.
    // Não devolve nada além de ok, então quem chama não vê dado nenhum.
    if (body0.acao === "explorar") { await explorar(db); return json({ ok: true }); }
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ erro: "Entre no app novamente." }, 401);
    const { data: prof } = await db.from("profiles").select("company_id, role, status").eq("id", u.user.id).maybeSingle();
    if (!prof || prof.role !== "gestor" || prof.status !== "ativo") return json({ erro: "Somente a gestão pode testar a conexão." }, 403);
    const body = body0;
    if (body.acao !== "testar") return json({ erro: "Ação desconhecida." }, 400);

    const { data: it } = await db.from("integrations").select("gendo_sub, gendo_token").eq("company_id", prof.company_id).maybeSingle();
    const sub = String(it?.gendo_sub || "").trim().toLowerCase(), tok = String(it?.gendo_token || "").trim();
    if (!/^[a-z0-9-]{2,60}$/.test(sub) || tok.length < 10) return json({ erro: "Salve o endereço e o token do Gendo antes de testar." }, 400);
    const base = `https://${sub}.adm.gendo.app/api`;

    const rotas: [string, string][] = [
      ["agendamentos", `/agendamentos?Inicio=${isoSP(-7)}&Fim=${isoSP(0)}&order=data-desc`],
      ["agenda_listagem", `/agenda-listagem?inicio_busca=${isoSP(-7)}&fim_busca=${isoSP(0)}&limit=3&offset=0`],
      ["profissionais", `/profissionais?limit=3&offset=0`],
      ["expediente", `/responsaveis-calendario-expediente`],
      ["servicos", `/categoria-servicos`],
      ["clientes", `/pacientes-listagem?limit=2&offset=0`],
      ["comandas", `/comandas?limit=3&offset=0`],
    ];
    const out: Record<string, unknown> = {};
    let ok = 0, auth = 0;
    for (const [nome, rota] of rotas) {
      try {
        const r = await fetch(base + rota, { headers: { Authorization: `Bearer ${tok}`, Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
        const t = await r.text();
        let j: unknown = null; try { j = JSON.parse(t); } catch { /* não é JSON */ }
        if (r.status === 401 || r.status === 403) auth++;
        if (r.ok) ok++;
        out[nome] = { http: r.status, ...(j !== null ? { formato: retrato(j) } : { texto: t.slice(0, 120).replace(/\s+/g, " ") }) };
      } catch (e) { out[nome] = { erro: String((e as Error).message || e).slice(0, 120) }; }
    }
    const status = ok ? `ok: ${ok} de ${rotas.length} consultas responderam` : auth ? "erro: o Gendo recusou o token (confira se ele está certo e ativo)" : "erro: o Gendo não respondeu (confira o endereço)";
    await db.from("integrations").update({ gendo_status: status, gendo_amostra: out, gendo_testado_em: new Date().toISOString() }).eq("company_id", prof.company_id);
    return json({ ok: !!ok, status, resumo: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, (v as { http?: number }).http ?? "falhou"])) });
  } catch (e) {
    return json({ erro: String((e as Error).message || e) }, 500);
  }
});
