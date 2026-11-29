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
  function atributos(nivel, dados) {
    const eq = equipado(dados), b = { atq: 0, vida: 0, crit: 0, vel: 0 };
    for (const it of Object.values(eq)) for (const [k, v] of Object.entries(it.bonus || {})) b[k] = (b[k] || 0) + v;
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

  // ---------- motor da fase (canvas) ----------
  let aberto = null;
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

    // Herói ilustrado (corpo inteiro, fundo transparente): entra no lugar da silhueta.
    let sprite = null; const vis = o.visual || VISUAIS[0];
    if (o.corpo) { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { sprite = im; }; im.src = o.corpo; }
    // --- estado da luta ---
    const A = o.atributos, eq = A.eq, mundoI = o.mundoI || 0, fase = o.fase, chefao = fase === FASES;
    const dif = 1 + 0.12 * (fase - 1) + 0.35 * mundoI;
    const COMP = chefao ? 1400 : 2200 + 180 * fase;
    const chao = () => H - 110 * ESC;
    const heroi = { x: 120, y: 0, vy: 0, dir: 1, vida: A.vida, vidaMax: A.vida, furia: 0, atq: 0, combo: 0, comboAte: 0, dash: 0, dashRec: 0, inv: 0, noChao: true, anda: 0, rec: [0, 0, 0, 0], giro: 0 };
    const inimigos = [], tiros = [], parts = [], textos = [];
    const tipos = { desgrenhado: { vida: 40, dano: 8, vel: 70, alc: 46, r: 26 }, piolho: { vida: 18, dano: 5, vel: 150, alc: 30, r: 15 }, tesoura: { vida: 26, dano: 7, vel: 110, alc: 40, r: 18, voa: true } };
    if (chefao) inimigos.push({ t: 'chefe', x: 900, y: 0, vida: Math.round(420 * dif), vidaMax: Math.round(420 * dif), dano: Math.round(14 * dif), vel: 60, alc: 90, r: 60, cd: 2, golpe: 0, dir: -1, hit: 0 });
    else {
      const n = Math.round(7 + 2 * fase + 3 * mundoI);
      for (let i = 0; i < n; i++) {
        const t = i % 5 === 4 ? 'tesoura' : i % 3 === 2 ? 'piolho' : 'desgrenhado', b = tipos[t];
        const vida = Math.round(b.vida * dif);
        inimigos.push({ t, x: 420 + (COMP - 600) * (i / n) + Math.random() * 120, y: 0, vida, vidaMax: vida, dano: Math.round(b.dano * dif), vel: b.vel, alc: b.alc, r: b.r, voa: !!b.voa, cd: 1 + Math.random(), golpe: 0, dir: -1, hit: 0, acordado: false, fase: Math.random() * 6 });
      }
    }
    let tempo = TEMPO, fim = null, pausa = false, cam = 0, hits = 0, hitsAte = 0, ultimo = performance.now(), raf = 0;
    const tecla = {};
    // --- controles ---
    const press = (k, v) => {
      if (fim || pausa) return;
      if (k === 'esq' || k === 'dir') { tecla[k] = v; return; }
      if (!v) return;
      if (k === 'atq') atacar();
      else if (k === 'pulo' && heroi.noChao) { heroi.vy = -520; heroi.noChao = false; }
      else if (k === 'dash' && heroi.dashRec <= 0) { heroi.dash = 0.18; heroi.dashRec = 0.9; heroi.inv = 0.25; }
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
      if (pausa) { msg.hidden = false; msg.innerHTML = `<div class="lg-caixa"><h3>Pausado</h3><p>${esc(o.titulo)}</p><div class="lg-bts"><button type="button" data-a="voltar">Continuar</button><button type="button" data-a="sair" class="lg-sec">Sair da fase</button></div></div>`; }
      else { msg.hidden = true; ultimo = performance.now(); }
    }
    msg.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'voltar') alternaPausa(); else if (a.dataset.a === 'sair') { if (!fim) terminar(false, true); else fechar(); } else if (a.dataset.a === 'prox') { fechar(); o.proxima && o.proxima(); } else if (a.dataset.a === 'mapa') fechar(); });

    // --- combate ---
    const critou = () => Math.random() * 100 < A.crit;
    function dano(e, v, empurra) {
      const c = critou(), d = Math.round(v * (c ? 2 : 1) * (0.9 + Math.random() * 0.2));
      e.vida -= d; e.hit = 0.15; e.x += empurra * (e.t === 'chefe' ? 8 : 26);
      textos.push({ x: e.x, y: e.y - e.r * 2 - 10, t: '-' + d, c: c ? '#ffd23f' : '#ffb07a', v: 0.9, g: c });
      for (let i = 0; i < 6; i++) parts.push({ x: e.x, y: e.y - e.r, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 260, v: 0.5, c: '#e9f3ff', r: 2 });
      heroi.furia = Math.min(100, heroi.furia + 4); hits++; hitsAte = 1.6;
      if (e.vida <= 0) morreu(e);
    }
    function morreu(e) {
      e.morto = true; heroi.furia = Math.min(100, heroi.furia + 8);
      for (let i = 0; i < 18; i++) parts.push({ x: e.x, y: e.y - e.r, vx: (Math.random() - 0.5) * 420, vy: -Math.random() * 380, v: 0.9, c: i % 3 ? '#0c0c0e' : '#39ffb0', r: 3 + Math.random() * 3 });
    }
    function atacar() {
      if (heroi.atq > 0.12) return;
      heroi.combo = heroi.comboAte > 0 ? (heroi.combo + 1) % 3 : 0; heroi.comboAte = 0.6; heroi.atq = 0.28;
      const alc = (eq.arma.forma === 'foice' ? 105 : eq.arma.forma === 'maquina' ? 95 : 80), mult = heroi.combo === 2 ? 1.6 : 1;
      for (const e of inimigos) if (!e.morto && Math.abs(e.y - heroi.y) < 140 && (e.x - heroi.x) * heroi.dir > -20 && Math.abs(e.x - heroi.x) < alc + e.r) dano(e, A.atq * mult, heroi.dir);
      if (eq.arma.forma === 'maquina') for (let i = 0; i < 4; i++) parts.push({ x: heroi.x + heroi.dir * 60, y: heroi.y - 50, vx: heroi.dir * 200 + (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 200, v: 0.25, c: '#7fd3ff', r: 2 });
    }
    function habilidade(i) {
      const h = HABILIDADES[i]; if (!h || o.nivel < h.nivel || heroi.rec[i] > 0) return;
      if (h.id === 'furia') { if (heroi.furia < 100) { textos.push({ x: heroi.x, y: heroi.y - 120, t: 'Fúria incompleta', c: '#9aa', v: 0.8 }); return; } heroi.furia = 0;
        for (const e of inimigos) if (!e.morto && Math.abs(e.x - heroi.x) < 420) dano(e, A.atq * 6, Math.sign(e.x - heroi.x) || 1);
        for (let k = 0; k < 60; k++) parts.push({ x: heroi.x + (Math.random() - 0.5) * 800, y: chao() - Math.random() * 300, vx: 0, vy: -200, v: 0.7, c: '#ff7a1a', r: 3 }); textos.push({ x: heroi.x, y: heroi.y - 140, t: 'FÚRIA DO DEGRADÊ!', c: '#ff7a1a', v: 1.2, g: true }); return; }
      heroi.rec[i] = h.recarga;
      if (h.id === 'giro') { heroi.giro = 0.5; for (const e of inimigos) if (!e.morto && Math.abs(e.x - heroi.x) < 150 && Math.abs(e.y - heroi.y) < 110) dano(e, A.atq * 2.2, Math.sign(e.x - heroi.x) || 1); }
      else if (h.id === 'rajada') for (let k = 0; k < 3; k++) tiros.push({ x: heroi.x + heroi.dir * 30, y: heroi.y - 55 - k * 14 + 14, vx: heroi.dir * (560 + k * 40), v: 1.1, d: A.atq * 1.4 });
      else if (h.id === 'toalha') { const c = Math.round(heroi.vidaMax * 0.35); heroi.vida = Math.min(heroi.vidaMax, heroi.vida + c); textos.push({ x: heroi.x, y: heroi.y - 130, t: '+' + c, c: '#5dff9a', v: 1 }); for (let k = 0; k < 24; k++) parts.push({ x: heroi.x + (Math.random() - 0.5) * 60, y: heroi.y - Math.random() * 100, vx: 0, vy: -80, v: 0.8, c: '#f4f4f4', r: 3 }); }
    }

    // --- laço ---
    function passo(dt) {
      if (!fim) { tempo -= dt; if (tempo <= 0) { tempo = 0; terminar(false); } }
      const G = 1500, vel = 260 * (1 + A.vel / 100) * (heroi.dash > 0 ? 3.2 : 1);
      const mv = (tecla.dir ? 1 : 0) - (tecla.esq ? 1 : 0);
      if (mv) heroi.dir = mv;
      if (heroi.dash > 0) heroi.x += heroi.dir * vel * dt; else if (mv && heroi.atq < 0.1) heroi.x += mv * vel * dt;
      heroi.anda = mv && heroi.noChao ? heroi.anda + dt * 10 : 0;
      heroi.x = Math.max(40, Math.min(COMP + 60, heroi.x));
      heroi.vy += G * dt; heroi.y += heroi.vy * dt; if (heroi.y >= 0) { heroi.y = 0; heroi.vy = 0; heroi.noChao = true; }
      for (const k of ['atq', 'comboAte', 'dash', 'dashRec', 'inv', 'giro']) heroi[k] = Math.max(0, heroi[k] - dt);
      heroi.rec = heroi.rec.map(r => Math.max(0, r - dt)); hitsAte = Math.max(0, hitsAte - dt); if (!hitsAte) hits = 0;
      for (const e of inimigos) {
        if (e.morto) continue;
        e.hit = Math.max(0, e.hit - dt); e.fase += dt;
        const dx = heroi.x - e.x, dist = Math.abs(dx);
        if (!e.acordado && dist < W / ESC * 0.9) e.acordado = true;
        if (!e.acordado && e.t !== 'chefe') continue;
        e.dir = Math.sign(dx) || e.dir;
        e.y = e.voa ? -90 - Math.sin(e.fase * 2) * 30 : 0;
        if (e.golpe > 0) { e.golpe -= dt; if (e.golpe <= 0 && !e.morto) { if (Math.abs(heroi.x - e.x) < e.alc + 20 && heroi.inv <= 0 && Math.abs(heroi.y - (e.voa ? 0 : e.y)) < 100) { const d = e.dano; heroi.vida -= d; heroi.inv = 0.5; heroi.x += e.dir * 40; textos.push({ x: heroi.x, y: heroi.y - 120, t: '-' + d, c: '#ff4d4d', v: 0.8 }); if (heroi.vida <= 0) { heroi.vida = 0; terminar(false); } } } continue; }
        e.cd -= dt;
        if (dist > e.alc) e.x += e.dir * e.vel * dt * (e.hit ? 0.2 : 1);
        else if (e.cd <= 0) { e.golpe = e.t === 'chefe' ? 0.55 : 0.35; e.cd = e.t === 'chefe' ? 1.6 : 1.2 + Math.random(); }
      }
      for (const t of tiros) { t.x += t.vx * dt; t.v -= dt; for (const e of inimigos) if (!e.morto && t.v > 0 && Math.abs(e.x - t.x) < e.r + 14) { dano(e, t.d, Math.sign(t.vx)); t.v = 0; } }
      for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.v -= dt; }
      for (const t of textos) { t.y -= 50 * dt; t.v -= dt; }
      prune(tiros); prune(parts); prune(textos);
      if (!fim && (chefao ? inimigos.every(e => e.morto) : heroi.x >= COMP - 10 && inimigos.filter(e => !e.morto).length <= Math.floor(inimigos.length * 0.15))) terminar(true);
      if (!fim && !chefao && heroi.x >= COMP - 10) { const vivos = inimigos.filter(e => !e.morto).length; if (vivos) { textos.push({ x: heroi.x, y: heroi.y - 140, t: `Derrote os monstros (${vivos})`, c: '#cfe', v: 0.05 }); } }
      cam += ((heroi.x - W / ESC * 0.35) - cam) * Math.min(1, dt * 6); cam = Math.max(0, Math.min(COMP + 200 - W / ESC, cam));
    }
    const prune = l => { for (let i = l.length - 1; i >= 0; i--) if (l[i].v <= 0) l.splice(i, 1); };

    // --- desenho ---
    const T = o.tons || ['#1b2a2b', '#3f6b63'];
    function fundo() {
      const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, T[0]); g.addColorStop(1, '#07080a'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
      // lua e névoa
      cx.fillStyle = 'rgba(230,240,235,.08)'; cx.beginPath(); cx.arc(W * 0.78, H * 0.2, 60 * ESC, 0, 7); cx.fill();
      camadas(0.15, '#1a2226', 0.55, 7); camadas(0.35, '#121719', 0.68, 13); camadas(0.6, '#0b0e10', 0.78, 23);
      const n = cx.createLinearGradient(0, H * 0.5, 0, H); n.addColorStop(0, 'rgba(160,190,185,0)'); n.addColorStop(1, 'rgba(160,190,185,.10)'); cx.fillStyle = n; cx.fillRect(0, H * 0.5, W, H * 0.5);
    }
    function camadas(par, cor, base, sem) {
      cx.fillStyle = cor; const passo = 140 * ESC, off = -(cam * ESC * par) % passo;
      for (let x = off - passo, i = Math.floor(cam * par / 140); x < W + passo; x += passo, i++) {
        const r = Math.abs(Math.sin((i + sem) * 12.9898) * 43758.5453) % 1, h = (60 + r * 150) * ESC, y = H * base;
        cx.fillRect(x, y - h, passo * 0.55, h + H);
        cx.beginPath(); cx.moveTo(x - 6, y - h); cx.lineTo(x + passo * 0.275, y - h - (30 + r * 50) * ESC); cx.lineTo(x + passo * 0.55 + 6, y - h); cx.fill();
        if (r > 0.6) { cx.fillRect(x + passo * 0.62, y - h * 0.6, 10 * ESC, h); for (let k = 0; k < 5; k++) { cx.fillStyle = k % 2 ? cor : 'rgba(200,40,40,.35)'; cx.fillRect(x + passo * 0.62, y - h * 0.6 + k * 10 * ESC, 10 * ESC, 5 * ESC); } cx.fillStyle = cor; } // poste de barbearia
        if (par > 0.3 && r > 0.3) { cx.fillStyle = 'rgba(255,190,90,.22)'; cx.fillRect(x + passo * 0.15, y - h * 0.7, 8 * ESC, 12 * ESC); cx.fillStyle = cor; }
      }
    }
    const X = x => (x - cam) * ESC, Y = y => chao() + y * ESC;
    function pisos() {
      cx.fillStyle = '#050607'; cx.fillRect(0, chao(), W, H - chao());
      cx.strokeStyle = 'rgba(80,110,105,.35)'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(0, chao() + 1); cx.lineTo(W, chao() + 1); cx.stroke();
      for (let x = -((cam * ESC) % (220 * ESC)); x < W; x += 220 * ESC) { cx.fillStyle = '#0b0d0f'; cx.fillRect(x, chao() + 18 * ESC, 26 * ESC, H); cx.fillStyle = 'rgba(57,255,176,.5)'; cx.beginPath(); cx.arc(x + 13 * ESC, chao() + 40 * ESC, 3 * ESC, 0, 7); cx.fill(); }
      // portal do fim
      if (!chefao) { const px = X(COMP + 40); const g = cx.createRadialGradient(px, Y(-70), 5, px, Y(-70), 80 * ESC); g.addColorStop(0, 'rgba(90,255,200,.55)'); g.addColorStop(1, 'rgba(90,255,200,0)'); cx.fillStyle = g; cx.beginPath(); cx.ellipse(px, Y(-70), 36 * ESC, 70 * ESC, 0, 0, 7); cx.fill(); }
    }
    function desenhaSprite() {
      const x = X(heroi.x), y = Y(heroi.y), s = ESC, d = heroi.dir, t = performance.now() / 1000, pisca = heroi.inv > 0 && Math.floor(heroi.inv * 20) % 2;
      const h = 150 * s, w = h * sprite.width / sprite.height, resp = 1 + Math.sin(t * 2.4) * 0.012, passo = heroi.anda ? Math.abs(Math.sin(heroi.anda)) * 5 * s : 0;
      // aura e sombra
      // brilho suave atrás do herói (só um halo, sem "bola" de cor)
      const g = cx.createRadialGradient(x, y - h * 0.5, 0, x, y - h * 0.5, h * 0.42); g.addColorStop(0, vis.cor + '38'); g.addColorStop(0.6, vis.cor + '14'); g.addColorStop(1, vis.cor + '00');
      cx.fillStyle = g; cx.beginPath(); cx.arc(x, y - h * 0.5, h * 0.42, 0, 7); cx.fill();
      cx.fillStyle = 'rgba(0,0,0,.45)'; cx.beginPath(); cx.ellipse(x, y + 2 * s, w * 0.32, 7 * s, 0, 0, 7); cx.fill();
      const ataque = heroi.atq > 0 ? 1 - heroi.atq / 0.28 : 0, avanco = Math.sin(ataque * Math.PI) * 18 * s, giro = heroi.giro > 0 ? heroi.giro * 25 : 0;
      cx.save(); if (pisca) cx.globalAlpha = 0.45;
      cx.translate(x + d * avanco, y - passo); cx.rotate(d * (Math.sin(ataque * Math.PI) * 0.12 + (heroi.noChao ? 0 : -0.08))); if (giro) cx.rotate(giro);
      cx.scale(d * (heroi.giro > 0 ? Math.cos(heroi.giro * 30) : 1), resp); cx.drawImage(sprite, -w / 2, -h, w, h); cx.restore(); cx.globalAlpha = 1;
      if (heroi.atq > 0.06) { cx.strokeStyle = heroi.combo === 2 ? vis.brilho : vis.cor; cx.lineWidth = 5 * s; cx.shadowColor = vis.cor; cx.shadowBlur = 18; cx.beginPath(); cx.arc(x + d * 26 * s, y - h * 0.5, 78 * s, d > 0 ? -1.2 : Math.PI - 1.0, d > 0 ? 1.0 : Math.PI + 1.2); cx.stroke(); cx.shadowBlur = 0; }
      if (heroi.giro > 0) { cx.strokeStyle = vis.brilho; cx.lineWidth = 4 * s; cx.shadowColor = vis.cor; cx.shadowBlur = 20; cx.beginPath(); cx.arc(x, y - h * 0.45, 96 * s, 0, 7); cx.stroke(); cx.shadowBlur = 0; }
      if (Math.random() < 0.35) parts.push({ x: heroi.x + (Math.random() - 0.5) * 50, y: heroi.y - Math.random() * 140, vx: 0, vy: -60, v: 0.5, c: vis.brilho, r: 1.6 });
    }
    function desenhaHeroi() {
      if (sprite) return desenhaSprite();
      const x = X(heroi.x), y = Y(heroi.y), s = ESC, d = heroi.dir, pisca = heroi.inv > 0 && Math.floor(heroi.inv * 20) % 2;
      if (pisca) cx.globalAlpha = 0.5;
      const passo = Math.sin(heroi.anda) * 10 * s;
      // capa
      const vento = Math.sin(performance.now() / 160) * 6 * s + (Math.abs(tecla.dir || tecla.esq ? 1 : 0) * 14 * s);
      cx.fillStyle = eq.capa.cor; cx.beginPath(); cx.moveTo(x - d * 4 * s, y - 62 * s); cx.quadraticCurveTo(x - d * (30 * s + vento), y - 40 * s, x - d * (40 * s + vento), y - 8 * s); cx.lineTo(x - d * 8 * s, y - 22 * s); cx.closePath(); cx.fill();
      if (eq.capa.fogo) for (let k = 0; k < 3; k++) { cx.fillStyle = `rgba(255,${120 + k * 40},20,.5)`; cx.beginPath(); cx.arc(x - d * (36 * s + vento) + Math.random() * 6, y - 10 * s - Math.random() * 14 * s, 4 * s, 0, 7); cx.fill(); }
      cx.fillStyle = '#060607'; cx.strokeStyle = '#060607'; cx.lineCap = 'round';
      // pernas
      cx.lineWidth = 7 * s; cx.beginPath(); cx.moveTo(x, y - 30 * s); cx.lineTo(x + passo, y); cx.moveTo(x, y - 30 * s); cx.lineTo(x - passo, y); cx.stroke();
      // tronco + armadura
      cx.beginPath(); cx.moveTo(x - 9 * s, y - 64 * s); cx.lineTo(x + 9 * s, y - 64 * s); cx.lineTo(x + 6 * s, y - 28 * s); cx.lineTo(x - 6 * s, y - 28 * s); cx.closePath(); cx.fill();
      cx.fillStyle = eq.armadura.cor; cx.globalAlpha *= 0.85; cx.beginPath(); cx.ellipse(x + d * 6 * s, y - 60 * s, 8 * s, 5 * s, 0, 0, 7); cx.fill(); cx.fillRect(x - 6 * s, y - 50 * s, 12 * s, 4 * s); cx.globalAlpha = pisca ? 0.5 : 1;
      // cabeça + topete
      cx.fillStyle = '#060607'; cx.beginPath(); cx.arc(x, y - 76 * s, 11 * s, 0, 7); cx.fill();
      cx.beginPath(); cx.moveTo(x - d * 10 * s, y - 82 * s); cx.lineTo(x - d * 26 * s, y - 96 * s); cx.lineTo(x - d * 2 * s, y - 88 * s); cx.lineTo(x - d * 18 * s, y - 104 * s); cx.lineTo(x + d * 8 * s, y - 86 * s); cx.closePath(); cx.fill();
      cx.fillStyle = '#ff3b3b'; cx.fillRect(x + d * 3 * s, y - 79 * s, d * 7 * s, 2.5 * s); // olho
      // braço + arma
      const ang = heroi.giro > 0 ? performance.now() / 40 : heroi.atq > 0 ? (heroi.combo === 1 ? -1 : 1) * (1 - heroi.atq / 0.28) * 2.6 - 1.2 : -0.5;
      cx.save(); cx.translate(x + d * 4 * s, y - 58 * s); cx.scale(d, 1); cx.rotate(ang);
      cx.lineWidth = 6 * s; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(22 * s, 0); cx.stroke();
      arma(eq.arma, s); cx.restore();
      if (heroi.giro > 0) { cx.strokeStyle = 'rgba(230,240,255,.5)'; cx.lineWidth = 3 * s; cx.beginPath(); cx.arc(x, y - 55 * s, 90 * s, 0, 7); cx.stroke(); }
      if (heroi.atq > 0.1) { cx.strokeStyle = heroi.combo === 2 ? 'rgba(255,140,40,.8)' : 'rgba(240,245,255,.7)'; cx.lineWidth = 4 * s; cx.beginPath(); cx.arc(x + d * 10 * s, y - 55 * s, 70 * s, d > 0 ? -1.2 : Math.PI - 1.0, d > 0 ? 1.0 : Math.PI + 1.2); cx.stroke(); }
      cx.globalAlpha = 1;
    }
    function arma(a, s) {
      cx.fillStyle = a.cor; cx.strokeStyle = a.cor;
      if (a.forma === 'foice') { cx.lineWidth = 4 * s; cx.beginPath(); cx.moveTo(22 * s, 18 * s); cx.lineTo(22 * s, -40 * s); cx.stroke(); cx.beginPath(); cx.moveTo(22 * s, -40 * s); cx.quadraticCurveTo(70 * s, -46 * s, 84 * s, -6 * s); cx.quadraticCurveTo(64 * s, -28 * s, 22 * s, -26 * s); cx.fill(); }
      else if (a.forma === 'tesoura') { cx.lineWidth = 3 * s; for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(22 * s, 0); cx.lineTo(66 * s, k * 10 * s); cx.lineTo(24 * s, k * 3 * s); cx.fill(); cx.beginPath(); cx.arc(18 * s, k * 7 * s, 5 * s, 0, 7); cx.stroke(); } }
      else if (a.forma === 'maquina') { cx.fillRect(22 * s, -8 * s, 40 * s, 16 * s); cx.fillStyle = '#e9fbff'; for (let k = 0; k < 5; k++) cx.fillRect(62 * s, -8 * s + k * 3.5 * s, 8 * s, 2 * s); }
      else { cx.beginPath(); cx.moveTo(20 * s, -3 * s); cx.quadraticCurveTo(52 * s, -14 * s, 70 * s, -2 * s); cx.lineTo(20 * s, 4 * s); cx.closePath(); cx.fill(); }
    }
    function desenhaInimigo(e) {
      const x = X(e.x), y = Y(e.y), s = ESC * (e.t === 'chefe' ? 1 : 1), r = e.r * ESC, d = e.dir, bate = e.golpe > 0;
      cx.fillStyle = e.hit ? '#3a3f45' : '#050506';
      if (e.t === 'tesoura') {
        cx.save(); cx.translate(x, y - 20 * s); cx.rotate(Math.sin(e.fase * 8) * 0.5 + (bate ? d * 0.8 : 0));
        for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(d * 40 * s, k * 12 * s); cx.lineTo(d * 6 * s, k * 3 * s); cx.fill(); cx.strokeStyle = cx.fillStyle; cx.lineWidth = 3 * s; cx.beginPath(); cx.arc(-d * 6 * s, k * 8 * s, 6 * s, 0, 7); cx.stroke(); }
        cx.restore(); olhos(x - d * 4 * s, y - 22 * s, 2.5 * s); barra(e, x, y - 46 * s); return;
      }
      const cy = y - r - (e.t === 'chefe' ? 30 * s : 8 * s) - Math.abs(Math.sin(e.fase * (e.t === 'piolho' ? 14 : 7))) * 4 * s;
      // corpo peludo
      cx.beginPath(); for (let k = 0; k <= 18; k++) { const a = (k / 18) * Math.PI * 2, rr = r * (k % 2 ? 1 : 1.28); cx.lineTo(x + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92); } cx.fill();
      // pernas
      cx.strokeStyle = cx.fillStyle; cx.lineWidth = (e.t === 'chefe' ? 12 : 5) * s; const p = Math.sin(e.fase * 10) * 6 * s;
      cx.beginPath(); cx.moveTo(x - r * 0.4, cy + r * 0.6); cx.lineTo(x - r * 0.4 + p, y); cx.moveTo(x + r * 0.4, cy + r * 0.6); cx.lineTo(x + r * 0.4 - p, y); cx.stroke();
      // braço com arma (pente/escova)
      cx.save(); cx.translate(x + d * r * 0.8, cy); cx.scale(d, 1); cx.rotate(bate ? 1.2 - e.golpe * 3 : -0.6); cx.fillRect(0, -3 * s, r * 1.1, 6 * s); for (let k = 0; k < 6; k++) cx.fillRect(r * 0.5 + k * r * 0.1, 0, 2 * s, r * 0.35); cx.restore();
      if (e.t === 'chefe') { cx.fillStyle = '#c9a227'; cx.beginPath(); cx.moveTo(x - 26 * s, cy - r * 1.15); for (let k = 0; k < 5; k++) { cx.lineTo(x - 26 * s + k * 13 * s, cy - r * 1.15 - (k % 2 ? 0 : 22 * s)); } cx.lineTo(x + 26 * s, cy - r * 1.15); cx.fill(); }
      olhos(x + d * r * 0.3, cy - r * 0.2, (e.t === 'chefe' ? 7 : 3.5) * s);
      barra(e, x, cy - r * 1.5 - (e.t === 'chefe' ? 26 * s : 0));
    }
    function olhos(x, y, r) { cx.fillStyle = '#39ffb0'; cx.shadowColor = '#39ffb0'; cx.shadowBlur = 10; cx.beginPath(); cx.ellipse(x - r * 1.6, y, r, r * 0.6, 0, 0, 7); cx.ellipse(x + r * 1.6, y, r, r * 0.6, 0, 0, 7); cx.fill(); cx.shadowBlur = 0; }
    function barra(e, x, y) { if (e.vida >= e.vidaMax) return; const w = (e.t === 'chefe' ? 160 : 40) * ESC; cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillRect(x - w / 2, y, w, 5 * ESC); cx.fillStyle = '#e2343a'; cx.fillRect(x - w / 2, y, w * Math.max(0, e.vida / e.vidaMax), 5 * ESC); }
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
      fundo(); pisos();
      for (const e of inimigos) if (!e.morto) desenhaInimigo(e);
      desenhaHeroi();
      for (const t of tiros) { cx.save(); cx.translate(X(t.x), Y(-55)); cx.rotate(performance.now() / 50); cx.fillStyle = '#e8eef5'; cx.beginPath(); cx.moveTo(-12 * ESC, 0); cx.quadraticCurveTo(0, -8 * ESC, 12 * ESC, 0); cx.lineTo(-12 * ESC, 3 * ESC); cx.fill(); cx.restore(); }
      for (const p of parts) { cx.globalAlpha = Math.max(0, Math.min(1, p.v * 2)); cx.fillStyle = p.c; cx.beginPath(); cx.arc(X(p.x), Y(p.y - chao() / ESC + chao() / ESC), p.r * ESC, 0, 7); cx.fill(); }
      cx.globalAlpha = 1;
      for (const t of textos) { cx.globalAlpha = Math.max(0, Math.min(1, t.v * 2)); cx.font = `800 ${(t.g ? 30 : 22) * ESC}px Archivo, sans-serif`; cx.textAlign = 'center'; cx.lineWidth = 4 * ESC; cx.strokeStyle = '#000'; cx.strokeText(t.t, X(t.x), Y(t.y)); cx.fillStyle = t.c; cx.fillText(t.t, X(t.x), Y(t.y)); }
      cx.globalAlpha = 1;
      if (hits >= 3) { cx.save(); cx.translate(60 * ESC, H * 0.42); cx.rotate(-0.08); cx.font = `italic 900 ${46 * ESC}px Archivo, sans-serif`; cx.textAlign = 'left'; cx.lineWidth = 6 * ESC; cx.strokeStyle = '#000'; cx.strokeText(hits + ' GOLPES!', 0, 0); cx.fillStyle = '#ff8a1a'; cx.fillText(hits + ' GOLPES!', 0, 0); cx.restore(); }
      hud();
    }
    function laco(t) {
      const dt = Math.min(0.05, (t - ultimo) / 1000); ultimo = t;
      if (!pausa) passo(dt);
      quadro();
      raf = requestAnimationFrame(laco);
    }
    raf = requestAnimationFrame(t => { ultimo = t; laco(t); });
    // dica inicial
    textos.push({ x: heroi.x + 160, y: -170, t: o.titulo, c: '#f2e6c9', v: 2.2, g: true });

    function terminar(venceu, desistiu) {
      if (fim) return; fim = { venceu, sobra: Math.round(tempo) };
      const est = estrelasDe(venceu, fim.sobra);
      setTimeout(() => {
        const r = o.aoTerminar ? o.aoTerminar({ venceu, estrelas: est, sobra: fim.sobra, desistiu: !!desistiu }) : null;
        if (desistiu) { fechar(); return; }
        const usado = TEMPO - fim.sobra;
        msg.hidden = false;
        msg.innerHTML = `<div class="lg-caixa lg-res"><h3>${venceu ? (chefao ? 'Chefão derrotado!' : 'Fase concluída!') : heroi.vida <= 0 ? 'Você caiu…' : 'O tempo acabou'}</h3>
          <div class="lg-est">${[1, 2, 3].map(i => `<span class="${i <= est ? 'on' : ''}">★</span>`).join('')}</div>
          <p>Tempo: <b>${Math.floor(usado / 60)}:${String(usado % 60).padStart(2, '0')}</b>${r && r.recorde ? ' · melhor resultado!' : ''}</p>
          ${r && (r.g || r.xp) ? `<div class="lg-recomp">${r.g ? `<span class="lg-gema">💎 +${r.g}</span>` : ''}${r.xp ? `<span class="lg-xp">XP +${r.xp}</span>` : ''}${r.bau ? `<span class="lg-gema">🧰 baú aberto: +${r.bau} 💎</span>` : ''}</div>` : venceu ? '<p class="lg-dica">Mais estrelas = mais gemas. Para moedas, o caminho é o atendimento!</p>' : '<p class="lg-dica">Equipamentos melhores deixam seu herói mais forte. Eles vêm das moedas do trabalho.</p>'}
          <div class="lg-bts"><button type="button" data-a="mapa" class="lg-sec">Mapa</button>${venceu && o.proxima && !chefao ? '<button type="button" data-a="prox">Próxima fase</button>' : ''}</div></div>`;
      }, venceu ? 700 : 900);
    }
    function fechar(silencio) {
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

  window.Lendas = { VISUAIS, visualDe, JOGO_INICIO, ITENS, INICIAIS, HABILIDADES, RAR_COR, FASES, TEMPO, BAUS, item, meses, mundos, nivelDe, xpDoNivel, carteira, equipado, atributos, poder, possui, estrelasDe, recompensa, abrirFase };
})();
