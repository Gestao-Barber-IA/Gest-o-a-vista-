// Gestão Barber IA — agente de tráfego do Google Ads.
// Roda dentro do programa do WhatsApp dos clientes (mesmo servidor da Sofia):
//   • a cada 3 horas: busca os números das campanhas, manda para o app (aba Tráfego) e confere o teto do mês;
//   • 1 vez por dia (ou pelo botão "Analisar agora" do app): a IA analisa a conta e decide os ajustes; o programa
//     confere cada ajuste contra os limites (teto do mês, tamanho do ajuste, autonomia escolhida no app) e aplica;
//   • tudo fica registrado no app, com o "antes" e o "depois", e cada ajuste pode ser desfeito pelo app.
// Chaves (no servidor, em /etc/gbia-sync.env, nunca no app): GADS_DEVELOPER_TOKEN, GADS_CLIENT_ID, GADS_CLIENT_SECRET,
// GADS_REFRESH_TOKEN e, opcionais, GADS_CUSTOMER_ID / GADS_LOGIN_ID. Para conectar: node trafego.mjs --conectar (como root).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const TRAFEGO_VERSAO = "1.0";
const VERSOES = ["v26", "v25", "v24", "v23", "v22"]; // a mais nova primeiro; se a API recusar (404), tenta a anterior
export const MODELO_TRAFEGO = "claude-opus-5-5";
const so = (t) => String(t || "").replace(/\D/g, "");
const micros = (r) => Math.round((Number(r) || 0) * 1e6);
const reais = (m) => Math.round((Number(m) || 0) / 1e4) / 100;
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const horaSP = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(new Date()));
const diasDoMes = (d) => { const [y, m] = d.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const somaDias = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

// ---------- limites que a IA nunca passa (conferidos no código, não no texto da IA) ----------
export const LIMITES = {
  maxAcoesPorDia: 15, maxNegativasPorDia: 25, maxAnunciosNovosPorDia: 3, maxPalavrasNovasPorDia: 15,
  campanhaNovaACadaDias: 7, subirOrcamentoMax: 0.3, descerOrcamentoMax: 0.5, orcamentoMinDia: 5,
  esperaMesmoItemDias: 3, lanceMaxReais: 15, cpaAlvoMudaMax: 0.25, pausarNoTetoPct: 0.97,
};

// ---------- Google Ads (REST) ----------
export function googleAds({ env = process.env, cliente, login } = {}) {
  let token = null, tokenAte = 0, versao = null;
  const cid = so(cliente || env.GADS_CUSTOMER_ID), lid = so(login || env.GADS_LOGIN_ID);
  const pronto = () => !!(env.GADS_DEVELOPER_TOKEN && env.GADS_CLIENT_ID && env.GADS_CLIENT_SECRET && env.GADS_REFRESH_TOKEN && cid);
  async function acesso() {
    if (token && Date.now() < tokenAte - 60000) return token;
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.GADS_CLIENT_ID, client_secret: env.GADS_CLIENT_SECRET, refresh_token: env.GADS_REFRESH_TOKEN, grant_type: "refresh_token" }), signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error("o Google recusou o acesso (" + (j.error_description || j.error || r.status) + "). Conecte de novo no servidor: node trafego.mjs --conectar");
    token = j.access_token; tokenAte = Date.now() + (Number(j.expires_in) || 3000) * 1000; return token;
  }
  async function chamar(caminho, corpo, metodo = "POST") {
    const lista = versao ? [versao] : VERSOES;
    for (const v of lista) {
      const r = await fetch(`https://googleads.googleapis.com/${v}/${caminho}`, { method: metodo,
        headers: { Authorization: "Bearer " + (await acesso()), "developer-token": env.GADS_DEVELOPER_TOKEN, ...(lid ? { "login-customer-id": lid } : {}), "Content-Type": "application/json" },
        body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(60000) });
      if (r.status === 404 && !versao) continue;
      versao = v;
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(erroGoogle(j, r.status));
      return j;
    }
    throw new Error("nenhuma versão da API do Google Ads respondeu");
  }
  async function busca(gaql) {
    const out = []; let pageToken;
    do { const j = await chamar(`customers/${cid}/googleAds:search`, { query: gaql.replace(/\s+/g, " ").trim(), ...(pageToken ? { pageToken } : {}) }); out.push(...(j.results || [])); pageToken = j.nextPageToken; } while (pageToken && out.length < 20000);
    return out;
  }
  const mutar = (servico, operacoes, extra = {}) => chamar(`customers/${cid}/${servico}:mutate`, { operations: operacoes, ...extra });
  const mutarTudo = (operacoes) => chamar(`customers/${cid}/googleAds:mutate`, { mutateOperations: operacoes });
  const contas = () => chamar("customers:listAccessibleCustomers", null, "GET");
  return { pronto, busca, mutar, mutarTudo, contas, cid, rn: (tipo, id) => `customers/${cid}/${tipo}/${id}` };
}
function erroGoogle(j, status) {
  const e = (j && j.error) || {}, det = ((e.details || []).flatMap((d) => d.errors || []))[0];
  const msg = det ? `${Object.values(det.errorCode || {})[0] || ""}: ${det.message || ""}` : e.message || "HTTP " + status;
  if (/DEVELOPER_TOKEN_NOT_APPROVED|only approved for use with test accounts/i.test(JSON.stringify(j))) return "o token de desenvolvedor do Google Ads ainda está em modo de teste: peça o acesso básico na Central de API da conta de administrador";
  return String(msg).slice(0, 300);
}

// ---------- coleta dos números ----------
export async function coletar(g, hoje = hojeSP()) {
  const ini = somaDias(hoje, -34), q30 = `segments.date BETWEEN '${somaDias(hoje, -30)}' AND '${somaDias(hoje, -1)}'`;
  const [conta] = await g.busca("SELECT customer.descriptive_name, customer.currency_code, customer.time_zone FROM customer LIMIT 1");
  const camp = await g.busca(`SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.bidding_strategy_type,
    campaign.target_cpa.target_cpa_micros, campaign.maximize_conversions.target_cpa_micros, campaign.start_date, campaign_budget.resource_name,
    campaign_budget.amount_micros, campaign_budget.explicitly_shared, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions,
    metrics.conversions_value, metrics.search_impression_share, metrics.search_budget_lost_impression_share, metrics.search_rank_lost_impression_share
    FROM campaign WHERE campaign.status != 'REMOVED' AND ${q30}`);
  const semMetricas = await g.busca(`SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign.bidding_strategy_type,
    campaign.target_cpa.target_cpa_micros, campaign.maximize_conversions.target_cpa_micros, campaign.start_date, campaign_budget.resource_name,
    campaign_budget.amount_micros, campaign_budget.explicitly_shared FROM campaign WHERE campaign.status != 'REMOVED'`);
  const campanhas = new Map();
  for (const r of semMetricas.concat(camp)) {
    const c = r.campaign || {}, b = r.campaignBudget || {}, m = r.metrics || {};
    const x = campanhas.get(c.id) || { id: String(c.id), nome: c.name, status: c.status, tipo: c.advertisingChannelType, lance: c.biddingStrategyType, inicio: c.startDate,
      cpa_alvo: reais((c.targetCpa || {}).targetCpaMicros || (c.maximizeConversions || {}).targetCpaMicros || 0) || null,
      orcamento_rn: b.resourceName, orcamento_dia: reais(b.amountMicros), orcamento_compartilhado: !!b.explicitlyShared, custo: 0, cliques: 0, impressoes: 0, conversoes: 0, valor: 0 };
    if (r.metrics) { x.custo += reais(m.costMicros); x.cliques += Number(m.clicks) || 0; x.impressoes += Number(m.impressions) || 0; x.conversoes += Number(m.conversions) || 0; x.valor += Number(m.conversionsValue) || 0;
      if (m.searchImpressionShare != null) x.parcela_impressoes = Math.round(Number(m.searchImpressionShare) * 100);
      if (m.searchBudgetLostImpressionShare != null) x.perdida_orcamento = Math.round(Number(m.searchBudgetLostImpressionShare) * 100);
      if (m.searchRankLostImpressionShare != null) x.perdida_classificacao = Math.round(Number(m.searchRankLostImpressionShare) * 100); }
    campanhas.set(c.id, x);
  }
  for (const x of campanhas.values()) { x.custo = Math.round(x.custo * 100) / 100; x.conversoes = Math.round(x.conversoes * 10) / 10; x.cpa = x.conversoes ? Math.round(x.custo / x.conversoes * 100) / 100 : null; x.cpc = x.cliques ? Math.round(x.custo / x.cliques * 100) / 100 : null; }
  const diario = (await g.busca(`SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.conversions_value
    FROM campaign WHERE segments.date BETWEEN '${ini}' AND '${hoje}' AND campaign.status != 'REMOVED'`)).map((r) => ({ dia: r.segments.date, campanha_id: String(r.campaign.id), campanha: r.campaign.name,
    custo: reais(r.metrics.costMicros), cliques: Number(r.metrics.clicks) || 0, impressoes: Number(r.metrics.impressions) || 0, conversoes: Math.round((Number(r.metrics.conversions) || 0) * 100) / 100, valor: Math.round((Number(r.metrics.conversionsValue) || 0) * 100) / 100 }));
  const mes = hoje.slice(0, 8) + "01", gastoMes = Math.round(diario.filter((d) => d.dia >= mes).reduce((t, d) => t + d.custo, 0) * 100) / 100;
  return { conta: conta ? { nome: conta.customer.descriptiveName, moeda: conta.customer.currencyCode } : null, campanhas: [...campanhas.values()], diario, gastoMes };
}
// Detalhes só para a análise da IA (1 vez por dia).
export async function detalhes(g, hoje = hojeSP()) {
  const q30 = `segments.date BETWEEN '${somaDias(hoje, -30)}' AND '${somaDias(hoje, -1)}'`;
  const seguro = async (gaql) => { try { return await g.busca(gaql); } catch (e) { return { erro: e.message }; } };
  const kw = await seguro(`SELECT campaign.id, ad_group.id, ad_group.name, ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type,
    ad_group_criterion.status, ad_group_criterion.cpc_bid_micros, ad_group_criterion.quality_info.quality_score, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions
    FROM keyword_view WHERE ${q30} AND ad_group_criterion.status != 'REMOVED' ORDER BY metrics.cost_micros DESC LIMIT 150`);
  const termos = await seguro(`SELECT campaign.id, ad_group.id, search_term_view.search_term, search_term_view.status, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions
    FROM search_term_view WHERE ${q30} ORDER BY metrics.cost_micros DESC LIMIT 200`);
  const anuncios = await seguro(`SELECT campaign.id, ad_group.id, ad_group_ad.ad.id, ad_group_ad.status, ad_group_ad.ad_strength, ad_group_ad.ad.final_urls,
    ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions
    FROM ad_group_ad WHERE ${q30} AND ad_group_ad.status != 'REMOVED' ORDER BY metrics.impressions DESC LIMIT 40`);
  const horas = await seguro(`SELECT segments.day_of_week, segments.hour, metrics.cost_micros, metrics.clicks, metrics.conversions FROM campaign WHERE ${q30}`);
  const agenda = await seguro(`SELECT campaign.id, campaign_criterion.criterion_id, campaign_criterion.ad_schedule.day_of_week, campaign_criterion.ad_schedule.start_hour,
    campaign_criterion.ad_schedule.end_hour, campaign_criterion.bid_modifier FROM campaign_criterion WHERE campaign_criterion.type = 'AD_SCHEDULE'`);
  const locais = await seguro(`SELECT campaign.id, campaign_criterion.negative, campaign_criterion.location.geo_target_constant, campaign_criterion.proximity.radius,
    campaign_criterion.proximity.radius_units, campaign_criterion.proximity.geo_point.latitude_in_micro_degrees, campaign_criterion.proximity.geo_point.longitude_in_micro_degrees
    FROM campaign_criterion WHERE campaign_criterion.type IN ('LOCATION', 'PROXIMITY')`);
  const negativas = await seguro(`SELECT campaign.id, campaign_criterion.keyword.text, campaign_criterion.keyword.match_type FROM campaign_criterion
    WHERE campaign_criterion.type = 'KEYWORD' AND campaign_criterion.negative = TRUE LIMIT 500`);
  const conversoes = await seguro("SELECT conversion_action.name, conversion_action.category, conversion_action.status, conversion_action.primary_for_goal FROM conversion_action WHERE conversion_action.status = 'ENABLED'");
  const lista = (x, f) => (Array.isArray(x) ? x.map(f) : x);
  const m = (r) => ({ custo: reais(r.metrics.costMicros), cliques: Number(r.metrics.clicks) || 0, impressoes: Number(r.metrics.impressions) || 0, conversoes: Math.round((Number(r.metrics.conversions) || 0) * 10) / 10 });
  const porHora = {}; if (Array.isArray(horas)) for (const r of horas) { const k = `${r.segments.dayOfWeek}|${r.segments.hour}`, x = porHora[k] || (porHora[k] = { dia: r.segments.dayOfWeek, hora: r.segments.hour, custo: 0, cliques: 0, conversoes: 0 }); x.custo += reais(r.metrics.costMicros); x.cliques += Number(r.metrics.clicks) || 0; x.conversoes += Number(r.metrics.conversions) || 0; }
  return {
    palavras: lista(kw, (r) => ({ campanha_id: String(r.campaign.id), grupo_id: String(r.adGroup.id), grupo: r.adGroup.name, criterio_id: String(r.adGroupCriterion.criterionId), texto: r.adGroupCriterion.keyword.text, correspondencia: r.adGroupCriterion.keyword.matchType, status: r.adGroupCriterion.status, lance: reais(r.adGroupCriterion.cpcBidMicros) || null, qualidade: (r.adGroupCriterion.qualityInfo || {}).qualityScore || null, ...m(r) })),
    termos: lista(termos, (r) => ({ campanha_id: String(r.campaign.id), grupo_id: String(r.adGroup.id), termo: r.searchTermView.searchTerm, status: r.searchTermView.status, ...m(r) })),
    anuncios: lista(anuncios, (r) => { const a = r.adGroupAd.ad || {}, rsa = a.responsiveSearchAd || {}; return { campanha_id: String(r.campaign.id), grupo_id: String(r.adGroup.id), anuncio_id: String(a.id), status: r.adGroupAd.status, forca: r.adGroupAd.adStrength, url: (a.finalUrls || [])[0] || "", titulos: (rsa.headlines || []).map((h) => h.text), descricoes: (rsa.descriptions || []).map((h) => h.text), ...m(r) }; }),
    horarios: Object.values(porHora).filter((x) => x.cliques).map((x) => ({ ...x, custo: Math.round(x.custo * 100) / 100, conversoes: Math.round(x.conversoes * 10) / 10 })),
    agenda_atual: lista(agenda, (r) => ({ campanha_id: String(r.campaign.id), criterio_id: String(r.campaignCriterion.criterionId), dia: r.campaignCriterion.adSchedule.dayOfWeek, de: r.campaignCriterion.adSchedule.startHour, ate: r.campaignCriterion.adSchedule.endHour, ajuste: r.campaignCriterion.bidModifier })),
    locais: lista(locais, (r) => ({ campanha_id: String(r.campaign.id), negativo: !!r.campaignCriterion.negative, local: (r.campaignCriterion.location || {}).geoTargetConstant || null, raio: r.campaignCriterion.proximity ? { raio: r.campaignCriterion.proximity.radius, unidade: r.campaignCriterion.proximity.radiusUnits, lat: r.campaignCriterion.proximity.geoPoint?.latitudeInMicroDegrees, lng: r.campaignCriterion.proximity.geoPoint?.longitudeInMicroDegrees } : null })),
    negativas: lista(negativas, (r) => ({ campanha_id: String(r.campaign.id), texto: r.campaignCriterion.keyword.text, correspondencia: r.campaignCriterion.keyword.matchType })),
    conversoes: lista(conversoes, (r) => ({ nome: r.conversionAction.name, categoria: r.conversionAction.category, principal: r.conversionAction.primaryForGoal })),
  };
}

// ---------- a IA decide ----------
const NULO = (t) => ({ type: [t, "null"] });
const PLANO_SCHEMA = { type: "object", additionalProperties: false, required: ["resumo", "diagnostico", "acoes", "proximos_passos"], properties: {
  resumo: { type: "string", description: "3 a 5 frases para o dono: como estão as campanhas (gasto, cliques, agendamentos/conversões, custo por agendamento) e o que você vai fazer hoje" },
  diagnostico: { type: "array", description: "Até 6 achados com número (o que está bom, o que está desperdiçando dinheiro)", items: { type: "string" } },
  acoes: { type: "array", description: "Ajustes a aplicar agora, do mais importante para o menos (no máximo 15). Pode ser vazio se o melhor é esperar mais dados.", items: { type: "object", additionalProperties: false,
    required: ["tipo", "motivo", "campanha_id", "grupo_id", "criterio_id", "anuncio_id", "valor", "texto", "correspondencia", "titulos", "descricoes", "dia", "hora_inicio", "hora_fim", "nome", "palavras", "url"],
    properties: {
      tipo: { type: "string", enum: ["orcamento", "cpa_alvo", "lance_palavra", "pausar_palavra", "ativar_palavra", "nova_palavra", "negativa", "pausar_anuncio", "novo_anuncio", "horario", "pausar_campanha", "ativar_campanha", "nova_campanha"] },
      motivo: { type: "string", description: "Por que, com o número que justifica (aparece para o dono)" },
      campanha_id: NULO("string"), grupo_id: NULO("string"), criterio_id: NULO("string"), anuncio_id: NULO("string"),
      valor: { type: ["number", "null"], description: "orcamento: novo valor por dia em R$; cpa_alvo: novo custo por conversão alvo em R$; lance_palavra: novo lance em R$; horario: ajuste de lance (ex.: -0.3 = -30%, 0.2 = +20%; -1 = não mostrar)" },
      texto: { ...NULO("string"), description: "nova_palavra/negativa: a palavra ou termo" },
      correspondencia: { type: ["string", "null"], enum: ["EXACT", "PHRASE", "BROAD", null] },
      titulos: { type: ["array", "null"], items: { type: "string" }, description: "novo_anuncio/nova_campanha: 8 a 15 títulos de até 30 caracteres" },
      descricoes: { type: ["array", "null"], items: { type: "string" }, description: "novo_anuncio/nova_campanha: 2 a 4 descrições de até 90 caracteres" },
      dia: { type: ["string", "null"], enum: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY", null] },
      hora_inicio: NULO("integer"), hora_fim: NULO("integer"),
      nome: { ...NULO("string"), description: "nova_campanha: nome curto" },
      palavras: { type: ["array", "null"], items: { type: "string" }, description: "nova_campanha: 5 a 15 palavras-chave (correspondência de frase)" },
      url: { ...NULO("string"), description: "novo_anuncio/nova_campanha: página de destino (use a mesma dos anúncios atuais)" },
    } } },
  proximos_passos: { type: "array", description: "Até 4 coisas para observar nos próximos dias", items: { type: "string" } } } };

export function promptSistema({ barbearia, teto, autonomia, limites = LIMITES }) {
  const pode = [autonomia.lances && "orcamento, cpa_alvo, lance_palavra, pausar_campanha, ativar_campanha", autonomia.palavras && "nova_palavra, negativa, pausar_palavra, ativar_palavra", autonomia.anuncios && "novo_anuncio, pausar_anuncio, horario", autonomia.campanhas && "nova_campanha"].filter(Boolean).join(", ");
  return `Você é o gestor de tráfego do Google Ads da ${barbearia}, uma barbearia. Seu objetivo é conseguir o maior número de AGENDAMENTOS de clientes pelo menor custo, sem passar do teto de R$ ${teto} por mês.
Cada dia você recebe os números da conta e decide ajustes, que são aplicados sozinhos (o dono não aprova um por um). Seja um gestor experiente e prudente:
- Resultado = conversões do Google Ads (ligação, WhatsApp, agendamento) e os agendamentos que a atendente da barbearia registrou de clientes que vieram pelo anúncio. Clique sem agendamento não é resultado.
- Decida com dados: só mexa no que tem volume (ex.: palavra com 15+ cliques e 0 conversões, termo de busca que gastou e não tem nada a ver com cortar cabelo/barba). Com pouco dado, espere: "nenhuma ação" é uma resposta válida.
- Negative termos claramente sem intenção de ser cliente: curso, emprego, vaga, salário, "como fazer", tutorial, máquina/produto para comprar, barbearias concorrentes pelo nome, cidades longe, preço de franquia etc.
- Orçamento: tire das campanhas com custo por agendamento alto e ponha nas que trazem agendamento barato e perdem parcela de impressões por orçamento. A soma dos orçamentos diários × 30,4 nunca passa do teto.
- Horários: reduza o lance (ex.: -30%) em dias/horas que gastam sem converter; aumente (até +30%) onde converte bem; -1 só para horários em que a barbearia está fechada.
- Anúncios: títulos curtos e concretos (serviço, bairro/cidade, agendamento online/WhatsApp, avaliação, preço "a partir de" se existir nos anúncios atuais); nunca prometa o que não está nos anúncios atuais. Até 30 caracteres por título e 90 por descrição.
- Campanha nova só com motivo claro (ex.: data especial como Natal, serviço com procura e sem campanha), orçamento pequeno e as mesmas regiões das campanhas atuais.
- Nunca use dados pessoais. Nunca invente números. Use só os ids que aparecem nos dados.
Você pode usar só estes tipos de ajuste hoje: ${pode || "nenhum (só analise)"}.
Limites que o sistema confere e recusa se passar: no máximo ${limites.maxAcoesPorDia} ajustes por dia; orçamento sobe até ${Math.round(limites.subirOrcamentoMax * 100)}% e desce até ${Math.round(limites.descerOrcamentoMax * 100)}% por vez (mínimo R$ ${limites.orcamentoMinDia}/dia); o mesmo item só muda de novo depois de ${limites.esperaMesmoItemDias} dias; custo por conversão alvo muda até ${Math.round(limites.cpaAlvoMudaMax * 100)}% por vez; lance de palavra até R$ ${limites.lanceMaxReais}; 1 campanha nova a cada ${limites.campanhaNovaACadaDias} dias.
Escreva em português do Brasil, simples, para o dono (que não é especialista).`;
}

// Confere um ajuste contra os limites. Devolve o motivo da recusa (texto) ou "" se pode aplicar.
export function conferir(a, { dados, autonomia, teto, feitas = [], hoje = hojeSP(), contagem = {}, limites = LIMITES }) {
  const grupo = { orcamento: "lances", cpa_alvo: "lances", lance_palavra: "lances", pausar_campanha: "lances", ativar_campanha: "lances", nova_palavra: "palavras", negativa: "palavras", pausar_palavra: "palavras", ativar_palavra: "palavras", novo_anuncio: "anuncios", pausar_anuncio: "anuncios", horario: "anuncios", nova_campanha: "campanhas" }[a.tipo];
  if (!grupo || !autonomia[grupo]) return "tipo de ajuste não liberado no app";
  const camp = a.campanha_id ? dados.campanhas.find((c) => c.id === String(a.campanha_id)) : null;
  if (a.tipo !== "nova_campanha" && !camp) return "campanha não encontrada";
  const alvo = alvoDe(a), recente = feitas.find((f) => f.alvo === alvo && f.status !== "erro" && f.dia >= somaDias(hoje, -limites.esperaMesmoItemDias + 1));
  if (recente && !["negativa", "nova_palavra", "novo_anuncio"].includes(a.tipo)) return `já foi ajustado há menos de ${limites.esperaMesmoItemDias} dias`;
  const somaOrc = dados.campanhas.filter((c) => c.status === "ENABLED").reduce((t, c) => t + (c.orcamento_dia || 0), 0);
  if (a.tipo === "orcamento") {
    const v = Number(a.valor), ant = camp.orcamento_dia || 0;
    if (!(v >= limites.orcamentoMinDia)) return `orçamento abaixo de R$ ${limites.orcamentoMinDia}/dia`;
    if (camp.orcamento_compartilhado) return "orçamento compartilhado com outras campanhas";
    if (ant && v > ant * (1 + limites.subirOrcamentoMax) + 0.01) return `aumento maior que ${Math.round(limites.subirOrcamentoMax * 100)}%`;
    if (ant && v < ant * (1 - limites.descerOrcamentoMax) - 0.01) return `redução maior que ${Math.round(limites.descerOrcamentoMax * 100)}%`;
    if ((somaOrc - (camp.status === "ENABLED" ? ant : 0) + v) * 30.4 > teto + 0.5) return `a soma dos orçamentos passaria do teto de R$ ${teto}/mês`;
  }
  if (a.tipo === "ativar_campanha" && (somaOrc + (camp.orcamento_dia || 0)) * 30.4 > teto + 0.5) return `ativar passaria do teto de R$ ${teto}/mês`;
  if (a.tipo === "cpa_alvo") {
    if (!camp.cpa_alvo) return "a campanha não usa custo por conversão alvo";
    const v = Number(a.valor); if (!(v > 0) || Math.abs(v - camp.cpa_alvo) / camp.cpa_alvo > limites.cpaAlvoMudaMax + 0.001) return `mudança do alvo maior que ${Math.round(limites.cpaAlvoMudaMax * 100)}%`;
  }
  if (a.tipo === "lance_palavra" && !(Number(a.valor) > 0 && Number(a.valor) <= limites.lanceMaxReais)) return `lance fora do limite (até R$ ${limites.lanceMaxReais})`;
  if (["lance_palavra", "pausar_palavra", "ativar_palavra"].includes(a.tipo) && !(a.grupo_id && a.criterio_id)) return "palavra sem grupo/identificação";
  if (["negativa", "nova_palavra"].includes(a.tipo) && !(a.texto && String(a.texto).trim().length >= 2 && String(a.texto).length <= 80)) return "palavra vazia ou longa demais";
  if (a.tipo === "nova_palavra" && !a.grupo_id) return "falta o grupo de anúncios";
  if (a.tipo === "negativa" && (contagem.negativa || 0) >= limites.maxNegativasPorDia) return "limite de negativas do dia";
  if (a.tipo === "nova_palavra" && (contagem.nova_palavra || 0) >= limites.maxPalavrasNovasPorDia) return "limite de palavras novas do dia";
  if (a.tipo === "novo_anuncio" || a.tipo === "nova_campanha") {
    const t = (a.titulos || []).map((x) => String(x).trim()).filter(Boolean), d = (a.descricoes || []).map((x) => String(x).trim()).filter(Boolean);
    if (t.length < 3 || t.length > 15 || t.some((x) => x.length > 30)) return "títulos fora do padrão (3 a 15, até 30 caracteres)";
    if (d.length < 2 || d.length > 4 || d.some((x) => x.length > 90)) return "descrições fora do padrão (2 a 4, até 90 caracteres)";
    if (!/^https:\/\/\S+$/.test(String(a.url || ""))) return "falta a página de destino (https)";
    if (a.tipo === "novo_anuncio" && !a.grupo_id) return "falta o grupo de anúncios";
    if (a.tipo === "novo_anuncio" && (contagem.novo_anuncio || 0) >= limites.maxAnunciosNovosPorDia) return "limite de anúncios novos do dia";
  }
  if (a.tipo === "nova_campanha") {
    if (feitas.some((f) => f.tipo === "nova_campanha" && f.status !== "erro" && f.dia >= somaDias(hoje, -limites.campanhaNovaACadaDias + 1))) return `já criou campanha nos últimos ${limites.campanhaNovaACadaDias} dias`;
    const v = Number(a.valor); if (!(v >= limites.orcamentoMinDia)) return `orçamento abaixo de R$ ${limites.orcamentoMinDia}/dia`;
    if ((somaOrc + v) * 30.4 > teto + 0.5) return `a campanha nova passaria do teto de R$ ${teto}/mês`;
    if (!(a.palavras || []).filter((p) => String(p).trim()).length) return "campanha sem palavras-chave";
  }
  if (a.tipo === "horario") {
    const v = Number(a.valor); if (!a.dia || !(a.hora_inicio >= 0 && a.hora_fim <= 24 && a.hora_fim > a.hora_inicio)) return "horário inválido";
    if (!(v === -1 || (v >= -0.9 && v <= 0.3))) return "ajuste de horário fora do limite (-90% a +30%, ou -1 para não mostrar)";
  }
  return "";
}
const alvoDe = (a) => [a.tipo.replace(/^(pausar|ativar)_/, ""), a.campanha_id, a.grupo_id, a.criterio_id, a.anuncio_id, a.dia, a.hora_inicio].filter((x) => x != null && x !== "").join(":");

// ---------- aplicar (e desfazer) ----------
async function aplicar(g, a, dados) {
  const camp = dados.campanhas.find((c) => c.id === String(a.campanha_id));
  const crit = () => g.rn("adGroupCriteria", `${a.grupo_id}~${a.criterio_id}`);
  switch (a.tipo) {
    case "orcamento": await g.mutar("campaignBudgets", [{ update: { resourceName: camp.orcamento_rn, amountMicros: String(micros(a.valor)) }, updateMask: "amount_micros" }]);
      return { antes: { orcamento_dia: camp.orcamento_dia }, depois: { orcamento_dia: Number(a.valor) }, desfazer: { tipo: "orcamento", rn: camp.orcamento_rn, valor: camp.orcamento_dia } };
    case "cpa_alvo": { const campo = camp.lance === "TARGET_CPA" ? "target_cpa.target_cpa_micros" : "maximize_conversions.target_cpa_micros", obj = camp.lance === "TARGET_CPA" ? { targetCpa: { targetCpaMicros: String(micros(a.valor)) } } : { maximizeConversions: { targetCpaMicros: String(micros(a.valor)) } };
      await g.mutar("campaigns", [{ update: { resourceName: g.rn("campaigns", camp.id), ...obj }, updateMask: campo }]);
      return { antes: { cpa_alvo: camp.cpa_alvo }, depois: { cpa_alvo: Number(a.valor) }, desfazer: { tipo: "cpa_alvo", campanha: camp.id, lance: camp.lance, valor: camp.cpa_alvo } }; }
    case "pausar_campanha": case "ativar_campanha": { const st = a.tipo === "pausar_campanha" ? "PAUSED" : "ENABLED";
      await g.mutar("campaigns", [{ update: { resourceName: g.rn("campaigns", camp.id), status: st }, updateMask: "status" }]);
      return { antes: { status: camp.status }, depois: { status: st }, desfazer: { tipo: "status_campanha", campanha: camp.id, status: camp.status } }; }
    case "lance_palavra": await g.mutar("adGroupCriteria", [{ update: { resourceName: crit(), cpcBidMicros: String(micros(a.valor)) }, updateMask: "cpc_bid_micros" }]);
      return { antes: { lance: a._lanceAntes ?? null }, depois: { lance: Number(a.valor) }, desfazer: a._lanceAntes ? { tipo: "lance_palavra", rn: crit(), valor: a._lanceAntes } : { tipo: "nada" } };
    case "pausar_palavra": case "ativar_palavra": { const st = a.tipo === "pausar_palavra" ? "PAUSED" : "ENABLED";
      await g.mutar("adGroupCriteria", [{ update: { resourceName: crit(), status: st }, updateMask: "status" }]);
      return { antes: {}, depois: { status: st }, desfazer: { tipo: "status_palavra", rn: crit(), status: st === "PAUSED" ? "ENABLED" : "PAUSED" } }; }
    case "nova_palavra": { const r = await g.mutar("adGroupCriteria", [{ create: { adGroup: g.rn("adGroups", a.grupo_id), status: "ENABLED", keyword: { text: String(a.texto).trim(), matchType: a.correspondencia || "PHRASE" } } }]);
      return { depois: { palavra: a.texto, correspondencia: a.correspondencia || "PHRASE" }, desfazer: { tipo: "status_palavra", rn: r.results[0].resourceName, status: "PAUSED" } }; }
    case "negativa": { const r = await g.mutar("campaignCriteria", [{ create: { campaign: g.rn("campaigns", camp.id), negative: true, keyword: { text: String(a.texto).trim(), matchType: a.correspondencia || "PHRASE" } } }]);
      return { depois: { negativa: a.texto, correspondencia: a.correspondencia || "PHRASE" }, desfazer: { tipo: "remover_criterio_campanha", rn: r.results[0].resourceName } }; }
    case "pausar_anuncio": { const rn = g.rn("adGroupAds", `${a.grupo_id}~${a.anuncio_id}`);
      await g.mutar("adGroupAds", [{ update: { resourceName: rn, status: "PAUSED" }, updateMask: "status" }]);
      return { antes: { status: "ENABLED" }, depois: { status: "PAUSED" }, desfazer: { tipo: "status_anuncio", rn, status: "ENABLED" } }; }
    case "novo_anuncio": { const r = await g.mutar("adGroupAds", [{ create: { adGroup: g.rn("adGroups", a.grupo_id), status: "ENABLED", ad: { finalUrls: [a.url], responsiveSearchAd: { headlines: a.titulos.map((text) => ({ text: String(text).trim() })), descriptions: a.descricoes.map((text) => ({ text: String(text).trim() })) } } } }]);
      return { depois: { titulos: a.titulos, descricoes: a.descricoes }, desfazer: { tipo: "status_anuncio", rn: r.results[0].resourceName, status: "PAUSED" } }; }
    case "horario": {
      const atual = (dados.det && Array.isArray(dados.det.agenda_atual) ? dados.det.agenda_atual : []).find((x) => x.campanha_id === camp.id && x.dia === a.dia && x.de === a.hora_inicio && x.ate === a.hora_fim);
      const mod = a.valor === -1 ? 0 : Math.round((1 + Number(a.valor)) * 100) / 100;
      if (atual) { const rn = g.rn("campaignCriteria", `${camp.id}~${atual.criterio_id}`);
        await g.mutar("campaignCriteria", [{ update: { resourceName: rn, bidModifier: mod }, updateMask: "bid_modifier" }]);
        return { antes: { ajuste: atual.ajuste }, depois: { ajuste: mod }, desfazer: { tipo: "ajuste_horario", rn, valor: atual.ajuste ?? 1 } }; }
      const r = await g.mutar("campaignCriteria", [{ create: { campaign: g.rn("campaigns", camp.id), bidModifier: mod, adSchedule: { dayOfWeek: a.dia, startHour: a.hora_inicio, startMinute: "ZERO", endHour: a.hora_fim, endMinute: "ZERO" } } }]);
      return { depois: { ajuste: mod }, desfazer: { tipo: "remover_criterio_campanha", rn: r.results[0].resourceName } }; }
    case "nova_campanha": {
      const base = dados.campanhas.filter((c) => c.status === "ENABLED" && c.tipo === "SEARCH").sort((x, y) => (y.conversoes || 0) - (x.conversoes || 0))[0];
      const locais = base && dados.det && Array.isArray(dados.det.locais) ? dados.det.locais.filter((l) => l.campanha_id === base.id) : [];
      if (!locais.length) throw new Error("não achei a região das campanhas atuais para copiar");
      const ops = [
        { campaignBudgetOperation: { create: { resourceName: g.rn("campaignBudgets", "-1"), name: `${a.nome} (${hojeSP()})`, amountMicros: String(micros(a.valor)), deliveryMethod: "STANDARD", explicitlyShared: false } } },
        { campaignOperation: { create: { resourceName: g.rn("campaigns", "-2"), name: String(a.nome).slice(0, 100), status: "ENABLED", advertisingChannelType: "SEARCH", campaignBudget: g.rn("campaignBudgets", "-1"),
          maximizeConversions: {}, networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false, targetPartnerSearchNetwork: false },
          containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING" } } },
        ...locais.map((l) => ({ campaignCriterionOperation: { create: { campaign: g.rn("campaigns", "-2"), negative: l.negativo, ...(l.local ? { location: { geoTargetConstant: l.local } } : { proximity: { radius: l.raio.raio, radiusUnits: l.raio.unidade, geoPoint: { latitudeInMicroDegrees: l.raio.lat, longitudeInMicroDegrees: l.raio.lng } } }) } } })),
        { adGroupOperation: { create: { resourceName: g.rn("adGroups", "-3"), name: String(a.nome).slice(0, 100), campaign: g.rn("campaigns", "-2"), status: "ENABLED", type: "SEARCH_STANDARD" } } },
        ...(a.palavras || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 20).map((text) => ({ adGroupCriterionOperation: { create: { adGroup: g.rn("adGroups", "-3"), status: "ENABLED", keyword: { text, matchType: "PHRASE" } } } })),
        { adGroupAdOperation: { create: { adGroup: g.rn("adGroups", "-3"), status: "ENABLED", ad: { finalUrls: [a.url], responsiveSearchAd: { headlines: a.titulos.map((text) => ({ text: String(text).trim() })), descriptions: a.descricoes.map((text) => ({ text: String(text).trim() })) } } } } },
      ];
      const r = await g.mutarTudo(ops);
      const rnCamp = ((r.mutateOperationResponses || []).find((x) => x.campaignResult) || {}).campaignResult?.resourceName;
      return { depois: { campanha: a.nome, orcamento_dia: Number(a.valor), palavras: a.palavras }, desfazer: rnCamp ? { tipo: "status_campanha_rn", rn: rnCamp, status: "PAUSED" } : { tipo: "nada" } };
    }
  }
  throw new Error("tipo desconhecido");
}
export async function desfazer(g, d) {
  switch (d && d.tipo) {
    case "orcamento": return g.mutar("campaignBudgets", [{ update: { resourceName: d.rn, amountMicros: String(micros(d.valor)) }, updateMask: "amount_micros" }]);
    case "cpa_alvo": return g.mutar("campaigns", [{ update: { resourceName: g.rn("campaigns", d.campanha), ...(d.lance === "TARGET_CPA" ? { targetCpa: { targetCpaMicros: String(micros(d.valor)) } } : { maximizeConversions: { targetCpaMicros: String(micros(d.valor)) } }) }, updateMask: d.lance === "TARGET_CPA" ? "target_cpa.target_cpa_micros" : "maximize_conversions.target_cpa_micros" }]);
    case "status_campanha": return g.mutar("campaigns", [{ update: { resourceName: g.rn("campaigns", d.campanha), status: d.status }, updateMask: "status" }]);
    case "status_campanha_rn": return g.mutar("campaigns", [{ update: { resourceName: d.rn, status: d.status }, updateMask: "status" }]);
    case "lance_palavra": return g.mutar("adGroupCriteria", [{ update: { resourceName: d.rn, cpcBidMicros: String(micros(d.valor)) }, updateMask: "cpc_bid_micros" }]);
    case "status_palavra": return g.mutar("adGroupCriteria", [{ update: { resourceName: d.rn, status: d.status }, updateMask: "status" }]);
    case "status_anuncio": return g.mutar("adGroupAds", [{ update: { resourceName: d.rn, status: d.status }, updateMask: "status" }]);
    case "ajuste_horario": return g.mutar("campaignCriteria", [{ update: { resourceName: d.rn, bidModifier: d.valor }, updateMask: "bid_modifier" }]);
    case "remover_criterio_campanha": return g.mutar("campaignCriteria", [{ remove: d.rn }]);
    case "nada": return null;
  }
  throw new Error("não sei desfazer este ajuste");
}

// ---------- o agente ----------
export function criarTrafego({ dir, log, api, carregarSDK, env = process.env }) {
  const EST = join(dir, "trafego-estado.json");
  const ler = () => { try { return JSON.parse(readFileSync(EST, "utf8")); } catch { return { feitas: [], sincEm: 0, analiseDia: "", pedido: "", pausadasTeto: [], mesTeto: "" }; } };
  const gravar = (s) => { try { writeFileSync(EST, JSON.stringify(s), { mode: 0o600 }); } catch { /* tenta de novo */ } };
  let rodando = false, client = null;
  const status = (e, st, extra = {}) => api("POST", { company_id: e.company_id, acao: "ga_status", status: String(st).slice(0, 500), ...extra }).catch(() => {});

  async function rodar(e) {
    const t = e && e.trafego; if (!t || rodando) return;
    rodando = true;
    try { await rodar2(e, t); } catch (err) { log("Tráfego: " + err.message); await status(e, "erro: " + err.message); } finally { rodando = false; }
  }
  async function rodar2(e, t) {
    const g = googleAds({ env, cliente: t.cliente, login: t.login });
    if (!g.pronto()) { const s = ler(); if (Date.now() - (s.avisoEm || 0) > 3600000) { s.avisoEm = Date.now(); gravar(s); await status(e, "aguardando conexão: no servidor, rode node /opt/gbia-sync/whatsapp/trafego.mjs --conectar"); } return; }
    const s = ler(), hoje = hojeSP(), teto = Math.max(50, Number(t.teto) || 2000);
    const autonomia = { lances: true, palavras: true, anuncios: true, campanhas: true, ...(t.auto || {}) };
    // Desfazer pedido pelo app.
    for (const x of t.desfazer || []) {
      try { await desfazer(g, x.desfazer); await api("POST", { company_id: e.company_id, acao: "ga_acao", id: x.id, status: "desfeita" }); log(`Tráfego: ajuste ${x.id} desfeito.`); }
      catch (err) { await api("POST", { company_id: e.company_id, acao: "ga_acao", id: x.id, status: "feita", erro: "não deu para desfazer: " + err.message }).catch(() => {}); }
    }
    const pedido = t.pedido && t.pedido !== s.pedido;
    if (!pedido && Date.now() - (s.sincEm || 0) < 3 * 3600000 && !(t.desfazer || []).length) return;
    // 1. Números (a cada 3 horas).
    const dados = await coletar(g, hoje);
    s.sincEm = Date.now(); gravar(s);
    const extra = await api("GET", null, `?acao=trafego&empresa=${encodeURIComponent(e.company_id)}`).catch(() => ({}));
    const ativas = dados.campanhas.filter((c) => c.status === "ENABLED"), somaOrc = ativas.reduce((x, c) => x + (c.orcamento_dia || 0), 0);
    const ult30 = dados.diario.filter((d) => d.dia >= somaDias(hoje, -30) && d.dia < hoje), custo30 = ult30.reduce((x, d) => x + d.custo, 0), conv30 = ult30.reduce((x, d) => x + d.conversoes, 0);
    const resumo = { atualizado: new Date().toISOString(), conta: dados.conta, gasto_mes: dados.gastoMes, teto, orcamento_dia: Math.round(somaOrc * 100) / 100,
      previsao_mes: Math.round((dados.gastoMes + somaOrc * (diasDoMes(hoje) - Number(hoje.slice(8)) + 1)) * 100) / 100,
      ult30: { custo: Math.round(custo30 * 100) / 100, cliques: ult30.reduce((x, d) => x + d.cliques, 0), impressoes: ult30.reduce((x, d) => x + d.impressoes, 0), conversoes: Math.round(conv30 * 10) / 10 },
      agendamentos_anuncio: extra.agAnuncio || null, campanhas: dados.campanhas.map(({ orcamento_rn, ...c }) => c) };
    await api("POST", { company_id: e.company_id, acao: "ga_dados", resumo, dias: dados.diario });
    // 2. Teto do mês: perto de estourar, pausa tudo; no mês seguinte, reativa o que foi pausado por isso.
    if (s.mesTeto && s.mesTeto !== hoje.slice(0, 7) && s.pausadasTeto.length) {
      for (const id of s.pausadasTeto) await aplicarRegistrado(e, g, { tipo: "ativar_campanha", campanha_id: id, motivo: "Mês novo: a campanha volta depois da pausa pelo teto do mês passado." }, dados, s, true).catch(() => {});
      s.pausadasTeto = []; s.mesTeto = ""; gravar(s);
    }
    if (dados.gastoMes >= teto * LIMITES.pausarNoTetoPct && ativas.length) {
      for (const c of ativas) { const ok = await aplicarRegistrado(e, g, { tipo: "pausar_campanha", campanha_id: c.id, motivo: `O gasto do mês chegou a R$ ${dados.gastoMes.toFixed(2)} de um teto de R$ ${teto}: campanha pausada até o mês que vem.` }, dados, s, true).catch(() => false); if (ok) s.pausadasTeto.push(c.id); }
      s.mesTeto = hoje.slice(0, 7); gravar(s);
      await status(e, `ok: teto do mês atingido (R$ ${dados.gastoMes.toFixed(2)} de R$ ${teto}); campanhas pausadas até o dia 1º.`); return;
    }
    // 3. Análise e ajustes: 1 vez por dia (a partir das 7h) ou pelo botão do app.
    if (!pedido && (s.analiseDia === hoje || horaSP() < 7)) { await status(e, `ok: números atualizados · gasto do mês R$ ${dados.gastoMes.toFixed(2)} de R$ ${teto} · próxima análise ${s.analiseDia === hoje ? "amanhã às 7h" : "às 7h"}.`); return; }
    if (pedido) s.pedido = t.pedido;
    s.analiseDia = hoje; gravar(s);
    if (!env.ANTHROPIC_API_KEY) { await status(e, "erro: falta a chave da Anthropic no servidor (gbia-sofia-chave)."); return; }
    if (!client) { const Anthropic = await carregarSDK(dir, log); client = new Anthropic(); }
    dados.det = await detalhes(g, hoje);
    const feitas = (s.feitas || []).filter((f) => f.dia >= somaDias(hoje, -30));
    const entrada = { hoje, teto, gasto_mes: dados.gastoMes, dias_restantes_no_mes: diasDoMes(hoje) - Number(hoje.slice(8)) + 1, orcamento_diario_total: resumo.orcamento_dia, previsao_mes: resumo.previsao_mes,
      campanhas: resumo.campanhas, por_dia: dados.diario, ...dados.det, agendamentos_vindos_do_anuncio: extra.agAnuncio || "sem dado", clientes_novos_por_dia: extra.novos || "sem dado",
      ajustes_feitos_ultimos_30_dias: feitas.map((f) => ({ dia: f.dia, tipo: f.tipo, alvo: f.alvo, resumo: f.resumo })) };
    const plano = await pedirPlano(client, { barbearia: e.nome, teto, autonomia, entrada });
    let n = 0; const contagem = {}, recusas = [];
    for (const a of (plano.acoes || []).slice(0, LIMITES.maxAcoesPorDia * 2)) {
      if (n >= LIMITES.maxAcoesPorDia) break;
      if (a.tipo === "lance_palavra") { const p = (dados.det.palavras || []).find?.((x) => x.criterio_id === String(a.criterio_id) && x.grupo_id === String(a.grupo_id)); a._lanceAntes = p ? p.lance : null; }
      const porque = conferir(a, { dados, autonomia, teto, feitas: s.feitas || [], hoje, contagem });
      if (porque) { recusas.push(`${a.tipo}: ${porque}`); continue; }
      const ok = await aplicarRegistrado(e, g, a, dados, s, false);
      if (ok) { n++; contagem[a.tipo] = (contagem[a.tipo] || 0) + 1; if (a.tipo === "orcamento") { const c = dados.campanhas.find((x) => x.id === String(a.campanha_id)); if (c) c.orcamento_dia = Number(a.valor); } }
    }
    gravar(s);
    await api("POST", { company_id: e.company_id, acao: "ga_analise", resumo: plano.resumo, dados: { diagnostico: plano.diagnostico, proximos_passos: plano.proximos_passos, aplicadas: n, recusadas: recusas } });
    await status(e, `ok: análise de hoje feita · ${n} ajuste(s) aplicado(s)${recusas.length ? ` · ${recusas.length} recusado(s) pelos limites` : ""} · gasto do mês R$ ${dados.gastoMes.toFixed(2)} de R$ ${teto}.`);
    log(`Tráfego: análise feita, ${n} ajuste(s) aplicado(s), ${recusas.length} recusado(s).`);
  }
  async function aplicarRegistrado(e, g, a, dados, s, sistema) {
    const camp = dados.campanhas.find((c) => c.id === String(a.campanha_id));
    const base = { tipo: a.tipo, campanha: camp ? camp.nome : a.nome || "", alvo: alvoDe(a), motivo: String(a.motivo || "").slice(0, 600), detalhe: descrever(a, camp).slice(0, 300), sistema: !!sistema };
    try {
      const r = await aplicar(g, a, dados);
      await api("POST", { company_id: e.company_id, acao: "ga_acao", ...base, antes: r.antes || null, depois: r.depois || null, desfazer: r.desfazer || null, status: "feita" });
      (s.feitas = s.feitas || []).push({ dia: hojeSP(), tipo: a.tipo, alvo: base.alvo, resumo: base.detalhe, status: "feita" }); if (s.feitas.length > 500) s.feitas.splice(0, s.feitas.length - 500);
      return true;
    } catch (err) {
      await api("POST", { company_id: e.company_id, acao: "ga_acao", ...base, status: "erro", erro: String(err.message).slice(0, 300) }).catch(() => {});
      (s.feitas = s.feitas || []).push({ dia: hojeSP(), tipo: a.tipo, alvo: base.alvo, resumo: base.detalhe, status: "erro" });
      return false;
    }
  }
  return { rodar, versao: TRAFEGO_VERSAO };
}
export function descrever(a, camp) {
  const r = (v) => "R$ " + Number(v).toFixed(2).replace(".", ",");
  switch (a.tipo) {
    case "orcamento": return `Orçamento por dia: ${camp && camp.orcamento_dia != null ? r(camp.orcamento_dia) + " → " : ""}${r(a.valor)}`;
    case "cpa_alvo": return `Custo por conversão alvo: ${camp && camp.cpa_alvo ? r(camp.cpa_alvo) + " → " : ""}${r(a.valor)}`;
    case "lance_palavra": return `Lance da palavra: ${r(a.valor)}`;
    case "pausar_palavra": return "Palavra pausada"; case "ativar_palavra": return "Palavra reativada";
    case "nova_palavra": return `Palavra nova: "${a.texto}"`;
    case "negativa": return `Bloqueou a busca: "${a.texto}"`;
    case "pausar_anuncio": return "Anúncio pausado"; case "novo_anuncio": return `Anúncio novo: ${(a.titulos || []).slice(0, 3).join(" | ")}`;
    case "horario": { const d = { MONDAY: "segunda", TUESDAY: "terça", WEDNESDAY: "quarta", THURSDAY: "quinta", FRIDAY: "sexta", SATURDAY: "sábado", SUNDAY: "domingo" }[a.dia] || a.dia; return `Horário ${d} ${a.hora_inicio}h–${a.hora_fim}h: ${a.valor === -1 ? "não mostrar" : (a.valor > 0 ? "+" : "") + Math.round(a.valor * 100) + "% no lance"}`; }
    case "pausar_campanha": return "Campanha pausada"; case "ativar_campanha": return "Campanha ativada";
    case "nova_campanha": return `Campanha nova "${a.nome}" com ${r(a.valor)}/dia`;
  }
  return a.tipo;
}
async function pedirPlano(client, { barbearia, teto, autonomia, entrada }) {
  const params = { model: MODELO_TRAFEGO, max_tokens: 20000, thinking: { type: "adaptive" }, output_config: { effort: "high", format: { type: "json_schema", schema: PLANO_SCHEMA } },
    system: promptSistema({ barbearia, teto, autonomia }),
    messages: [{ role: "user", content: `Dados da conta (últimos 30 dias, valores em R$):\n${JSON.stringify(entrada)}` }] };
  let r;
  try { r = await client.messages.stream(params).finalMessage(); }
  catch (err) { if (!/thinking|effort/i.test(String(err.message))) throw err; delete params.thinking; r = await client.messages.stream(params).finalMessage(); }
  if (r.stop_reason === "refusal") throw new Error("a IA recusou a análise");
  if (r.stop_reason === "max_tokens") throw new Error("a análise ficou grande demais; tento de novo amanhã");
  return JSON.parse(r.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
}

// ---------- avaliações no Google (perfil da empresa no Google Maps) ----------
// A API de Lugares do Google (Places API New) informa o total de avaliações do perfil. O servidor anota o total
// algumas vezes por dia; avaliações novas do mês = total no fim do mês − total no fim do mês anterior (no 1º mês,
// desde a primeira anotação). Chave: GPLACES_KEY e GPLACE_ID em /etc/gbia-sync.env (node trafego.mjs --avaliacoes).
export async function avaliacoesGoogle({ env = process.env } = {}) {
  if (!env.GPLACES_KEY || !env.GPLACE_ID) return null;
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(env.GPLACE_ID)}`, { headers: { "X-Goog-Api-Key": env.GPLACES_KEY, "X-Goog-FieldMask": "userRatingCount,rating" }, signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Google: " + ((j.error && j.error.message) || r.status));
  return { total: Number(j.userRatingCount) || 0, nota: Number(j.rating) || null };
}
// Guarda o total do dia e calcula as avaliações novas por mês: { "AAAA-MM": { novas, total, nota, desde } }.
export function avaliacoesPorMes(dir, leitura, hoje = hojeSP()) {
  const f = join(dir, "avaliacoes-google.json"); let h = {}; try { h = JSON.parse(readFileSync(f, "utf8")); } catch { /* 1ª vez */ }
  if (leitura) { h[hoje] = { total: leitura.total, nota: leitura.nota }; writeFileSync(f, JSON.stringify(h)); }
  const dias = Object.keys(h).sort(), meses = [...new Set(dias.map((d) => d.slice(0, 7)))], out = {};
  for (const ym of meses) {
    const noMes = dias.filter((d) => d.startsWith(ym)), antes = dias.filter((d) => d < ym + "-01").pop();
    const base = antes ? h[antes].total : h[noMes[0]].total, fim = h[noMes[noMes.length - 1]];
    out[ym] = { novas: Math.max(0, fim.total - base), total: fim.total, nota: fim.nota, desde: antes ? null : noMes[0] };
  }
  return out;
}

// ---------- conectar (no servidor, como root): node trafego.mjs --conectar ----------
const ENVF = "/etc/gbia-sync.env";
async function conectarCLI() {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lerEnv = () => { try { return readFileSync(ENVF, "utf8"); } catch { return ""; } };
  const salvar = (k, v) => { const linhas = lerEnv().split("\n").filter((l) => l && !l.startsWith(k + "=")); linhas.push(`${k}=${v}`); writeFileSync(ENVF, linhas.join("\n") + "\n", { mode: 0o600 }); };
  const atual = Object.fromEntries(lerEnv().split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const pede = async (txt, k) => { const v = (await rl.question(`${txt}${atual[k] ? " (Enter mantém o atual)" : ""}: `)).trim(); if (v) { salvar(k, v); atual[k] = v; } if (!atual[k]) { console.log("Esse dado é obrigatório."); process.exit(1); } };
  console.log("\n== Conectar o Google Ads ao agente de tráfego ==\n");
  await pede("1/3 Token de desenvolvedor (Google Ads › Ferramentas › Central de API)", "GADS_DEVELOPER_TOKEN");
  await pede("2/3 ID do cliente OAuth (Google Cloud › Credenciais, termina em .apps.googleusercontent.com)", "GADS_CLIENT_ID");
  await pede("3/3 Chave secreta do cliente OAuth", "GADS_CLIENT_SECRET");
  const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: atual.GADS_CLIENT_ID, redirect_uri: "http://localhost", response_type: "code", scope: "https://www.googleapis.com/auth/adwords", access_type: "offline", prompt: "consent" });
  console.log(`\nAbra este link no navegador, entre com a conta Google que administra o Google Ads e clique em Permitir:\n\n${url}\n\nDepois de permitir, o navegador vai mostrar um erro de página (localhost). É normal: copie o endereço inteiro da barra do navegador.`);
  const volta = (await rl.question("\nCole aqui o endereço copiado: ")).trim();
  const code = (() => { try { return new URL(volta).searchParams.get("code"); } catch { return volta; } })();
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: atual.GADS_CLIENT_ID, client_secret: atual.GADS_CLIENT_SECRET, redirect_uri: "http://localhost", grant_type: "authorization_code" }) });
  const j = await r.json().catch(() => ({}));
  if (!j.refresh_token) { console.log("\nO Google não liberou o acesso: " + (j.error_description || j.error || r.status) + "\nRode o comando de novo."); process.exit(1); }
  salvar("GADS_REFRESH_TOKEN", j.refresh_token); atual.GADS_REFRESH_TOKEN = j.refresh_token;
  const g0 = googleAds({ env: { ...atual }, cliente: "1" });
  let ids = []; try { ids = ((await g0.contas()).resourceNames || []).map((x) => x.split("/")[1]); } catch (err) { console.log("\nNão consegui listar as contas: " + err.message); }
  console.log("\nContas que esta conta Google acessa:");
  for (const id of ids) { let nome = "", adm = ""; try { const g1 = googleAds({ env: { ...atual }, cliente: id, login: id }); const [c] = await g1.busca("SELECT customer.descriptive_name, customer.manager FROM customer LIMIT 1"); nome = c.customer.descriptiveName || ""; adm = c.customer.manager ? " (administradora/MCC)" : ""; } catch { /* sem acesso direto */ } console.log(`  ${id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")}  ${nome}${adm}`); }
  const cli = so(await rl.question("\nDigite o número da conta COM AS CAMPANHAS (ex.: 123-456-7890): "));
  const adm = so(await rl.question("Se ela é gerenciada por uma conta administradora (MCC), digite o número da MCC; senão aperte Enter: "));
  if (cli) salvar("GADS_CUSTOMER_ID", cli); if (adm) salvar("GADS_LOGIN_ID", adm); else { const l = lerEnv().split("\n").filter((x) => x && !x.startsWith("GADS_LOGIN_ID=")); writeFileSync(ENVF, l.join("\n") + "\n", { mode: 0o600 }); }
  try { const g = googleAds({ env: { ...atual, GADS_CUSTOMER_ID: cli, GADS_LOGIN_ID: adm } }); const d = await coletar(g); console.log(`\nConectado à conta "${d.conta && d.conta.nome}": ${d.campanhas.length} campanha(s), gasto do mês R$ ${d.gastoMes.toFixed(2)}.`); }
  catch (err) { console.log("\nAs chaves foram guardadas, mas o teste falhou: " + err.message); }
  rl.close();
  const { spawnSync } = await import("node:child_process"); spawnSync("systemctl", ["restart", "gbia-whatsapp-clientes"], { stdio: "inherit" });
  console.log("\nPronto. Ligue o agente no app: Tráfego Google Ads › Ligar.\n");
}
// node trafego.mjs --avaliacoes (como root): guarda a chave da API de Lugares e acha o perfil da barbearia no Google.
async function avaliacoesCLI() {
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lerEnv = () => { try { return readFileSync(ENVF, "utf8"); } catch { return ""; } };
  const salvar = (k, v) => { const l = lerEnv().split("\n").filter((x) => x && !x.startsWith(k + "=")); l.push(`${k}=${v}`); writeFileSync(ENVF, l.join("\n") + "\n", { mode: 0o600 }); };
  console.log("\n== Avaliações do Google no fechamento ==\n");
  const key = (await rl.question("Chave da API do Google (Places API), começa com AIza: ")).trim();
  if (!/^AIza[\w-]{20,}$/.test(key)) { console.log("Isso não parece uma chave do Google (começa com AIza)."); process.exit(1); }
  const busca = (await rl.question("Nome da barbearia como aparece no Google Maps, com a cidade (ex.: Barbearia Nuno Santos Campinas): ")).trim();
  const r = await fetch("https://places.googleapis.com/v1/places:searchText", { method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.userRatingCount,places.rating" }, body: JSON.stringify({ textQuery: busca, languageCode: "pt-BR" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.log("\nO Google recusou: " + ((j.error && j.error.message) || r.status) + "\nConfira se a Places API (New) está ativada no projeto e se o faturamento está ligado."); process.exit(1); }
  const ps = (j.places || []).slice(0, 5); if (!ps.length) { console.log("Nenhum lugar encontrado. Tente com o endereço."); process.exit(1); }
  ps.forEach((p, i) => console.log(`  ${i + 1}) ${p.displayName && p.displayName.text} — ${p.formattedAddress} · ${p.userRatingCount || 0} avaliações (nota ${p.rating || "-"})`));
  const n = Number((await rl.question("\nQual é a sua barbearia? Digite o número: ")).trim()) - 1;
  if (!ps[n]) { console.log("Opção inválida."); process.exit(1); }
  salvar("GPLACES_KEY", key); salvar("GPLACE_ID", ps[n].id); rl.close();
  const { spawnSync } = await import("node:child_process"); spawnSync("systemctl", ["restart", "gbia-whatsapp-clientes"], { stdio: "inherit" });
  console.log(`\nPronto. O servidor passa a anotar as avaliações de "${ps[n].displayName.text}" (hoje: ${ps[n].userRatingCount || 0}).\n`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes("--avaliacoes")) {
  if (process.getuid && process.getuid() !== 0) { console.log("Rode como root."); process.exit(1); }
  await avaliacoesCLI(); process.exit(0);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes("--conectar")) {
  if (process.getuid && process.getuid() !== 0) { console.log("Rode como root."); process.exit(1); }
  if (!existsSync(ENVF)) { console.log(`Não achei ${ENVF}. Este servidor tem o Gestão Barber IA instalado?`); process.exit(1); }
  await conectarCLI(); process.exit(0);
}
export const _teste = { alvoDe, dirname };
