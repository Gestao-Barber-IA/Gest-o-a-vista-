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

// ---------- Importação (migração do Gendo para o Gestão Salão IA) ----------
// Traz o cadastro de cada cliente com o resumo do comportamento dele no Gendo (visitas, faltas, cancelamentos, serviços,
// dia e horário preferidos, intervalo entre visitas) e lança na agenda os horários ainda marcados a partir de "desde".
// Não traz faturamento: horários já fechados/faturados ficam só como contagem de visitas no histórico do cliente.
// Tudo é gravado com o company_id da empresa dona do token, então os dados só aparecem para ela.
const SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
function foneNorm(tel: unknown, ddi: unknown): string {
  let d = String(tel || "").replace(/\D/g, ""); const i = String(ddi || "55").replace(/\D/g, "") || "55";
  if (i === "55" && /^55\d{10,11}$/.test(d)) d = d.slice(2);
  if (i === "55") { d = d.replace(/^0+/, ""); return d.length >= 10 && d.length <= 11 ? d : ""; }
  return d.length >= 6 ? i + d : "";
}
const dataOk = (v: unknown) => { const t = String(v || "").slice(0, 10); return /^(19[0-9]{2}|20[0-2][0-9])-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(t) ? t : null; };
const ATIVOS: Record<string, string> = { "1": "agendado", "2": "confirmado", "4": "agendado", "5": "agendado", "6": "chegou", "8": "agendado" };

async function importar(db: any, cid: string, sub: string, tok: string, desde: string, seco: boolean) {
  const base = `https://${sub}.adm.gendo.app/api`;
  const get = async (rota: string) => { for (let k = 0; k < 3; k++) { try { const r = await fetch(base + rota, { headers: { Authorization: `Bearer ${tok}`, Accept: "application/json" }, signal: AbortSignal.timeout(40000) }); if (r.ok) return await r.json(); if (r.status < 500) throw new Error(`Gendo respondeu ${r.status} em ${rota.split("?")[0]}`); } catch (e) { if (k === 2) throw e; } await new Promise((ok) => setTimeout(ok, 1500)); } };
  // Pagina até vir vazio; se a rota ignorar limit/offset (página repetida), para.
  const todas = async (rota: string) => { let out: any[] = []; const vistos = new Set<string>(); for (let off = 0; off < 200000;) { const j = await get(`${rota}${rota.includes("?") ? "&" : "?"}limit=200&offset=${off}`); const l = Array.isArray(j?.data) ? j.data : []; const nv = l.filter((x: any) => !vistos.has(String(x.id))); if (!nv.length) break; nv.forEach((x: any) => vistos.add(String(x.id))); out = out.concat(nv); off += l.length; } return out; };
  const R: Record<string, unknown> = { em: new Date().toISOString(), desde, seco };

  // 1) Clientes e histórico completo da agenda.
  const pac = await todas("/pacientes-listagem");
  const fimBusca = new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10);
  const ag = await todas(`/agenda-listagem?inicio_busca=2010-01-01&fim_busca=${fimBusca}`);
  R.gendo_clientes = pac.length; R.gendo_agenda = ag.length;
  const datasAg = ag.map((x) => String(x.data || "")).filter(Boolean).sort(); R.agenda_periodo = datasAg.length ? [datasAg[0], datasAg[datasAg.length - 1]] : [];
  const porPac: Record<string, any[]> = {};
  for (const a of ag) { const k = String(a.id_paciente || "") || "fone:" + foneNorm(a.telefone, a.ddi); (porPac[k] = porPac[k] || []).push(a); }

  const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
  const resumo = (p: any, l: any[]) => {
    const vis = l.filter((a) => String(a.status) === "3").sort((a, b) => (a.data < b.data ? -1 : 1));
    const conta = (f: (a: any) => string, lst: any[]) => { const m: Record<string, number> = {}; for (const a of lst) { const k = f(a); if (k) m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const dias = [...new Set(vis.map((a) => a.data))]; let intervalo: number | null = null;
    if (dias.length >= 2) intervalo = Math.round((Date.parse(dias[dias.length - 1]) - Date.parse(dias[0])) / 86400000 / (dias.length - 1));
    const base = vis.length ? vis : l.filter((a) => !["7", "10"].includes(String(a.status)));
    const hora = conta((a) => String(a.hora_inicio || "").slice(0, 2), base)[0];
    const h = hora ? Number(hora[0]) : null;
    return {
      origem: "gendo", gendo_id: String(p?.id || ""), importado_em: new Date().toISOString(),
      visitas: vis.length, faltas: l.filter((a) => String(a.status) === "9").length, cancelamentos: l.filter((a) => String(a.status) === "7").length,
      agendamentos: l.filter((a) => String(a.status) !== "10").length,
      primeira: vis[0]?.data || null, ultima: vis.length ? vis[vis.length - 1].data : null,
      proximo: l.filter((a) => a.data >= hoje && ATIVOS[String(a.status)]).map((a) => a.data).sort()[0] || null,
      intervalo_dias: intervalo,
      servicos: conta((a) => String(a.nome_servico || "").trim(), vis.length ? vis : base).slice(0, 5).map(([nome, n]) => ({ nome, n })),
      dia_semana: (conta((a) => String(new Date(a.data + "T12:00:00Z").getUTCDay()), base)[0] || [])[0] !== undefined ? SEM[Number(conta((a) => String(new Date(a.data + "T12:00:00Z").getUTCDay()), base)[0][0])] : null,
      horario: h === null ? null : `${h}h`, periodo: h === null ? null : h < 12 ? "manhã" : h < 18 ? "tarde" : "noite",
      online: l.filter((a) => String(a.canal_origem || "") === "webapp").length,
      gendo_visitas: Number(p?.visitas) || 0, gendo_faltas: Number(p?.faltas) || 0, gendo_ultima: dataOk(p?.ultima_visita),
      sexo: p?.sexo || null, cidade: p?.cidade || null, bairro: p?.bairro || null, profissao: p?.profissao || null,
      obs_gendo: p?.descricao ? String(p.descricao).slice(0, 500) : null, bloqueado: String(p?.bloqueio_agenda || "0") === "1" || null,
    };
  };

  // Um cadastro por telefone (o Gendo pode ter o mesmo número repetido: junta os históricos).
  const porFone: Record<string, any> = {}; let semFone = 0;
  for (const p of pac) {
    const fone = foneNorm(p.telefone, p.ddi);
    const l = porPac[String(p.id)] || [];
    const nome = String(p.nome || "").trim().replace(/\s+/g, " ");
    if (!nome) continue;
    const f = fone || `sem-fone-${p.id}`; if (!fone) semFone++;
    const h = resumo(p, l);
    const c = porFone[f];
    if (!c) { porFone[f] = { fone: f, p, h, l }; continue; }
    // Duplicado: fica o cadastro com mais visitas e o histórico é recalculado com as duas agendas.
    const pri = (h.visitas > c.h.visitas) ? p : c.p, ll = c.l.concat(l);
    porFone[f] = { fone: f, p: pri, l: ll, h: { ...resumo(pri, ll), gendo_ids: [...new Set([...(c.h.gendo_ids || [c.h.gendo_id]), String(p.id)])],
      outros_nomes: [...new Set([...(c.h.outros_nomes || []), String(c.p.nome || "").trim(), String(p.nome || "").trim()].filter((n) => n && n !== String(pri.nome || "").trim()))] } };
  }
  const lista = Object.values(porFone);
  R.clientes_unicos = lista.length; R.sem_telefone = semFone; R.duplicados_juntados = pac.length - lista.length;

  // 2) Agenda a partir de "desde": só horários ainda marcados (não traz fechados/faturados, cancelados, faltas nem excluídos).
  const futuros = ag.filter((a) => String(a.data || "") >= desde && ATIVOS[String(a.status)]);
  R.agenda_desde = { total_no_gendo: ag.filter((a) => String(a.data || "") >= desde).length, ativos: futuros.length, por_status: futuros.reduce((m: any, a) => { m[a.status] = (m[a.status] || 0) + 1; return m; }, {}) };
  // Profissional do Gendo -> profissional daqui (pelo nome; se os dois lados têm uma só, liga uma na outra).
  const { data: barbers } = await db.from("barbers").select("id, name, active").eq("company_id", cid);
  const ativos = (barbers || []).filter((b: any) => b.active !== false);
  const respG = [...new Set(ag.map((a) => String(a.id_responsavel || "")))].filter(Boolean);
  const mapa: Record<string, string> = {};
  for (const r of respG) {
    const nome = semAcento(String(ag.find((a) => String(a.id_responsavel) === r)?.nome_responsavel || ""));
    const b = ativos.find((x: any) => semAcento(x.name) === nome) || ativos.find((x: any) => nome && semAcento(x.name).split(" ")[0] === nome.split(" ")[0]) || (respG.length === 1 && ativos.length === 1 ? ativos[0] : null);
    if (b) mapa[r] = b.id;
  }
  R.profissionais = respG.map((r) => ({ gendo: r, ligado: !!mapa[r], horarios: futuros.filter((a) => String(a.id_responsavel) === r).length }));

  // Serviços: os do Gendo (pelas categorias), vinculados a cada profissional pelas categorias que ela atende.
  const cats = (await get("/categoria-servicos"))?.data || [];
  const det = new Map((await todas("/servicos")).map((x: any) => [String(x.id), x]));
  const exped = (await get("/responsaveis-calendario-expediente"))?.data || [];
  const servG: any[] = []; let ordem = 0;
  for (const c of cats) for (const sv of c.servicos || []) { const d: any = det.get(String(sv.id)) || {}; servG.push({ gid: String(sv.id), cat: String(c.id), catNome: String(c.categoria || "").trim().slice(0, 40), nome: String(d.nome || sv.servico || "").trim().replace(/\s+/g, " ").slice(0, 80), duracao: Math.max(5, Math.min(600, Number(d.tempo) || 30)), preco: Math.round((Number(d.valor) || 0) * 100) / 100, ativo: d.published === undefined ? true : String(d.published) === "1", online: String(d.agendamento_online ?? "1") === "1", descricao: String(d.descricao || "").slice(0, 300), ordem: ordem++ }); }
  R.servicos_gendo = servG.length;
  if (seco) return R;
  const { data: svEx } = await db.from("ag_servicos").select("id, nome, gendo_id").eq("company_id", cid);
  const svPorG: Record<string, string> = {}, svPorNome = new Map((svEx || []).map((x: any) => [semAcento(x.nome), x]));
  for (const x of svEx || []) if (x.gendo_id) svPorG[x.gendo_id] = x.id;
  // Horário sem valor no Gendo: usa o preço do serviço no catálogo.
  const precoG: Record<string, number> = {}; for (const sv of servG) if (sv.preco > 0) precoG[sv.gid] = sv.preco;
  let svNovos = 0, svLig = 0;
  for (const sv of servG) {
    if (!sv.nome || svPorG[sv.gid]) continue;
    const ig: any = svPorNome.get(semAcento(sv.nome));
    if (ig && !ig.gendo_id) { await db.from("ag_servicos").update({ gendo_id: sv.gid }).eq("id", ig.id).eq("company_id", cid); svPorG[sv.gid] = ig.id; ig.gendo_id = sv.gid; svLig++; continue; }
    const { data, error } = await db.from("ag_servicos").insert({ company_id: cid, nome: sv.nome, categoria: sv.catNome, duracao: sv.duracao, preco: sv.preco, ativo: sv.ativo, online: sv.online, descricao: sv.descricao, ordem: sv.ordem, gendo_id: sv.gid }).select("id").maybeSingle();
    if (data) { svPorG[sv.gid] = data.id; svNovos++; } else if (error) R.erro_servico = error.message.slice(0, 100);
  }
  R.servicos_novos = svNovos; R.servicos_ligados = svLig;
  // Vínculo com a profissional (categorias que ela atende no Gendo).
  const vinc: Record<string, number> = {};
  for (const [rg, bid] of Object.entries(mapa)) {
    const e = exped.find((x: any) => String(x.id) === rg); const cs = new Set((e?.categorias || []).map((c: any) => String(c.id)));
    const ids = servG.filter((sv) => (!cs.size || cs.has(sv.cat)) && svPorG[sv.gid]).map((sv) => svPorG[sv.gid]);
    const { data: pr } = await db.from("ag_profissionais").select("servicos").eq("company_id", cid).eq("barber_id", bid).maybeSingle();
    const todos = [...new Set([...((pr?.servicos as string[]) || []), ...ids])];
    if (pr) await db.from("ag_profissionais").update({ servicos: todos, atualizado: new Date().toISOString() }).eq("company_id", cid).eq("barber_id", bid);
    else await db.from("ag_profissionais").insert({ company_id: cid, barber_id: bid, servicos: todos });
    vinc[bid] = ids.length;
  }
  R.servicos_vinculados = vinc;
  // Horários já importados: troca o serviço provisório pelo do catálogo.
  const { data: agsG } = await db.from("ag_agendamentos").select("id, servicos").eq("company_id", cid).not("gendo_id", "is", null);
  for (const x of agsG || []) {
    const sv = (x.servicos || []) as any[]; let mud = false;
    const novo = sv.map((s) => { const m = /^gendo_(\d+)$/.exec(String(s.id || "")); if (m && svPorG[m[1]]) { mud = true; return { ...s, id: svPorG[m[1]] }; } return s; });
    if (mud) await db.from("ag_agendamentos").update({ servicos: novo }).eq("id", x.id).eq("company_id", cid);
  }

  // 3) Grava os clientes (novos são criados; quem já existe ganha o histórico e completa e-mail/aniversário vazios).
  const ex: any[] = []; for (let off = 0; ; off += 1000) { const { data } = await db.from("ag_clientes").select("id, fone, email, nascimento, gendo_id").eq("company_id", cid).range(off, off + 999); ex.push(...(data || [])); if (!data || data.length < 1000) break; }
  const exFone = new Map(ex.map((c) => [c.fone, c])), exG = new Map(ex.filter((c) => c.gendo_id).map((c) => [c.gendo_id, c]));
  const idPorGendo: Record<string, string> = {}, idPorFone: Record<string, string> = {};
  let novos = 0, atualizados = 0; const erros: string[] = [];
  const novosRows: any[] = []; const atuRows: any[] = [];
  for (const c of lista) {
    const p = c.p, gid = String(p.id), nomeT = String(p.nome || "").trim().replace(/\s+/g, " "), i = nomeT.indexOf(" ");
    const nome = (i > 0 ? nomeT.slice(0, i) : nomeT).slice(0, 40), sobrenome = i > 0 ? nomeT.slice(i + 1).slice(0, 60) : "";
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.email || "").trim()) ? String(p.email).trim().toLowerCase().slice(0, 120) : "";
    const nasc = dataOk(p.data_nascimento);
    const old = exG.get(gid) || exFone.get(c.fone);
    if (old) {
      atuRows.push({ id: old.id, company_id: cid, fone: old.fone, historico: c.h, gendo_id: gid, email: old.email || email || "", nascimento: old.nascimento || nasc || null });
      for (const g of c.h.gendo_ids || [gid]) idPorGendo[g] = old.id; idPorFone[c.fone] = old.id;
    } else novosRows.push({ company_id: cid, nome, sobrenome, fone: c.fone, email, nascimento: nasc, historico: c.h, gendo_id: gid, criado_em: c.h.primeira ? c.h.primeira + "T12:00:00-03:00" : new Date().toISOString(), _ids: c.h.gendo_ids || [gid] });
  }
  // Quem já existe: grava em lotes (upsert pelo id só mexe nessas colunas).
  for (let k = 0; k < atuRows.length; k += 300) { const { error } = await db.from("ag_clientes").upsert(atuRows.slice(k, k + 300), { onConflict: "id" }); if (error) erros.push("cliente: " + error.message.slice(0, 80)); else atualizados += Math.min(300, atuRows.length - k); }
  for (let k = 0; k < novosRows.length; k += 300) {
    const lote = novosRows.slice(k, k + 300);
    const { data, error } = await db.from("ag_clientes").insert(lote.map(({ _ids, ...r }) => r)).select("id, fone");
    if (error) { erros.push("clientes: " + error.message.slice(0, 120)); continue; }
    for (const d of data || []) { const r = lote.find((x) => x.fone === d.fone); if (r) { novos++; idPorFone[d.fone] = d.id; for (const g of r._ids) idPorGendo[g] = d.id; } }
  }
  R.clientes_novos = novos; R.clientes_atualizados = atualizados;

  // 4) Lança os horários na agenda (uma vez só: gendo_id evita duplicar se rodar de novo).
  const { data: jaAg } = await db.from("ag_agendamentos").select("id, gendo_id, cliente_id").eq("company_id", cid).not("gendo_id", "is", null);
  const ja = new Map((jaAg || []).map((x: any) => [x.gendo_id, x]));
  let lancados = 0, repetidos = 0, semProf = 0, conflitos = 0, semCliente = 0; const conflitosL: unknown[] = [];
  for (const a of futuros.sort((x, y) => (x.data + x.hora_inicio < y.data + y.hora_inicio ? -1 : 1))) {
    const gid = String(a.id);
    if (ja.has(gid)) {
      repetidos++; const j: any = ja.get(gid), c2 = idPorGendo[String(a.id_paciente || "")] || idPorFone[foneNorm(a.telefone, a.ddi)];
      if (!j.cliente_id && c2) await db.from("ag_agendamentos").update({ cliente_id: c2 }).eq("id", j.id).eq("company_id", cid);
      continue;
    }
    const bid = mapa[String(a.id_responsavel || "")]; if (!bid) { semProf++; continue; }
    const fone = foneNorm(a.telefone, a.ddi);
    let cliId = idPorGendo[String(a.id_paciente || "")] || (fone ? idPorFone[fone] : undefined);
    const nomeT = String(a.nome_paciente || "").trim().replace(/\s+/g, " ");
    if (!cliId && nomeT && fone) {
      const i = nomeT.indexOf(" ");
      const { data } = await db.from("ag_clientes").insert({ company_id: cid, nome: (i > 0 ? nomeT.slice(0, i) : nomeT).slice(0, 40), sobrenome: i > 0 ? nomeT.slice(i + 1).slice(0, 60) : "", fone, historico: { origem: "gendo", importado_em: new Date().toISOString(), visitas: 0 } }).select("id").maybeSingle();
      if (data) { cliId = data.id; idPorFone[fone] = data.id; novos++; }
    }
    if (!cliId) semCliente++;
    const hi = String(a.hora_inicio || "").slice(0, 5), hf = String(a.hora_fim || "").slice(0, 5);
    if (!/^\d{2}:\d{2}$/.test(hi)) continue;
    const ini = new Date(`${a.data}T${hi}:00-03:00`);
    let fim = /^\d{2}:\d{2}$/.test(hf) ? new Date(`${a.data}T${hf}:00-03:00`) : new Date(ini.getTime() + 30 * 60000);
    if (!(fim > ini)) fim = new Date(ini.getTime() + 30 * 60000);
    const dur = Math.round((fim.getTime() - ini.getTime()) / 60000), valor = Number(a.valor_toral) || precoG[String(a.id_servico || "")] || 0;
    const servicos = [{ id: svPorG[String(a.id_servico || "")] || "gendo_" + String(a.id_servico || "0"), nome: String(a.nome_servico || "Atendimento").trim() || "Atendimento", duracao: dur, preco: valor }];
    const obs = [String(a.comentario || "").trim(), "Importado do Gendo"].filter(Boolean).join(" · ").slice(0, 500);
    const row = { company_id: cid, barber_id: bid, cliente_id: cliId || null, cliente_nome: nomeT || "Cliente", cliente_fone: fone || null, inicio: ini.toISOString(), fim: fim.toISOString(), servicos, valor, status: ATIVOS[String(a.status)], origem: String(a.canal_origem || "") === "webapp" ? "app" : "equipe", obs, gendo_id: gid };
    let { error } = await db.from("ag_agendamentos").insert(row);
    // Já estava sobreposto no Gendo: entra como encaixe (dois horários ao mesmo tempo, como lá).
    if (error && /exclu|overlap|conflict|23P01/i.test(error.message + (error.code || ""))) { ({ error } = await db.from("ag_agendamentos").insert({ ...row, encaixe: true })); if (!error) { conflitos++; conflitosL.push({ gendo_id: gid, data: a.data, hora: hi }); } }
    if (error) erros.push("agenda: " + error.message.slice(0, 100)); else lancados++;
  }
  // Conferência final (só relata, não muda nada): horário lançado daqui que no Gendo foi cancelado ou mudou de dia/hora.
  { const gAtivo = new Map(futuros.map((a) => [String(a.id), a]));
    const { data: nossos } = await db.from("ag_agendamentos").select("gendo_id, inicio, cliente_nome, status").eq("company_id", cid).not("gendo_id", "is", null).in("status", ["agendado", "confirmado"]).gte("inicio", desde + "T00:00:00-03:00");
    const fmt = (d: string) => new Date(d).toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 16);
    const canc: unknown[] = [], mud: unknown[] = [];
    for (const n of nossos || []) { const g: any = gAtivo.get(String(n.gendo_id)), aqui = fmt(n.inicio);
      if (!g) canc.push({ gendo_id: n.gendo_id, quando: aqui, cliente: String(n.cliente_nome || "").split(" ")[0] });
      else { const la = `${g.data} ${String(g.hora_inicio || "").slice(0, 5)}`; if (la !== aqui) mud.push({ gendo_id: n.gendo_id, aqui, no_gendo: la, cliente: String(n.cliente_nome || "").split(" ")[0] }); } }
    R.conferencia = { cancelados_no_gendo: canc, mudaram_no_gendo: mud }; }
  R.agenda_lancados = lancados; R.agenda_ja_existiam = repetidos; R.agenda_sem_profissional = semProf; R.agenda_encaixes = conflitos; R.agenda_encaixes_lista = conflitosL.slice(0, 30); R.agenda_sem_cliente = semCliente;
  R.clientes_novos = novos; R.erros = erros.slice(0, 20);
  return R;
}

async function rodarImport(db: any, cid: string, sub: string, tok: string, desde: string, seco: boolean) {
  await db.from("integrations").update({ gendo_import: { estado: "rodando", em: new Date().toISOString(), seco } }).eq("company_id", cid);
  try { const R = await importar(db, cid, sub, tok, desde, seco); await db.from("integrations").update({ gendo_import: { estado: "ok", ...R }, gendo_importar: null }).eq("company_id", cid); }
  catch (e) { await db.from("integrations").update({ gendo_import: { estado: "erro", erro: String((e as Error).message || e).slice(0, 200), em: new Date().toISOString() }, gendo_importar: null }).eq("company_id", cid); }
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
    // "servicos_ver" (suporte): guarda o formato das rotas de serviços/profissionais em gendo_amostra.servicos.
    if (body0.acao === "servicos_ver") {
      const { data: rows } = await db.from("integrations").select("company_id, gendo_sub, gendo_token, gendo_amostra").not("gendo_importar", "is", null);
      for (const it of rows || []) {
        const base = `https://${String(it.gendo_sub).toLowerCase()}.adm.gendo.app/api`, R: Record<string, unknown> = {};
        for (const rota of ["/categoria-servicos", "/profissionais?limit=5&offset=0", "/profissionais/3", "/profissional/3", "/profissional-servicos/3", "/servicos-profissional/3", "/responsaveis", "/servicos", "/produtos?limit=3&offset=0", "/responsaveis-calendario-expediente"]) {
          try { const r = await fetch(base + rota, { headers: { Authorization: `Bearer ${it.gendo_token}`, Accept: "application/json" }, signal: AbortSignal.timeout(25000) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* */ }
            R[rota] = { http: r.status, corpo: j ? JSON.stringify(j).replace(/"(email|telefone|celular|cpf|whatsapp|fone)":"[^"]*"/gi, '"$1":"x"').slice(0, 6000) : t.slice(0, 200) }; } catch (e) { R[rota] = { erro: String(e).slice(0, 100) }; }
        }
        await db.from("integrations").update({ gendo_amostra: { ...(it.gendo_amostra || {}), servicos: R }, gendo_importar: null }).eq("company_id", it.company_id);
      }
      return json({ ok: true });
    }
    // "importar" sem login: só roda para a empresa que tem um pedido gravado em integrations.gendo_importar (feito pelo suporte).
    if (body0.acao === "importar" && !req.headers.get("authorization")) {
      const { data: pend } = await db.from("integrations").select("company_id, gendo_sub, gendo_token, gendo_importar, gendo_import").not("gendo_importar", "is", null);
      for (const it of pend || []) {
        const sub = String(it.gendo_sub || "").toLowerCase(), tok = String(it.gendo_token || ""), q = it.gendo_importar || {};
        if (!/^[a-z0-9-]{2,60}$/.test(sub) || tok.length < 10) continue;
        if (it.gendo_import?.estado === "rodando" && Date.now() - Date.parse(it.gendo_import.em || 0) < 10 * 60000) continue;
        const desde = dataOk(q.desde) || isoSP(0);
        // @ts-ignore EdgeRuntime existe no Supabase
        EdgeRuntime.waitUntil(rodarImport(db, it.company_id, sub, tok, desde, !!q.seco));
      }
      return json({ ok: true });
    }
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ erro: "Entre no app novamente." }, 401);
    const { data: prof } = await db.from("profiles").select("company_id, role, status").eq("id", u.user.id).maybeSingle();
    if (!prof || prof.role !== "gestor" || prof.status !== "ativo") return json({ erro: "Somente a gestão pode testar a conexão." }, 403);
    const body = body0;
    if (body.acao === "importar") {
      const { data: it } = await db.from("integrations").select("gendo_sub, gendo_token, gendo_import").eq("company_id", prof.company_id).maybeSingle();
      const sub = String(it?.gendo_sub || "").trim().toLowerCase(), tok = String(it?.gendo_token || "").trim();
      if (!/^[a-z0-9-]{2,60}$/.test(sub) || tok.length < 10) return json({ erro: "Salve o endereço e o token do Gendo antes de importar." }, 400);
      const g = it?.gendo_import || {};
      if (g.estado === "rodando" && Date.now() - Date.parse(g.em || 0) < 10 * 60000) return json({ ok: true, estado: "rodando" });
      const desde = dataOk(body.desde) || isoSP(0);
      // @ts-ignore EdgeRuntime existe no Supabase
      EdgeRuntime.waitUntil(rodarImport(db, prof.company_id, sub, tok, desde, false));
      return json({ ok: true, estado: "rodando" });
    }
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
