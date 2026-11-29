/* Lendas da Navalha — herói com esqueleto (animação por ossos), desenhado em vetor no canvas.
   O corpo é feito de peças (tronco, braços, pernas, capa, espada) presas a um esqueleto; cada movimento
   (parado, correr, pular, investida, 3 golpes do combo, giro, dano, vitória) é uma sequência de poses
   interpolada no tempo. A cabeça vem do avatar ilustrado do barbeiro (recortada automaticamente).
   Exposto em window.HeroiRig.criar({ corpo: Image|null, visual, eq }). */
(function () {
  'use strict';
  // Medidas (unidades do mundo; o herói tem ~112 de altura)
  const L = { coxa: 25, canela: 24, tronco: 31, pesc: 4, braco: 18, ante: 17, cab: 30 };
  // Ângulos: braços/pernas 0 = para baixo, π/2 = para a frente, π = para cima, -π/2 = para trás.
  // aF/aT = dobra do cotovelo (para a frente); jF/jT = dobra do joelho (para trás); esp = punho (espada).
  const BASE = { x: 0, y: 0, tronco: 0.08, cabeca: -0.04, bF: 0.35, aF: 0.95, esp: 0.9, bT: -0.1, aT: 0.6, pF: 0.3, jF: 0.35, pT: -0.25, jT: 0.3 };
  const K = Object.keys(BASE);
  const P = o => Object.assign({}, BASE, o);
  const mix = (a, b, t) => { const o = {}; for (const k of K) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
  const suave = t => t * t * (3 - 2 * t), rapido = t => 1 - Math.pow(1 - t, 4);
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  // Golpes do combo: quadros-chave no progresso 0..1 (preparo → corte rápido → acompanhamento).
  const PERNA_BASE = { pF: 0.35, jF: 0.4, pT: -0.35, jT: 0.3 };
  const AVANCO = { pF: 0.85, jF: 0.8, pT: -0.6, jT: 0.25 };
  const GOLPES = [
    [ // corte diagonal de cima para baixo
      { u: 0, p: P({ ...PERNA_BASE, bF: 2.6, aF: 0.5, esp: 0.5, tronco: -0.05, bT: 0.3, aT: 0.7 }) },
      { u: 0.2, e: suave, p: P({ ...PERNA_BASE, bF: 3.3, aF: 0.7, esp: 0.6, tronco: -0.16, bT: 0.6, aT: 0.8, cabeca: -0.12 }) },
      { u: 0.45, e: rapido, p: P({ ...AVANCO, bF: 1.05, aF: 0.15, esp: 0.2, tronco: 0.38, bT: -0.9, aT: 0.4, cabeca: 0.12 }) },
      { u: 1, e: suave, p: P({ ...AVANCO, bF: 0.8, aF: 0.4, esp: 0.45, tronco: 0.26, bT: -0.6, aT: 0.6 }) },
    ],
    [ // corte de baixo para cima
      { u: 0, p: P({ pF: 0.8, jF: 1.2, pT: -0.4, jT: 0.9, bF: 0.9, aF: 0.3, esp: -0.4, tronco: 0.3 }) },
      { u: 0.15, e: suave, p: P({ pF: 0.85, jF: 1.3, pT: -0.45, jT: 1.0, bF: 0.55, aF: 0.4, esp: -0.6, tronco: 0.38, bT: -0.6, aT: 0.5 }) },
      { u: 0.42, e: rapido, p: P({ pF: 0.35, jF: 0.15, pT: -0.35, jT: 0.2, bF: 3.0, aF: 0.2, esp: 0.4, tronco: -0.2, bT: -1.2, aT: 0.3, cabeca: -0.2, y: -4 }) },
      { u: 1, e: suave, p: P({ pF: 0.4, jF: 0.3, pT: -0.35, jT: 0.3, bF: 2.7, aF: 0.4, esp: 0.35, tronco: -0.1, bT: -0.7, aT: 0.5 }) },
    ],
    [ // golpe pesado: salta e desce a lâmina
      { u: 0, p: P({ pF: 0.9, jF: 1.4, pT: -0.5, jT: 1.0, bF: -0.9, aF: 0.3, esp: -0.3, tronco: 0.3, bT: 0.4, aT: 0.6 }) },
      { u: 0.25, e: suave, p: P({ pF: 0.9, jF: 1.3, pT: 0.1, jT: 1.2, bF: 3.4, aF: 0.3, esp: 0.3, tronco: -0.3, bT: 3.0, aT: 0.3, cabeca: -0.2, y: -18 }) },
      { u: 0.5, e: rapido, p: P({ pF: 1.1, jF: 1.5, pT: -0.9, jT: 0.4, bF: 1.4, aF: 0, esp: 0, tronco: 0.65, bT: 1.0, aT: 0.3, cabeca: 0.2 }) },
      { u: 1, e: suave, p: P({ pF: 1.05, jF: 1.45, pT: -0.85, jT: 0.4, bF: 1.25, aF: 0.15, esp: 0.15, tronco: 0.55, bT: 0.7, aT: 0.5 }) },
    ],
  ];
  function amostra(chaves, u) {
    u = lim(u, 0, 1);
    for (let i = 0; i < chaves.length - 1; i++) {
      const a = chaves[i], b = chaves[i + 1];
      if (u <= b.u) return mix(a.p, b.p, (b.e || suave)((u - a.u) / (b.u - a.u)));
    }
    return chaves[chaves.length - 1].p;
  }
  const PULO_SOBE = P({ tronco: 0.15, pF: 1.1, jF: 1.7, pT: 0.3, jT: 1.5, bF: -0.5, aF: 0.9, esp: -1.0, bT: 2.4, aT: 0.4 });
  const PULO_DESCE = P({ tronco: 0.05, pF: 0.5, jF: 0.5, pT: -0.25, jT: 0.8, bF: 1.9, aF: 0.4, esp: 0.5, bT: 2.0, aT: 0.5 });
  const INVESTIDA = P({ tronco: 0.8, pF: 1.2, jF: 1.5, pT: -1.0, jT: 0.5, bF: -1.4, aF: -0.1, esp: -0.1, bT: -1.3, aT: 0.2, cabeca: -0.4, y: 4 });
  const FERIDO = P({ tronco: -0.4, cabeca: -0.3, bF: 1.8, aF: 0.8, esp: 0.3, bT: 2.2, aT: 0.6, pF: 0.6, jF: 0.9, pT: -0.1, jT: 0.4 });
  const VITORIA = P({ bF: 3.1, aF: 0.15, esp: 0.05, bT: 0.2, aT: 0.6, tronco: -0.05, cabeca: -0.15, pF: 0.25, jF: 0.1, pT: -0.25, jT: 0.1 });
  const GIRO = P({ bF: 1.57, aF: 0, esp: 0, bT: -1.57, aT: 0, tronco: 0.1, pF: 0.4, jF: 0.5, pT: -0.4, jT: 0.4 });
  const parado = t => P({ tronco: 0.08 + Math.sin(t * 2.2) * 0.025, bT: -0.1 + Math.sin(t * 2.2 + 1) * 0.04, esp: 0.9 + Math.sin(t * 2.2) * 0.05, bF: 0.35 + Math.sin(t * 2.2 + 0.5) * 0.03, cabeca: -0.04 + Math.sin(t * 1.1) * 0.03 });
  const corrida = f => P({
    tronco: 0.26, cabeca: -0.12, y: -3 * Math.abs(Math.sin(f)),
    pF: 0.8 * Math.sin(f), jF: 0.15 + 1.35 * Math.max(0, Math.cos(f)),
    pT: 0.8 * Math.sin(f + Math.PI), jT: 0.15 + 1.35 * Math.max(0, Math.cos(f + Math.PI)),
    bF: -0.6 + 0.15 * Math.sin(f), aF: 0.5, esp: -1.3,
    bT: 0.75 * Math.sin(f), aT: 1.1,
  });

  // Recorta a cabeça do avatar de corpo inteiro (fundo transparente): procura o rosto pela cor de pele
  // (maior mancha de pele na parte de cima da figura), para não confundir com chamas, auras ou armas.
  function recortaCabeca(im) {
    if (!im || !im.width) return null;
    try {
      const sw = 200, sh = Math.round(im.height * sw / im.width);
      const c = document.createElement('canvas'); c.width = sw; c.height = sh; const x = c.getContext('2d'); x.drawImage(im, 0, 0, sw, sh);
      const d = x.getImageData(0, 0, sw, sh).data, conta = new Array(sh).fill(0);
      for (let y = 0; y < sh; y++) for (let i = 0; i < sw; i++) if (d[(y * sw + i) * 4 + 3] > 120) conta[y]++;
      let topo = conta.findIndex(n => n >= 3), base = sh - 1; while (base > 0 && conta[base] < 3) base--;
      if (topo < 0 || base - topo < 40) return null;
      const Hf = base - topo, ate = Math.min(sh, Math.round(topo + Hf * 0.4));
      const pele = (r, g, b) => r > 60 && r > g && g > b && r - b > 22 && b / r > 0.28 && g / r > 0.45 && g / r < 0.88;
      const m = new Uint8Array(sw * sh);
      for (let y = topo; y < ate; y++) for (let i = 0; i < sw; i++) { const k = (y * sw + i) * 4; if (d[k + 3] > 200 && pele(d[k], d[k + 1], d[k + 2])) m[y * sw + i] = 1; }
      // maior mancha conectada
      let melhor = null; const pilha = [];
      for (let y = topo; y < ate; y++) for (let i = 0; i < sw; i++) {
        if (m[y * sw + i] !== 1) continue;
        let n = 0, x0 = i, x1 = i, y0 = y, y1 = y, sx = 0; pilha.push(y * sw + i); m[y * sw + i] = 2;
        while (pilha.length) {
          const q = pilha.pop(), qy = (q / sw) | 0, qx = q - qy * sw; n++; sx += qx;
          if (qx < x0) x0 = qx; if (qx > x1) x1 = qx; if (qy < y0) y0 = qy; if (qy > y1) y1 = qy;
          for (const v of [q - 1, q + 1, q - sw, q + sw]) if (v >= 0 && v < m.length && m[v] === 1) { m[v] = 2; pilha.push(v); }
        }
        // rosto: mancha mais alta entre as grandes (mãos costumam ficar mais abaixo)
        const nota = n * (1.4 - (y0 - topo) / Hf);
        if (n >= 25 && (!melhor || nota > melhor.nota)) melhor = { n, x0, x1, y0, y1, cx: sx / n, nota };
      }
      let meio, lado, alto, y0;
      if (melhor) { const t = Math.max(melhor.x1 - melhor.x0, melhor.y1 - melhor.y0); lado = Math.max(t * 2.1, Hf * 0.12); meio = melhor.cx; y0 = melhor.y0 - lado * 0.4; alto = lado * 0.98; }
      else {
        let sx = 0, n = 0; for (let y = topo; y < topo + Hf * 0.09; y++) for (let i = 0; i < sw; i++) if (d[(y * sw + i) * 4 + 3] > 120) { sx += i; n++; }
        meio = sx / Math.max(1, n); lado = Hf * 0.17; alto = Hf * 0.15; y0 = topo - Hf * 0.012;
      }
      const f = im.width / sw;
      const out = document.createElement('canvas'); out.width = 160; out.height = Math.round(160 * alto / lado); const o = out.getContext('2d');
      if (melhor) { o.beginPath(); o.ellipse(out.width / 2, out.height * 0.47, out.width * 0.4, out.height * 0.52, 0, 0, 7); o.clip(); } // tira chamas/armas em volta
      o.drawImage(im, (meio - lado / 2) * f, y0 * f, lado * f, alto * f, 0, 0, out.width, out.height);
      o.globalCompositeOperation = 'destination-out'; const g = o.createLinearGradient(0, out.height * 0.8, 0, out.height); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); o.fillStyle = g; o.fillRect(0, 0, out.width, out.height);
      return { c: out, ar: out.height / out.width };
    } catch (e) { return null; }
  }

  function criar(op) {
    const vis = op.visual || { cor: '#4aa3ff', brilho: '#9fd4ff' }, eq = op.eq || {};
    const capaCor = (eq.capa && eq.capa.id !== 'c0' && eq.capa.cor) || vis.cor;
    const placa = (eq.armadura && eq.armadura.id !== 'r0' && eq.armadura.cor) || '#22252c';
    const OURO = '#e8b53c', TERNO = '#15171d', SOMBRA = '#08090c', BOTA = '#0b0c10';
    const arma = eq.arma || { forma: 'navalha', cor: '#cfd6dd' };
    let cabeca = null, pose = parado(0), t = 0, fase = 0, antesChao = true, amassa = 0, giroU = -1;
    let capa = null; const rastroLamina = [];
    let J = null; // juntas calculadas

    function esqueleto(p) {
      const v = (a, l) => [Math.sin(a) * l, Math.cos(a) * l], soma = (a, b) => [a[0] + b[0], a[1] + b[1]];
      const q = [p.x, 0];
      const jF = soma(q, v(p.pF, L.coxa)), tF = soma(jF, v(p.pF - p.jF, L.canela));
      const jT = soma(q, v(p.pT, L.coxa)), tT = soma(jT, v(p.pT - p.jT, L.canela));
      const desce = Math.max(tF[1], tT[1]) + 4, dy = -desce + p.y;
      const sobe = pt => [pt[0], pt[1] + dy];
      const Q = sobe(q), tr = p.tronco;
      const ombro = soma(Q, [Math.sin(tr) * (L.tronco - 3), -Math.cos(tr) * (L.tronco - 3)]);
      const pesc = soma(Q, [Math.sin(tr) * (L.tronco + L.pesc), -Math.cos(tr) * (L.tronco + L.pesc)]);
      const oF = soma(ombro, [Math.cos(tr) * 2, Math.sin(tr) * 2]), oT = soma(ombro, [-Math.cos(tr) * 3, -Math.sin(tr) * 3]);
      const aBF = p.bF + tr, aBT = p.bT + tr;
      const cF = soma(oF, v(aBF, L.braco)), mF = soma(cF, v(aBF + p.aF, L.ante));
      const cT = soma(oT, v(aBT, L.braco)), mT = soma(cT, v(aBT + p.aT, L.ante));
      return { Q, tr, ombro, pesc, oF, oT, cF, mF, cT, mT, aAnteF: aBF + p.aF, aAnteT: aBT + p.aT, aEsp: aBF + p.aF + p.esp,
        jF: sobe(jF), tF: sobe(tF), jT: sobe(jT), tT: sobe(tT), aCanF: p.pF - p.jF, aCanT: p.pT - p.jT, cab: tr + p.cabeca };
    }

    // estado: { mov, noChao, vy, atq (0..1 ou -1), combo, dash, giro (0..1 ou -1), ferido, vitoria }
    function atualiza(dt, e) {
      t += dt;
      let alvo, k = 16;
      giroU = e.giro >= 0 ? e.giro : -1;
      if (e.vitoria) { alvo = VITORIA; k = 8; }
      else if (giroU >= 0) { alvo = GIRO; k = 30; }
      else if (e.atq >= 0) { alvo = amostra(GOLPES[e.combo % 3], e.atq); k = 45; }
      else if (e.dash) { alvo = INVESTIDA; k = 30; }
      else if (e.ferido) { alvo = FERIDO; k = 22; }
      else if (!e.noChao) { alvo = mix(PULO_SOBE, PULO_DESCE, lim((e.vy + 150) / 600, 0, 1)); k = 12; }
      else if (e.mov) { fase += dt * 13; alvo = corrida(fase); k = 18; }
      else { fase = 0; alvo = parado(t); k = 10; }
      pose = mix(pose, alvo, 1 - Math.exp(-k * dt));
      if (e.noChao && !antesChao) amassa = 1;
      antesChao = e.noChao; amassa = Math.max(0, amassa - dt * 6);
    }

    // Converte um ponto do esqueleto (unidades) em pixels da tela.
    let TR = null;
    const tela = pt => { const px = TR.d * TR.s * pt[0], py = TR.s * pt[1] + TR.pv, c = Math.cos(TR.rot), s = Math.sin(TR.rot); return [TR.x + px * c - py * s, TR.y - TR.pv + px * s + py * c]; };

    function atualizaCapa(dt) {
      const anc = tela([J.pesc[0] - 4 * Math.cos(J.tr), J.pesc[1] + 3]), N = 9, seg = 7.2 * TR.s;
      if (!capa) { capa = []; for (let i = 0; i < N; i++) capa.push({ x: anc[0] - TR.d * i * seg * 0.5, y: anc[1] + i * seg, px: anc[0] - TR.d * i * seg * 0.5, py: anc[1] + i * seg }); }
      dt = Math.min(dt, 1 / 30);
      const g = 900 * TR.s, vento = (Math.sin(t * 3.1) * 60 + Math.sin(t * 7.3) * 25) * TR.s;
      for (let i = 1; i < N; i++) {
        const p = capa[i], vx = (p.x - p.px) * 0.96, vy = (p.y - p.py) * 0.96;
        p.px = p.x; p.py = p.y;
        p.x += vx + (-TR.d * 260 * TR.s + vento * (i / N)) * dt * dt; p.y += vy + g * dt * dt;
      }
      capa[0].x = anc[0]; capa[0].y = anc[1]; capa[0].px = anc[0]; capa[0].py = anc[1];
      for (let it = 0; it < 4; it++) for (let i = 1; i < N; i++) {
        const a = capa[i - 1], b = capa[i], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, df = (l - seg) / l;
        if (i === 1) { b.x -= dx * df; b.y -= dy * df; } else { a.x += dx * df * 0.5; a.y += dy * df * 0.5; b.x -= dx * df * 0.5; b.y -= dy * df * 0.5; }
      }
    }

    function desenha(cx, o) {
      // o: { x, y (pés, pixels), s (escala), d (direção), rot, dt, fantasma (cor), alpha }
      const p = Object.assign({}, pose);
      if (amassa) { p.jF += 0.7 * amassa; p.jT += 0.6 * amassa; p.pF += 0.3 * amassa; p.tronco += 0.2 * amassa; }
      J = esqueleto(p);
      const giroEsc = giroU >= 0 ? Math.cos(giroU * Math.PI * 4) : 1;
      TR = { x: o.x, y: o.y, s: o.s, d: o.d * (Math.abs(giroEsc) < 0.15 ? 0.15 * Math.sign(giroEsc || 1) : giroEsc), rot: o.rot || 0, pv: 56 * o.s };
      const fant = o.fantasma;
      if (!fant) atualizaCapa(o.dt || 0);
      cx.save(); cx.globalAlpha = o.alpha == null ? 1 : o.alpha;
      if (!fant) desenhaCapa(cx);
      cx.translate(o.x, o.y - TR.pv); cx.rotate(TR.rot); cx.translate(0, TR.pv); cx.scale(TR.d * o.s, o.s);
      const cor = c => fant || c;
      const contorno = !fant;
      // braço de trás
      membro(cx, J.oT, J.cT, 7, 6, cor(SOMBRA)); membro(cx, J.cT, J.mT, 6, 5, cor(SOMBRA)); bola(cx, J.mT, 3.4, cor('#050507'));
      // perna de trás
      perna(cx, J.Q, J.jT, J.tT, J.aCanT, true, cor, false);
      // tronco
      tronco(cx, J, cor, contorno);
      // perna da frente
      perna(cx, J.Q, J.jF, J.tF, J.aCanF, false, cor, contorno);
      // pescoço e cabeça
      membro(cx, J.ombro, J.pesc, 6, 6, cor('#1a1410'));
      desenhaCabeca(cx, J, fant);
      // braço da frente com a espada
      membro(cx, J.oF, J.cF, 8, 7, cor(TERNO)); if (contorno) aro(cx, () => membroPath(cx, J.oF, J.cF, 8, 7));
      cx.save(); cx.translate(J.oF[0], J.oF[1]); cx.rotate(-(J.tr + pose.bF) * 0.35); cx.fillStyle = cor(placa); cx.beginPath(); cx.ellipse(0.5, 1, 7.2, 5.6, 0, 0, 7); cx.fill(); if (!fant) { cx.strokeStyle = OURO; cx.lineWidth = 1.3; cx.stroke(); } cx.restore();
      membro(cx, J.cF, J.mF, 7, 6, cor(TERNO));
      // bracelete (armadura) no antebraço
      const meio = [J.cF[0] + (J.mF[0] - J.cF[0]) * 0.55, J.cF[1] + (J.mF[1] - J.cF[1]) * 0.55];
      membro(cx, meio, J.mF, 7.4, 6.6, cor(placa)); if (!fant) { cx.strokeStyle = OURO; cx.lineWidth = 1; membroPath(cx, meio, J.mF, 7.4, 6.6); cx.stroke(); }
      espada(cx, J.mF, J.aEsp, fant);
      bola(cx, J.mF, 3.8, cor('#0a0a0d'));
      cx.restore();
      if (!fant) registraLamina(o.dt || 0, o.atacando);
    }

    function membroPath(cx, a, b, w1, w2) {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, an = Math.atan2(ny, nx);
      cx.beginPath(); cx.moveTo(a[0] + nx * w1 / 2, a[1] + ny * w1 / 2); cx.lineTo(b[0] + nx * w2 / 2, b[1] + ny * w2 / 2);
      cx.arc(b[0], b[1], w2 / 2, an, an + Math.PI, true); cx.lineTo(a[0] - nx * w1 / 2, a[1] - ny * w1 / 2); cx.arc(a[0], a[1], w1 / 2, an + Math.PI, an, true); cx.closePath();
    }
    function membro(cx, a, b, w1, w2, c) { cx.fillStyle = c; membroPath(cx, a, b, w1, w2); cx.fill(); }
    function bola(cx, p, r, c) { cx.fillStyle = c; cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); cx.fill(); }
    function aro(cx, caminho) { cx.save(); cx.globalAlpha *= 0.55; cx.strokeStyle = vis.cor; cx.lineWidth = 1; caminho(); cx.stroke(); cx.restore(); }

    function perna(cx, Q, J1, T, aCan, tras, cor, contorno) {
      const base = cor(tras ? SOMBRA : TERNO);
      membro(cx, Q, J1, tras ? 10 : 11, 8.5, base);
      membro(cx, J1, T, 8.5, 7, base);
      if (contorno) aro(cx, () => { membroPath(cx, Q, J1, 11, 8.5); cx.moveTo(0, 0); membroPath(cx, J1, T, 8.5, 7); });
      // bota: metade de baixo da canela + pé
      const b0 = [J1[0] + (T[0] - J1[0]) * 0.42, J1[1] + (T[1] - J1[1]) * 0.42];
      membro(cx, b0, T, 9, 8, cor(tras ? '#050506' : BOTA));
      if (!tras && contorno) { cx.strokeStyle = OURO; cx.lineWidth = 1.4; const n = [-(T[1] - J1[1]), T[0] - J1[0]], l = Math.hypot(n[0], n[1]) || 1; cx.beginPath(); cx.moveTo(b0[0] + n[0] / l * 4.6, b0[1] + n[1] / l * 4.6); cx.lineTo(b0[0] - n[0] / l * 4.6, b0[1] - n[1] / l * 4.6); cx.stroke(); }
      cx.save(); cx.translate(T[0], T[1]); cx.rotate(-aCan * 0.5); cx.fillStyle = cor(tras ? '#050506' : BOTA);
      cx.beginPath(); cx.moveTo(-4.5, -2); cx.lineTo(4, -3.5); cx.quadraticCurveTo(12, -1.5, 12, 3.5); cx.lineTo(-5, 3.5); cx.closePath(); cx.fill();
      if (!tras && contorno) { cx.fillStyle = OURO; cx.fillRect(-5, 2.3, 17, 1.2); }
      cx.restore();
      // joelheira
      if (!tras) { cx.fillStyle = cor(placa); cx.beginPath(); cx.ellipse(J1[0] + 1.5, J1[1], 4.6, 5.4, 0, 0, 7); cx.fill(); if (contorno) { cx.strokeStyle = OURO; cx.lineWidth = 1; cx.stroke(); } }
    }

    function tronco(cx, J, cor, contorno) {
      cx.save(); cx.translate(J.Q[0], J.Q[1]); cx.rotate(J.tr);
      const forma = () => { cx.beginPath(); cx.moveTo(-7.5, 3); cx.lineTo(7.5, 3); cx.quadraticCurveTo(11, -12, 10.5, -22); cx.quadraticCurveTo(10, -31, 4, -33); cx.lineTo(-7, -33); cx.quadraticCurveTo(-11, -31, -10.5, -22); cx.quadraticCurveTo(-10, -10, -7.5, 3); cx.closePath(); };
      cx.fillStyle = cor(TERNO); forma(); cx.fill();
      if (contorno) {
        aro(cx, forma);
        // placa do peito (armadura)
        cx.fillStyle = placa; cx.beginPath(); cx.moveTo(1, -30); cx.quadraticCurveTo(11, -27, 10, -17); cx.quadraticCurveTo(8, -11, 2, -10); cx.closePath(); cx.fill();
        cx.strokeStyle = OURO; cx.lineWidth = 1.2; cx.stroke();
        // gravata dourada e friso da frente
        cx.fillStyle = OURO; cx.beginPath(); cx.moveTo(5.5, -31); cx.lineTo(8.5, -31); cx.lineTo(8, -20); cx.lineTo(6.6, -17.5); cx.lineTo(5.2, -20); cx.closePath(); cx.fill();
        cx.strokeStyle = OURO; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(9.5, -16); cx.quadraticCurveTo(8.6, -6, 7.2, 2); cx.stroke();
        // gola alta
        cx.fillStyle = '#0d0e12'; cx.beginPath(); cx.moveTo(-6, -32); cx.lineTo(-9, -40); cx.lineTo(-3, -36); cx.lineTo(4, -33); cx.closePath(); cx.fill(); cx.strokeStyle = OURO; cx.lineWidth = 0.9; cx.stroke();
      }
      // cinto
      cx.fillStyle = cor('#060608'); cx.fillRect(-8.5, -4.5, 17.5, 5);
      if (contorno) { cx.fillStyle = OURO; cx.fillRect(5.5, -4, 3.4, 4); }
      cx.restore();
    }

    function desenhaCabeca(cx, J, fant) {
      cx.save(); cx.translate(J.pesc[0], J.pesc[1]); cx.rotate(J.cab);
      if (!cabeca && op.corpo) cabeca = recortaCabeca(op.corpo) || false;
      if (cabeca && !fant) {
        const h = L.cab, w = h / cabeca.ar; cx.drawImage(cabeca.c, -w / 2 + 1, -h * 0.9, w, h);
      } else {
        cx.fillStyle = fant || '#0c0c0f'; cx.beginPath(); cx.ellipse(1, -10, 8.5, 10, 0, 0, 7); cx.fill();
        cx.beginPath(); cx.moveTo(-8, -12); cx.lineTo(-17, -20); cx.lineTo(-6, -18); cx.lineTo(-14, -27); cx.lineTo(2, -21); cx.lineTo(4, -21); cx.closePath(); cx.fill();
        if (!fant) { cx.fillStyle = vis.brilho; cx.fillRect(4.5, -12, 4, 1.6); }
      }
      cx.restore();
    }

    function espada(cx, m, ang, fant) {
      cx.save(); cx.translate(m[0], m[1]); cx.rotate(Math.atan2(Math.cos(ang), Math.sin(ang)));
      const f = arma.forma;
      cx.fillStyle = fant || '#14100a'; cx.fillRect(-8, -1.8, 10, 3.6); // cabo
      if (!fant) { cx.fillStyle = OURO; cx.fillRect(-9.5, -2.2, 2, 4.4); }
      cx.fillStyle = fant || OURO; cx.beginPath(); cx.ellipse(2.5, 0, 1.8, f === 'maquina' ? 0 : 6, 0, 0, 7); cx.fill(); // guarda
      const corL = fant || arma.cor || '#cfd6dd';
      if (!fant) { cx.shadowColor = vis.cor; cx.shadowBlur = 10; }
      if (f === 'foice') {
        cx.fillStyle = fant || '#2a2420'; cx.fillRect(3, -1.4, 40, 2.8);
        cx.fillStyle = corL; cx.beginPath(); cx.moveTo(40, -1); cx.quadraticCurveTo(46, -26, 22, -34); cx.quadraticCurveTo(38, -20, 34, -1); cx.closePath(); cx.fill();
      } else if (f === 'tesoura') {
        cx.fillStyle = corL; for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(3, k * 1); cx.lineTo(44, k * 5); cx.lineTo(4, k * 4.5); cx.closePath(); cx.fill(); }
      } else if (f === 'maquina') {
        cx.fillStyle = fant || '#1d2a33'; cx.fillRect(2, -5, 26, 10); cx.fillStyle = corL; for (let k = 0; k < 6; k++) cx.fillRect(28, -5 + k * 1.8, 6, 1.1);
      } else {
        const g = fant ? corL : cx.createLinearGradient(0, -4, 0, 4); if (!fant) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, corL); g.addColorStop(1, '#5b6672'); }
        cx.fillStyle = g; cx.beginPath(); cx.moveTo(4, -3); cx.lineTo(44, -3.6); cx.lineTo(52, 0.2); cx.lineTo(44, 4); cx.lineTo(4, 3.2); cx.closePath(); cx.fill();
        if (!fant) { cx.shadowBlur = 0; cx.strokeStyle = vis.brilho; cx.lineWidth = 0.9; cx.beginPath(); cx.moveTo(6, 3.1); cx.lineTo(44, 3.8); cx.lineTo(51.5, 0.2); cx.stroke(); }
      }
      cx.restore();
    }

    // rastro da lâmina (pincelada do corte)
    function registraLamina(dt, atacando) {
      for (const r of rastroLamina) r.v -= dt;
      while (rastroLamina.length && rastroLamina[0].v <= 0) rastroLamina.shift();
      if (!atacando) return;
      const v = a => [Math.sin(a), Math.cos(a)], dv = v(J.aEsp);
      const ponta = tela([J.mF[0] + dv[0] * 52, J.mF[1] + dv[1] * 52]), meio = tela([J.mF[0] + dv[0] * 20, J.mF[1] + dv[1] * 20]);
      rastroLamina.push({ ponta, meio, v: 0.11 });
      if (rastroLamina.length > 14) rastroLamina.shift();
    }
    function desenhaRastro(cx) {
      const r = rastroLamina; if (r.length < 3) return;
      cx.save(); cx.globalCompositeOperation = 'lighter';
      cx.beginPath(); cx.moveTo(r[0].ponta[0], r[0].ponta[1]);
      for (let i = 1; i < r.length; i++) cx.lineTo(r[i].ponta[0], r[i].ponta[1]);
      for (let i = r.length - 1; i >= 0; i--) cx.lineTo(r[i].meio[0], r[i].meio[1]);
      cx.closePath();
      const a = r[0].ponta, b = r[r.length - 1].ponta, g = cx.createLinearGradient(a[0], a[1], b[0], b[1]);
      g.addColorStop(0, vis.cor + '00'); g.addColorStop(0.6, vis.cor + '66'); g.addColorStop(1, 'rgba(255,255,255,.85)');
      cx.fillStyle = g; cx.fill();
      cx.strokeStyle = vis.brilho; cx.lineWidth = 2.2 * (TR ? TR.s : 1); cx.beginPath(); cx.moveTo(r[0].ponta[0], r[0].ponta[1]); for (let i = 1; i < r.length; i++) cx.lineTo(r[i].ponta[0], r[i].ponta[1]); cx.stroke();
      cx.restore();
    }

    function desenhaCapa(cx) {
      if (!capa) return;
      const N = capa.length, esq = [], dir = [];
      for (let i = 0; i < N; i++) {
        const a = capa[Math.max(0, i - 1)], b = capa[Math.min(N - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
        const w = (4 + 10 * Math.pow(i / (N - 1), 0.8)) * TR.s, nx = -dy / l * w, ny = dx / l * w;
        esq.push([capa[i].x + nx, capa[i].y + ny]); dir.push([capa[i].x - nx, capa[i].y - ny]);
      }
      const g = cx.createLinearGradient(capa[0].x, capa[0].y, capa[N - 1].x, capa[N - 1].y); g.addColorStop(0, '#0b0c12'); g.addColorStop(0.35, capaCor); g.addColorStop(1, capaCor + 'aa');
      cx.fillStyle = g; cx.beginPath(); cx.moveTo(esq[0][0], esq[0][1]);
      for (let i = 1; i < N; i++) cx.lineTo(esq[i][0], esq[i][1]);
      // ponta recortada
      const u = capa[N - 1]; cx.lineTo(u.x + (dir[N - 1][0] - esq[N - 1][0]) * 0.2, u.y + 6 * TR.s);
      for (let i = N - 1; i >= 0; i--) cx.lineTo(dir[i][0], dir[i][1]);
      cx.closePath(); cx.fill();
      cx.strokeStyle = vis.brilho + '88'; cx.lineWidth = 1.2 * TR.s; cx.stroke();
    }

    return { atualiza, desenha, desenhaRastro, pronto: () => !!op.corpo };
  }

  window.HeroiRig = { criar, GOLPES, recortaCabeca };
})();
