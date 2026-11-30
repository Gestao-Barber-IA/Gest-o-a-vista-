/* Lendas da Navalha — o game da equipe (aba Game).
   Jogo original: guerreiros da navalha enfrentam o Desleixo (monstros desgrenhados) nas ruas da cidade.
   - A economia vem do trabalho real: moedas do faturamento, gemas das metas, XP dos atendimentos, energia do dia.
   - Fases de ação em silhueta (canvas), mapa de mundos por mês, chefão liberado pela meta do mês.
   Exposto em window.Lendas: catálogo, economia e abrirFase() (tela cheia por cima do app). */
(function () {
  'use strict';
  const JOGO_INICIO = '2026-11'; // primeiro mundo (mês) do jogo

  // ---------- catálogo ----------
  // preco: { m: moedas } ou { g: gemas }; nivel = nível mínimo; bonus: atq (ataque), vida, crit (%), vel (%)
  const ITENS = [
    { id: 'a0', tipo: 'arma', nome: 'Navalha de Aço', raridade: 'comum', preco: null, nivel: 1, bonus: { atq: 0 }, forma: 'navalha', cor: '#cfd6dd' },
    { id: 'a1', tipo: 'arma', nome: 'Tesoura Gêmea', raridade: 'comum', preco: { m: 250 }, nivel: 1, bonus: { atq: 4 }, forma: 'tesoura', cor: '#d9dde2' },
    { id: 'a2', tipo: 'arma', nome: 'Navalha Rubra', raridade: 'raro', preco: { m: 600 }, nivel: 3, bonus: { atq: 8, crit: 5 }, forma: 'navalha', cor: '#e0393e' },
    { id: 'a3', tipo: 'arma', nome: 'Foice do Degradê', raridade: 'épico', preco: { m: 1400 }, nivel: 5, bonus: { atq: 14 }, forma: 'foice', cor: '#b9c2cc' },
    { id: 'a4', tipo: 'arma', nome: 'Lâmina do Barbeiro-Rei', raridade: 'épico', preco: { g: 120 }, nivel: 7, bonus: { atq: 22, crit: 10 }, forma: 'foice', cor: '#f2c14e' },
    { id: 'a5', tipo: 'arma', nome: 'Máquina Trovão', raridade: 'lendário', preco: { g: 200 }, nivel: 9, bonus: { atq: 30, crit: 12 }, forma: 'maquina', cor: '#7fd3ff' },
    { id: 'r0', tipo: 'armadura', nome: 'Avental de Couro', raridade: 'comum', preco: null, nivel: 1, bonus: { vida: 0 }, cor: '#3a2a20' },
    { id: 'r1', tipo: 'armadura', nome: 'Colete Reforçado', raridade: 'comum', preco: { m: 200 }, nivel: 1, bonus: { vida: 20 }, cor: '#4b4f55' },
    { id: 'r2', tipo: 'armadura', nome: 'Armadura de Navalhas', raridade: 'raro', preco: { m: 550 }, nivel: 3, bonus: { vida: 40 }, cor: '#8a9099' },
    { id: 'r3', tipo: 'armadura', nome: 'Couraça Negra', raridade: 'épico', preco: { m: 1300 }, nivel: 5, bonus: { vida: 70 }, cor: '#1b1d22' },
    { id: 'r4', tipo: 'armadura', nome: 'Armadura Dourada da Casa', raridade: 'épico', preco: { g: 150 }, nivel: 7, bonus: { vida: 110 }, cor: '#c9a227' },
    { id: 'r5', tipo: 'armadura', nome: 'Manto do Mestre', raridade: 'lendário', preco: { g: 220 }, nivel: 9, bonus: { vida: 160, crit: 5 }, cor: '#6b3fa0' },
    { id: 'c0', tipo: 'capa', nome: 'Capa Simples', raridade: 'comum', preco: null, nivel: 1, bonus: {}, cor: '#55595f' },
    { id: 'c1', tipo: 'capa', nome: 'Capa Carmesim', raridade: 'comum', preco: { m: 150 }, nivel: 1, bonus: { vel: 3 }, cor: '#c0262d' },
    { id: 'c2', tipo: 'capa', nome: 'Capa Esmeralda', raridade: 'raro', preco: { m: 400 }, nivel: 2, bonus: { vel: 6 }, cor: '#1f9d6b' },
    { id: 'c3', tipo: 'capa', nome: 'Capa da Meia-Noite', raridade: 'raro', preco: { m: 900 }, nivel: 4, bonus: { vel: 8, vida: 10 }, cor: '#2c4fa3' },
    { id: 'c4', tipo: 'capa', nome: 'Capa Dourada', raridade: 'épico', preco: { g: 100 }, nivel: 6, bonus: { vel: 10, crit: 4 }, cor: '#e0b23a' },
    { id: 'c5', tipo: 'capa', nome: 'Capa de Fogo', raridade: 'lendário', preco: { g: 180 }, nivel: 8, bonus: { vel: 14, atq: 6 }, cor: '#ff6a13', fogo: true },
  ];
  const INICIAIS = { arma: 'a0', armadura: 'r0', capa: 'c0' };
  // Habilidades: liberadas pelo nível (XP do trabalho). Os 4 botões travados da tela de luta.
  const HABILIDADES = [
    { id: 'giro', nome: 'Corte Giratório', nivel: 2, recarga: 6, desc: 'Gira a lâmina e acerta todos em volta.' },
    { id: 'rajada', nome: 'Rajada de Navalhas', nivel: 4, recarga: 8, desc: 'Lança três navalhas à frente.' },
    { id: 'toalha', nome: 'Toalha Quente', nivel: 6, recarga: 15, desc: 'Recupera 35% da vida.' },
    { id: 'furia', nome: 'Fúria do Degradê', nivel: 8, recarga: 0, desc: 'Golpe devastador. Usa a barra de fúria cheia.' },
  ];
  // Visual do herói pela faixa de nível (avatar ilustrado de corpo inteiro, um por faixa).
  const VISUAIS = [
    { n: 1, de: 1, nome: 'Guardião Azul', cor: '#4aa3ff', brilho: '#9fd4ff', ceu: ['#5aa7ff', '#bfe4ff', '#e9f6ff'] },
    { n: 2, de: 5, nome: 'Tempestade Violeta', cor: '#b06bff', brilho: '#e0c4ff', ceu: ['#3a1d6e', '#7b4bd1', '#d6b8ff'] },
    { n: 3, de: 8, nome: 'Chama Dourada', cor: '#ff8a1a', brilho: '#ffd36b', ceu: ['#7a1c10', '#e2581d', '#ffc35a'] },
  ];
  const visualDe = nivel => VISUAIS.filter(v => nivel >= v.de).pop();
  const RAR_COR = { comum: '#b9bec6', raro: '#4aa3ff', 'épico': '#b06bff', 'lendário': '#ffb020' };
  const item = id => ITENS.find(i => i.id === id);

  // ---------- economia (números reais → jogo) ----------
  const ym = d => d.slice(0, 7);
  const addM = (m, n) => { const [y, mm] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mm - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  function meses(hoje) { const out = []; for (let m = JOGO_INICIO; m <= ym(hoje) && out.length < 36; m = addM(m, 1)) out.push(m); return out; }
  const nivelDe = xp => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 80));
  const xpDoNivel = n => 80 * (n - 1) * (n - 1);
  // somaMes(m) → { fat, cli, serv, prod } do profissional no mês (até hoje); metaFat = meta de faturamento do mês; cliHoje = clientes de hoje.
  function carteira({ somaMes, metaFat, cliHoje, dados, hoje }) {
    dados = dados || {};
    let moedas = 0, xp = 0, gemas = 0; const metas = {};
    for (const m of meses(hoje)) {
      const s = somaMes(m) || {}; const fat = Number(s.fat) || 0;
      moedas += Math.floor(fat / 10) + 5 * (Number(s.prod) || 0);
      xp += 10 * (Number(s.cli) || 0) + 3 * (Number(s.serv) || 0);
      const meta = Number(metaFat(m)) || 0; metas[m] = { fat, meta, batida: meta > 0 && fat >= meta };
      if (metas[m].batida) gemas += 50;
    }
    const jogo = dados.ganhos || {};
    gemas += Number(jogo.g) || 0; moedas += Number(jogo.m) || 0; xp += Number(jogo.xp) || 0;
    const gasto = dados.gasto || {};
    const nivel = nivelDe(xp);
    const energiaMax = Math.min(10, 3 + Math.floor((Number(cliHoje) || 0) / 3));
    const usadas = dados.energia && dados.energia.dia === hoje ? Number(dados.energia.n) || 0 : 0;
    return { moedas: moedas - (Number(gasto.m) || 0), gemas: gemas - (Number(gasto.g) || 0), xp, nivel, xpIni: xpDoNivel(nivel), xpProx: xpDoNivel(nivel + 1),
      energiaMax, energia: Math.max(0, energiaMax - usadas), metas };
  }
  function equipado(dados) { const e = { ...INICIAIS, ...((dados && dados.equip) || {}) }; return { arma: item(e.arma) || item('a0'), armadura: item(e.armadura) || item('r0'), capa: item(e.capa) || item('c0') }; }
  // Nível de cada equipamento (melhorado com moedas): +15% do bônus do item por nível e um extra fixo por tipo.
  const NIVEL_MAX_ITEM = 10, EXTRA_NIVEL = { arma: { atq: 2 }, armadura: { vida: 12 }, capa: { vel: 1 } };
  const nivelItem = (dados, id) => Math.max(1, Math.min(NIVEL_MAX_ITEM, Number(((dados && dados.niveis) || {})[id]) || 1));
  const custoMelhoria = (it, nv) => Math.round((it.preco ? (it.preco.m || it.preco.g * 8) : 160) * 0.3 * nv + 40 * nv);
  function atributos(nivel, dados) {
    const eq = equipado(dados), b = { atq: 0, vida: 0, crit: 0, vel: 0 };
    for (const it of Object.values(eq)) {
      const nv = nivelItem(dados, it.id);
      for (const [k, v] of Object.entries(it.bonus || {})) b[k] = (b[k] || 0) + Math.round(v * (1 + 0.15 * (nv - 1)));
      for (const [k, v] of Object.entries(EXTRA_NIVEL[it.tipo] || {})) b[k] = (b[k] || 0) + v * (nv - 1);
    }
    return { atq: 10 + 2 * nivel + b.atq, vida: 100 + 10 * nivel + b.vida, crit: 5 + b.crit, vel: b.vel, eq };
  }
  const poder = (nivel, dados) => { const a = atributos(nivel, dados); return Math.round(a.atq * 4 + a.vida + a.crit * 3 + a.vel * 2); };
  const possui = (dados, id) => !item(id).preco || ((dados && dados.inv) || []).includes(id);

  // Mundos: um por mês. 9 fases + chefão (10). Estrelas: concluir; sobrar 30 s; sobrar 60 s.
  const NOMES_MUNDO = ['Beco dos Desgrenhados', 'Ponte das Tesouras', 'Torres do Topete', 'Pântano da Caspa', 'Cidadela do Frizz', 'Catedral do Cabelo Duro', 'Vale das Pontas Duplas', 'Fortaleza do Rei Desleixo'];
  const TONS = [['#1b2a2b', '#3f6b63'], ['#20212b', '#5a5f86'], ['#2a1d1d', '#86523f'], ['#1b2620', '#4e7a4c'], ['#231c2b', '#7a5a96'], ['#262318', '#8a7a3c'], ['#1a2230', '#47688f'], ['#2b1616', '#9a3a2a']];
  function mundos(hoje) {
    return meses(hoje).map((m, i) => ({ ym: m, i, nome: NOMES_MUNDO[i % NOMES_MUNDO.length], tons: TONS[i % TONS.length] }));
  }
  const FASES = 10, TEMPO = 120;
  const estrelasDe = (venceu, sobra) => (!venceu ? 0 : sobra >= 60 ? 3 : sobra >= 30 ? 2 : 1);
  // Recompensas: só pelo progresso (estrela nova, chefão, baús): jogar de novo não dá moeda; quem dá moeda é o trabalho.
  function recompensa(dados, mundo, fase, estrelas) {
    const f = ((dados.fases || {})[mundo] || {}), antes = Number(f[fase]) || 0, novas = Math.max(0, estrelas - antes);
    const g = novas * 5 + (fase === FASES && estrelas > 0 && !antes ? 40 : 0);
    const xp = novas * 20;
    return { g, xp, novas };
  }
  const BAUS = [{ em: 15, g: 30 }, { em: 30, g: 60 }];
  // Dificuldades de cada fase: a Normal dá as estrelas; as outras abrem em sequência (Difícil pede 3★ na Normal)
  // e dão gemas e XP só na primeira vitória em cada uma.
  const DIFICULDADES = [
    { nome: 'Normal', forca: 1, g: 0, xp: 0, cor: '#7fd3ff' },
    { nome: 'Difícil', forca: 1.5, g: 10, xp: 40, cor: '#e2b04a' },
    { nome: 'Extremo', forca: 2.1, g: 15, xp: 60, cor: '#4fd1c5' },
    { nome: 'Pesadelo', forca: 2.9, g: 25, xp: 90, cor: '#b06bff' },
    { nome: 'Inferno', forca: 3.9, g: 40, xp: 140, cor: '#ff4b3a' },
  ];
  const difFeita = (dados, mundo, fase) => { const v = (((dados || {}).dif || {})[mundo] || {})[fase]; return v == null ? (((dados.fases || {})[mundo] || {})[fase] > 0 ? 0 : -1) : Number(v); };
  function difLivre(dados, mundo, fase, k) {
    if (k === 0) return { ok: true };
    if (k === 1) return (((dados.fases || {})[mundo] || {})[fase] || 0) >= 3 ? { ok: true } : { ok: false, por: 'Faça 3★ na Normal' };
    return difFeita(dados, mundo, fase) >= k - 1 ? { ok: true } : { ok: false, por: 'Vença no ' + DIFICULDADES[k - 1].nome };
  }
  function recompensaDif(dados, mundo, fase, k) { if (!k) return { g: 0, xp: 0 }; return difFeita(dados, mundo, fase) >= k ? { g: 0, xp: 0 } : { g: DIFICULDADES[k].g, xp: DIFICULDADES[k].xp }; }

  // ---------- motor da fase (canvas) ----------
  // Ação em silhueta com "peso" de golpe: meia-lua, tremor, pausa de impacto, tinta, inimigos voando e essências.
  // o.anim (opcional): folhas de animação do herói { andar: { url, n }, golpe: { url, n } } (quadros lado a lado,
  // virados para a direita, fundo transparente). Sem elas, usa o herói ilustrado (o.corpo) ou a silhueta.
  let aberto = null;
  const chefao0 = o => o.fase === FASES;
  function abrirFase(o) {
    if (aberto) aberto.fechar(true);
    const raiz = document.createElement('div'); raiz.className = 'lg-tela'; raiz.innerHTML = `
      <canvas class="lg-cv"></canvas>
      <div class="lg-hud">
        <div class="lg-heroi"><span class="lg-med ${o.corpo ? 'lg-crop' : ''}" ${o.corpo ? `style="background-image:url('${esc(o.corpo)}')"` : ''}>${o.corpo ? '' : o.avatar ? `<img src="${esc(o.avatar)}" alt="">` : '<b>?</b>'}</span><span class="lg-nv">${o.nivel}</span>
          <div class="lg-barras"><div class="lg-vida"><i></i><b>100%</b></div><div class="lg-furia"><i></i><b>0%</b></div></div></div>
        <div class="lg-prog"><i></i><span></span></div>
        <div class="lg-tempo">2:00</div>
        <button class="lg-pausa" type="button" aria-label="Pausar">❚❚</button>
      </div>
      <div class="lg-ctrl lg-esq"><button data-k="esq" aria-label="Esquerda">◀</button><button data-k="dir" aria-label="Direita">▶</button></div>
      <div class="lg-ctrl lg-dir">
        ${HABILIDADES.map((h, i) => `<button class="lg-hab lg-h${i}" data-k="h${i}" aria-label="${esc(h.nome)}" ${o.nivel < h.nivel ? 'data-trava="1"' : ''}><span>${o.nivel < h.nivel ? '🔒' : ['🌀', '✴️', '♨️', '🔥'][i]}</span><em></em></button>`).join('')}
        <button class="lg-b lg-dash" data-k="dash" aria-label="Investida">»</button>
        <button class="lg-b lg-pulo" data-k="pulo" aria-label="Pular">⤒</button>
        <button class="lg-b lg-atq" data-k="atq" aria-label="Atacar">⚔</button>
      </div>
      <div class="lg-msg" hidden></div>`;
    document.body.appendChild(raiz); document.body.classList.add('lg-aberto');
    if (chefao0(o)) { const pg = raiz.querySelector('.lg-prog'); if (pg) pg.style.visibility = 'hidden'; } // no chefão vale a barra grande do chefe
    const S = window.Som || null, som = (k, ...a) => { try { if (S && S[k]) S[k](...a); } catch (e) { /* sem som */ } };
    som('liga'); som('musica'); raiz.addEventListener('pointerdown', () => som('liga'), { passive: true });
    // Sem zoom durante a fase (no iPhone, dois toques rápidos no mesmo botão ampliam a página).
    const vp = document.querySelector('meta[name="viewport"]'), vpAntes = vp ? vp.getAttribute('content') : null;
    if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    const semZoom = e => { if (e.touches && e.touches.length > 1) e.preventDefault(); };
    const semGesto = e => e.preventDefault();
    let ultToque = 0; const semDuplo = e => { const t = Date.now(); if (t - ultToque < 400) e.preventDefault(); ultToque = t; };
    raiz.addEventListener('touchstart', semZoom, { passive: false }); raiz.addEventListener('touchend', semDuplo, { passive: false });
    document.addEventListener('gesturestart', semGesto, { passive: false }); raiz.addEventListener('dblclick', semGesto);
    try { if (raiz.requestFullscreen) raiz.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) { /* sem tela cheia */ }
    const cv = raiz.querySelector('canvas'), cx = cv.getContext('2d');
    let W = 0, H = 0, ESC = 1;
    const tamanho = () => { const r = raiz.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); ESC = H / 420; };
    tamanho(); window.addEventListener('resize', tamanho);

    // --- imagens do herói ---
    const vis = o.visual || VISUAIS[0];
    const carrega = url => new Promise(ok => { if (!url) return ok(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = url; });
    let sprite = null; const anim = {};
    // Herói com esqueleto (peças vetoriais + cabeça do avatar). Sem o módulo, volta às folhas/ilustração.
    const rigOp = { corpo: null, visual: vis, eq: o.atributos.eq }, rig = window.HeroiRig && o.rig !== false ? window.HeroiRig.criar(rigOp) : null;
    let dtq = 0;
    carrega(o.corpo).then(im => { sprite = im; rigOp.corpo = im; });
    if (o.perfil) carrega(o.perfil).then(im => { if (im) rigOp.perfil = im; });
    if (o.pecas) carrega(o.pecas).then(im => { if (im) rigOp.pecas = im; });
    for (const k of ['andar', 'golpe']) { const a = o.anim && o.anim[k]; if (a && a.url && a.n) carrega(a.url).then(im => { if (im) anim[k] = { im, n: a.n, fw: im.width / a.n, fh: im.height }; }); }

    // --- estado da luta ---
    const A = o.atributos, eq = A.eq, mundoI = o.mundoI || 0, fase = o.fase, chefao = fase === FASES;
    const dif = (1 + 0.12 * (fase - 1) + 0.35 * mundoI) * ((DIFICULDADES[o.dificuldade || 0] || DIFICULDADES[0]).forca);
    const COMP = chefao ? 1500 : 2300 + 180 * fase;
    const chao = () => H - 104 * ESC;
    const HH = 112; // altura do herói (unidades do mundo)
    const heroi = { x: 120, y: 0, vy: 0, dir: 1, vida: A.vida, vidaMax: A.vida, furia: 0, atq: 0, atqDur: 0.3, combo: 0, comboAte: 0, dash: 0, dashRec: 0, inv: 0, noChao: true, pulos: 0, gira: 0, anda: 0, rec: [0, 0, 0, 0], giro: 0, rastro: [], aereo: 0, aereoDur: 0.7, aereos: 0, agenda: [], desl: 0 };
    const inimigos = [], tiros = [], flechas = [], parts = [], textos = [], cortes = [], manchas = [], essencias = [], impactos = [], ondas = [], laminas = [];
    let idSeq = 0, relogio = 0;
    const TIPOS = {
      desgrenhado: { vida: 40, dano: 8, vel: 80, alc: 48, r: 26 },
      piolho: { vida: 18, dano: 5, vel: 165, alc: 30, r: 15 },
      tesoura: { vida: 26, dano: 7, vel: 120, alc: 42, r: 18, voa: true },
      arqueiro: { vida: 30, dano: 9, vel: 70, alc: 330, r: 20, longe: true },
      bruto: { vida: 150, dano: 16, vel: 48, alc: 70, r: 44, pesado: true },
    };
    const novo = (t, x) => { const b = TIPOS[t], vida = Math.round(b.vida * dif); return { id: idSeq++, t, x, y: 0, vida, vidaMax: vida, dano: Math.round(b.dano * dif), vel: b.vel, alc: b.alc, r: b.r, voa: !!b.voa, longe: !!b.longe, pesado: !!b.pesado, cd: 1 + Math.random(), golpe: 0, golpeDur: 0, dir: -1, hit: 0, acordado: false, fase: Math.random() * 6 }; };
    if (chefao) { const v = Math.round(480 * dif); inimigos.push({ id: idSeq++, etapa: 1, invul: 0, padrao: null, pt: 0, t: 'chefe', x: 950, y: 0, vida: v, vidaMax: v, dano: Math.round(15 * dif), vel: 62, alc: 100, r: 62, cd: 2, golpe: 0, golpeDur: 0, dir: -1, hit: 0, acordado: true, fase: 0, pesado: true }); for (let i = 0; i < 2 + mundoI; i++) inimigos.push(novo(i % 2 ? 'arqueiro' : 'piolho', 600 + i * 220));  setTimeout(() => som('chefe'), 700); }
    else {
      const n = Math.round(8 + 2 * fase + 3 * mundoI);
      for (let i = 0; i < n; i++) {
        let t = i % 5 === 4 ? 'tesoura' : i % 3 === 2 ? 'piolho' : 'desgrenhado';
        if (fase >= 2 && i % 6 === 5) t = 'arqueiro';
        if (fase >= 4 && i % 9 === 8) t = 'bruto';
        inimigos.push(novo(t, 460 + (COMP - 650) * (i / n) + Math.random() * 110));
      }
    }
    if (window.__lgTeste) window.__lg = { heroi, inimigos }; // só nos testes automáticos
    let tempo = TEMPO, fim = null, pausa = false, cam = 0, hits = 0, hitsAte = 0, ultimo = performance.now(), raf = 0;
    let lento = 0, zoom = 1, soco = 0, faixas = 0;
    let congela = 0, tremor = 0, vinheta = 0, clarao = 0, mortos = 0, coletadas = 0, melhorCombo = 0;
    const tecla = {};
    // --- controles ---
    const press = (k, v) => {
      if (fim || pausa) return;
      if (k === 'esq' || k === 'dir') { tecla[k] = v; return; }
      if (!v) return;
      if (k === 'atq') atacar();
      else if (k === 'pulo' && (heroi.noChao || heroi.pulos < 2)) { heroi.vy = heroi.noChao ? -560 : -500; if (!heroi.noChao) heroi.gira = 0.45; heroi.noChao = false; heroi.pulos++; poeira(heroi.x, 6); som('pulo'); }
      else if (k === 'dash' && heroi.dashRec <= 0) { heroi.dashIni = relogio; heroi.esqOk = false; heroi.dash = 0.2; heroi.dashRec = 0.8; heroi.inv = 0.28; tremor = Math.max(tremor, 3); som('investida'); }
      else if (k[0] === 'h') habilidade(Number(k[1]));
    };
    raiz.querySelectorAll('[data-k]').forEach(b => {
      const k = b.dataset.k;
      const on = e => { e.preventDefault(); b.classList.add('on'); press(k, true); }, off = e => { e.preventDefault(); b.classList.remove('on'); press(k, false); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    });
    const MAPA = { ArrowLeft: 'esq', a: 'esq', A: 'esq', ArrowRight: 'dir', d: 'dir', D: 'dir', j: 'atq', J: 'atq', ' ': 'atq', ArrowUp: 'pulo', w: 'pulo', W: 'pulo', k: 'pulo', K: 'pulo', l: 'dash', L: 'dash', Shift: 'dash', 1: 'h0', 2: 'h1', 3: 'h2', 4: 'h3' };
    const kd = e => { if (e.key === 'Escape') { alternaPausa(); return; } const k = MAPA[e.key]; if (k) { e.preventDefault(); if (!e.repeat) press(k, true); } };
    const ku = e => { const k = MAPA[e.key]; if (k) press(k, false); };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    raiz.querySelector('.lg-pausa').addEventListener('click', () => alternaPausa());
    const msg = raiz.querySelector('.lg-msg');
    function alternaPausa() {
      if (fim) return; pausa = !pausa;
      if (pausa) { msg.hidden = false; msg.innerHTML = `<div class="lg-caixa"><h3>Pausado</h3><p>${esc(o.titulo)}</p><div class="lg-bts"><button type="button" data-a="voltar">Continuar</button><button type="button" data-a="sair" class="lg-sec">Sair da fase</button><button type="button" data-a="som" class="lg-sec">${S && S.mudo() ? '🔇 Som desligado' : '🔊 Som ligado'}</button></div></div>`; }
      else { msg.hidden = true; ultimo = performance.now(); }
    }
    msg.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'som') { if (S) { S.mudo(!S.mudo()); if (!S.mudo()) { S.liga(); } a.textContent = S.mudo() ? '🔇 Som desligado' : '🔊 Som ligado'; } return; }
      if (a.dataset.a === 'voltar') alternaPausa(); else if (a.dataset.a === 'sair') { if (!fim) terminar(false, true); else fechar(); }
      else if (a.dataset.a === 'prox') { fechar(); o.proxima && o.proxima(); } else if (a.dataset.a === 'mapa') fechar();
      else if (a.dataset.a === 'nivel') mostraNivel();
    });

    // --- efeitos ---
    const rnd = (a, b) => a + Math.random() * (b - a);
    function tinta(x, y, n, forca, cores) {
      for (let i = 0; i < n; i++) { const c = cores[i % cores.length]; parts.push({ x, y, vx: rnd(-1, 1) * forca, vy: -rnd(0.2, 1) * forca, v: rnd(0.4, 0.9), c, r: rnd(2, 5.5), tinta: true }); }
      if (Math.random() < 0.7) manchas.push({ x: x + rnd(-30, 30), r: rnd(10, 26), c: cores[0], v: 6 });
      if (manchas.length > 40) manchas.shift();
    }
    function poeira(x, n) { for (let i = 0; i < n; i++) parts.push({ x: x + rnd(-14, 14), y: -2, vx: rnd(-80, 80), vy: -rnd(20, 90), v: 0.45, c: 'rgba(180,200,195,.45)', r: rnd(2, 4) }); }
    function impacto(forte) { congela = Math.max(congela, forte ? 0.085 : 0.045); tremor = Math.max(tremor, forte ? 9 : 5); }

    // --- combate ---
    const critou = () => Math.random() * 100 < A.crit;
    function dano(e, v, empurra, forte) {
      if (e.morto) return;
      if (e.invul > 0) { tinta(e.x, e.y - e.r * 1.4, 4, 220, ['#f4f4f4']); tremor = Math.max(tremor, 2); return; }
      const c = critou(), joelho = e.joelho > 0, d = Math.round(v * (c ? 2 : 1) * (joelho ? 1.5 : 1) * (0.9 + Math.random() * 0.2));
      e.vida -= d; e.hit = 0.16; e.ultForte = !!(forte || c);
      // recuo (desliza para trás e freia), atordoa os leves e quebra a guarda dos pesados
      e.kb = empurra * (forte || c ? 420 : 230) * (e.pesado ? 0.3 : 1);
      if (!e.pesado) { e.atord = forte || c ? 0.6 : 0.34; e.golpe = 0; if (!e.voa) e.vy = forte || c ? -430 : -140; }
      else if (!joelho) {
        e.postura = (e.postura || 0) + (forte ? 30 : c ? 22 : 11);
        if (e.postura >= (e.t === 'chefe' ? 170 : 70)) { e.postura = 0; e.joelho = e.t === 'chefe' ? 1.6 : 1.3; e.golpe = 0; e.padrao = null; textos.push({ x: e.x, y: e.y - e.r * 2.6, t: 'GUARDA QUEBRADA!', c: '#ffd23f', v: 1.1, g: true }); som('quebra'); lento = Math.max(lento, 0.25); }
      }
      textos.push({ x: e.x + rnd(-10, 10), y: e.y - e.r * 2 - 14, t: '-' + d, c: c ? '#ffd23f' : '#ff5a3c', v: 0.9, g: c, dano: true });
      tinta(e.x, e.y - e.r, c ? 14 : 8, c ? 420 : 300, ['#08080a', '#f4f4f4', '#9b0f14']);
      const iy = e.voa ? e.y - 20 : e.y - e.r * (e.pesado ? 1.6 : 1.3);
      impactos.push({ x: e.x - empurra * e.r * 0.3, y: iy, t: 0, forte: c || forte, rot: Math.random() * 3 });
      for (let k = 0; k < (c || forte ? 12 : 7); k++) { const a = rnd(-1.2, 1.2) + (empurra > 0 ? 0 : Math.PI); parts.push({ x: e.x - empurra * e.r * 0.3, y: iy, vx: Math.cos(a) * rnd(380, 760), vy: Math.sin(a) * rnd(380, 760) - 120, v: rnd(0.12, 0.26), c: k % 3 ? '#fff6d0' : vis.brilho, r: 1.6, faisca: true }); }
      heroi.furia = Math.min(100, heroi.furia + 4); hits++; hitsAte = 1.8; melhorCombo = Math.max(melhorCombo, hits);
      impacto(c || forte); som('acerto', c, forte || e.pesado);
      if (e.vida <= 0) morreu(e, empurra);
    }
    function morreu(e, empurra) {
      e.morto = true; mortos++; som('morte', e.pesado || e.t === 'chefe'); heroi.furia = Math.min(100, heroi.furia + 8);
      e.voo = { vx: (empurra || 1) * rnd(320, 560) * (e.pesado ? 0.5 : 1), vy: -rnd(320, 520) * (e.pesado ? 0.6 : 1), rot: 0, vr: rnd(-12, 12), t: 0 };
      // golpe forte, crítico, final do combo ou no ar: o monstro se parte ao meio em tinta
      if (e.ultForte || heroi.combo === 4 || heroi.aereo > 0 || e.t === 'chefe' || Math.random() < 0.35) { e.partido = { ang: rnd(-0.7, 0.7) }; e.voo = { vx: (empurra || 1) * 110, vy: -160, rot: 0, vr: 0, t: 0 }; tinta(e.x, e.y - e.r, 26, 560, ['#08080a', '#08080a', '#9b0f14', '#f4f4f4']); }
      tinta(e.x, e.y - e.r, 22, 460, ['#08080a', '#9b0f14', '#f4f4f4', '#39ffb0']);
      const n = e.t === 'chefe' ? 12 : e.pesado ? 4 : 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) essencias.push({ x: e.x, y: e.y - e.r, vx: rnd(-160, 160), vy: -rnd(260, 420), t: 0 });
      tremor = Math.max(tremor, e.pesado ? 12 : 7);
      const vivos = inimigos.filter(x => !x.morto).length;
      if (e.t === 'chefe' || !vivos || (heroi.combo === 4 && heroi.atq > 0) || heroi.aereo > 0) { lento = Math.max(lento, e.t === 'chefe' || !vivos ? 0.9 : 0.32); soco = Math.max(soco, 0.08); }
    }
    // Combo de 5 golpes: diagonal (ou revés), subindo (ou rasteira), giro de 360° (acerta em volta, 2x), estocada e golpe final saltando.
    // No ar: mortal girando com a espada (acerta em volta, 2x). Durante a investida: estocada em disparada.
    const GOLPE = [
      { dur: 0.4, alc: 0, mult: 1, avanco: 34, corte: { dur: 0.2 } },
      { dur: 0.4, alc: 0, mult: 1.1, avanco: 28, corte: { dur: 0.2, virado: true } },
      { dur: 0.52, alc: 12, mult: 0.85, avanco: 24, corte: { dur: 0.36, circulo: true, segue: true }, segundo: 0.3, roda: true },
      { dur: 0.44, alc: 46, mult: 1.35, avanco: 62, corte: { dur: 0.22, estocada: true } },
      { dur: 0.6, alc: 26, mult: 2.1, avanco: 52, corte: { dur: 0.32, grande: true }, pesado: true },
    ];
    function acerta(alc, mult, forte, roda) {
      let acertou = false;
      for (const e of inimigos) {
        if (e.morto) continue;
        const ey = e.voa ? -100 : e.y, perto = roda ? Math.hypot(e.x - heroi.x, ey - (heroi.y - 50)) < alc + e.r : Math.abs(ey - heroi.y) < 150 && (e.x - heroi.x) * heroi.dir > -24 && Math.abs(e.x - heroi.x) < alc + e.r;
        if (perto) { dano(e, A.atq * mult, roda ? (Math.sign(e.x - heroi.x) || heroi.dir) : heroi.dir, forte); acertou = true; }
      }
      for (const f of flechas) if (f.v > 0 && (roda || (f.x - heroi.x) * heroi.dir > -10) && Math.abs(f.x - heroi.x) < alc) { f.v = 0; tinta(f.x, -60, 5, 200, ['#f4f4f4']); }
      for (const l of laminas) if (l.v > 0 && (roda || (l.x - heroi.x) * heroi.dir > -10) && Math.abs(l.x - heroi.x) < alc && Math.abs(l.y - (heroi.y - 55)) < 110) { l.v = 0; tinta(l.x, l.y, 6, 240, ['#f4f4f4', '#c8ccd2']); som('acerto', false, false); }
      if (!acertou) tremor = Math.max(tremor, 1.5);
      return acertou;
    }
    function atacar() {
      const base = eq.arma.forma === 'foice' ? 118 : eq.arma.forma === 'maquina' ? 104 : 92;
      if (!heroi.noChao && rig) {
        if (heroi.aereo > 0 || heroi.aereos >= 2) return;
        som('redemoinho'); heroi.aereos++; heroi.aereo = heroi.aereoDur = 0.7; heroi.vy = Math.min(heroi.vy, -300); heroi.atq = 0; heroi.desl = heroi.dir * 260;
        acerta(120, 1, false, true);
        heroi.agenda.push({ t: 0.22, f: () => acerta(120, 1, false, true) }, { t: 0.44, f: () => acerta(130, 1.3, true, true) });
        return;
      }
      if (heroi.atq > heroi.atqDur * 0.45) return;
      if (heroi.dash > 0 && rig) { // investida + estocada
        heroi.combo = 3; heroi.comboAte = 0.8; heroi.atqDur = heroi.atq = 0.4; heroi.desl = heroi.dir * 700; som('corte', true);
        cortes.push({ x: heroi.x + heroi.dir * 30, y: heroi.y - HH * 0.5, dir: heroi.dir, R: base + 70, t: 0, dur: 0.24, estocada: true });
        acerta(base + 70, 1.6, true); return;
      }
      const n = rig ? GOLPE.length : 3;
      heroi.combo = heroi.comboAte > 0 ? (heroi.combo + 1) % n : 0; heroi.comboAte = rig || anim.golpe ? 0.8 : 0.65;
      const G = rig ? GOLPE[heroi.combo] : heroi.combo === 2 ? GOLPE[4] : GOLPE[heroi.combo];
      heroi.atqDur = rig ? G.dur : anim.golpe ? (heroi.combo === 2 ? 0.5 : 0.42) : (heroi.combo === 2 ? 0.38 : 0.28); heroi.atq = heroi.atqDur;
      const alc = base + G.alc;
      const corta = () => {
        som('corte', !!G.pesado);
        if (rig) heroi.desl = heroi.dir * G.avanco * 11; else heroi.x += heroi.dir * G.avanco; // desliza e freia
        if (!rig || G.corte.circulo || G.corte.estocada) cortes.push(Object.assign({ x: heroi.x + heroi.dir * 30, y: heroi.y - HH * 0.5, dir: heroi.dir, R: alc, t: 0 }, G.corte));
        acerta(alc + (rig ? 14 : 0), G.mult, !!G.pesado, !!G.roda);
      };
      if (rig) heroi.agenda.push({ t: heroi.atqDur * 0.31, f: corta }); else corta();
      if (G.segundo) heroi.agenda.push({ t: G.segundo, f: () => { if (!G.roda) cortes.push({ x: heroi.x + heroi.dir * 30, y: heroi.y - HH * 0.5, dir: heroi.dir, R: alc, t: 0, dur: 0.18, virado: true }); acerta(alc, G.mult, false, !!G.roda); } });
      if (G.pesado) soco = Math.max(soco, 0.06);
      if (eq.arma.forma === 'maquina') for (let i = 0; i < 5; i++) parts.push({ x: heroi.x + heroi.dir * 60, y: heroi.y - 55, vx: heroi.dir * 220 + rnd(-60, 60), vy: rnd(-120, 120), v: 0.25, c: '#7fd3ff', r: 2 });
    }
    function habilidade(i) {
      const h = HABILIDADES[i]; if (!h || o.nivel < h.nivel || heroi.rec[i] > 0) return;
      if (h.id === 'furia') {
        if (heroi.furia < 100) { textos.push({ x: heroi.x, y: heroi.y - 140, t: 'Fúria incompleta', c: '#9aa', v: 0.8 }); return; }
        heroi.furia = 0; clarao = 1; congela = 0.16; tremor = 18; som('furia');
        cortes.push({ x: heroi.x + heroi.dir * 120, y: heroi.y - HH * 0.6, dir: heroi.dir, R: 300, t: 0, dur: 0.45, grande: true, lua: true });
        for (const e of inimigos) if (!e.morto && Math.abs(e.x - heroi.x) < 520) dano(e, A.atq * 6, Math.sign(e.x - heroi.x) || 1, true);
        textos.push({ x: heroi.x, y: heroi.y - 160, t: 'FÚRIA DO DEGRADÊ!', c: vis.brilho, v: 1.3, g: true }); return;
      }
      heroi.rec[i] = h.recarga; som('habilidade');
      if (h.id === 'giro') { heroi.giro = 0.5; cortes.push({ x: heroi.x, y: heroi.y - HH * 0.5, dir: 1, R: 150, t: 0, dur: 0.5, circulo: true }); for (const e of inimigos) if (!e.morto && Math.abs(e.x - heroi.x) < 160 && Math.abs((e.voa ? -100 : e.y) - heroi.y) < 140) dano(e, A.atq * 2.2, Math.sign(e.x - heroi.x) || 1, true); }
      else if (h.id === 'rajada') for (let k = 0; k < 3; k++) tiros.push({ x: heroi.x + heroi.dir * 30, y: heroi.y - 58 - k * 16 + 16, vx: heroi.dir * (620 + k * 50), v: 1.1, d: A.atq * 1.4 });
      else if (h.id === 'toalha') { const c = Math.round(heroi.vidaMax * 0.35); heroi.vida = Math.min(heroi.vidaMax, heroi.vida + c); textos.push({ x: heroi.x, y: heroi.y - 140, t: '+' + c, c: '#5dff9a', v: 1 }); for (let k = 0; k < 28; k++) parts.push({ x: heroi.x + rnd(-40, 40), y: heroi.y - rnd(0, 110), vx: 0, vy: -90, v: 0.9, c: '#f4f4f4', r: 3 }); }
    }
    // ---------- chefe: padrões de ataque avisados e 3 fases ----------
    // Padrões: golpe (corpo a corpo comum), investida (linha vermelha no chão, depois dispara), salto (marca no chão,
    // cai com onda de choque dos dois lados: pule!) e tesouras (arremessa lâminas em arco: corte ou desvie).
    // Fase 2 (vida < 66%): mais rápido e chama reforços. Fase 3 (vida < 33%): aura de fúria, ondas maiores e mais lâminas.
    function chefeIA(e, dt, dx, dist) {
      const fr = e.vida / e.vidaMax;
      if (e.etapa < 3 && fr < (e.etapa === 1 ? 0.66 : 0.33)) {
        e.etapa++; e.invul = 1.5; e.padrao = null; e.golpe = 0; tremor = 16; clarao = 0.35; lento = Math.max(lento, 0.4); som('chefe');
        textos.push({ x: e.x, y: e.y - 220, t: e.etapa === 2 ? 'FASE 2 · O REI SE ENFURECE' : 'FASE FINAL · FÚRIA DO DESLEIXO', c: e.etapa === 2 ? '#ffb347' : '#ff4b3a', v: 1.8, g: true });
        for (let i = 0; i < 2; i++) { const m = novo(e.etapa === 2 ? 'piolho' : 'desgrenhado', e.x + (i ? 260 : -260)); m.acordado = true; m.vy = -300; inimigos.push(m); }
        e.vel *= 1.25;
        return true;
      }
      if (e.invul > 0) return true;
      const vel = e.etapa === 3 ? 1.35 : e.etapa === 2 ? 1.15 : 1;
      if (!e.padrao) {
        e.cd -= dt * vel;
        if (e.golpe > 0) return false; // golpe comum em andamento (lógica normal)
        if (e.cd > 0) return false;
        const op = [['golpe', 4], ['investida', 3], ['tesouras', 2], ...(e.etapa >= 2 ? [['salto', 3]] : [])].filter(([k]) => !(k === 'golpe' && dist > 260));
        let r = Math.random() * op.reduce((a, o) => a + o[1], 0), esc = op[0][0]; for (const [k, w] of op) { if ((r -= w) <= 0) { esc = k; break; } }
        if (esc === 'golpe') { e.cd = 0; return false; }
        e.padrao = esc; e.pt = 0; e.dir = Math.sign(dx) || e.dir;
        if (esc === 'investida') { e.alvoDir = e.dir; som('aviso'); }
        if (esc === 'salto') { e.saltoX = heroi.x; e.saltoDe = e.x; som('aviso'); }
        if (esc === 'tesouras') som('aviso');
      }
      e.pt += dt * vel;
      if (e.padrao === 'investida') {
        if (e.pt < 0.8) return true; // aviso: agacha tremendo, linha vermelha no chão
        if (e.pt < 1.5) { e.x += e.alvoDir * 980 * dt * vel; if (Math.abs(heroi.x - e.x) < e.r + 20 && heroi.y > -70 && !e.bateuInv) { e.bateuInv = true; recebe(Math.round(e.dano * 1.3), e.alvoDir); } if (e.x < 60 || e.x > COMP + 40) e.pt = 1.5; if (Math.random() < 0.5) poeira(e.x, 2); return true; }
        if (e.pt < 2.1) return true; // freia cansado: janela para bater
        e.padrao = null; e.bateuInv = false; e.cd = 1.2; return true;
      }
      if (e.padrao === 'salto') {
        if (e.pt < 0.45) return true; // agacha
        if (e.pt < 1.25) { const k = (e.pt - 0.45) / 0.8; e.x = e.saltoDe + (e.saltoX - e.saltoDe) * k; e.y = -Math.sin(k * Math.PI) * 260; e.noAr = true; return true; }
        if (e.noAr) { e.noAr = false; e.y = 0; tremor = 20; clarao = 0.2; som('morte', true); poeira(e.x, 20);
          if (Math.abs(heroi.x - e.x) < e.r + 30 && heroi.y > -60) recebe(Math.round(e.dano * 1.4), Math.sign(heroi.x - e.x) || 1);
          for (const lado of [-1, 1]) ondas.push({ x: e.x, dir: lado, vel: e.etapa === 3 ? 620 : 500, alcance: e.etapa === 3 ? 700 : 480, t: 0, d: e.dano, alt: 34 }); }
        if (e.pt < 1.9) return true;
        e.padrao = null; e.cd = 1.3; return true;
      }
      if (e.padrao === 'tesouras') {
        const n = e.etapa === 3 ? 5 : 3;
        if (e.pt >= 0.55 && !e.jogou) { e.jogou = true; for (let i = 0; i < n; i++) { const t = (Math.abs(dx) + 40) / 520; laminas.push({ x: e.x + e.dir * 30, y: -170, vx: e.dir * (360 + i * 70), vy: -260 - i * 40, v: 3, t: 0, d: Math.round(e.dano * 0.7) }); void t; } som('corte', true); }
        if (e.pt < 1.2) return true;
        e.padrao = null; e.jogou = false; e.cd = 1.2; return true;
      }
      e.padrao = null; return false;
    }
    // golpe chegando no herói: investida no tempo certo = esquiva perfeita (câmera lenta, fúria e um contra-ataque grátis)
    function recebe(d, dir) {
      if (heroi.dash > 0 || (heroi.inv > 0 && relogio - (heroi.dashIni || -9) < 0.35)) {
        if (!heroi.esqOk) { heroi.esqOk = true; lento = Math.max(lento, 0.55); heroi.furia = Math.min(100, heroi.furia + 15); clarao = Math.max(clarao, 0.25); heroi.dashRec = 0;
          textos.push({ x: heroi.x, y: heroi.y - 150, t: 'ESQUIVA PERFEITA!', c: '#7fffd4', v: 1.1, g: true }); som('esquiva'); }
        return;
      }
      feriu(d, dir);
    }
    function feriu(d, dir) {
      if (heroi.inv > 0 || fim) return;
      som('dano'); heroi.vida -= d; heroi.inv = 0.6; heroi.x += dir * 46; vinheta = 1; tremor = Math.max(tremor, 8);
      textos.push({ x: heroi.x, y: heroi.y - 130, t: '-' + d, c: '#ff3030', v: 0.8, g: true });
      tinta(heroi.x, heroi.y - 60, 8, 260, ['#9b0f14', '#08080a']);
      if (heroi.vida <= 0) { heroi.vida = 0; terminar(false); }
    }

    // --- laço ---
    function passo(dt) {
      if (!fim) { tempo -= dt; if (tempo <= 0) { tempo = 0; terminar(false); } }
      const G = 1550, vel = 270 * (1 + A.vel / 100) * (heroi.dash > 0 ? 3.4 : 1);
      const mv = (tecla.dir ? 1 : 0) - (tecla.esq ? 1 : 0);
      if (mv && heroi.atq <= 0) heroi.dir = mv;
      if (heroi.dash > 0) heroi.x += heroi.dir * vel * dt; else if (mv && heroi.atq < heroi.atqDur * 0.4) heroi.x += mv * vel * dt;
      if (heroi.desl) { heroi.x += heroi.desl * dt; heroi.desl *= Math.exp(-11 * dt); if (Math.abs(heroi.desl) < 8) heroi.desl = 0; }
      heroi.anda = mv && heroi.noChao && heroi.atq <= 0 ? heroi.anda + dt * 11 : 0;
      if (heroi.dash > 0 || (mv && !heroi.noChao)) { heroi.rastro.push({ x: heroi.x, y: heroi.y, t: 0.22, dir: heroi.dir }); }
      heroi.x = Math.max(40, Math.min(COMP + 60, heroi.x));
      const antesChao = heroi.noChao;
      heroi.vy += G * dt; heroi.y += heroi.vy * dt; if (heroi.y >= 0) { heroi.y = 0; heroi.vy = 0; heroi.noChao = true; heroi.pulos = 0; heroi.aereos = 0; if (!antesChao) { poeira(heroi.x, 8); som('pouso'); if (heroi.aereo > 0) { heroi.aereo = 0; tremor = Math.max(tremor, 6); poeira(heroi.x, 14); } } }
      for (const k of ['atq', 'comboAte', 'dash', 'dashRec', 'inv', 'giro', 'gira', 'aereo']) heroi[k] = Math.max(0, heroi[k] - dt);
      for (const g of heroi.agenda) { g.t -= dt; if (g.t <= 0 && !g.ok) { g.ok = true; g.f(); } } heroi.agenda = heroi.agenda.filter(g => !g.ok);
      heroi.rec = heroi.rec.map(r => Math.max(0, r - dt)); hitsAte = Math.max(0, hitsAte - dt); if (!hitsAte) hits = 0;
      for (const r of heroi.rastro) r.t -= dt; heroi.rastro = heroi.rastro.filter(r => r.t > 0).slice(-8);
      for (const e of inimigos) {
        if (e.morto) { if (e.voo) { e.voo.t += dt; e.x += e.voo.vx * dt; e.y += e.voo.vy * dt; e.voo.vy += 1300 * dt; e.voo.rot += e.voo.vr * dt; if (e.y > 0 && e.voo.vy > 0) { e.y = 0; e.voo.vy *= -0.3; e.voo.vx *= 0.5; } } continue; }
        e.hit = Math.max(0, e.hit - dt); e.fase += dt;
        for (const k of ['atord', 'joelho', 'invul']) if (e[k] > 0) e[k] = Math.max(0, e[k] - dt);
        if (e.kb) { e.x += e.kb * dt; e.kb *= Math.exp(-9 * dt); if (Math.abs(e.kb) < 6) e.kb = 0; }
        if (e.vy) { e.y += e.vy * dt; e.vy += 1400 * dt; if (e.y >= 0) { e.y = 0; if (e.vy > 300) poeira(e.x, 5); e.vy = 0; } }
        const dx = heroi.x - e.x, dist = Math.abs(dx);
        if (!e.acordado && dist < W / ESC * 0.85) e.acordado = true;
        if (!e.acordado) continue;
        if (e.atord > 0 || e.joelho > 0) continue; // atordoado ou de joelhos: não age
        if (e.t === 'chefe' && chefeIA(e, dt, dx, dist)) continue;
        if (e.golpe <= 0) e.dir = Math.sign(dx) || e.dir;
        if (e.voa) e.y = -95 - Math.sin(e.fase * 2) * 30;
        if (e.golpe > 0) {
          e.golpe -= dt;
          if (e.golpe <= 0) {
            if (e.longe) flechas.push({ x: e.x + e.dir * 18, y: -62, vx: e.dir * 430, v: 2, d: e.dano });
            else {
              if (Math.abs(heroi.x - e.x) < e.alc + 22 && Math.abs(heroi.y - (e.voa ? 0 : e.y)) < (e.pesado ? 120 : 95)) recebe(e.dano, e.dir);
              if (e.pesado) { tremor = Math.max(tremor, 12); poeira(e.x + e.dir * e.alc, 10); for (const lado of [-1, 1]) ondas.push({ x: e.x + e.dir * e.alc * 0.8, dir: lado, vel: 430, alcance: 190, t: 0, d: Math.round(e.dano * 0.6), alt: 26 }); }
            }
          }
          continue;
        }
        e.cd -= dt;
        if (e.longe) { const quer = dist < 230 ? -1 : dist > 380 ? 1 : 0; e.x += quer * e.dir * e.vel * dt; if (e.cd <= 0 && dist < 520) { e.golpe = e.golpeDur = 0.55; e.cd = 2 + Math.random(); } continue; }
        // cerco: cada um escolhe um lado do herói; se o lado está cheio, o mais distante passa para o outro lado
        if (!e.voa && !e.pesado) {
          e.flt = (e.flt || 0) - dt;
          if (e.lado == null || e.flt <= 0) {
            e.flt = 1 + Math.random(); const meu = Math.sign(e.x - heroi.x) || 1;
            const mesmo = inimigos.filter(o => !o.morto && o.acordado && !o.voa && !o.longe && !o.pesado && Math.sign(o.x - heroi.x) === meu && Math.abs(o.x - heroi.x) < 260);
            const outro = inimigos.filter(o => !o.morto && o.acordado && !o.voa && !o.longe && !o.pesado && Math.sign(o.x - heroi.x) === -meu && Math.abs(o.x - heroi.x) < 260).length;
            const longe = mesmo.sort((a, b) => Math.abs(b.x - heroi.x) - Math.abs(a.x - heroi.x))[0];
            e.lado = mesmo.length >= 2 && outro === 0 && longe === e ? -meu : meu;
            if (e.lado !== meu && heroi.noChao) e.vy = -460; // pula por cima para cercar
          }
        }
        const alvoX = e.lado != null && !e.voa && !e.pesado ? heroi.x + e.lado * e.alc * 0.85 : null;
        const vez = e.t === 'chefe' || e.voa || inimigos.filter(o => !o.morto && o.golpe > 0 && !o.longe && o !== e).length < 2; // no máximo 2 atacando juntos
        if (alvoX != null && Math.abs(alvoX - e.x) > 8 && dist > e.alc * 0.7) e.x += Math.sign(alvoX - e.x) * e.vel * dt * (e.hit ? 0.2 : 1);
        else if (alvoX == null && dist > e.alc) e.x += e.dir * e.vel * dt * (e.hit ? 0.2 : 1);
        if (dist <= e.alc + 4 && e.cd <= 0 && vez) { e.golpe = e.golpeDur = e.t === 'chefe' ? 0.7 : e.pesado ? 0.85 : 0.48; e.cd = e.t === 'chefe' ? 1.4 : e.pesado ? 2 : 1.2 + Math.random(); } // golpe com aviso (dá tempo de esquivar)
      }
      for (const f of flechas) { f.x += f.vx * dt; f.v -= dt; if (f.v > 0 && Math.abs(f.x - heroi.x) < 18 && heroi.y > -70) { f.v = 0; recebe(f.d, Math.sign(f.vx)); } }
      for (const t of tiros) { t.x += t.vx * dt; t.v -= dt; for (const e of inimigos) if (!e.morto && t.v > 0 && Math.abs(e.x - t.x) < e.r + 16) { dano(e, t.d, Math.sign(t.vx)); t.v = 0; } }
      for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.tinta ? 900 : 700) * dt; p.v -= dt; if (p.tinta && p.y > 0) { p.y = 0; p.vx *= 0.3; p.vy = 0; } }
      for (const t of textos) { t.y -= (t.dano ? 70 : 45) * dt; t.v -= dt; }
      for (const c of cortes) { c.t += dt; if (c.segue) { c.x = heroi.x; c.y = heroi.y - HH * 0.5; } }
      for (const m of impactos) m.t += dt; for (let i = impactos.length - 1; i >= 0; i--) if (impactos[i].t > 0.22) impactos.splice(i, 1);
      for (const m of manchas) m.v -= dt;
      for (const s of essencias) {
        s.t += dt;
        if (s.t < 0.45) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 1300 * dt; if (s.y > -8) { s.y = -8; s.vy *= -0.45; s.vx *= 0.6; } }
        else { const ax = heroi.x - s.x, ay = (heroi.y - 55) - s.y, d = Math.hypot(ax, ay) || 1, sp = 420 + s.t * 600; s.x += ax / d * sp * dt; s.y += ay / d * sp * dt; if (d < 24) { s.pegou = true; coletadas++; if (coletadas % 2) som('moeda'); heroi.furia = Math.min(100, heroi.furia + 2); textos.push({ x: heroi.x + rnd(-14, 14), y: heroi.y - 120, t: '+1', c: '#ffd23f', v: 0.5 }); } }
      }
      for (let i = essencias.length - 1; i >= 0; i--) if (essencias[i].pegou) essencias.splice(i, 1);
      relogio += dt;
      for (const o of ondas) { o.t += dt; o.x += o.dir * o.vel * dt; o.alcance -= o.vel * dt; if (!o.bateu && Math.abs(o.x - heroi.x) < 26 && heroi.y > -o.alt) { o.bateu = true; recebe(o.d, o.dir); } }
      for (let i = ondas.length - 1; i >= 0; i--) if (ondas[i].alcance <= 0) ondas.splice(i, 1);
      for (const l of laminas) { l.t += dt; l.x += l.vx * dt; l.y += l.vy * dt; l.vy += 520 * dt; if (l.y > -8) { l.y = -8; l.vy *= -0.3; l.vx *= 0.5; } if (l.v > 0 && Math.abs(l.x - heroi.x) < 22 && Math.abs(l.y - (heroi.y - 55)) < 50) { l.v = 0; recebe(l.d, Math.sign(l.vx)); } l.v -= dt; }
      for (let i = laminas.length - 1; i >= 0; i--) if (laminas[i].v <= 0) laminas.splice(i, 1);
      prune(tiros); prune(parts); prune(textos); prune(flechas); prune(manchas);
      for (let i = cortes.length - 1; i >= 0; i--) if (cortes[i].t > cortes[i].dur) cortes.splice(i, 1);
      tremor = Math.max(0, tremor - dt * 40); vinheta = Math.max(hits >= 5 ? 0.35 + Math.sin(performance.now() / 120) * 0.12 : 0, vinheta - dt * 1.6); clarao = Math.max(0, clarao - dt * 3);
      if (!fim && (chefao ? inimigos[0].morto : heroi.x >= COMP - 10 && inimigos.filter(e => !e.morto).length <= Math.floor(inimigos.length * 0.15))) terminar(true);
      if (!fim && !chefao && heroi.x >= COMP - 10) { const vivos = inimigos.filter(e => !e.morto).length; if (vivos && Math.random() < 0.05) textos.push({ x: heroi.x, y: heroi.y - 150, t: `Derrote os monstros (${vivos})`, c: '#cfe', v: 0.6 }); }
      cam += ((heroi.x - W / ESC * 0.36) - cam) * Math.min(1, dt * 6); cam = Math.max(0, Math.min(COMP + 220 - W / ESC, cam));
    }
    const prune = l => { for (let i = l.length - 1; i >= 0; i--) if (l[i].v <= 0) l.splice(i, 1); };

    // --- cenário: castelo gótico com névoa, ponte com caveiras e correntes, portal ---
    const T = o.tons || ['#1b2a2b', '#3f6b63'];
    const hashR = (i, s) => Math.abs(Math.sin((i + s) * 12.9898) * 43758.5453) % 1;
    function torre(x, base, h, w, cor) {
      cx.fillStyle = cor; cx.fillRect(x, base - h, w, h + 400);
      cx.beginPath(); cx.moveTo(x - w * 0.15, base - h); cx.lineTo(x + w / 2, base - h - w * 1.6); cx.lineTo(x + w * 1.15, base - h); cx.fill();
    }
    function fundo() {
      const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, T[0]); g.addColorStop(0.55, T[1] + '99'); g.addColorStop(1, '#07080a'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
      const lx = W * 0.72 - cam * ESC * 0.03, ly = H * 0.22; const lg = cx.createRadialGradient(lx, ly, 10, lx, ly, 160 * ESC); lg.addColorStop(0, 'rgba(235,245,240,.35)'); lg.addColorStop(1, 'rgba(235,245,240,0)'); cx.fillStyle = lg; cx.fillRect(0, 0, W, H);
      cx.fillStyle = 'rgba(235,245,240,.22)'; cx.beginPath(); cx.arc(lx, ly, 48 * ESC, 0, 7); cx.fill();
      { const t = performance.now() / 1000; cx.save(); cx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 6; k++) { const a = 1.75 + (k - 2.5) * 0.17 + Math.sin(t * 0.25 + k) * 0.03, w = 0.035 + (k % 3) * 0.012, L = H * 1.3; cx.fillStyle = `rgba(200,235,230,${0.035 + (k % 2) * 0.02})`; cx.beginPath(); cx.moveTo(lx, ly); cx.lineTo(lx + Math.cos(a - w) * L, ly + Math.sin(a - w) * L); cx.lineTo(lx + Math.cos(a + w) * L, ly + Math.sin(a + w) * L); cx.closePath(); cx.fill(); }
        cx.restore(); }
      // camadas do castelo (longe → perto)
      for (const [par, cor, base, sem, esp] of [[0.08, '#2a3a3c', 0.62, 3, 190], [0.2, '#1c2729', 0.7, 11, 150], [0.38, '#111819', 0.8, 19, 120]]) {
        const passo = esp * ESC, off = -(cam * ESC * par) % passo, i0 = Math.floor(cam * par / esp);
        for (let k = -1, x = off - passo; x < W + passo; x += passo, k++) {
          const r = hashR(i0 + k, sem), r2 = hashR(i0 + k, sem + 7), y = H * base;
          torre(x, y, (50 + r * 160) * ESC, (18 + r2 * 16) * ESC, cor);
          if (r2 > 0.4) torre(x + passo * 0.45, y, (30 + r2 * 90) * ESC, (12 + r * 10) * ESC, cor);
          cx.fillRect(x - passo * 0.1, y - 26 * ESC, passo * 1.2, 400);
          if (par > 0.15) for (let j = 0; j < 3; j++) if (hashR(i0 + k, sem + j * 3) > 0.45) { cx.fillStyle = `rgba(255,190,90,${0.25 + par * 0.4})`; cx.fillRect(x + (4 + j * 9) * ESC, y - (40 + j * 22 + r * 40) * ESC, 4 * ESC, 7 * ESC); cx.fillStyle = cor; }
        }
        const n = cx.createLinearGradient(0, H * base - 80 * ESC, 0, H * base + 20 * ESC); n.addColorStop(0, 'rgba(170,200,195,0)'); n.addColorStop(1, `rgba(170,200,195,${0.12 + par * 0.15})`); cx.fillStyle = n; cx.fillRect(0, H * base - 80 * ESC, W, 100 * ESC);
      }
      // névoa que passa
      const t = performance.now() / 1000;
      for (let k = 0; k < 4; k++) { const x = ((k * 340 - cam * 0.5 * ESC - t * 18 * (k + 1)) % (W + 600)) + W + 300; cx.fillStyle = 'rgba(200,220,215,.05)'; cx.beginPath(); cx.ellipse(x % (W + 600) - 300, H * (0.55 + k * 0.06), 260 * ESC, 34 * ESC, 0, 0, 7); cx.fill(); }
    }
    const X = x => (x - cam) * ESC, Y = y => chao() + y * ESC;
    // poeira de luz no ar (parallax) e peças escuras em primeiro plano, para dar profundidade
    const POEIRA = Array.from({ length: 34 }, (_, i) => ({ x: hashR(i, 3), y: hashR(i, 5), p: 0.3 + hashR(i, 9) * 0.9, r: 0.8 + hashR(i, 11) * 1.8 }));
    function primeiroPlano() {
      const t = performance.now() / 1000;
      cx.save(); cx.globalCompositeOperation = 'lighter';
      for (const q of POEIRA) { const x = ((q.x * (W + 200) - cam * ESC * q.p * 0.6 + t * 12 * q.p) % (W + 200) + W + 200) % (W + 200) - 100, y = q.y * H * 0.85 + Math.sin(t * 0.7 + q.x * 9) * 10 * ESC; cx.globalAlpha = 0.18 + q.p * 0.25; cx.fillStyle = vis.brilho; cx.beginPath(); cx.arc(x, y, q.r * ESC, 0, 7); cx.fill(); }
      cx.restore();
      // correntes penduradas e ruínas na frente (passam mais rápido que o chão)
      const esp = 760 * ESC, off = -((cam * ESC * 1.45) % esp);
      cx.fillStyle = '#020203'; cx.strokeStyle = '#020203';
      for (let x = off - esp, k = Math.floor(cam * 1.45 / 760) - 1; x < W + esp; x += esp, k++) {
        const r = hashR(k, 21);
        if (r > 0.35) { // corrente do alto
          const cxx = x + esp * 0.3, tam = (60 + r * 120) * ESC, bal = Math.sin(t * 1.3 + k) * 6 * ESC; cx.lineWidth = 4 * ESC;
          for (let y = 0; y < tam; y += 14 * ESC) { cx.beginPath(); cx.ellipse(cxx + bal * (y / tam), y, 5 * ESC, 8 * ESC, 0, 0, 7); cx.stroke(); }
        }
        if (hashR(k, 23) > 0.45) { // ruína/pilar quebrado embaixo
          const bx = x + esp * 0.75, h = (60 + hashR(k, 25) * 70) * ESC;
          cx.beginPath(); cx.moveTo(bx, H); cx.lineTo(bx, H - h); cx.lineTo(bx + 18 * ESC, H - h - 14 * ESC); cx.lineTo(bx + 34 * ESC, H - h + 8 * ESC); cx.lineTo(bx + 52 * ESC, H - h - 4 * ESC); cx.lineTo(bx + 56 * ESC, H); cx.closePath(); cx.fill();
        }
      }
    }
    // gradação de cor de cinema, luz da cor do nível no herói, vinheta e faixas pretas nos momentos fortes
    function cinema() {
      cx.save();
      cx.globalCompositeOperation = 'soft-light';
      const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(20,110,130,.55)'); g.addColorStop(0.6, 'rgba(60,70,90,.2)'); g.addColorStop(1, 'rgba(150,70,20,.45)'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
      cx.globalCompositeOperation = 'lighter';
      const hx = X(heroi.x) , hy = Y(heroi.y - 50), lg = cx.createRadialGradient(hx, hy, 0, hx, hy, 150 * ESC); lg.addColorStop(0, vis.cor + '22'); lg.addColorStop(1, vis.cor + '00'); cx.fillStyle = lg; cx.fillRect(hx - 160 * ESC, hy - 160 * ESC, 320 * ESC, 320 * ESC);
      cx.globalCompositeOperation = 'source-over';
      const v = cx.createRadialGradient(W / 2, H * 0.55, H * 0.45, W / 2, H * 0.55, W * 0.68); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)'); cx.fillStyle = v; cx.fillRect(0, 0, W, H);
      if (faixas > 0.01) { cx.fillStyle = '#000'; const fh = H * 0.075 * faixas; cx.fillRect(0, 0, W, fh); cx.fillRect(0, H - fh, W, fh); }
      cx.restore();
    }
    function ponte() {
      // tabuleiro da ponte
      cx.fillStyle = '#060708'; cx.fillRect(0, chao(), W, H - chao());
      cx.fillStyle = '#0c0f11'; cx.fillRect(0, chao(), W, 10 * ESC);
      cx.strokeStyle = 'rgba(90,120,115,.35)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(0, chao() + 1); cx.lineTo(W, chao() + 1); cx.stroke();
      // pilares com caveiras e correntes
      const esp = 240 * ESC, off = -((cam * ESC) % esp);
      for (let x = off - esp; x < W + esp; x += esp) {
        cx.fillStyle = '#0a0c0e'; cx.fillRect(x, chao() + 10 * ESC, 34 * ESC, H);
        const cy = chao() + 46 * ESC; cx.fillStyle = '#121518'; cx.beginPath(); cx.arc(x + 17 * ESC, cy, 15 * ESC, Math.PI, 0); cx.lineTo(x + 28 * ESC, cy + 14 * ESC); cx.lineTo(x + 6 * ESC, cy + 14 * ESC); cx.fill();
        cx.fillStyle = 'rgba(57,255,176,.75)'; cx.shadowColor = '#39ffb0'; cx.shadowBlur = 10; cx.beginPath(); cx.ellipse(x + 11 * ESC, cy - 2 * ESC, 3.4 * ESC, 2.4 * ESC, 0, 0, 7); cx.ellipse(x + 23 * ESC, cy - 2 * ESC, 3.4 * ESC, 2.4 * ESC, 0, 0, 7); cx.fill(); cx.shadowBlur = 0;
        cx.strokeStyle = '#15191c'; cx.lineWidth = 3 * ESC; cx.beginPath(); cx.moveTo(x + 34 * ESC, chao() + 22 * ESC); cx.quadraticCurveTo(x + esp / 2, chao() + 58 * ESC, x + esp, chao() + 22 * ESC); cx.stroke();
      }
      // manchas de tinta no chão
      for (const m of manchas) { cx.globalAlpha = Math.min(1, m.v / 2) * 0.8; cx.fillStyle = m.c; cx.beginPath(); cx.ellipse(X(m.x), chao() + 3 * ESC, m.r * ESC, 3.5 * ESC, 0, 0, 7); cx.fill(); }
      cx.globalAlpha = 1;
      // portal do fim
      if (!chefao) {
        const px = X(COMP + 40), py = Y(-78), t = performance.now() / 600;
        const g = cx.createRadialGradient(px, py, 4, px, py, 90 * ESC); g.addColorStop(0, 'rgba(90,255,200,.55)'); g.addColorStop(1, 'rgba(90,255,200,0)'); cx.fillStyle = g; cx.fillRect(px - 100 * ESC, py - 110 * ESC, 200 * ESC, 220 * ESC);
        cx.strokeStyle = 'rgba(120,255,210,.55)'; cx.lineWidth = 3 * ESC; for (let k = 0; k < 4; k++) { cx.beginPath(); cx.ellipse(px, py, (40 - k * 8) * ESC, (78 - k * 14) * ESC, 0, t + k, t + k + 4.2); cx.stroke(); }
      }
    }

    // --- herói ---
    function quadroAnim(nome, prog) { const a = anim[nome]; if (!a) return null; const i = Math.min(a.n - 1, Math.max(0, Math.floor(prog * a.n))); return { a, i }; }
    function desenhaImagem(im, sx, sw, sh, x, y, h, d, rot, alpha) {
      const w = h * sw / sh; cx.save(); cx.globalAlpha = alpha; cx.translate(x, y); if (rot) cx.rotate(rot); cx.scale(d, 1); cx.drawImage(im, sx, 0, sw, sh, -w / 2, -h, w, h); cx.restore();
    }
    function desenhaHeroi() {
      const x = X(heroi.x), y = Y(heroi.y), s = ESC, d = heroi.dir, t = performance.now() / 1000, pisca = heroi.inv > 0 && Math.floor(heroi.inv * 20) % 2;
      const h = HH * s;
      cx.fillStyle = 'rgba(0,0,0,.45)'; cx.beginPath(); cx.ellipse(X(heroi.x), chao() + 2 * s, 26 * s * Math.max(0.4, 1 + heroi.y / 300), 6 * s, 0, 0, 7); cx.fill();
      const g = cx.createRadialGradient(x, y - h * 0.5, 0, x, y - h * 0.5, h * 0.5); g.addColorStop(0, vis.cor + '30'); g.addColorStop(1, vis.cor + '00'); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y - h * 0.5, h * 0.5, 0, 7); cx.fill();
      const rot = heroi.aereo > 0 ? d * (1 - heroi.aereo / heroi.aereoDur) * Math.PI * 5 : heroi.gira > 0 ? d * (1 - heroi.gira / 0.45) * Math.PI * 2 : (heroi.noChao ? 0 : d * Math.max(-0.12, Math.min(0.12, heroi.vy / 2500)));
      const alpha = pisca ? 0.45 : 1;
      // quadro do vídeo (andar/golpe) ou herói ilustrado ou silhueta
      if (rig) {
        // olhar: ângulo até o inimigo vivo mais próximo à frente (cabeça mira nele)
        let olha = 0, perto = 1e9;
        for (const e of inimigos) { if (e.morto) continue; const dx = (e.x - heroi.x) * heroi.dir; if (dx < -20 || dx > 460 || dx >= perto) continue; perto = dx; const ey = e.voa ? e.y : e.y - e.r * 1.2; olha = Math.atan2(ey - (heroi.y - 98), Math.max(60, dx)); }
        const est = { olha, mov: !!(tecla.dir || tecla.esq) && heroi.atq <= 0, noChao: heroi.noChao, vy: heroi.vy, atq: heroi.atq > 0 ? 1 - heroi.atq / heroi.atqDur : -1, combo: heroi.combo,
          aereo: heroi.aereo > 0 ? 1 - heroi.aereo / heroi.aereoDur : -1, dash: heroi.dash > 0, giro: heroi.giro > 0 ? 1 - heroi.giro / 0.5 : -1, ferido: heroi.inv > 0.42 && heroi.dash <= 0, vitoria: !!(fim && fim.venceu) };
        rig.atualiza(dtq, est);
        const sr = s * 1.18; // herói um pouco maior, como na referência
        for (const r of heroi.rastro) rig.desenha(cx, { x: X(r.x), y: Y(r.y), s: sr, d: r.dir, rot: 0, dt: 0, fantasma: vis.cor, alpha: r.t * 1.6 * 0.45 });
        rig.desenha(cx, { x, y, s: sr, d, rot, dt: dtq, alpha, atacando: heroi.atq > 0 || heroi.giro > 0 || heroi.aereo > 0 });
        rig.desenhaRastro(cx);
        // faíscas soltando da ponta da lâmina durante o corte
        if (rig.cortando && rig.cortando()) { const pt = rig.ponta(); if (pt) for (let k = 0; k < 3; k++) parts.push({ x: pt[0] / ESC + cam, y: (pt[1] - chao()) / ESC, vx: rnd(-140, 140), vy: rnd(-200, 40), v: rnd(0.18, 0.4), c: k ? vis.brilho : '#fff6d0', r: rnd(1, 2.2), faisca: true }); }
        if (heroi.aereo > 0) { // redemoinho: anéis de pincel girando em volta do herói
          const pr = 1 - heroi.aereo / heroi.aereoDur, cxh = x, cyh = y - 56 * s, al = Math.min(1, Math.min(pr, 1 - pr) * 6);
          cx.save(); cx.lineCap = 'round';
          for (let k = 0; k < 3; k++) {
            const R = (62 + k * 15) * s, a0 = d * (pr * 14 + k * 2.1), w = (13 - k * 3.5) * s;
            cx.globalAlpha = al * (0.85 - k * 0.15); cx.strokeStyle = '#0c0c10'; cx.lineWidth = w; cx.beginPath(); cx.arc(cxh, cyh, R, a0, a0 + 3.6 - k * 0.5); cx.stroke();
            cx.globalAlpha = al * 0.6; cx.strokeStyle = '#e9e9ee'; cx.lineWidth = w * 0.25; cx.beginPath(); cx.arc(cxh, cyh, R - w * 0.3, a0 + 0.4, a0 + 2.8 - k * 0.4); cx.stroke();
          }
          cx.restore();
        }
        if (Math.random() < 0.3) parts.push({ x: heroi.x + rnd(-24, 24), y: heroi.y - rnd(10, 100), vx: 0, vy: -50, v: 0.45, c: vis.brilho, r: 1.5 });
        return;
      }
      let fr = null;
      if (heroi.atq > 0 && anim.golpe) fr = quadroAnim('golpe', 1 - heroi.atq / heroi.atqDur);
      else if (anim.andar) fr = quadroAnim('andar', heroi.anda ? ((heroi.anda / 24) % 1) : heroi.noChao ? 0 : 0.3);
      const rastro = im => { for (const r of heroi.rastro) desenhaImagem(im.im || im, im.sx || 0, im.sw || (im.width), im.sh || im.height, X(r.x), Y(r.y), h, r.dir, 0, r.t * 1.6 * 0.5); };
      if (fr) {
        const { a, i } = fr, sx = i * a.fw;
        if (heroi.rastro.length) rastro({ im: a.im, sx, sw: a.fw, sh: a.fh });
        const resp = !heroi.anda && heroi.atq <= 0 && heroi.noChao ? 1 + Math.sin(t * 2.4) * 0.01 : 1;
        cx.save(); cx.translate(x, y); cx.scale(1, resp); cx.translate(-x, -y); desenhaImagem(a.im, sx, a.fw, a.fh, x, y, h * 1.08, d, rot, alpha); cx.restore();
      } else if (sprite) {
        if (heroi.rastro.length) rastro(sprite);
        const ataque = heroi.atq > 0 ? 1 - heroi.atq / heroi.atqDur : 0, avanco = Math.sin(ataque * Math.PI) * 16 * s, passo = heroi.anda ? Math.abs(Math.sin(heroi.anda)) * 4 * s : 0;
        desenhaImagem(sprite, 0, sprite.width, sprite.height, x + d * avanco, y - passo, h * 1.1, d, rot + d * Math.sin(ataque * Math.PI) * 0.14, alpha);
      } else silhueta(x, y, s, d, alpha, rot);
      if (Math.random() < 0.3) parts.push({ x: heroi.x + rnd(-24, 24), y: heroi.y - rnd(10, 100), vx: 0, vy: -50, v: 0.45, c: vis.brilho, r: 1.5 });
    }
    function silhueta(x, y, s, d, alpha, rot) {
      cx.save(); cx.globalAlpha = alpha; cx.translate(x, y); if (rot) cx.rotate(rot); cx.translate(-x, -y);
      const passo = Math.sin(heroi.anda) * 10 * s, vento = Math.sin(performance.now() / 160) * 6 * s + ((tecla.dir || tecla.esq) ? 14 * s : 0);
      cx.fillStyle = eq.capa.cor; cx.beginPath(); cx.moveTo(x - d * 4 * s, y - 62 * s); cx.quadraticCurveTo(x - d * (30 * s + vento), y - 40 * s, x - d * (40 * s + vento), y - 8 * s); cx.lineTo(x - d * 8 * s, y - 22 * s); cx.closePath(); cx.fill();
      cx.fillStyle = '#060607'; cx.strokeStyle = '#060607'; cx.lineCap = 'round'; cx.lineWidth = 7 * s;
      cx.beginPath(); cx.moveTo(x, y - 30 * s); cx.lineTo(x + passo, y); cx.moveTo(x, y - 30 * s); cx.lineTo(x - passo, y); cx.stroke();
      cx.beginPath(); cx.moveTo(x - 9 * s, y - 64 * s); cx.lineTo(x + 9 * s, y - 64 * s); cx.lineTo(x + 6 * s, y - 28 * s); cx.lineTo(x - 6 * s, y - 28 * s); cx.closePath(); cx.fill();
      cx.beginPath(); cx.arc(x, y - 76 * s, 11 * s, 0, 7); cx.fill();
      cx.beginPath(); cx.moveTo(x - d * 10 * s, y - 82 * s); cx.lineTo(x - d * 26 * s, y - 96 * s); cx.lineTo(x - d * 2 * s, y - 88 * s); cx.lineTo(x - d * 18 * s, y - 104 * s); cx.lineTo(x + d * 8 * s, y - 86 * s); cx.closePath(); cx.fill();
      cx.fillStyle = '#ff3b3b'; cx.fillRect(x + d * 3 * s, y - 79 * s, d * 7 * s, 2.5 * s);
      const ang = heroi.atq > 0 ? (heroi.combo === 1 ? -1 : 1) * (1 - heroi.atq / heroi.atqDur) * 2.6 - 1.2 : -0.5;
      cx.save(); cx.translate(x + d * 4 * s, y - 58 * s); cx.scale(d, 1); cx.rotate(ang); cx.lineWidth = 6 * s; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(22 * s, 0); cx.stroke(); arma(eq.arma, s); cx.restore();
      cx.restore();
    }
    function arma(a, s) {
      cx.fillStyle = a.cor; cx.strokeStyle = a.cor;
      if (a.forma === 'foice') { cx.lineWidth = 4 * s; cx.beginPath(); cx.moveTo(22 * s, 18 * s); cx.lineTo(22 * s, -40 * s); cx.stroke(); cx.beginPath(); cx.moveTo(22 * s, -40 * s); cx.quadraticCurveTo(70 * s, -46 * s, 84 * s, -6 * s); cx.quadraticCurveTo(64 * s, -28 * s, 22 * s, -26 * s); cx.fill(); }
      else if (a.forma === 'tesoura') { cx.lineWidth = 3 * s; for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(22 * s, 0); cx.lineTo(66 * s, k * 10 * s); cx.lineTo(24 * s, k * 3 * s); cx.fill(); cx.beginPath(); cx.arc(18 * s, k * 7 * s, 5 * s, 0, 7); cx.stroke(); } }
      else if (a.forma === 'maquina') { cx.fillRect(22 * s, -8 * s, 40 * s, 16 * s); cx.fillStyle = '#e9fbff'; for (let k = 0; k < 5; k++) cx.fillRect(62 * s, -8 * s + k * 3.5 * s, 8 * s, 2 * s); }
      else { cx.beginPath(); cx.moveTo(20 * s, -3 * s); cx.quadraticCurveTo(52 * s, -14 * s, 70 * s, -2 * s); cx.lineTo(20 * s, 4 * s); cx.closePath(); cx.fill(); }
    }
    // meia-lua do golpe (com rastro de movimento)
    function desenhaCorte(c) {
      const p = c.t / c.dur, x = X(c.x), y = Y(c.y), R = c.R * ESC, a = Math.max(0, 1 - p);
      if (c.estocada) {
        cx.save(); cx.translate(x - c.dir * 20 * ESC, y + 4 * ESC); cx.scale(c.dir, 1); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = a;
        const L = R * (0.6 + p * 0.6), gr = cx.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, vis.cor + '00'); gr.addColorStop(0.7, vis.brilho); gr.addColorStop(1, '#ffffff');
        cx.fillStyle = gr; cx.beginPath(); cx.moveTo(0, -9 * ESC); cx.lineTo(L, -1.5 * ESC); cx.lineTo(L + 26 * ESC, 0); cx.lineTo(L, 1.5 * ESC); cx.lineTo(0, 9 * ESC); cx.closePath(); cx.fill();
        cx.strokeStyle = '#ffffff'; cx.lineWidth = 2 * ESC; cx.beginPath(); cx.moveTo(L * 0.2, 0); cx.lineTo(L + 26 * ESC, 0); cx.stroke();
        cx.restore(); cx.globalAlpha = 1; return;
      }
      cx.save(); cx.translate(x, y); cx.globalCompositeOperation = 'lighter';
      if (c.circulo) { cx.rotate(p * Math.PI * 4); }
      else { cx.scale(c.dir, c.virado ? -1 : 1); }
      const ini = c.circulo ? 0 : -1.9 + p * 0.6, fimA = c.circulo ? Math.PI * 2 * Math.min(1, p * 1.6 + 0.3) : 1.3 + p * 0.5;
      for (let k = 3; k >= 0; k--) {
        const off = k * 0.09, alpha = a * (k ? 0.18 : 0.85);
        const gr = cx.createRadialGradient(0, 0, R * 0.55, 0, 0, R); gr.addColorStop(0, (c.lua ? vis.brilho : '#ffffff') + '00'); gr.addColorStop(0.75, c.lua ? vis.brilho : (c.grande ? vis.brilho : '#ffffff')); gr.addColorStop(1, '#ffffff');
        cx.globalAlpha = alpha; cx.fillStyle = gr; cx.beginPath();
        cx.arc(0, 0, R, ini - off, fimA - off); cx.arc(R * 0.18, 0, R * 0.78, fimA - off, ini - off, true); cx.closePath(); cx.fill();
      }
      cx.globalAlpha = a; cx.strokeStyle = '#ffffff'; cx.lineWidth = 2.2 * ESC; cx.beginPath(); cx.arc(0, 0, R * 0.99, ini + (fimA - ini) * 0.35, fimA); cx.stroke();
      cx.restore(); cx.globalAlpha = 1;
    }
    // --- inimigos ---
    function desenhaInimigo(e) {
      let x = X(e.x), y = Y(e.y); const s = ESC, r = e.r * ESC, d = e.dir, bate = e.golpe > 0, prep = bate ? 1 - e.golpe / (e.golpeDur || 0.4) : 0;
      let alpha = 1; if (e.morto) { alpha = Math.max(0, 1 - Math.max(0, e.voo.t - 0.7) / 0.6); if (alpha <= 0) return; }
      cx.save(); cx.globalAlpha = alpha;
      if (window.MonstrosRig && e.morto && e.partido) { // partido ao meio: as duas metades se separam e caem
        const cy0 = y - (e.pesado ? 70 : 40) * s * (e.t === 'chefe' ? 1.4 : 1), a = e.partido.ang, sep = Math.min(34, e.voo.t * 110) * s, gir = Math.min(0.9, e.voo.t * 1.4);
        for (const lado of [-1, 1]) {
          cx.save(); cx.translate(x, cy0); cx.rotate(a); cx.translate(lado * sep * 0.25, lado * sep); cx.rotate(lado * gir * 0.4);
          cx.beginPath(); cx.rect(-400, lado < 0 ? -400 : 0, 800, 400); cx.clip(); cx.rotate(-a); cx.translate(-x, -cy0);
          window.MonstrosRig.desenha(cx, e, { x, y, s }); cx.restore();
        }
        if (e.voo.t < 0.25) { cx.save(); cx.translate(x, cy0); cx.rotate(a); cx.globalAlpha = alpha * (1 - e.voo.t / 0.25); cx.strokeStyle = '#ffffff'; cx.lineWidth = 4 * s; cx.beginPath(); cx.moveTo(-90 * s, 0); cx.lineTo(90 * s, 0); cx.stroke(); cx.restore(); }
        cx.restore(); return;
      }
      if (e.morto) { cx.translate(x, y - r); cx.rotate(e.voo.rot); cx.translate(-x, -(y - r)); }
      if (window.MonstrosRig) {
        if (e.t === 'chefe' && !e.morto) avisosChefe(e, x, y, s);
        if (e.invul > 0 && Math.floor(e.invul * 14) % 2) cx.globalAlpha *= 0.55;
        const tremeX = e.t === 'chefe' && e.padrao === 'investida' && e.pt < 0.8 ? rnd(-3, 3) * s : 0;
        const topo = window.MonstrosRig.desenha(cx, e, { x: x + tremeX, y, s });
        cx.restore();
        if (!e.morto) {
          if (e.t !== 'chefe') barra(e, x, topo - 6 * s);
          // aviso de ataque: "!" pulsando acima da cabeça no começo do golpe
          const avisa = (e.golpe > 0 && prep < 0.7 && !e.longe) || (e.t === 'chefe' && e.padrao && e.pt < 0.8);
          if (avisa) { const p = 1 + Math.sin(performance.now() / 50) * 0.15; cx.save(); cx.font = `900 ${Math.round(30 * s * p)}px Archivo, sans-serif`; cx.textAlign = 'center'; cx.lineWidth = 5 * s; cx.strokeStyle = '#000'; cx.strokeText('!', x, topo - 16 * s); cx.fillStyle = '#ff3b2b'; cx.fillText('!', x, topo - 16 * s); cx.restore(); }
          if (e.joelho > 0) { cx.save(); cx.font = `800 ${Math.round(13 * s)}px Archivo, sans-serif`; cx.textAlign = 'center'; cx.fillStyle = '#ffd23f'; for (let k = 0; k < 3; k++) { const a = performance.now() / 300 + k * 2.1; cx.fillText('★', x + Math.cos(a) * 16 * s, topo - 4 * s + Math.sin(a) * 5 * s); } cx.restore(); }
        }
        return;
      }
      cx.fillStyle = e.hit ? '#4a4f55' : '#050506'; cx.strokeStyle = cx.fillStyle;
      if (e.t === 'tesoura') {
        cx.translate(x, y - 20 * s); cx.rotate(Math.sin(e.fase * 8) * 0.5 + (bate ? d * 0.8 : 0));
        for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(d * 42 * s, k * 12 * s); cx.lineTo(d * 6 * s, k * 3 * s); cx.fill(); cx.lineWidth = 3 * s; cx.beginPath(); cx.arc(-d * 6 * s, k * 8 * s, 6 * s, 0, 7); cx.stroke(); }
        cx.restore(); if (!e.morto) { olhos(x - d * 4 * s, y - 22 * s, 2.5 * s); barra(e, x, y - 48 * s); } return;
      }
      if (e.t === 'arqueiro') {
        const cy = y - 46 * s; cx.lineCap = 'round'; cx.lineWidth = 4 * s;
        cx.beginPath(); cx.arc(x, cy - 24 * s, 8 * s, 0, 7); cx.fill(); // cabeça
        cx.beginPath(); cx.moveTo(x, cy - 16 * s); cx.lineTo(x, cy + 14 * s); cx.moveTo(x, cy + 14 * s); cx.lineTo(x - 8 * s, y); cx.moveTo(x, cy + 14 * s); cx.lineTo(x + 8 * s, y); cx.stroke();
        for (let k = 0; k < 3; k++) { cx.beginPath(); cx.moveTo(x - 7 * s, cy - 8 * s + k * 6 * s); cx.lineTo(x + 7 * s, cy - 8 * s + k * 6 * s); cx.stroke(); } // costelas
        cx.lineWidth = 3 * s; cx.beginPath(); cx.arc(x + d * 10 * s, cy - 4 * s, 18 * s, d > 0 ? -1.3 : Math.PI - 1.8, d > 0 ? 1.3 : Math.PI + 1.8); cx.stroke(); // arco
        const puxa = bate ? prep * 12 * s : 0; cx.lineWidth = 1.5 * s; cx.beginPath(); cx.moveTo(x + d * (10 * s + Math.cos(1.3) * 18 * s), cy - 4 * s - Math.sin(1.3) * 18 * s); cx.lineTo(x + d * (4 * s - puxa), cy - 4 * s); cx.lineTo(x + d * (10 * s + Math.cos(1.3) * 18 * s), cy - 4 * s + Math.sin(1.3) * 18 * s); cx.stroke();
        cx.restore(); if (!e.morto) { olhos(x + d * 2 * s, cy - 25 * s, 2.2 * s); barra(e, x, cy - 46 * s); } return;
      }
      const grande = e.t === 'chefe' || e.pesado, cy = y - r - (grande ? 24 * s : 8 * s) - Math.abs(Math.sin(e.fase * (e.t === 'piolho' ? 14 : 7))) * 4 * s;
      cx.beginPath(); for (let k = 0; k <= 22; k++) { const a = (k / 22) * Math.PI * 2, rr = r * (k % 2 ? 1 : (grande ? 1.18 : 1.3)); cx.lineTo(x + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92); } cx.fill();
      if (grande) { cx.beginPath(); cx.moveTo(x - r * 0.5, cy - r * 0.8); cx.lineTo(x - r * 0.9, cy - r * 1.5); cx.lineTo(x - r * 0.2, cy - r * 0.95); cx.moveTo(x + r * 0.5, cy - r * 0.8); cx.lineTo(x + r * 0.9, cy - r * 1.5); cx.lineTo(x + r * 0.2, cy - r * 0.95); cx.fill(); } // chifres
      cx.lineWidth = (grande ? 12 : 5) * s; const p = Math.sin(e.fase * 10) * 6 * s;
      cx.beginPath(); cx.moveTo(x - r * 0.4, cy + r * 0.6); cx.lineTo(x - r * 0.4 + p, y); cx.moveTo(x + r * 0.4, cy + r * 0.6); cx.lineTo(x + r * 0.4 - p, y); cx.stroke();
      // arma: pente (comuns) ou porrete (brutamontes/chefe) — no golpe pesado levanta antes de bater
      cx.save(); cx.translate(x + d * r * 0.8, cy); cx.scale(d, 1);
      const ang = bate ? (grande ? (prep < 0.7 ? -1.6 * (prep / 0.7) : -1.6 + (prep - 0.7) / 0.3 * 3) : 1.2 - e.golpe * 3) : -0.6; cx.rotate(ang);
      if (grande) { cx.fillRect(0, -5 * s, r * 1.5, 10 * s); cx.beginPath(); cx.arc(r * 1.55, 0, 14 * s, 0, 7); cx.fill(); if (bate && prep < 0.7) { cx.fillStyle = 'rgba(255,60,40,.7)'; cx.beginPath(); cx.arc(r * 1.55, 0, 8 * s, 0, 7); cx.fill(); } }
      else { cx.fillRect(0, -3 * s, r * 1.1, 6 * s); for (let k = 0; k < 6; k++) cx.fillRect(r * 0.5 + k * r * 0.1, 0, 2 * s, r * 0.35); }
      cx.restore();
      if (e.t === 'chefe') { cx.fillStyle = '#c9a227'; cx.beginPath(); cx.moveTo(x - 26 * s, cy - r * 1.15); for (let k = 0; k < 5; k++) cx.lineTo(x - 26 * s + k * 13 * s, cy - r * 1.15 - (k % 2 ? 0 : 22 * s)); cx.lineTo(x + 26 * s, cy - r * 1.15); cx.fill(); }
      cx.restore();
      if (!e.morto) { olhos(x + d * r * 0.3, cy - r * 0.2, (grande ? 6 : 3.5) * s); barra(e, x, cy - r * 1.6 - (grande ? 20 * s : 0)); }
    }
    // avisos do chefe: linha vermelha da investida, marca do salto e aura de fúria na fase final
    function avisosChefe(e, x, y, s) {
      const t = performance.now() / 1000;
      if (e.etapa === 3) { const g = cx.createRadialGradient(x, y - 90 * s, 10 * s, x, y - 90 * s, 150 * s); g.addColorStop(0, 'rgba(255,60,30,.35)'); g.addColorStop(1, 'rgba(255,60,30,0)'); cx.fillStyle = g; cx.fillRect(x - 160 * s, y - 250 * s, 320 * s, 260 * s); }
      if (e.padrao === 'investida' && e.pt < 0.8) {
        const a = Math.min(1, e.pt / 0.3) * (0.45 + Math.sin(t * 30) * 0.2), L = 640 * ESC;
        const g = cx.createLinearGradient(x, 0, x + e.alvoDir * L, 0); g.addColorStop(0, `rgba(255,40,30,${a})`); g.addColorStop(1, 'rgba(255,40,30,0)');
        cx.fillStyle = g; cx.fillRect(Math.min(x, x + e.alvoDir * L), chao() - 6 * s, L, 12 * s);
      }
      if (e.padrao === 'salto' && e.pt < 1.25) {
        const tx = X(e.saltoX), a = 0.35 + Math.sin(t * 24) * 0.2, R = (60 + Math.min(1, e.pt / 1.25) * 30) * s;
        cx.strokeStyle = `rgba(255,40,30,${a + 0.3})`; cx.lineWidth = 3 * s; cx.fillStyle = `rgba(255,40,30,${a * 0.5})`;
        cx.beginPath(); cx.ellipse(tx, chao() + 2 * s, R, R * 0.22, 0, 0, 7); cx.fill(); cx.stroke();
      }
    }
    // barra de vida grande do chefe, no alto, com as marcas das fases
    function barraChefe() {
      const e = inimigos.find(x => x.t === 'chefe'); if (!e || !e.acordado) return;
      const w = Math.min(W * 0.6, 520 * ESC), x0 = (W - w) / 2, y0 = 62 * ESC, h = 12 * ESC, fr = Math.max(0, e.vida / e.vidaMax);
      cx.save(); cx.font = `900 ${Math.round(14 * ESC)}px Archivo, sans-serif`; cx.textAlign = 'center'; cx.lineWidth = 4 * ESC; cx.strokeStyle = '#000';
      const nome = 'REI DO DESLEIXO' + (e.etapa > 1 ? ' · FASE ' + e.etapa : ''); cx.strokeText(nome, W / 2, y0 - 6 * ESC); cx.fillStyle = e.etapa === 3 ? '#ff6a4a' : '#f2e6c9'; cx.fillText(nome, W / 2, y0 - 6 * ESC);
      cx.fillStyle = 'rgba(0,0,0,.7)'; cx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
      const g = cx.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, '#7a0f12'); g.addColorStop(1, '#e2343a'); cx.fillStyle = g; cx.fillRect(x0, y0, w * fr, h);
      if (e.postura) { cx.fillStyle = '#ffd23f'; cx.fillRect(x0, y0 + h + 3 * ESC, w * Math.min(1, e.postura / 170), 3 * ESC); }
      cx.fillStyle = '#000'; for (const m of [0.66, 0.33]) cx.fillRect(x0 + w * m - 1.5, y0 - 2, 3, h + 4);
      cx.restore();
    }
    function olhos(x, y, r) { cx.fillStyle = '#39ffb0'; cx.shadowColor = '#39ffb0'; cx.shadowBlur = 10; cx.beginPath(); cx.ellipse(x - r * 1.6, y, r, r * 0.6, 0, 0, 7); cx.ellipse(x + r * 1.6, y, r, r * 0.6, 0, 0, 7); cx.fill(); cx.shadowBlur = 0; }
    function barra(e, x, y) { if (e.vida >= e.vidaMax) return; const w = (e.t === 'chefe' ? 170 : e.pesado ? 70 : 40) * ESC; cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(x - w / 2, y, w, 5 * ESC); cx.fillStyle = '#e2343a'; cx.fillRect(x - w / 2, y, w * Math.max(0, e.vida / e.vidaMax), 5 * ESC); }
    function desenhaEssencia(s) {
      const x = X(s.x), y = Y(s.y), r = 7 * ESC, t = performance.now() / 200;
      cx.fillStyle = '#ffd23f'; cx.shadowColor = '#ffb020'; cx.shadowBlur = 12; cx.beginPath(); cx.ellipse(x, y, r * Math.abs(Math.cos(t)) + 1, r, 0, 0, 7); cx.fill(); cx.shadowBlur = 0;
      cx.strokeStyle = '#7a4a00'; cx.lineWidth = 1.2 * ESC; cx.beginPath(); cx.moveTo(x - r * 0.5 * Math.abs(Math.cos(t)), y + r * 0.4); cx.lineTo(x + r * 0.5 * Math.abs(Math.cos(t)), y - r * 0.4); cx.stroke();
    }
    const elVida = raiz.querySelector('.lg-vida i'), elVidaT = raiz.querySelector('.lg-vida b'), elF = raiz.querySelector('.lg-furia i'), elFT = raiz.querySelector('.lg-furia b');
    const elProg = raiz.querySelector('.lg-prog i'), elProgT = raiz.querySelector('.lg-prog span'), elTempo = raiz.querySelector('.lg-tempo'), habs = [...raiz.querySelectorAll('.lg-hab')];
    function hud() {
      const pv = Math.round(heroi.vida / heroi.vidaMax * 100); elVida.style.width = pv + '%'; elVidaT.textContent = pv + '%';
      elF.style.width = heroi.furia + '%'; elFT.textContent = Math.round(heroi.furia) + '%';
      const pr = chefao ? 1 - inimigos[0].vida / inimigos[0].vidaMax : heroi.x / COMP; elProg.style.width = Math.max(0, Math.min(100, pr * 100)) + '%'; elProgT.textContent = chefao ? 'Chefão' : '';
      const t = Math.ceil(tempo); elTempo.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); elTempo.classList.toggle('lg-pouco', t <= 30);
      habs.forEach((b, i) => { const h = HABILIDADES[i]; const em = b.querySelector('em'); if (o.nivel < h.nivel) return; const r = h.id === 'furia' ? (heroi.furia < 100 ? 1 : 0) : heroi.rec[i] / h.recarga; em.style.height = Math.round(r * 100) + '%'; b.classList.toggle('lg-pronta', r === 0); });
    }
    function quadro() {
      cx.save();
      if (tremor > 0) cx.translate(rnd(-tremor, tremor) * ESC * 0.6, rnd(-tremor, tremor) * ESC * 0.6);
      if (zoom > 1.001) { const fx = X(heroi.x), fy = Y(heroi.y - 50); cx.translate(fx, fy); cx.scale(zoom, zoom); cx.translate(-fx, -fy); }
      fundo(); ponte();
      for (const e of inimigos) desenhaInimigo(e);
      for (const f of flechas) { const x = X(f.x), y = Y(f.y); cx.strokeStyle = '#0a0a0b'; cx.lineWidth = 2.5 * ESC; cx.beginPath(); cx.moveTo(x - Math.sign(f.vx) * 26 * ESC, y); cx.lineTo(x, y); cx.stroke(); cx.fillStyle = '#0a0a0b'; cx.beginPath(); cx.moveTo(x + Math.sign(f.vx) * 8 * ESC, y); cx.lineTo(x, y - 4 * ESC); cx.lineTo(x, y + 4 * ESC); cx.fill(); }
      // ondas de choque (pule!) e lâminas arremessadas pelo chefe
      for (const o of ondas) { const ox = X(o.x), fade = Math.min(1, o.alcance / 120); cx.save(); cx.globalAlpha = fade; cx.fillStyle = '#0d0d10'; cx.beginPath(); cx.moveTo(ox - o.dir * 40 * ESC, chao()); cx.quadraticCurveTo(ox - o.dir * 6 * ESC, chao() - o.alt * ESC * 1.4, ox + o.dir * 14 * ESC, chao()); cx.fill(); cx.strokeStyle = 'rgba(255,90,60,.8)'; cx.lineWidth = 2 * ESC; cx.stroke(); for (let k = 0; k < 3; k++) { cx.fillStyle = 'rgba(30,30,34,.7)'; cx.beginPath(); cx.arc(ox - o.dir * (10 + k * 12) * ESC, chao() - (8 + k * 9) * ESC, (4 - k) * ESC, 0, 7); cx.fill(); } cx.restore(); }
      for (const l of laminas) { cx.save(); cx.translate(X(l.x), Y(l.y)); cx.rotate(l.t * 18 * Math.sign(l.vx)); cx.fillStyle = '#d9dde2'; cx.strokeStyle = '#0d0d10'; cx.lineWidth = 2 * ESC; for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(26 * ESC, k * 5 * ESC); cx.lineTo(3 * ESC, k * 4 * ESC); cx.closePath(); cx.fill(); cx.stroke(); } cx.restore(); }
      desenhaHeroi();
      for (const c of cortes) desenhaCorte(c);
      for (const t of tiros) { cx.save(); cx.translate(X(t.x), Y(t.y)); cx.rotate(performance.now() / 45); cx.fillStyle = '#e8eef5'; cx.shadowColor = vis.cor; cx.shadowBlur = 12; cx.beginPath(); cx.moveTo(-13 * ESC, 0); cx.quadraticCurveTo(0, -9 * ESC, 13 * ESC, 0); cx.lineTo(-13 * ESC, 3 * ESC); cx.fill(); cx.restore(); }
      cx.save(); cx.globalCompositeOperation = 'lighter';
      for (const m of impactos) {
        const k = m.t / 0.22, R = (m.forte ? 62 : 40) * ESC * (0.35 + k * 0.9), a = 1 - k, ix = X(m.x), iy = Y(m.y);
        cx.globalAlpha = a; cx.fillStyle = '#ffffff'; cx.beginPath();
        for (let i = 0; i < 16; i++) { const an = m.rot + i * Math.PI / 8, rr = i % 2 ? R * 0.18 : R * (i % 4 ? 0.7 : 1); cx.lineTo(ix + Math.cos(an) * rr, iy + Math.sin(an) * rr); }
        cx.closePath(); cx.fill();
        if (m.forte) { cx.strokeStyle = vis.brilho; cx.lineWidth = 3 * ESC * a; cx.beginPath(); cx.arc(ix, iy, R * 1.3, 0, 7); cx.stroke(); }
      }
      for (const p of parts) if (p.faisca) { cx.globalAlpha = Math.max(0, Math.min(1, p.v * 6)); cx.strokeStyle = p.c; cx.lineWidth = 2 * ESC; cx.beginPath(); cx.moveTo(X(p.x), Y(p.y)); cx.lineTo(X(p.x - p.vx * 0.035), Y(p.y - p.vy * 0.035)); cx.stroke(); }
      cx.restore(); cx.globalAlpha = 1;
      for (const p of parts) { if (p.faisca) continue; cx.globalAlpha = Math.max(0, Math.min(1, p.v * 2)); cx.fillStyle = p.c; cx.beginPath(); if (p.tinta && p.y >= 0) cx.ellipse(X(p.x), Y(p.y), p.r * 1.8 * ESC, p.r * 0.5 * ESC, 0, 0, 7); else cx.arc(X(p.x), Y(p.y), p.r * ESC, 0, 7); cx.fill(); }
      cx.globalAlpha = 1;
      for (const s of essencias) desenhaEssencia(s);
      for (const t of textos) {
        cx.globalAlpha = Math.max(0, Math.min(1, t.v * 2)); cx.font = `${t.dano ? 'italic 900' : '800'} ${(t.g ? 30 : t.dano ? 24 : 20) * ESC}px Archivo, sans-serif`; cx.textAlign = 'center';
        cx.lineWidth = 5 * ESC; cx.strokeStyle = '#000'; cx.strokeText(t.t, X(t.x), Y(t.y)); cx.fillStyle = t.c; cx.fillText(t.t, X(t.x), Y(t.y));
      }
      cx.globalAlpha = 1;
      primeiroPlano();
      cx.restore();
      cinema();
      barraChefe();
      // combo com pincelada
      if (hits >= 2) {
        const zoom = 1 + Math.max(0, hitsAte - 1.6) * 3; cx.save(); cx.translate(58 * ESC, H * 0.4); cx.rotate(-0.08); cx.scale(zoom, zoom);
        cx.fillStyle = 'rgba(155,15,20,.85)'; cx.beginPath(); cx.moveTo(-14 * ESC, 6 * ESC); cx.lineTo(210 * ESC, -18 * ESC); cx.lineTo(230 * ESC, 4 * ESC); cx.lineTo(-6 * ESC, 22 * ESC); cx.fill();
        cx.font = `italic 900 ${48 * ESC}px Archivo, sans-serif`; cx.textAlign = 'left'; cx.lineWidth = 7 * ESC; cx.strokeStyle = '#000'; cx.strokeText(hits + ' GOLPES!', 0, 0); cx.fillStyle = hits >= 8 ? '#ffd23f' : '#ff7a1a'; cx.fillText(hits + ' GOLPES!', 0, 0); cx.restore();
      }
      // borda vermelha (dano / combo) e clarão da fúria
      if (vinheta > 0.01) { const g = cx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.7); g.addColorStop(0, 'rgba(140,0,0,0)'); g.addColorStop(1, `rgba(150,0,8,${Math.min(0.6, vinheta * 0.6)})`); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
      if (clarao > 0) { cx.fillStyle = `rgba(255,255,255,${clarao * 0.7})`; cx.fillRect(0, 0, W, H); }
      hud();
    }
    function laco(t) {
      const dt = Math.min(0.05, (t - ultimo) / 1000); ultimo = t;
      const esc = lento > 0 ? 0.3 : 1; if (!pausa) lento = Math.max(0, lento - dt);
      dtq = 0; if (!pausa) { if (congela > 0) congela -= dt; else { passo(dt * esc); dtq = dt * esc; } }
      zoom += ((1 + (lento > 0 ? 0.09 : 0) + (heroi.aereo > 0 ? 0.04 : 0) + soco) - zoom) * Math.min(1, dt * 8); soco = Math.max(0, soco - dt * 0.5);
      faixas += (((lento > 0 || chefao) ? 1 : 0) - faixas) * Math.min(1, dt * 5);
      if (fim && fim.venceu && !pausa) dtq = dt;
      quadro();
      raf = requestAnimationFrame(laco);
    }
    raf = requestAnimationFrame(t => { ultimo = t; laco(t); });
    textos.push({ x: heroi.x + 170, y: -180, t: o.titulo, c: '#f2e6c9', v: 2.2, g: true });

    // --- fim: brasão com asas, estrelas e recompensas; depois "subiu de nível" ---
    const ASAS = `<svg class="lg-asas" viewBox="0 0 400 120" aria-hidden="true"><defs><linearGradient id="lgOuro" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".55" stop-color="#e0a028"/><stop offset="1" stop-color="#7a4608"/></linearGradient></defs>
      ${[0, 1].map(lado => `<g transform="${lado ? 'translate(400,0) scale(-1,1)' : ''}">${[0, 1, 2, 3, 4].map(k => `<path d="M200 70 Q ${150 - k * 22} ${20 + k * 6} ${60 - k * 10} ${26 + k * 14} Q ${120 - k * 12} ${58 + k * 6} 200 ${78 + k * 2} Z" fill="url(#lgOuro)" opacity="${1 - k * 0.12}"/>`).join('')}</g>`).join('')}
      <path d="M170 40 L200 22 L230 40 L230 78 Q200 104 170 78 Z" fill="#1a1208" stroke="url(#lgOuro)" stroke-width="5"/><path d="M188 46 L212 70 M212 46 L188 70" stroke="#ffe08a" stroke-width="5" stroke-linecap="round"/></svg>`;
    let nivelPend = null;
    function mostraNivel() {
      const n = nivelPend; if (!n) return fechar(); nivelPend = null;
      const lin = (rot, a, b) => `<div class="lg-nlin"><span>${rot}</span><b>${a}</b><i>➜</i><b class="lg-up">${b}</b></div>`;
      msg.innerHTML = `<div class="lg-nivel"><div class="lg-emblema">${ASAS}</div><h3>Nível ${n.de} ➜ ${n.para}</h3>
        ${lin('ATAQUE', n.antes.atq, n.depois.atq)}${lin('VIDA', n.antes.vida, n.depois.vida)}${lin('CRÍTICO', n.antes.crit + '%', n.depois.crit + '%')}
        ${n.habilidade ? `<p class="lg-nhab">Nova habilidade: <b>${esc(n.habilidade)}</b></p>` : ''}<button type="button" class="lg-toque" data-a="mapa">Toque para continuar</button></div>`;
    }
    function terminar(venceu, desistiu) {
      if (fim) return; fim = { venceu, sobra: Math.round(tempo) };
      const est = estrelasDe(venceu, fim.sobra);
      som('paraMusica'); if (venceu) { congela = 0.25; clarao = 0.5; som('vitoria'); } else som('derrota');
      setTimeout(() => {
        const r = o.aoTerminar ? o.aoTerminar({ venceu, estrelas: est, sobra: fim.sobra, desistiu: !!desistiu }) : null;
        if (desistiu) { fechar(); return; }
        nivelPend = venceu && o.subiu ? o.subiu : null;
        const usado = TEMPO - fim.sobra, mm = v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
        msg.hidden = false;
        msg.innerHTML = `<div class="lg-fim ${venceu ? '' : 'lg-perdeu'}">
          <div class="lg-brasao">${ASAS}<span class="lg-ftit">${esc(venceu ? (chefao ? 'Chefão derrotado!' : 'Fase concluída!') : heroi.vida <= 0 ? 'Você caiu…' : 'O tempo acabou')}</span>
            <div class="lg-est">${[1, 2, 3].map(i => `<span class="${i <= est ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.28}s">★</span>`).join('')}</div></div>
          <div class="lg-flin"><span>Tempo</span><b class="lg-verm">${mm(usado)}</b><span>Combo</span><b>${melhorCombo} golpes</b></div>
          <div class="lg-flin"><span>Monstros</span><b>${mortos}</b><span>Essências</span><b>✦ ${coletadas}</b></div>
          ${r && (r.g || r.xp || r.bau) ? `<div class="lg-recomp">${r.g ? `<span>💎 +${r.g}</span>` : ''}${r.xp ? `<span>XP +${r.xp}</span>` : ''}${r.bau ? `<span>🧰 baú: +${r.bau} 💎</span>` : ''}${r.recorde ? '<span>Melhor resultado!</span>' : ''}</div>`
            : `<p class="lg-dica">${venceu ? 'Mais estrelas = mais gemas. Para moedas, o caminho é o atendimento!' : 'Equipamentos melhores deixam seu herói mais forte. Eles vêm das moedas do trabalho.'}</p>`}
          <div class="lg-bts">${nivelPend ? '<button type="button" data-a="nivel">Continuar</button>' : `<button type="button" data-a="mapa" class="lg-sec">Mapa</button>${venceu && o.proxima && !chefao ? '<button type="button" data-a="prox">Próxima fase</button>' : ''}`}</div></div>`;
      }, venceu ? 900 : 1000);
    }
    function fechar(silencio) {
      som('paraMusica');
      cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('resize', tamanho);
      try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* ok */ }
      raiz.remove(); document.body.classList.remove('lg-aberto'); aberto = null;
      document.removeEventListener('gesturestart', semGesto); if (vp && vpAntes) vp.setAttribute('content', vpAntes);
      if (!silencio && o.aoFechar) o.aoFechar();
    }
    aberto = { fechar };
    return aberto;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

  // ---------- lobby: o herói no pedestal, dentro da barbearia ----------
  // Cenário desenhado no próprio jogo: parede com espelhos de camarim, cadeiras de barbeiro, poste listrado girando,
  // prateleira de produtos, piso xadrez com reflexo, o logo da barbearia aceso na parede e um foco de luz no pedestal.
  function lobby(cv, o) {
    const cx = cv.getContext('2d'), vis = o.visual || VISUAIS[0];
    const rigOp = { corpo: null, perfil: null, pecas: null, visual: vis, eq: atributos(o.nivel || 1, o.dados).eq };
    const rig = window.HeroiRig ? window.HeroiRig.criar(rigOp) : null;
    const carrega = url => new Promise(ok => { if (!url) return ok(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = url; });
    carrega(o.corpo).then(im => { rigOp.corpo = im; }); carrega(o.perfil).then(im => { rigOp.perfil = im; }); carrega(o.pecas).then(im => { rigOp.pecas = im; });
    let logo = null; carrega(o.logo).then(im => { logo = im; });
    let W = 0, H = 0, raf = 0, ult = performance.now(), t = 0, golpe = -1, combo = 0, vivo = true;
    const pelos = Array.from({ length: 26 }, (_, i) => ({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: Math.random() * 6, l: 3 + Math.random() * 5 }));
    function tam() { const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height; cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    tam(); window.addEventListener('resize', tam);
    const toque = () => { if (golpe < 0) { golpe = 0; combo = 0; } else if (combo < 4) combo = Math.max(combo, Math.floor(golpe / 0.4) + 1); };
    cv.addEventListener('pointerdown', toque);
    function cadeira(x, base, s, cor) {
      cx.fillStyle = cor; // encosto, assento, braços, coluna cromada e base
      cx.beginPath(); cx.moveTo(x - 22 * s, base - 70 * s); cx.quadraticCurveTo(x - 24 * s, base - 108 * s, x, base - 110 * s); cx.quadraticCurveTo(x + 24 * s, base - 108 * s, x + 22 * s, base - 70 * s); cx.closePath(); cx.fill();
      cx.fillRect(x - 30 * s, base - 72 * s, 60 * s, 14 * s); cx.fillRect(x - 34 * s, base - 84 * s, 8 * s, 18 * s); cx.fillRect(x + 26 * s, base - 84 * s, 8 * s, 18 * s);
      cx.fillStyle = '#5c6066'; cx.fillRect(x - 4 * s, base - 58 * s, 8 * s, 46 * s); cx.beginPath(); cx.ellipse(x, base - 10 * s, 26 * s, 7 * s, 0, 0, 7); cx.fill();
      cx.fillStyle = 'rgba(255,255,255,.12)'; cx.fillRect(x - 3 * s, base - 58 * s, 2 * s, 46 * s);
    }
    function cena() {
      const chao = H * 0.74, s = H / 400;
      // parede
      const pg = cx.createLinearGradient(0, 0, 0, chao); pg.addColorStop(0, '#120d0a'); pg.addColorStop(1, '#2a1e16'); cx.fillStyle = pg; cx.fillRect(0, 0, W, chao);
      cx.strokeStyle = 'rgba(0,0,0,.35)'; cx.lineWidth = 1; for (let y = 10; y < chao * 0.55; y += 14 * s) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); } // tijolinho
      cx.fillStyle = '#1a120c'; cx.fillRect(0, chao * 0.62, W, chao * 0.38); // lambri de madeira
      cx.strokeStyle = 'rgba(232,181,60,.35)'; cx.lineWidth = 2 * s; cx.beginPath(); cx.moveTo(0, chao * 0.62); cx.lineTo(W, chao * 0.62); cx.stroke();
      for (let x = 20 * s; x < W; x += 60 * s) { cx.strokeStyle = 'rgba(0,0,0,.4)'; cx.strokeRect(x, chao * 0.66, 48 * s, chao * 0.28); }
      // espelhos de camarim com lâmpadas, e cadeiras na frente
      const n = Math.max(2, Math.round(W / (210 * s))), passo = W / n;
      for (let i = 0; i < n; i++) {
        const mx = passo * (i + 0.5), mw = 92 * s, mh = 120 * s, my = chao * 0.12;
        if (Math.abs(mx - W * 0.5) < 70 * s) continue; // o centro fica para o logo
        const eg = cx.createLinearGradient(mx - mw / 2, my, mx + mw / 2, my + mh); eg.addColorStop(0, '#3b4a52'); eg.addColorStop(0.5, '#1a2227'); eg.addColorStop(1, '#2c383f');
        cx.fillStyle = '#0a0806'; cx.fillRect(mx - mw / 2 - 8 * s, my - 8 * s, mw + 16 * s, mh + 16 * s); cx.fillStyle = eg; cx.fillRect(mx - mw / 2, my, mw, mh);
        cx.fillStyle = 'rgba(255,255,255,.07)'; cx.beginPath(); cx.moveTo(mx - mw / 2 + 10 * s, my); cx.lineTo(mx - mw / 2 + 34 * s, my); cx.lineTo(mx - mw / 2 + 4 * s, my + mh); cx.lineTo(mx - mw / 2, my + mh); cx.fill();
        for (let k = 0; k < 5; k++) for (const lado of [-1, 1]) { const by = my + 6 * s + k * (mh - 12 * s) / 4, bx = mx + lado * (mw / 2 + 4 * s), acesa = 0.75 + 0.25 * Math.sin(t * 2 + i + k); const g = cx.createRadialGradient(bx, by, 0, bx, by, 9 * s); g.addColorStop(0, `rgba(255,236,190,${acesa})`); g.addColorStop(1, 'rgba(255,200,120,0)'); cx.fillStyle = g; cx.fillRect(bx - 9 * s, by - 9 * s, 18 * s, 18 * s); }
        cadeira(mx, chao + 4 * s, s * 0.95, '#0b0b0d');
      }
      // prateleira com produtos
      cx.fillStyle = '#2b1d12'; cx.fillRect(W * 0.03, chao * 0.52, W * 0.16, 4 * s);
      for (let k = 0; k < 6; k++) { const px = W * 0.035 + k * W * 0.026, ph = (14 + (k % 3) * 6) * s; cx.fillStyle = ['#c9a227', '#3a6ea5', '#8a2b2b', '#d8d8d8'][k % 4]; cx.fillRect(px, chao * 0.52 - ph, 9 * s, ph); cx.fillStyle = 'rgba(255,255,255,.25)'; cx.fillRect(px + 1.5 * s, chao * 0.52 - ph + 2 * s, 2 * s, ph - 4 * s); }
      // poste de barbeiro girando
      { const px = W * 0.93, py = chao * 0.18, ph = 110 * s, pw = 18 * s;
        cx.save(); cx.beginPath(); cx.rect(px - pw / 2, py, pw, ph); cx.clip(); cx.fillStyle = '#f4f4f4'; cx.fillRect(px - pw / 2, py, pw, ph);
        for (let k = -8; k < 14; k++) { const yy = py + ((k * 16 * s + t * 30 * s) % (ph + 64 * s)) - 32 * s; cx.fillStyle = k % 2 ? '#c8202a' : '#1f4fa8'; cx.beginPath(); cx.moveTo(px - pw / 2, yy); cx.lineTo(px + pw / 2, yy - 14 * s); cx.lineTo(px + pw / 2, yy - 8 * s); cx.lineTo(px - pw / 2, yy + 6 * s); cx.fill(); }
        cx.restore(); cx.fillStyle = '#c9a227'; cx.fillRect(px - pw / 2 - 3 * s, py - 8 * s, pw + 6 * s, 8 * s); cx.fillRect(px - pw / 2 - 3 * s, py + ph, pw + 6 * s, 8 * s); }
      // logo da barbearia aceso na parede (moldura dourada com brilho)
      { const lx = W * 0.5, ly = H > W ? chao * 0.5 : chao * 0.3, r = Math.min(62 * s, H > W ? W * 0.17 : H * 0.17); // em pé, o logo desce para não ficar sob o placar
        const halo = cx.createRadialGradient(lx, ly, r * 0.6, lx, ly, r * 2.2); halo.addColorStop(0, 'rgba(232,181,60,.35)'); halo.addColorStop(1, 'rgba(232,181,60,0)'); cx.fillStyle = halo; cx.fillRect(lx - r * 2.3, ly - r * 2.3, r * 4.6, r * 4.6);
        cx.save(); cx.beginPath(); cx.arc(lx, ly, r, 0, 7); cx.clip(); cx.fillStyle = '#0b0b0b'; cx.fillRect(lx - r, ly - r, 2 * r, 2 * r);
        if (logo) { const q = r * 1.42, k = Math.min(q / logo.width, q / logo.height), lw = logo.width * k, lh = logo.height * k; cx.drawImage(logo, lx - lw / 2, ly - lh / 2, lw, lh); } cx.restore(); // logo inteiro dentro do círculo
        cx.strokeStyle = '#e8b53c'; cx.lineWidth = 3 * s; cx.shadowColor = '#ffcf6b'; cx.shadowBlur = 14; cx.beginPath(); cx.arc(lx, ly, r + 2 * s, 0, 7); cx.stroke(); cx.shadowBlur = 0;
        if (o.nomeCasa && !logo) { cx.font = `800 ${Math.round(14 * s)}px Archivo, sans-serif`; cx.textAlign = 'center'; cx.fillStyle = '#f2d48a'; cx.shadowColor = '#ffb84a'; cx.shadowBlur = 10; cx.fillText(o.nomeCasa.toUpperCase(), lx, ly + r + 22 * s); cx.shadowBlur = 0; } }
      // piso xadrez em perspectiva com reflexo
      const fg = cx.createLinearGradient(0, chao, 0, H); fg.addColorStop(0, '#1c1c1e'); fg.addColorStop(1, '#070708'); cx.fillStyle = fg; cx.fillRect(0, chao, W, H - chao);
      for (let r = 0; r < 7; r++) {
        const y0 = chao + (H - chao) * Math.pow(r / 7, 1.6), y1 = chao + (H - chao) * Math.pow((r + 1) / 7, 1.6), cols = 16;
        for (let c = -cols; c < cols * 2; c++) {
          if ((r + c) % 2) continue;
          const k0 = 1 + r * 0.25, k1 = 1 + (r + 1) * 0.25, cxw = W / cols;
          const xa = W / 2 + (c * cxw - W / 2) * k0, xb = W / 2 + ((c + 1) * cxw - W / 2) * k0, xc = W / 2 + ((c + 1) * cxw - W / 2) * k1, xd = W / 2 + (c * cxw - W / 2) * k1;
          cx.fillStyle = 'rgba(225,225,220,.13)'; cx.beginPath(); cx.moveTo(xa, y0); cx.lineTo(xb, y0); cx.lineTo(xc, y1); cx.lineTo(xd, y1); cx.fill();
        }
      }
    }
    function pedestal(px, py, s) {
      const g = cx.createRadialGradient(px, py, 0, px, py, 120 * s); g.addColorStop(0, vis.cor + '55'); g.addColorStop(1, vis.cor + '00'); cx.fillStyle = g; cx.beginPath(); cx.ellipse(px, py, 120 * s, 34 * s, 0, 0, 7); cx.fill();
      cx.fillStyle = '#0d0d10'; cx.beginPath(); cx.ellipse(px, py + 14 * s, 74 * s, 20 * s, 0, 0, 7); cx.fill(); cx.fillRect(px - 74 * s, py, 148 * s, 14 * s);
      const tg = cx.createLinearGradient(px - 70 * s, 0, px + 70 * s, 0); tg.addColorStop(0, '#26272c'); tg.addColorStop(0.5, '#4a4c54'); tg.addColorStop(1, '#1d1e22'); cx.fillStyle = tg; cx.beginPath(); cx.ellipse(px, py, 74 * s, 20 * s, 0, 0, 7); cx.fill();
      cx.strokeStyle = '#e8b53c'; cx.lineWidth = 2 * s; cx.beginPath(); cx.ellipse(px, py, 74 * s, 20 * s, 0, 0, 7); cx.stroke();
      const pulso = 0.55 + Math.sin(t * 2.4) * 0.25; cx.strokeStyle = vis.brilho; cx.globalAlpha = pulso; cx.lineWidth = 3 * s; cx.shadowColor = vis.cor; cx.shadowBlur = 16;
      cx.beginPath(); cx.ellipse(px, py, 52 * s, 13 * s, 0, t * 0.6, t * 0.6 + 4.4); cx.stroke(); cx.globalAlpha = 1; cx.shadowBlur = 0;
    }
    function quadro(agora) {
      if (!vivo) return;
      if (!cv.isConnected) { vivo = false; window.removeEventListener('resize', tam); return; } // saiu da tela
      const dt = Math.min(0.05, (agora - ult) / 1000); ult = agora; t += dt;
      if (!W || !H) tam();
      cena();
      const s = H / 400, px = W * 0.5, py = H * 0.86;
      // foco de luz de cima no pedestal
      cx.save(); cx.globalCompositeOperation = 'lighter'; const fl = cx.createLinearGradient(0, 0, 0, py); fl.addColorStop(0, 'rgba(255,230,180,0)'); fl.addColorStop(1, 'rgba(255,230,180,.16)'); cx.fillStyle = fl;
      cx.beginPath(); cx.moveTo(px - 30 * s, 0); cx.lineTo(px + 30 * s, 0); cx.lineTo(px + 110 * s, py); cx.lineTo(px - 110 * s, py); cx.fill(); cx.restore();
      pedestal(px, py, s);
      // herói: parado; tocando, faz um combo
      if (rig) {
        let atq = -1, cb = 0;
        if (golpe >= 0) { golpe += dt; const i = Math.floor(golpe / 0.4); if (i > combo) { golpe = -1; } else { atq = (golpe % 0.4) / 0.4; cb = i; } }
        rig.atualiza(dt, { mov: false, noChao: true, vy: 0, atq, combo: cb, dash: false, giro: -1, aereo: -1, ferido: false, vitoria: false });
        rig.desenha(cx, { x: px, y: py - 6 * s, s: s * 1.55, d: 1, rot: 0, dt, atacando: atq >= 0 });
        rig.desenhaRastro(cx);
      }
      // fios de cabelo flutuando na luz
      cx.save(); cx.globalCompositeOperation = 'lighter';
      for (const p of pelos) { p.y += p.v * dt; p.r += dt; if (p.y > 1) { p.y = 0; p.x = Math.random(); } const x = W * 0.5 + (p.x - 0.5) * 220 * s + Math.sin(p.r) * 8 * s, y = p.y * py; cx.strokeStyle = 'rgba(255,230,180,.35)'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + Math.cos(p.r) * p.l * s, y + Math.sin(p.r) * p.l * s); cx.stroke(); }
      cx.restore();
      // vinheta
      const v = cx.createRadialGradient(W / 2, H * 0.6, H * 0.35, W / 2, H * 0.6, W * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.65)'); cx.fillStyle = v; cx.fillRect(0, 0, W, H);
      raf = requestAnimationFrame(quadro);
    }
    raf = requestAnimationFrame(quadro);
    return { parar() { vivo = false; cancelAnimationFrame(raf); window.removeEventListener('resize', tam); cv.removeEventListener('pointerdown', toque); }, golpe: toque };
  }

  window.Lendas = { VISUAIS, visualDe, JOGO_INICIO, ITENS, INICIAIS, HABILIDADES, RAR_COR, FASES, TEMPO, BAUS, item, meses, mundos, nivelDe, xpDoNivel, carteira, equipado, atributos, poder, possui, estrelasDe, recompensa, abrirFase, lobby, DIFICULDADES, difFeita, difLivre, recompensaDif, nivelItem, custoMelhoria, NIVEL_MAX_ITEM };
})();
