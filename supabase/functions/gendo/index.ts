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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ erro: "Entre no app novamente." }, 401);
    const { data: prof } = await db.from("profiles").select("company_id, role, status").eq("id", u.user.id).maybeSingle();
    if (!prof || prof.role !== "gestor" || prof.status !== "ativo") return json({ erro: "Somente a gestão pode testar a conexão." }, 403);
    const body = await req.json().catch(() => ({}));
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
