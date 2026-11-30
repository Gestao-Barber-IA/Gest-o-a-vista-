/* Lendas da Navalha — herói com esqueleto (animação por ossos), desenhado em vetor no canvas.
   O corpo é feito de peças (tronco, braços, pernas, capa, espada) presas a um esqueleto; cada movimento
   (parado, correr, pular, investida, 3 golpes do combo, giro, dano, vitória) é uma sequência de poses
   interpolada no tempo. A cabeça vem do avatar ilustrado do barbeiro (recortada automaticamente).
   Exposto em window.HeroiRig.criar({ corpo: Image|null, visual, eq }). */
(function () {
  'use strict';
  // Medidas (unidades do mundo; o herói tem ~112 de altura)
  const L = { coxa: 25, canela: 24, tronco: 31, pesc: 4, braco: 18, ante: 17, cab: 30 };
  const ABD = 14; // altura do abdômen (da cintura até a dobra do peito)
  // Ângulos: braços/pernas 0 = para baixo, π/2 = para a frente, π = para cima, -π/2 = para trás.
  // aF/aT = dobra do cotovelo (para a frente); jF/jT = dobra do joelho (para trás); esp = punho (espada).
  // peito = dobra do peito sobre o abdômen (coluna em duas partes); torc = torção dos ombros (-1 ombro da frente para trás,
  // +1 para a frente); vira = giro do corpo inteiro em volta de si (0..1 = uma volta).
  const BASE = { x: 0, y: 0, tronco: 0.08, peito: 0, torc: 0, vira: 0, cabeca: -0.04, bF: 0.35, aF: 0.95, esp: 0.9, bT: -0.1, aT: 0.6, pF: 0.3, jF: 0.35, pT: -0.25, jT: 0.3 };
  const K = Object.keys(BASE);
  const P = o => Object.assign({}, BASE, o);
  const mix = (a, b, t) => { const o = {}; for (const k of K) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
  const suave = t => t * t * (3 - 2 * t), rapido = t => 1 - Math.pow(1 - t, 4), linear = t => t;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  // Golpes: quadros-chave no progresso 0..1 (preparo → corte rápido → acompanhamento). Cada posição do combo tem
  // duas variações sorteadas, com arcos em direções diferentes (de cima, de baixo, por trás, rasteira, giro, estocada).
  const PERNA_BASE = { pF: 0.35, jF: 0.4, pT: -0.35, jT: 0.3 };
  const AVANCO = { pF: 0.85, jF: 0.8, pT: -0.6, jT: 0.25 };
  const AGACHA = { pF: 1.15, jF: 1.85, pT: -0.35, jT: 1.55 };
  const GOLPES = [
    [ // 1A — diagonal de cima para baixo, com o peito arqueando para trás e fechando no corte
      { u: 0, p: P({ ...PERNA_BASE, bF: 2.6, aF: 0.5, esp: 0.5, tronco: -0.05, peito: -0.1, torc: -0.3, bT: 0.3, aT: 0.7 }) },
      { u: 0.2, e: suave, p: P({ ...PERNA_BASE, bF: 3.3, aF: 0.7, esp: 0.6, tronco: -0.12, peito: -0.3, torc: -0.9, bT: 0.6, aT: 0.8, cabeca: -0.12, x: -2 }) },
      { u: 0.42, e: rapido, p: P({ ...AVANCO, bF: 1.05, aF: 0.15, esp: 0.2, tronco: 0.3, peito: 0.28, torc: 0.9, bT: -0.9, aT: 0.4, cabeca: 0.12, x: 8 }) },
      { u: 0.58, e: suave, p: P({ ...AVANCO, bF: 0.6, aF: 0.1, esp: -0.05, tronco: 0.36, peito: 0.32, torc: 1, bT: -1.1, aT: 0.3, cabeca: 0.15, x: 9 }) },
      { u: 1, e: suave, p: P({ ...AVANCO, bF: 0.8, aF: 0.4, esp: 0.45, tronco: 0.22, peito: 0.1, torc: 0.4, bT: -0.6, aT: 0.6, x: 5 }) },
    ],
    [ // 2A — de baixo para cima, abrindo o peito
      { u: 0, p: P({ pF: 0.8, jF: 1.2, pT: -0.4, jT: 0.9, bF: 0.9, aF: 0.3, esp: -0.4, tronco: 0.3, peito: 0.2, torc: 0.4 }) },
      { u: 0.15, e: suave, p: P({ pF: 0.85, jF: 1.3, pT: -0.45, jT: 1.0, bF: 0.5, aF: 0.4, esp: -0.6, tronco: 0.36, peito: 0.32, torc: 0.8, bT: -0.6, aT: 0.5 }) },
      { u: 0.4, e: rapido, p: P({ pF: 0.35, jF: 0.15, pT: -0.35, jT: 0.2, bF: 3.0, aF: 0.2, esp: 0.4, tronco: -0.14, peito: -0.32, torc: -0.8, bT: -1.2, aT: 0.3, cabeca: -0.2, y: -7, x: 5 }) },
      { u: 0.56, e: suave, p: P({ pF: 0.3, jF: 0.1, pT: -0.3, jT: 0.2, bF: 3.4, aF: 0.25, esp: 0.55, tronco: -0.2, peito: -0.36, torc: -1, bT: -1.3, aT: 0.3, cabeca: -0.24, y: -6, x: 5 }) },
      { u: 1, e: suave, p: P({ pF: 0.4, jF: 0.3, pT: -0.35, jT: 0.3, bF: 2.7, aF: 0.4, esp: 0.35, tronco: -0.06, peito: -0.1, torc: -0.3, bT: -0.7, aT: 0.5 }) },
    ],
    [ // 3 — giro de 360° com a lâmina estendida (acerta duas vezes, em volta)
      { u: 0, p: P({ ...PERNA_BASE, bF: 1.2, aF: 0.3, esp: 0.2, tronco: 0.1, torc: 0.2 }) },
      { u: 0.14, e: suave, p: P({ ...PERNA_BASE, bF: 0.5, aF: 0.6, esp: -0.3, tronco: 0.18, peito: 0.1, torc: -1, bT: 0.8, aT: 0.5, x: -2 }) },
      { u: 0.62, e: linear, p: P({ pF: 0.55, jF: 0.5, pT: -0.55, jT: 0.4, bF: 1.6, aF: 0, esp: 0, tronco: 0.24, peito: 0.15, torc: 0.6, bT: -1.4, aT: 0.2, vira: 1, x: 8, y: -3 }) },
      { u: 1, e: suave, p: P({ ...AVANCO, bF: 1.1, aF: 0.4, esp: 0.4, tronco: 0.2, peito: 0.1, torc: 0.3, bT: -0.6, aT: 0.6, vira: 1, x: 8 }) },
    ],
    [ // 4A — estocada: recolhe com o ombro para trás e dispara girando o ombro para a frente
      { u: 0, p: P({ pF: 0.4, jF: 0.6, pT: -0.5, jT: 0.6, bF: -0.6, aF: 1.9, esp: 0.3, tronco: -0.12, peito: -0.1, torc: -0.8, bT: 1.0, aT: 0.6 }) },
      { u: 0.28, e: suave, p: P({ pF: 0.35, jF: 0.8, pT: -0.55, jT: 0.8, bF: -0.9, aF: 2.3, esp: 0.2, tronco: -0.2, peito: -0.18, torc: -1, bT: 1.3, aT: 0.5, x: -4, y: 2 }) },
      { u: 0.46, e: rapido, p: P({ pF: 1.15, jF: 0.95, pT: -0.95, jT: 0.1, bF: 1.45, aF: 0, esp: 0.12, tronco: 0.42, peito: 0.2, torc: 1, bT: -1.4, aT: 0.2, cabeca: 0.15, x: 15 }) },
      { u: 1, e: suave, p: P({ pF: 1.05, jF: 0.9, pT: -0.85, jT: 0.15, bF: 1.3, aF: 0.15, esp: 0.2, tronco: 0.34, peito: 0.12, torc: 0.6, bT: -1.1, aT: 0.4, x: 12 }) },
    ],
    [ // 5 — golpe final: salta arqueando as costas e desce a lâmina com o corpo inteiro
      { u: 0, p: P({ pF: 0.9, jF: 1.4, pT: -0.5, jT: 1.0, bF: -0.9, aF: 0.3, esp: -0.3, tronco: 0.3, peito: 0.2, torc: -0.6, bT: 0.4, aT: 0.6 }) },
      { u: 0.25, e: suave, p: P({ pF: 0.9, jF: 1.3, pT: 0.1, jT: 1.2, bF: 3.4, aF: 0.3, esp: 0.3, tronco: -0.22, peito: -0.45, torc: -0.9, bT: 3.0, aT: 0.3, cabeca: -0.2, y: -20 }) },
      { u: 0.48, e: rapido, p: P({ pF: 1.1, jF: 1.5, pT: -0.9, jT: 0.4, bF: 1.4, aF: 0, esp: 0, tronco: 0.55, peito: 0.45, torc: 1, bT: 1.0, aT: 0.3, cabeca: 0.2, x: 11 }) },
      { u: 0.62, e: suave, p: P({ pF: 1.15, jF: 1.6, pT: -0.95, jT: 0.35, bF: 0.9, aF: 0, esp: -0.15, tronco: 0.62, peito: 0.5, torc: 1, bT: 0.8, aT: 0.3, cabeca: 0.25, x: 12, y: 3 }) },
      { u: 1, e: suave, p: P({ pF: 1.05, jF: 1.45, pT: -0.85, jT: 0.4, bF: 1.25, aF: 0.15, esp: 0.15, tronco: 0.45, peito: 0.25, torc: 0.5, bT: 0.7, aT: 0.5 }) },
    ],
  ];
  const VARIANTES = [
    [ // 1B — revés por trás: a lâmina sai das costas, passa por baixo e sobe na frente
      { u: 0, p: P({ ...PERNA_BASE, bF: -0.5, aF: 0.5, esp: -0.6, tronco: 0.05, torc: -0.5 }) },
      { u: 0.22, e: suave, p: P({ ...PERNA_BASE, bF: -1.4, aF: 0.3, esp: -0.6, tronco: -0.02, peito: -0.12, torc: -1, bT: 0.9, aT: 0.6, x: -3 }) },
      { u: 0.44, e: rapido, p: P({ ...AVANCO, bF: 1.9, aF: 0.1, esp: 0.25, tronco: 0.2, peito: 0.15, torc: 1, bT: -1.2, aT: 0.3, x: 9, y: -2 }) },
      { u: 0.6, e: suave, p: P({ ...AVANCO, bF: 2.3, aF: 0.15, esp: 0.35, tronco: 0.12, peito: 0.05, torc: 1, bT: -1.3, aT: 0.3, x: 10 }) },
      { u: 1, e: suave, p: P({ ...AVANCO, bF: 1.4, aF: 0.4, esp: 0.5, tronco: 0.15, torc: 0.4, bT: -0.6, aT: 0.6, x: 6 }) },
    ],
    [ // 2B — rasteira: agacha e varre a lâmina rente ao chão
      { u: 0, p: P({ ...PERNA_BASE, bF: 0.6, aF: 0.6, esp: 0.2, tronco: 0.2, torc: 0 }) },
      { u: 0.2, e: suave, p: P({ ...AGACHA, bF: -1.2, aF: 0.2, esp: -0.3, tronco: 0.5, peito: 0.15, torc: -1, bT: 0.6, aT: 0.8, y: 6, x: -2 }) },
      { u: 0.44, e: rapido, p: P({ ...AGACHA, pF: 1.45, jF: 1.7, bF: 1.4, aF: 0, esp: -0.3, tronco: 0.62, peito: 0.25, torc: 1, bT: -1.2, aT: 0.3, y: 7, x: 10 }) },
      { u: 0.62, e: suave, p: P({ ...AGACHA, pF: 1.45, jF: 1.7, bF: 1.75, aF: 0.05, esp: -0.25, tronco: 0.6, peito: 0.25, torc: 1, bT: -1.3, aT: 0.3, y: 7, x: 11 }) },
      { u: 1, e: suave, p: P({ ...AVANCO, bF: 1.1, aF: 0.4, esp: 0.3, tronco: 0.3, peito: 0.1, torc: 0.4, bT: -0.6, aT: 0.6, x: 7 }) },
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
  // Ritmo de corte: preparo (0–30% do tempo), corte quase instantâneo (30–38%), pose segurada (38–78%) e volta.
  // Remapeia o progresso do golpe para os quadros-chave (o corte é o trecho que termina no quadro "rapido").
  function ritmo(ch, u) {
    let s = ch.findIndex(c => c.e === rapido); if (s < 1) s = Math.min(2, ch.length - 1);
    const a = ch[s - 1].u, b = ch[s].u, c = ch[s + 1] ? ch[s + 1].u : 1;
    if (u < 0.3) return { uu: a * suave(u / 0.3), fase: 'prep', f: 0 };
    if (u < 0.38) return { uu: a + (b - a) * ((u - 0.3) / 0.08), fase: 'corte', f: (u - 0.3) / 0.08 };
    if (u < 0.78) return { uu: b + (c - b) * 0.5 * ((u - 0.38) / 0.4), fase: 'hold', f: 1 };
    const k = (u - 0.78) / 0.22; return { uu: b + (c - b) * 0.5 + (1 - (b + (c - b) * 0.5)) * suave(k), fase: 'volta', f: 1 - k };
  }
  // Exagero da pose no corte e na pose segurada: passada longa, perna de trás esticada, corpo baixo e braço todo estendido.
  function exagera(p, f) {
    if (f <= 0) return p;
    const q = Object.assign({}, p);
    q.pF += 0.35 * f; q.jF += 0.25 * f; q.pT -= 0.4 * f; q.jT *= 1 - 0.75 * f; q.x += 6 * f;
    if (q.tronco > 0.05) q.tronco += 0.18 * f;
    q.aF *= 1 - 0.6 * f; q.torc = q.torc + (Math.sign(q.torc || 1) * 1.1 - q.torc) * 0.5 * f;
    // braço de trás abre para trás, contrabalançando a lâmina (golpes de cima: abre para baixo e para trás)
    const alvoT = q.bF > 2.4 ? -0.6 : -1.45; q.bT = q.bT * (1 - f) + alvoT * f; q.aT = q.aT * (1 - f) + 0.3 * f;
    return q;
  }
  // Movimento em cadeia: o quadril sai na frente, o peito logo depois, o braço em seguida e a lâmina por último.
  function amostraEmCadeia(chaves, u) {
    const base = amostra(chaves, u), quadril = amostra(chaves, u + 0.05), braco = amostra(chaves, u - 0.03), punho = amostra(chaves, u - 0.07);
    return Object.assign({}, base, { tronco: quadril.tronco, peito: (quadril.peito + base.peito) / 2, torc: quadril.torc, bF: braco.bF, aF: (braco.aF + punho.aF) / 2, esp: punho.esp });
  }
  const PULO_SOBE = P({ tronco: 0.15, peito: -0.1, torc: -0.4, pF: 1.1, jF: 1.7, pT: 0.3, jT: 1.5, bF: 0.6, aF: 1.2, esp: 1.2, bT: -0.8, aT: 0.3 });
  const PULO_DESCE = P({ tronco: 0.05, peito: 0.12, torc: 0.3, pF: 0.5, jF: 0.5, pT: -0.25, jT: 0.8, bF: 1.9, aF: 0.4, esp: 0.5, bT: -0.5, aT: 0.3 });
  const INVESTIDA = P({ tronco: 0.65, peito: 0.25, torc: -0.8, pF: 1.2, jF: 1.5, pT: -1.0, jT: 0.5, bF: -1.35, aF: 0.6, esp: -2.0, bT: -1.3, aT: 0.2, cabeca: -0.4, y: 4 });
  const FERIDO = P({ tronco: -0.3, peito: -0.3, torc: -0.6, cabeca: -0.3, bF: 1.2, aF: 0.8, esp: 0.5, bT: -0.7, aT: 0.4, pF: 0.6, jF: 0.9, pT: -0.1, jT: 0.4 });
  const VITORIA = P({ bF: 3.1, aF: 0.15, esp: 0.05, bT: 0.2, aT: 0.6, tronco: -0.05, peito: -0.2, torc: 0.4, cabeca: -0.15, pF: 0.25, jF: 0.1, pT: -0.25, jT: 0.1 });
  const MORTAL = P({ pF: 1.5, jF: 2.1, pT: 1.1, jT: 2.0, bF: 1.55, aF: 0.05, esp: 0, tronco: 0.3, peito: 0.35, bT: -0.9, aT: 0.4, cabeca: 0.1 });
  const GIRO = P({ bF: 1.57, aF: 0, esp: 0, bT: -1.57, aT: 0, tronco: 0.1, peito: 0.05, pF: 0.4, jF: 0.5, pT: -0.4, jT: 0.4 });
  // parado: respira com o peito, transfere o peso entre as pernas e os ombros balançam de leve
  const parado = t => P({ x: Math.sin(t * 1.1) * 1.4, pF: 0.3 + Math.sin(t * 1.1) * 0.05, pT: -0.25 + Math.sin(t * 1.1) * 0.05, jF: 0.35 + Math.max(0, Math.sin(t * 1.1)) * 0.08,
    tronco: 0.08 + Math.sin(t * 1.1) * 0.03, peito: 0.03 + Math.sin(t * 2.2) * 0.05, torc: Math.sin(t * 0.9) * 0.25,
    // espada apoiada no ombro: mão na frente do ombro e a lâmina subindo para trás, por cima do ombro
    bT: 0.02 + Math.sin(t * 2.2 + 1) * 0.04, aT: 0.3, /* braço de trás recolhido atrás do corpo */ bF: 0.75 + Math.sin(t * 2.2 + 0.5) * 0.04, aF: 1.75 + Math.sin(t * 1.6 + 1) * 0.04, esp: 2.2 + Math.sin(t * 1.6) * 0.05, cabeca: -0.04 + Math.sin(t * 1.1) * 0.03 });
  // corrida: ombros giram ao contrário dos quadris, o peito vai à frente e o corpo sobe e desce
  const corrida = f => P({
    tronco: 0.34, peito: 0.1 + Math.abs(Math.sin(f)) * 0.06, torc: -0.6 * Math.sin(f), cabeca: -0.12, y: -3.5 * Math.abs(Math.sin(f)),
    pF: 0.8 * Math.sin(f), jF: 0.15 + 1.35 * Math.max(0, Math.cos(f)),
    pT: 0.8 * Math.sin(f + Math.PI), jT: 0.15 + 1.35 * Math.max(0, Math.cos(f + Math.PI)),
    bF: -1.05 + 0.1 * Math.sin(f), aF: 0.3, esp: -1.65 + 0.08 * Math.sin(f), // lâmina arrastando atrás, acima das pernas
    bT: 0.8 * Math.sin(f), aT: 1.1,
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
      if (melhor) { o.beginPath(); o.ellipse(out.width / 2, out.height * 0.5, out.width * 0.37, out.height * 0.52, 0, 0, 7); o.clip(); } // tira chamas/armas em volta
      o.drawImage(im, (meio - lado / 2) * f, y0 * f, lado * f, alto * f, 0, 0, out.width, out.height);
      // apaga restos de chama/brilho do avatar (amarelo-laranja muito saturado)
      try { const id = o.getImageData(0, 0, out.width, out.height), q = id.data; const W2 = out.width, H2 = out.height; for (let k = 0; k < q.length; k += 4) { const px = (k / 4) % W2, py = (k / 4 / W2) | 0, dx = (px - W2 / 2) / (W2 * 0.37), dy = (py - H2 * 0.5) / (H2 * 0.52); if (dx * dx + dy * dy < 0.62) continue; const r = q[k], g = q[k + 1], b = q[k + 2]; if (r > 190 && g > 110 && b < 95 && r - b > 120) q[k + 3] = 0; } o.putImageData(id, 0, 0); } catch (e) { /* sem acesso aos pixels */ }
      o.globalCompositeOperation = 'destination-out'; const g = o.createLinearGradient(0, out.height * 0.8, 0, out.height); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); o.fillStyle = g; o.fillRect(0, 0, out.width, out.height);
      let corPele = null;
      if (melhor) { let r = 0, g2 = 0, b2 = 0, n = 0; for (let y = melhor.y0; y <= melhor.y1; y++) for (let i = melhor.x0; i <= melhor.x1; i++) if (m[y * sw + i] === 2) { const k = (y * sw + i) * 4; r += d[k]; g2 += d[k + 1]; b2 += d[k + 2]; n++; } if (n) corPele = `rgb(${Math.round(r / n * 0.85)},${Math.round(g2 / n * 0.8)},${Math.round(b2 / n * 0.8)})`; }
      return { c: out, ar: out.height / out.width, pele: corPele };
    } catch (e) { return null; }
  }

  // Rosto de perfil (desenhado pela IA, virado para a direita, fundo transparente): recorta pelo contorno.
  function recortaPerfil(im) {
    if (!im || !im.width) return null;
    try {
      const sw = 256, sh = Math.round(im.height * sw / im.width);
      const c = document.createElement('canvas'); c.width = sw; c.height = sh; const x = c.getContext('2d'); x.drawImage(im, 0, 0, sw, sh);
      const d = x.getImageData(0, 0, sw, sh).data; let x0 = sw, x1 = 0, y0 = sh, y1 = 0;
      for (let y = 0; y < sh; y++) for (let i = 0; i < sw; i++) if (d[(y * sw + i) * 4 + 3] > 100) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 - x0 < 20 || y1 - y0 < 20) return null;
      const f = im.width / sw, w = x1 - x0 + 1, h = y1 - y0 + 1;
      const out = document.createElement('canvas'); out.width = 200; out.height = Math.round(200 * h / w); const o = out.getContext('2d');
      o.drawImage(im, x0 * f, y0 * f, w * f, h * f, 0, 0, out.width, out.height);
      o.globalCompositeOperation = 'destination-out'; const g = o.createLinearGradient(0, out.height * 0.86, 0, out.height); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); o.fillStyle = g; o.fillRect(0, 0, out.width, out.height);
      // cor da pele: média dos tons de pele da metade de baixo
      let r = 0, gg = 0, b = 0, n = 0;
      for (let y = Math.round(y0 + h * 0.5); y <= y1; y++) for (let i = x0; i <= x1; i++) { const k = (y * sw + i) * 4; const R = d[k], G = d[k + 1], B = d[k + 2]; if (d[k + 3] > 200 && R > 60 && R > G && G > B && B / R > 0.28) { r += R; gg += G; b += B; n++; } }
      return { c: out, ar: out.height / out.width, perfil: true, pele: n ? `rgb(${Math.round(r / n * 0.85)},${Math.round(gg / n * 0.8)},${Math.round(b / n * 0.8)})` : null };
    } catch (e) { return null; }
  }

  // Peças pintadas pela IA (folha 4x2): cabeça, tronco, braço, antebraço / coxa, canela, espada, capa.
  // Cada mancha da folha vai para a célula onde está o seu centro; a peça é o recorte de tudo que caiu na célula.
  const NOMES_PECAS = ['cabeca', 'tronco', 'braco', 'ante', 'coxa', 'canela', 'espada', 'capa'];
  function recortaPecas(im) {
    if (!im || !im.width) return null;
    try {
      const sw = 384, sh = Math.round(im.height * sw / im.width);
      const c = document.createElement('canvas'); c.width = sw; c.height = sh; const x = c.getContext('2d'); x.drawImage(im, 0, 0, sw, sh);
      const d = x.getImageData(0, 0, sw, sh).data, m = new Uint8Array(sw * sh), lista = [], pilha = [];
      // manchas conectadas (com tolerância de 2px), com medidas de cor
      for (let p = 0; p < sw * sh; p++) {
        if (m[p] || d[p * 4 + 3] < 50) continue;
        const e = { x0: sw, y0: sh, x1: 0, y1: 0, n: 0, pele: 0, peleX: 0, sx: 0, ouro: 0, quente: 0, pr: 0, pg: 0, pb: 0 }; pilha.push(p); m[p] = 1;
        while (pilha.length) {
          const q = pilha.pop(), qy = (q / sw) | 0, qx = q - qy * sw, k = q * 4, R = d[k], G = d[k + 1], B = d[k + 2]; e.n++; e.sx += qx;
          if (qx < e.x0) e.x0 = qx; if (qx > e.x1) e.x1 = qx; if (qy < e.y0) e.y0 = qy; if (qy > e.y1) e.y1 = qy;
          if (R > 90 && R > G && G > B && B / R > 0.3 && G / R > 0.5 && G / R < 0.85) { e.pele++; e.peleX += qx; e.pr += R; e.pg += G; e.pb += B; }
          if (R > 150 && G > 100 && B < 90 && G / R > 0.55) e.ouro++;
          if (R > 150 && G < 0.55 * R && B < 80) e.quente++;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= sw || ny >= sh) continue; const v = ny * sw + nx; if (!m[v] && d[v * 4 + 3] >= 50) { m[v] = 1; pilha.push(v); } }
        }
        if (e.n >= sw * sh * 0.002) { e.w = e.x1 - e.x0 + 1; e.h = e.y1 - e.y0 + 1; lista.push(e); }
      }
      if (lista.length < 7) return null;
      const tira = e => { lista.splice(lista.indexOf(e), 1); return e; };
      const maior = (f) => lista.reduce((a, e) => (!a || f(e) > f(a) ? e : a), null);
      const E = {};
      E.espada = tira(maior(e => e.w / e.h));
      E.capa = tira(maior(e => e.quente / e.n));
      E.cabeca = tira(maior(e => e.pele / e.n));
      E.canela = tira(maior(e => e.h));
      E.tronco = tira(maior(e => e.w * Math.min(e.w, e.h * 0.8)));
      if (lista.length < 2) return null;
      // braço (tem a ombreira dourada), antebraço (o menor) e coxa
      const resto = lista.slice().sort((a, b) => a.h - b.h);
      E.ante = resto[0]; const outros = resto.slice(1);
      E.braco = outros.reduce((a, e) => (!a || e.ouro / e.n > a.ouro / a.n ? e : a), null);
      E.coxa = outros.find(e => e !== E.braco) || null;
      const f = im.width / sw, corta = (e, y0r = 0, y1r = 1) => {
        const w = e.w * f, h = e.h * f * (y1r - y0r), esc = Math.min(1, 360 / Math.max(w, h));
        const o = document.createElement('canvas'); o.width = Math.max(2, Math.round(w * esc)); o.height = Math.max(2, Math.round(h * esc));
        o.getContext('2d').drawImage(im, e.x0 * f, (e.y0 + e.h * y0r) * f, w, h, 0, 0, o.width, o.height);
        return { c: o, w: o.width, h: o.height };
      };
      const P = {};
      for (const k of ['espada', 'capa', 'cabeca', 'canela', 'tronco']) P[k] = corta(E[k]);
      // o rosto tem que olhar para a direita: se a pele estiver do lado esquerdo da cabeça, espelha
      const rostoEsq = (() => { const h = E.cabeca; return !!(h.pele && h.peleX / h.pele < h.sx / h.n); })();
      if (rostoEsq) P.cabeca = espelha(P.cabeca);
      { const h = E.cabeca; if (h.pele) P.pele = `rgb(${Math.round(h.pr / h.pele * 0.82)},${Math.round(h.pg / h.pele * 0.78)},${Math.round(h.pb / h.pele * 0.78)})`; }
      // pernas: o bico do pé tem que apontar para a frente (direita); se o peso do pé estiver à esquerda, espelha
      const peEsq = e => { // compara o pé (linhas de baixo) com o cano (meio da peça): o bico é o lado que passa mais do cano
        const faixa = (y0, y1) => { let a = 1e9, b = -1, sx = 0, n = 0; for (let y = Math.round(y0); y <= Math.round(y1); y++) for (let i = e.x0; i <= e.x1; i++) if (d[(y * sw + i) * 4 + 3] > 120) { if (i < a) a = i; if (i > b) b = i; sx += i; n++; } return { a, b, c: n ? sx / n : 0, n }; };
        const cano = faixa(e.y0 + e.h * 0.45, e.y0 + e.h * 0.6), pe = faixa(e.y1 - e.h * 0.08, e.y1);
        if (!cano.n || !pe.n) return false; return (cano.c - pe.a) > (pe.b - cano.c);
      };
      const botaEsq = peEsq(E.canela);
      // bota em duas peças: o cano (até o tornozelo) e o pé. Mede a largura e o centro do cano para encaixar no osso.
      { const e = E.canela; let a = 1e9, b = -1, sx = 0, n = 0;
        for (let y = Math.round(e.y0 + e.h * 0.4); y <= Math.round(e.y0 + e.h * 0.62); y++) for (let i = e.x0; i <= e.x1; i++) if (d[(y * sw + i) * 4 + 3] > 120) { if (i < a) a = i; if (i > b) b = i; sx += i; n++; }
        const larg = n ? (b - a + 1) / e.w : 0.6; let centro = n ? (sx / n - e.x0) / e.w : 0.5; if (botaEsq) centro = 1 - centro;
        let cano = corta(e, 0, 0.8), pe = corta(e, 0.74, 1); if (botaEsq) { cano = espelha(cano); pe = espelha(pe); }
        P.canela = Object.assign(cano, { larg, centro }); P.pe = Object.assign(pe, { larg, centro }); }
      // braço inteiro (ombro até o punho): divide em braço e antebraço
      if (E.braco.h > E.ante.h * 1.5) { P.braco = corta(E.braco, 0, 0.52); P.ante = corta(E.braco, 0.46, 1); }
      else { P.braco = corta(E.braco); P.ante = corta(E.ante); }
      // se a coxa veio pintada como a perna inteira (até o pé), usa só a parte de cima
      P.coxa = E.coxa ? (E.coxa.h > E.canela.h * 0.85 ? corta(E.coxa, 0, 0.55) : corta(E.coxa)) : P.canela;
      if (E.coxa && E.coxa.h > E.canela.h * 0.85 && peEsq(E.coxa)) P.coxa = espelha(P.coxa);
      // a IA costuma pintar a folha inteira para o mesmo lado: se o rosto e a bota olham para a esquerda,
      // o tronco e os braços também estão virados e são espelhados junto
      if (rostoEsq && botaEsq) for (const k of ['tronco', 'braco', 'ante']) P[k] = espelha(P[k]);
      if (P.espada.h > P.espada.w) P.espada = gira90(P.espada);
      // onde fica a ombreira no tronco pintado (centro do dourado na metade de cima): é ali que o braço encaixa
      try { const t = P.tronco, q = t.c.getContext('2d').getImageData(0, 0, t.w, t.h).data; let sx = 0, sy = 0, n = 0;
        for (let y = 0; y < t.h * 0.45; y++) for (let i = 0; i < t.w; i++) { const k = (y * t.w + i) * 4; if (q[k + 3] > 150 && q[k] > 150 && q[k + 1] > 95 && q[k + 2] < 90) { sx += i; sy += y; n++; } }
        t.ombro = n > 30 ? { fx: sx / n / t.w, fy: sy / n / t.h } : null; } catch (e) { /* sem acesso aos pixels */ }
      for (const k of ['braco', 'ante', 'coxa', 'canela', 'pe']) P[k + 'T'] = Object.assign(escurece(P[k], 0.32), { larg: P[k].larg, centro: P[k].centro });
      // braço de trás sem a ombreira (ela ficaria aparecendo atrás das costas como uma peça solta)
      { const b = P.braco, cut = Math.round(b.h * 0.3), o = document.createElement('canvas'); o.width = b.w; o.height = Math.max(2, b.h - cut); o.getContext('2d').drawImage(b.c, 0, cut, b.w, b.h - cut, 0, 0, b.w, b.h - cut);
        P.bracoT = escurece({ c: o, w: o.width, h: o.height }, 0.32); }
      return P;
    } catch (e) { return null; }
  }
  function espelha(p) { const o = document.createElement('canvas'); o.width = p.w; o.height = p.h; const x = o.getContext('2d'); x.translate(p.w, 0); x.scale(-1, 1); x.drawImage(p.c, 0, 0); return { c: o, w: p.w, h: p.h }; }
  function gira90(p) { const o = document.createElement('canvas'); o.width = p.h; o.height = p.w; const x = o.getContext('2d'); x.translate(p.h, 0); x.rotate(Math.PI / 2); x.drawImage(p.c, 0, 0); return { c: o, w: o.width, h: o.height }; }
  function escurece(p, f) { const o = document.createElement('canvas'); o.width = p.w; o.height = p.h; const x = o.getContext('2d'); x.drawImage(p.c, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(4,5,8,${f})`; x.fillRect(0, 0, p.w, p.h); return { c: o, w: p.w, h: p.h }; }

  function criar(op) {
    const vis = op.visual || { cor: '#4aa3ff', brilho: '#9fd4ff' }, eq = op.eq || {};
    const capaCor = (eq.capa && eq.capa.id !== 'c0' && eq.capa.cor) || vis.cor;
    const placa = (eq.armadura && eq.armadura.id !== 'r0' && eq.armadura.cor) || '#22252c';
    const OURO = '#e8b53c', TERNO = '#15171d', SOMBRA = '#08090c', BOTA = '#0b0c10';
    const arma = eq.arma || { forma: 'navalha', cor: '#cfd6dd' };
    let cabeca = null, pose = parado(0), t = 0, fase = 0, antesChao = true, amassa = 0, giroU = -1;
    // cabeça com peso: ângulo próprio (no espaço do corpo), puxado por uma mola até o olhar desejado
    const CAB = { a: 0, v: 0, atqAntes: -1, feridoAntes: false, aceno: 3 };
    // punho com mola (a lâmina atrasa e estala como chicote), floreio quando parado e brilho correndo pelo fio
    const PUN = { a: null, v: 0 }, FLOR = { ocioso: 0, t: -1 }, BRILHO = { t: -1 };
    const ATQ = { combo: -1, u: 0, var: false, fase: '', f: 0 };
    let capa = null; const rastroLamina = [];
    let J = null; // juntas calculadas

    function esqueleto(p) {
      const v = (a, l) => [Math.sin(a) * l, Math.cos(a) * l], soma = (a, b) => [a[0] + b[0], a[1] + b[1]];
      const q = [p.x, 0];
      const jF = soma(q, v(p.pF, L.coxa)), tF = soma(jF, v(p.pF - p.jF, L.canela));
      const jT = soma(q, v(p.pT, L.coxa)), tT = soma(jT, v(p.pT - p.jT, L.canela));
      const desce = Math.max(tF[1], tT[1]) + 4, dy = -desce + Math.min(0, p.y); // y só levanta o corpo; abaixar é com os joelhos (senão o pé afunda no chão)
      const sobe = pt => [pt[0], pt[1] + dy];
      const Q = sobe(q), tr = p.tronco, up = (a, l) => [Math.sin(a) * l, -Math.cos(a) * l];
      // coluna em duas partes: abdômen (inclinação do tronco) e peito (inclinação + dobra do peito)
      const A = soma(Q, up(tr, ABD)), trP = tr + p.peito;
      const ombro = soma(A, up(trP, L.tronco - ABD - 3));
      // pescoço: base no alto do peito; dobra metade na base e metade na nuca, rumo ao ângulo da cabeça
      const baseP = soma(A, up(trP, L.tronco - ABD - 1)), angP = (trP + CAB.a) / 2;
      const pesc = soma(baseP, up(angP, L.pesc + 2));
      // torção: o ombro da frente vai à frente (ou atrás) e o de trás faz o contrário
      const tc = lim(p.torc, -1.2, 1.2), nx = Math.cos(trP), ny = Math.sin(trP);
      const oF = soma(ombro, [nx * (2 + tc * 3.5), ny * (2 + tc * 3.5)]), oT = soma(ombro, [-nx * (1 + tc * 2.2), -ny * (1 + tc * 2.2)]);
      // braço de trás: na faixa baixa à frente (mão encostada na cintura parecia um punho saindo do corpo) ele passa rápido;
      // à frente fica estendido, nunca dobrado junto da barriga
      if (p.bT > 0.12 && p.bT < 1.4) { const fr = (p.bT - 0.12) / 1.28; p = Object.assign({}, p, { bT: 0.12 + 1.28 * Math.pow(fr, 3.5) }); }
      if (p.bT > -0.5 && p.bT < 2.4) p = Object.assign({}, p, { aT: Math.min(p.aT, 0.28 + Math.max(0, p.bT - 1.9)) }); // braço de trás à frente: estendido, nunca dobrado junto da barriga
      const aBF = p.bF + trP, aBT = p.bT + trP * (p.bT < 0.6 && p.bT > -0.6 ? 0.15 : 1); // braço de trás solto cai na vertical (gravidade), não acompanha a inclinação do tronco
      const cF = soma(oF, v(aBF, L.braco)), mF = soma(cF, v(aBF + p.aF, L.ante));
      const cT = soma(oT, v(aBT, L.braco)), mT = soma(cT, v(aBT + p.aT, L.ante));
      return { Q, tr, ombro, pesc, oF, oT, cF, mF, cT, mT, aAnteF: aBF + p.aF, aAnteT: aBT + p.aT, aEsp: aBF + p.aF + p.esp,
        jF: sobe(jF), tF: sobe(tF), jT: sobe(jT), tT: sobe(tT), aCanF: p.pF - p.jF, aCanT: p.pT - p.jT, cab: CAB.a, baseP, A, trP, torc: tc,
        // braço de trás aparece só quando sai de trás do corpo (estendido à frente, para cima ou para trás); senão fica escondido
        espAtras: Math.sin(aBF + p.aF + p.esp) < -0.25 && Math.cos(aBF + p.aF + p.esp) < 0.35, // lâmina para trás (e não para baixo)
        tras: Math.max(0, Math.min(1, Math.max((p.bT - 1.05) / 0.35, (-p.bT - 0.45) / 0.3))) };
    }

    // estado: { mov, noChao, vy, atq (0..1 ou -1), combo, dash, giro (0..1 ou -1), ferido, vitoria }
    function atualiza(dt, e) {
      t += dt;
      let alvo, k = 16;
      giroU = e.giro >= 0 ? e.giro : -1;
      if (e.vitoria) { alvo = VITORIA; k = 8; }
      else if (e.aereo >= 0) { alvo = MORTAL; k = 28; }
      else if (giroU >= 0) { alvo = GIRO; k = 30; }
      else if (e.atq >= 0) {
        if (e.combo !== ATQ.combo || e.atq < ATQ.u) { ATQ.combo = e.combo; ATQ.var = Math.random() < 0.5; } // golpe novo: sorteia a variação
        ATQ.u = e.atq; const i = e.combo % GOLPES.length, ch = ATQ.var && VARIANTES[i] ? VARIANTES[i] : GOLPES[i];
        const r = ritmo(ch, e.atq); ATQ.fase = r.fase; ATQ.f = r.f;
        alvo = exagera(amostraEmCadeia(ch, r.uu), r.f);
        if (r.fase === 'prep') { const k2 = suave(e.atq / 0.3); alvo = Object.assign({}, alvo, { bT: alvo.bT * (1 - k2) + 1.35 * k2, aT: alvo.aT * (1 - k2) + 0.2 * k2 }); } // no preparo, o braço de trás vem à frente k = r.fase === 'corte' ? 160 : r.fase === 'hold' ? 70 : r.fase === 'volta' ? 22 : 40;
      }
      else if (e.dash) { alvo = INVESTIDA; k = 30; }
      else if (e.ferido) { alvo = FERIDO; k = 22; }
      else if (!e.noChao) { alvo = mix(PULO_SOBE, PULO_DESCE, lim((e.vy + 150) / 600, 0, 1)); k = 12; }
      else if (e.mov) { fase += dt * 13; alvo = corrida(fase); k = 18; }
      else { fase = 0; alvo = parado(t); k = 10; }
      if (e.atq < 0) { ATQ.combo = -1; ATQ.fase = ''; }
      pose = mix(pose, alvo, 1 - Math.exp(-k * dt));
      // floreio: depois de uns segundos parado em guarda, tira a espada do ombro, gira duas voltas na mão e apoia de novo
      const ocioso = e.noChao && !e.mov && e.atq < 0 && !e.dash && !(e.giro >= 0) && !(e.aereo >= 0) && !e.ferido && !e.vitoria;
      if (ocioso) { FLOR.ocioso += dt; if (FLOR.t < 0 && FLOR.ocioso > 4.5) FLOR.t = 0; } else { FLOR.ocioso = 0; if (FLOR.t >= 0 && PUN.a != null) PUN.a -= Math.round((PUN.a - pose.esp) / (2 * Math.PI)) * 2 * Math.PI; FLOR.t = -1; }
      let alvoEsp = pose.esp;
      if (FLOR.t >= 0) {
        FLOR.t += dt; const kf = FLOR.t / 1.0;
        if (kf >= 1) { FLOR.t = -1; FLOR.ocioso = 0; if (PUN.a != null) PUN.a -= 4 * Math.PI; BRILHO.t = 0; }
        else { const tira = Math.sin(kf * Math.PI); pose = Object.assign({}, pose, { bF: pose.bF + (1.25 - pose.bF) * tira, aF: pose.aF + (0.35 - pose.aF) * tira, torc: pose.torc + 0.5 * tira }); alvoEsp = pose.esp + (1.2 - pose.esp) * tira + 4 * Math.PI * suave(Math.min(1, Math.max(0, (kf - 0.12) / 0.76))); }
      }
      // punho: mola rápida e solta no corte (passa do ponto e volta), firme no resto
      if (PUN.a == null) PUN.a = alvoEsp;
      { const corte = ATQ.fase === 'corte' || ATQ.fase === 'hold', kk = corte ? 620 : FLOR.t >= 0 ? 380 : 240, ze = corte ? 0.42 : 0.75, n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n;
        for (let i = 0; i < n; i++) { PUN.v += (kk * (alvoEsp - PUN.a) - 2 * ze * Math.sqrt(kk) * PUN.v) * h; PUN.a += PUN.v * h; } }
      // brilho percorre a lâmina quando o corte termina
      if (ATQ.fase === 'hold' && ATQ.faseAntes === 'corte') BRILHO.t = 0;
      ATQ.faseAntes = ATQ.fase;
      if (BRILHO.t >= 0) { BRILHO.t += dt; if (BRILHO.t > 0.3) BRILHO.t = -1; }
      if (pose.vira > 0.96 && alvo.vira < 0.5) pose.vira -= 1; // terminou a volta: recomeça do zero sem girar de volta
      if (e.noChao && !antesChao) { amassa = 1; CAB.v += 4.5; } // pouso: o queixo afunda e volta
      antesChao = e.noChao; amassa = Math.max(0, amassa - dt * 6);
      // olhar estabilizado: a cabeça compensa a inclinação do tronco e mira o inimigo (ou o horizonte)
      const olha = lim(Number(e.olha) || 0, -0.5, 0.5);
      let alvoCab = (pose.tronco + pose.peito) * 0.3 + olha * 0.8 + pose.cabeca * 0.6;
      if (e.mov && e.noChao) alvoCab += Math.sin(fase * 2) * 0.05 + 0.06; // balanço do passo, um pouco à frente
      if (!e.mov && e.noChao && e.atq < 0) { alvoCab += Math.sin(t * 2.2) * 0.025; CAB.aceno -= dt; if (CAB.aceno <= 0) { CAB.v += 1.6; CAB.aceno = 3 + Math.random() * 3; } } // respiração e um aceno de vez em quando
      if (e.aereo >= 0) alvoCab = pose.tronco * 0.6;
      // trancos: corte saindo (a cabeça vai junto com o golpe) e dano (joga para trás)
      if (e.atq >= 0.38 && CAB.atqAntes < 0.38) CAB.v += e.combo % 5 === 4 ? 6 : 3.5;
      CAB.atqAntes = e.atq;
      if (e.ferido && !CAB.feridoAntes) CAB.v -= 9;
      CAB.feridoAntes = !!e.ferido;
      // mola amortecida (passa um pouco do ponto e volta)
      const kM = 170, cM = 2 * Math.sqrt(kM) * 0.5, passo = Math.min(dt, 1 / 30);
      CAB.v += (kM * (alvoCab - CAB.a) - cM * CAB.v) * passo; CAB.a += CAB.v * passo;
      CAB.a = lim(CAB.a, -0.9, 1.1);
    }

    // Converte um ponto do esqueleto (unidades) em pixels da tela.
    let TR = null;
    const tela = pt => { const px = TR.d * TR.s * pt[0], py = TR.s * pt[1] + TR.pv, c = Math.cos(TR.rot), s = Math.sin(TR.rot); return [TR.x + px * c - py * s, TR.y - TR.pv + px * s + py * c]; };

    function atualizaCapa(dt) {
      const anc = tela([J.pesc[0] - 4 * Math.cos(J.tr), J.pesc[1] + 3]), N = 11, seg = 7.8 * TR.s;
      if (!capa) { capa = []; for (let i = 0; i < N; i++) capa.push({ x: anc[0] - TR.d * i * seg * 0.5, y: anc[1] + i * seg, px: anc[0] - TR.d * i * seg * 0.5, py: anc[1] + i * seg }); }
      dt = Math.min(dt, 1 / 30);
      const g = 900 * TR.s, vento = (Math.sin(t * 3.1) * 60 + Math.sin(t * 7.3) * 25) * TR.s;
      for (let i = 1; i < N; i++) {
        const p = capa[i], vx = (p.x - p.px) * 0.965, vy = (p.y - p.py) * 0.965;
        p.px = p.x; p.py = p.y;
        p.x += vx + (-TR.d * 260 * TR.s + vento * (i / N) * (1 + Math.sin(t * 4 - i * 0.8))) * dt * dt; p.y += Math.sin(t * 5 - i * 0.9) * 40 * TR.s * (i / N) * dt * dt; p.y += vy + g * dt * dt;
      }
      capa[0].x = anc[0]; capa[0].y = anc[1]; capa[0].px = anc[0]; capa[0].py = anc[1];
      for (let it = 0; it < 7; it++) for (let i = 1; i < N; i++) {
        const a = capa[i - 1], b = capa[i], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, df = (l - seg) / l;
        if (i === 1) { b.x -= dx * df; b.y -= dy * df; } else { a.x += dx * df * 0.5; a.y += dy * df * 0.5; b.x -= dx * df * 0.5; b.y -= dy * df * 0.5; }
      }
    }

    // ---------- desenho ----------
    let FANT = null; // cor única (rastro da investida) ou null
    let pecas = null; // peças pintadas pela IA (quando houver)
    // Peça pintada presa a um osso: o topo da imagem no início do osso, a base no fim (com uma sobra para encaixar).
    function pecaOsso(cx, p, a, b, sobra, larg) {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = l * (1 + sobra * 2), nat = p.w * h / p.h, w = larg ? Math.max(larg * 0.85, Math.min(larg * 1.15, nat)) : nat;
      cx.save(); cx.translate(a[0], a[1]); cx.rotate(Math.atan2(dy, dx) - Math.PI / 2); cx.drawImage(p.c, -w / 2, -l * sobra, w, h); cx.restore();
    }
    // Bota pintada: o cano preso à canela (largura fixa de perna, centro do cano no osso) e o pé apoiado,
    // girando só um pouco com a perna, na mesma escala do cano.
    function bota(cx, cano, pe, J1, T) {
      const dx = T[0] - J1[0], dy = T[1] - J1[1], l = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx) - Math.PI / 2;
      const w = 9.5 / (cano.larg || 0.6), k = w / cano.w, h = l * 1.08;
      cx.save(); cx.translate(J1[0], J1[1]); cx.rotate(ang); cx.drawImage(cano.c, -cano.centro * w, -l * 0.06, w, h); cx.restore();
      const hp = pe.h * k;
      cx.save(); cx.translate(T[0], T[1]); cx.rotate(ang * 0.3); cx.drawImage(pe.c, -pe.centro * w, -hp * 0.3, w, hp); cx.restore();
    }
    // Dedos fechados em volta do cabo (desenhados por cima da mão), para a espada parecer segura e não colada.
    function pega(cx, m, ang) {
      cx.save(); cx.translate(m[0], m[1]); cx.rotate(Math.atan2(Math.cos(ang), Math.sin(ang)));
      cx.fillStyle = '#16110d'; for (let k = 0; k < 3; k++) { cx.beginPath(); cx.ellipse(-2.6 + k * 2.1, 0, 1.25, 3.3, 0, 0, 7); cx.fill(); }
      cx.strokeStyle = 'rgba(232,181,60,.55)'; cx.lineWidth = 0.6; for (let k = 0; k < 3; k++) { cx.beginPath(); cx.arc(-2.6 + k * 2.1, -2.2, 1, Math.PI, 0); cx.stroke(); }
      cx.fillStyle = '#21180f'; cx.beginPath(); cx.ellipse(1.4, -2.6, 2.4, 1.1, 0.3, 0, 7); cx.fill(); // polegar por cima
      cx.restore();
    }
    function espadaPintada(cx) {
      const P = pecas; { const a = J.aEsp, comp = LAMINA + 10, h = Math.min(9, P.espada.h * comp / P.espada.w); cx.save(); cx.translate(J.mF[0], J.mF[1]); cx.rotate(Math.atan2(Math.cos(a), Math.sin(a))); cx.globalAlpha *= laminaVisivel(); cx.shadowColor = vis.cor; cx.shadowBlur = 10; cx.drawImage(P.espada.c, -comp * 0.16, -h / 2, comp, h); cx.restore(); }
    }
    function desenhaPintado(cx) {
      const P = pecas; cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      // larguras de herói (proporção de 7 a 8 cabeças): braço 11, antebraço 9,5, coxa 13; a canela leva a bota, então mantém o desenho
      if (J.tras > 0.02) { cx.save(); cx.globalAlpha *= J.tras; pecaOsso(cx, P.bracoT, J.oT, J.cT, 0.04, 10); pecaOsso(cx, P.anteT, J.cT, J.mT, 0.16, 10.5); cx.restore(); }
      pecaOsso(cx, P.coxaT, J.Q, J.jT, 0.18, 13); bota(cx, P.canelaT, P.peT, J.jT, J.tT);
      if (J.espAtras) espadaPintada(cx); // lâmina apontando para trás: passa por trás da cabeça e do tronco
      // pescoço e cabeça antes do tronco: a gola do tronco pintado cobre a emenda do pescoço
      membroS(cx, J.baseP, J.pesc, 6.2, 5.6, P.pele || '#6b4a3a', false);
      { const h = 21, w = P.cabeca.w * h / P.cabeca.h; cx.save(); cx.translate(J.pesc[0], J.pesc[1]); cx.rotate(J.cab); cx.drawImage(P.cabeca.c, -w * 0.45, -h * 0.92, w, h); cx.restore(); }
      // tronco: da cintura até o pescoço
      const hT = (L.tronco + L.pesc + 1) * 1.18, wT = Math.max(17, Math.min(23, P.tronco.w * hT / P.tronco.h));
      // ombro da frente = ombreira pintada no tronco (no espaço do peito); o braço inteiro é levado para lá
      { const om = P.tronco.ombro || { fx: 0.55, fy: 0.2 }, larg = 1 - Math.abs(J.torc) * 0.08;
        const px = (-wT * 0.5 + om.fx * wT) * larg, py = -hT * 0.94 + om.fy * hT + ABD, c = Math.cos(J.trP), sn = Math.sin(J.trP);
        const sh = [J.A[0] + px * c - py * sn, J.A[1] + px * sn + py * c], dx = sh[0] - J.oF[0], dy = sh[1] - J.oF[1];
        for (const k of ['oF', 'cF', 'mF']) J[k] = [J[k][0] + dx, J[k][1] + dy]; }
      // braço (parte de cima) por baixo do tronco: a ombreira do tronco cobre a junta, sem ombreira dupla
      pecaOsso(cx, P.braco, J.oF, J.cF, 0.1, 10);
      emDuasPartes(cx, J, () => cx.drawImage(P.tronco.c, -wT * 0.5, -hT * 0.94, wT, hT));
      pecaOsso(cx, P.coxa, J.Q, J.jF, 0.18, 13); bota(cx, P.canela, P.pe, J.jF, J.tF);
      // antebraço e espada
      if (!J.espAtras) espadaPintada(cx);
      pecaOsso(cx, P.ante, J.cF, J.mF, 0.14, 9.5);
      pega(cx, J.mF, J.aEsp);
    }
    const hex = c => { const m = /^#?([0-9a-f]{6})/i.exec(c || ''); if (!m) return [128, 128, 128]; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const tom = (c, f) => { const [r, g, b] = hex(c), m = v => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)); return `rgb(${m(r)},${m(g)},${m(b)})`; };
    const PLACA_C = tom(placa, 0.45), PLACA_E = tom(placa, -0.55);

    function desenha(cx, o) {
      // o: { x, y (pés, pixels), s (escala), d (direção), rot, dt, fantasma (cor), alpha, atacando }
      const p = Object.assign({}, pose);
      if (PUN.a != null) p.esp = PUN.a;
      if (amassa) { p.jF += 0.7 * amassa; p.jT += 0.6 * amassa; p.pF += 0.3 * amassa; p.tronco += 0.2 * amassa; }
      J = esqueleto(p);
      const giroEsc = giroU >= 0 ? Math.cos(giroU * Math.PI * 4) : Math.cos(pose.vira * Math.PI * 2);
      const giroK = Math.sign(giroEsc || 1) * Math.max(0.15, Math.pow(Math.abs(giroEsc), 0.3)); // vira rápido: quase sempre de largura cheia, achata só no instante da virada
      TR = { x: o.x, y: o.y, s: o.s, d: o.d * giroK, rot: o.rot || 0, pv: 56 * o.s };
      FANT = o.fantasma || null;
      if (!FANT) atualizaCapa(o.dt || 0);
      cx.save(); cx.globalAlpha = o.alpha == null ? 1 : o.alpha;
      if (!FANT) desenhaCapa(cx);
      cx.translate(o.x, o.y - TR.pv); cx.rotate(TR.rot); cx.translate(0, TR.pv); cx.scale(TR.d * o.s, o.s);
      if (!pecas && op.pecas && !op._pecasFalhou) { pecas = recortaPecas(op.pecas); if (!pecas) op._pecasFalhou = true; }
      if (pecas && !FANT) { desenhaPintado(cx); cx.restore(); registraLamina(o.dt || 0, o.atacando); FANT = null; return; }
      // braço de trás
      if (J.tras > 0.02) { cx.save(); cx.globalAlpha *= J.tras; membroS(cx, J.oT, J.cT, 7, 6, SOMBRA, false); membroS(cx, J.cT, J.mT, 6, 5.4, SOMBRA, false); bracelete(cx, J.cT, J.mT, true); bola(cx, J.mT, 3.4, '#050507'); cx.restore(); }
      if (J.espAtras) { cx.save(); cx.globalAlpha *= laminaVisivel(); espada(cx, J.mF, J.aEsp); cx.restore(); }
      // perna de trás e saiote de trás
      perna(cx, J.Q, J.jT, J.tT, J.aCanT, true);
      saiote(cx, J, pose.pT, true);
      // tronco, gola de trás, pescoço e cabeça
      tronco(cx, J);
      golaTras(cx, J);
      membroS(cx, J.baseP, J.pesc, 6.4, 5.8, cabeca && cabeca.pele ? cabeca.pele : '#6b4a3a', false);
      desenhaCabeca(cx, J);
      golaFrente(cx, J);
      // perna da frente e saiote
      perna(cx, J.Q, J.jF, J.tF, J.aCanF, false);
      saiote(cx, J, pose.pF, false);
      // braço da frente com a espada
      membroS(cx, J.oF, J.cF, 8, 7, TERNO, true);
      ombreira(cx, J.oF, J.trP + pose.bF);
      membroS(cx, J.cF, J.mF, 7, 6, TERNO, true);
      bracelete(cx, J.cF, J.mF, false);
      if (!J.espAtras) { cx.save(); cx.globalAlpha *= laminaVisivel(); espada(cx, J.mF, J.aEsp); cx.restore(); }
      bola(cx, J.mF, 3.9, '#0a0a0d');
      cx.restore();
      if (!FANT) registraLamina(o.dt || 0, o.atacando || FLOR.t >= 0, FLOR.t >= 0);
      FANT = null;
    }

    function membroPath(cx, a, b, w1, w2) {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, an = Math.atan2(ny, nx);
      cx.beginPath(); cx.moveTo(a[0] + nx * w1 / 2, a[1] + ny * w1 / 2); cx.lineTo(b[0] + nx * w2 / 2, b[1] + ny * w2 / 2);
      cx.arc(b[0], b[1], w2 / 2, an, an + Math.PI, true); cx.lineTo(a[0] - nx * w1 / 2, a[1] - ny * w1 / 2); cx.arc(a[0], a[1], w1 / 2, an + Math.PI, an, true); cx.closePath();
    }
    // membro com volume: degradê de luz no sentido da largura e filete de luz na borda de cima
    function membroS(cx, a, b, w1, w2, base, luz) {
      membroPath(cx, a, b, w1, w2);
      if (FANT) { cx.fillStyle = FANT; cx.fill(); return; }
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; let nx = -dy / l, ny = dx / l; if (ny > 0) { nx = -nx; ny = -ny; }
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, w = Math.max(w1, w2) / 2;
      const g = cx.createLinearGradient(mx + nx * w, my + ny * w, mx - nx * w, my - ny * w);
      g.addColorStop(0, tom(base, 0.32)); g.addColorStop(0.4, base); g.addColorStop(1, tom(base, -0.6));
      cx.fillStyle = g; cx.fill();
      if (luz) { cx.save(); cx.globalAlpha *= 0.55; cx.strokeStyle = vis.brilho; cx.lineWidth = 0.9; cx.beginPath(); cx.moveTo(a[0] + nx * w1 / 2, a[1] + ny * w1 / 2); cx.lineTo(b[0] + nx * w2 / 2, b[1] + ny * w2 / 2); cx.stroke(); cx.restore(); }
    }
    function bola(cx, p, r, c) { cx.fillStyle = FANT || c; cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); cx.fill(); }
    function metal(cx, y0, y1) { if (FANT) return FANT; const g = cx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, PLACA_C); g.addColorStop(0.45, placa); g.addColorStop(1, PLACA_E); return g; }
    function friso(cx, w) { if (FANT) return; cx.strokeStyle = OURO; cx.lineWidth = w || 1; cx.stroke(); }
    // gira o contexto para o eixo de um osso (x ao longo do osso)
    function noOsso(cx, a, b) { cx.translate(a[0], a[1]); cx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); return Math.hypot(b[0] - a[0], b[1] - a[1]); }

    function ombreira(cx, o, ang) {
      cx.save(); cx.translate(o[0], o[1]); cx.rotate(-ang * 0.3 + 0.15);
      // espinho de trás
      cx.fillStyle = FANT || PLACA_E; cx.beginPath(); cx.moveTo(-5, -4); cx.lineTo(-13, -13); cx.lineTo(1, -6.5); cx.closePath(); cx.fill(); friso(cx, 0.8);
      for (let k = 2; k >= 0; k--) {
        const y = k * 3.6 - 3, w = 18 - k * 2.6;
        cx.beginPath(); cx.moveTo(-w / 2, y); cx.quadraticCurveTo(0, y - 8, w / 2 + 1.5, y + 0.5); cx.quadraticCurveTo(1, y + 5.5, -w / 2, y); cx.closePath();
        cx.fillStyle = metal(cx, y - 6, y + 4); cx.fill(); friso(cx, 1.1);
      }
      if (!FANT) { cx.fillStyle = vis.brilho; cx.beginPath(); cx.arc(1, -5.6, 1.3, 0, 7); cx.fill(); }
      cx.restore();
    }
    function bracelete(cx, c, m, tras) {
      cx.save(); const l = noOsso(cx, c, m);
      cx.beginPath(); cx.moveTo(l * 0.38, -3.7); cx.lineTo(l * 0.92, -4.6); cx.lineTo(l * 0.98, 0); cx.lineTo(l * 0.92, 4.6); cx.lineTo(l * 0.38, 3.7); cx.closePath();
      cx.fillStyle = tras ? (FANT || PLACA_E) : metal(cx, -5, 5); cx.fill(); if (!tras) friso(cx, 0.9);
      if (!tras) { cx.beginPath(); cx.moveTo(l * 0.42, -3.6); cx.lineTo(l * 0.26, -7); cx.lineTo(l * 0.56, -3.9); cx.closePath(); cx.fillStyle = FANT || PLACA_E; cx.fill(); friso(cx, 0.7); }
      cx.restore();
    }

    function perna(cx, Q, J1, T, aCan, tras) {
      const base = tras ? SOMBRA : TERNO;
      membroS(cx, Q, J1, tras ? 10 : 11, 8.5, base, !tras);
      membroS(cx, J1, T, 8.5, 7, base, !tras);
      // grevas (bota armada)
      cx.save(); const l = noOsso(cx, J1, T);
      cx.beginPath(); cx.moveTo(l * 0.3, -5); cx.lineTo(l + 1, -4.6); cx.lineTo(l + 1, 4.6); cx.lineTo(l * 0.3, 5); cx.quadraticCurveTo(l * 0.18, 0, l * 0.3, -5); cx.closePath();
      cx.fillStyle = tras ? (FANT || '#050506') : metal(cx, -5, 5); cx.fill();
      if (!tras) { friso(cx, 1); if (!FANT) { cx.beginPath(); cx.moveTo(l * 0.55, -4.8); cx.lineTo(l * 0.55, 4.8); cx.strokeStyle = OURO; cx.lineWidth = 1.2; cx.stroke(); } }
      cx.restore();
      // pé (sapato de placas com bico)
      cx.save(); cx.translate(T[0], T[1]); cx.rotate(-aCan * 0.5);
      cx.beginPath(); cx.moveTo(-5, -3); cx.lineTo(4, -4); cx.quadraticCurveTo(11, -2.5, 14, 3.5); cx.lineTo(-5.5, 3.5); cx.closePath();
      cx.fillStyle = tras ? (FANT || '#050506') : (FANT || BOTA); cx.fill();
      if (!tras && !FANT) { cx.strokeStyle = OURO; cx.lineWidth = 0.9; cx.beginPath(); cx.moveTo(3, -3.8); cx.quadraticCurveTo(6, 0, 5, 3.5); cx.moveTo(8, -2.6); cx.quadraticCurveTo(10.5, 0.5, 10, 3.5); cx.stroke(); cx.fillStyle = OURO; cx.fillRect(-5.5, 2.4, 19.5, 1.1); }
      cx.restore();
      // joelheira em ponta
      cx.save(); cx.translate(J1[0], J1[1]); cx.rotate(-aCan);
      cx.beginPath(); cx.moveTo(-1, -5); cx.lineTo(5.5, -4); cx.lineTo(6.5, 1.5); cx.lineTo(3, 7.5); cx.lineTo(-0.5, 2); cx.closePath();
      cx.fillStyle = tras ? (FANT || PLACA_E) : metal(cx, -5, 7); cx.fill(); if (!tras) friso(cx, 0.9);
      cx.restore();
    }
    function saiote(cx, J, angCoxa, tras) {
      // placas do quadril que acompanham a coxa
      cx.save(); cx.translate(J.Q[0], J.Q[1] - 2); cx.rotate(-angCoxa * 0.55 + (tras ? 0.1 : 0));
      for (let k = 0; k < 2; k++) {
        const y = k * 4;
        cx.beginPath(); cx.moveTo(-4.5 + (tras ? -3 : 1), y); cx.lineTo(6.5 + (tras ? -3 : 1), y - 0.5); cx.lineTo(5.5 + (tras ? -3 : 1), y + 7); cx.lineTo(-3.5 + (tras ? -3 : 1), y + 7.5); cx.closePath();
        cx.fillStyle = tras ? (FANT || PLACA_E) : metal(cx, y, y + 8); cx.fill(); if (!tras) friso(cx, 0.8);
      }
      cx.restore();
    }

    // O desenho do tronco é feito no espaço da cintura; para dobrar no peito, desenha duas vezes com recorte:
    // a parte de baixo girada com o abdômen e a de cima girada com o peito (a partir da dobra).
    function emDuasPartes(cx, J, desenho) {
      cx.save(); cx.translate(J.Q[0], J.Q[1]); cx.rotate(J.tr); cx.beginPath(); cx.rect(-40, -ABD - 1, 80, 60); cx.clip(); desenho(); cx.restore();
      cx.save(); cx.translate(J.A[0], J.A[1]); cx.rotate(J.trP); const larg = 1 - Math.abs(J.torc) * 0.08; cx.scale(larg, 1); cx.translate(0, ABD); cx.beginPath(); cx.rect(-40, -80, 80, 80 - ABD + 1.5); cx.clip(); desenho(); cx.restore();
    }
    function tronco(cx, J) { emDuasPartes(cx, J, () => troncoCorpo(cx)); }
    function troncoCorpo(cx) {
      cx.save();
      const forma = () => { cx.beginPath(); cx.moveTo(-7.5, 3); cx.lineTo(7.5, 3); cx.quadraticCurveTo(11.5, -12, 11, -22); cx.quadraticCurveTo(10.5, -31, 4, -33); cx.lineTo(-7, -33); cx.quadraticCurveTo(-11.5, -31, -11, -22); cx.quadraticCurveTo(-10, -10, -7.5, 3); cx.closePath(); };
      forma();
      if (FANT) { cx.fillStyle = FANT; cx.fill(); cx.restore(); return; }
      const g = cx.createLinearGradient(-11, -30, 11, 0); g.addColorStop(0, tom(TERNO, 0.25)); g.addColorStop(0.5, TERNO); g.addColorStop(1, tom(TERNO, -0.5)); cx.fillStyle = g; cx.fill();
      cx.save(); cx.globalAlpha *= 0.5; cx.strokeStyle = vis.brilho; cx.lineWidth = 0.9; cx.beginPath(); cx.moveTo(-11, -22); cx.quadraticCurveTo(-11.5, -31, -7, -33); cx.lineTo(4, -33); cx.stroke(); cx.restore();
      // peitoral em duas placas e abdômen segmentado
      cx.beginPath(); cx.moveTo(0, -31); cx.quadraticCurveTo(11.5, -29, 10.8, -19); cx.quadraticCurveTo(8, -13.5, 1, -14.5); cx.quadraticCurveTo(-3, -22, 0, -31); cx.closePath();
      cx.fillStyle = metal(cx, -31, -14); cx.fill(); friso(cx, 1.2);
      cx.strokeStyle = tom(OURO, -0.35); cx.lineWidth = 0.9;
      for (let k = 0; k < 3; k++) { cx.beginPath(); cx.moveTo(0.5, -11.5 + k * 3.6); cx.quadraticCurveTo(6, -10.5 + k * 3.6, 9.3, -12 + k * 3.6); cx.stroke(); }
      // gravata dourada e friso da frente
      cx.fillStyle = OURO; cx.beginPath(); cx.moveTo(6, -32); cx.lineTo(9, -32); cx.lineTo(8.5, -22); cx.lineTo(7.1, -19.5); cx.lineTo(5.7, -22); cx.closePath(); cx.fill();
      cx.strokeStyle = OURO; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(10.2, -14); cx.quadraticCurveTo(9, -5, 7.4, 2); cx.stroke();
      // cinto com fivela
      cx.fillStyle = '#060608'; cx.fillRect(-8.8, -4.8, 18.4, 5.2);
      cx.fillStyle = OURO; cx.fillRect(5, -4.6, 4.4, 4.8); cx.fillStyle = '#060608'; cx.fillRect(6.2, -3.4, 2, 2.4);
      cx.restore();
    }
    function golaTras(cx, J) {
      cx.save(); cx.translate(J.A[0], J.A[1]); cx.rotate(J.trP); cx.translate(0, ABD);
      cx.beginPath(); cx.moveTo(-7, -31); cx.lineTo(-12, -45); cx.lineTo(-5, -38); cx.lineTo(-2, -43); cx.lineTo(2, -34); cx.closePath();
      cx.fillStyle = FANT || '#0d0e12'; cx.fill(); friso(cx, 0.9);
      cx.restore();
    }
    function golaFrente(cx, J) {
      cx.save(); cx.translate(J.A[0], J.A[1]); cx.rotate(J.trP); cx.translate(0, ABD);
      cx.beginPath(); cx.moveTo(-1, -33.5); cx.lineTo(8.5, -38.5); cx.lineTo(7, -33); cx.lineTo(10, -30.5); cx.lineTo(2, -30.5); cx.closePath();
      cx.fillStyle = FANT || '#101116'; cx.fill(); friso(cx, 0.9);
      cx.restore();
    }

    function desenhaCabeca(cx, J) {
      cx.save(); cx.translate(J.pesc[0], J.pesc[1]); cx.rotate(J.cab);
      if (op.perfil && !(cabeca && cabeca.perfil) && !op._perfilFalhou) { const p = recortaPerfil(op.perfil); if (p) cabeca = p; else op._perfilFalhou = true; }
      if (!cabeca && op.corpo) cabeca = recortaCabeca(op.corpo) || false;
      if (cabeca && !FANT) {
        cx.shadowColor = 'rgba(0,0,0,.85)'; cx.shadowBlur = 4;
        if (cabeca.perfil) { const h = L.cab * 1.12, w = h / cabeca.ar; cx.drawImage(cabeca.c, -w * 0.42, -h * 0.94, w, h); }
        else { const h = L.cab, w = h / cabeca.ar; cx.drawImage(cabeca.c, -w / 2 + 1, -h * 0.9, w, h); }
        cx.shadowBlur = 0;
        // luz da cor do nível na borda de trás da cabeça
        cx.save(); cx.globalCompositeOperation = 'source-atop'; cx.restore();
      } else {
        cx.fillStyle = FANT || '#0c0c0f'; cx.beginPath(); cx.ellipse(1, -10, 8.5, 10, 0, 0, 7); cx.fill();
        cx.beginPath(); cx.moveTo(-8, -12); cx.lineTo(-17, -20); cx.lineTo(-6, -18); cx.lineTo(-14, -27); cx.lineTo(2, -21); cx.lineTo(4, -21); cx.closePath(); cx.fill();
        if (!FANT) { cx.fillStyle = vis.brilho; cx.fillRect(4.5, -12, 4, 1.6); }
      }
      cx.restore();
    }

    const LAMINA = 66; // comprimento até a ponta (para o rastro)
    function espada(cx, m, ang) {
      cx.save(); cx.translate(m[0], m[1]); cx.rotate(Math.atan2(Math.cos(ang), Math.sin(ang)));
      const f = arma.forma, corL = FANT || arma.cor || '#cfd6dd';
      // cabo com fita, pomo com gema e guarda com asas
      cx.fillStyle = FANT || '#1a120a'; cx.fillRect(-10, -1.9, 13, 3.8);
      if (!FANT) { cx.strokeStyle = tom(OURO, -0.4); cx.lineWidth = 0.7; for (let k = -8; k < 2; k += 2.5) { cx.beginPath(); cx.moveTo(k, -1.9); cx.lineTo(k + 1.6, 1.9); cx.stroke(); } }
      bolaL(cx, -11.5, 0, 2.6, FANT || OURO); bolaL(cx, -11.5, 0, 1.4, FANT || vis.cor);
      if (f !== 'maquina') { cx.beginPath(); cx.moveTo(3, 0); cx.quadraticCurveTo(2, -6, 5.5, -10); cx.quadraticCurveTo(4.5, -4, 6.5, -1.5); cx.lineTo(6.5, 1.5); cx.quadraticCurveTo(4.5, 4, 5.5, 10); cx.quadraticCurveTo(2, 6, 3, 0); cx.closePath(); cx.fillStyle = FANT || OURO; cx.fill(); }
      if (!FANT) { cx.shadowColor = vis.cor; cx.shadowBlur = 14; }
      if (f === 'foice') {
        cx.fillStyle = FANT || '#2a2420'; cx.fillRect(6, -1.5, 46, 3);
        cx.fillStyle = corL; cx.beginPath(); cx.moveTo(48, -1); cx.quadraticCurveTo(56, -32, 24, -42); cx.quadraticCurveTo(46, -24, 41, -1); cx.closePath(); cx.fill();
      } else if (f === 'tesoura') {
        cx.fillStyle = corL; for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(6, k * 1); cx.lineTo(58, k * 6); cx.lineTo(7, k * 5.5); cx.closePath(); cx.fill(); }
      } else if (f === 'maquina') {
        cx.fillStyle = FANT || '#1d2a33'; cx.fillRect(4, -6, 32, 12); cx.fillStyle = corL; for (let k = 0; k < 7; k++) cx.fillRect(36, -6 + k * 1.8, 7, 1.1);
      } else {
        const g = FANT ? corL : cx.createLinearGradient(0, -5, 0, 5); if (!FANT) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, corL); g.addColorStop(1, '#4f5964'); }
        cx.fillStyle = g; cx.beginPath(); cx.moveTo(6.5, -4); cx.lineTo(54, -4.6); cx.lineTo(LAMINA, 0.4); cx.lineTo(54, 5); cx.lineTo(6.5, 4.2); cx.closePath(); cx.fill();
        if (!FANT) {
          cx.shadowBlur = 0;
          cx.strokeStyle = 'rgba(60,70,80,.7)'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(9, -0.6); cx.lineTo(48, -0.9); cx.stroke(); // canaleta
          cx.save(); cx.globalCompositeOperation = 'lighter'; cx.strokeStyle = vis.brilho; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(8, 4.1); cx.lineTo(54, 4.9); cx.lineTo(LAMINA - 0.5, 0.4); cx.stroke(); cx.restore();
        }
      }
      cx.restore();
    }
    function bolaL(cx, x, y, r, c) { cx.fillStyle = c; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill(); }

    // rastro da lâmina (pincelada do corte)
    // Lâminas fantasma (cópias brilhantes seguindo o arco, logo atrás da lâmina) e o brilho que corre pelo fio.
    function fantasmasEBrilho(cx) {
      if (!TR || !J) return;
      const r = rastroLamina, s0 = TR.s, ult = r.length - 1;
      if (r.length > 2) {
        cx.save(); cx.globalCompositeOperation = 'lighter';
        for (let k = 1; k <= 5; k++) {
          const q = r[ult - k * 2]; if (!q || q.v <= 0) continue;
          const al = 0.32 * (1 - k / 6) * Math.min(1, q.v / 0.1);
          cx.save(); cx.translate(q.h[0], q.h[1]); cx.rotate(q.a); cx.globalAlpha = al;
          if (pecas && pecas.espada) { const P = pecas.espada, comp = q.L * (LAMINA + 10) / LAMINA, hh = Math.min(9 * s0, P.h * comp / P.w); cx.filter = 'brightness(1.6)'; cx.drawImage(P.c, -comp * 0.16, -hh / 2, comp, hh); cx.filter = 'none'; }
          else { cx.fillStyle = vis.brilho; cx.beginPath(); cx.moveTo(4 * s0, -3 * s0); cx.lineTo(q.L * 0.85, -3.5 * s0); cx.lineTo(q.L, 0); cx.lineTo(q.L * 0.85, 3.5 * s0); cx.lineTo(4 * s0, 3 * s0); cx.closePath(); cx.fill(); }
          cx.restore();
        }
        cx.restore();
      }
      if (BRILHO.t >= 0) { // estrela de luz deslizando do guarda-mão até a ponta
        const u = Math.min(1, BRILHO.t / 0.22), dv = [Math.sin(J.aEsp), Math.cos(J.aEsp)], d0 = 8 + (LAMINA - 8) * u;
        const p = tela([J.mF[0] + dv[0] * d0, J.mF[1] + dv[1] * d0]), al = Math.sin(u * Math.PI), R = 10 * s0 * (0.6 + al * 0.6);
        cx.save(); cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = al;
        const g = cx.createRadialGradient(p[0], p[1], 0, p[0], p[1], R); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, vis.brilho); g.addColorStop(1, 'rgba(255,255,255,0)');
        cx.fillStyle = g; cx.beginPath(); cx.arc(p[0], p[1], R, 0, 7); cx.fill();
        cx.strokeStyle = '#fff'; cx.lineWidth = 1.4 * s0; cx.beginPath(); cx.moveTo(p[0] - R * 1.6, p[1]); cx.lineTo(p[0] + R * 1.6, p[1]); cx.moveTo(p[0], p[1] - R * 1.6); cx.lineTo(p[0], p[1] + R * 1.6); cx.stroke();
        cx.restore();
      }
    }
    // ponta da lâmina na tela (para as faíscas) e se está cortando agora
    const ponta = () => { if (!J || !TR) return null; const dv = [Math.sin(J.aEsp), Math.cos(J.aEsp)]; return tela([J.mF[0] + dv[0] * LAMINA, J.mF[1] + dv[1] * LAMINA]); };
    const cortando = () => ATQ.fase === 'corte' || (ATQ.fase === 'hold' && ATQ.u < 0.45);
    // no meio do corte a lâmina quase some: o que se vê é o borrão
    const laminaVisivel = () => ATQ.fase === 'corte' ? 0.12 : ATQ.fase === 'hold' && ATQ.u < 0.46 ? 0.55 : 1;
    // Borrão do corte (meia-lua de tinta saindo da mão): guarda mão, ângulo e tamanho da lâmina na tela a cada quadro;
    // no desenho, interpola entre os quadros (o corte dura 2–3 quadros) para formar um arco cheio.
    const VIDA = 0.3;
    function registraLamina(dt, atacando, leve) {
      for (const r of rastroLamina) r.v -= dt;
      while (rastroLamina.length && rastroLamina[0].v <= 0) rastroLamina.shift();
      if (!atacando) return;
      const dv = [Math.sin(J.aEsp), Math.cos(J.aEsp)], mao = tela(J.mF), ponta = tela([J.mF[0] + dv[0] * LAMINA, J.mF[1] + dv[1] * LAMINA]);
      const forte = !leve && (ATQ.fase === 'corte' || ATQ.fase === 'hold' || ATQ.fase === '');
      rastroLamina.push({ h: mao, a: Math.atan2(ponta[1] - mao[1], ponta[0] - mao[0]), L: Math.hypot(ponta[0] - mao[0], ponta[1] - mao[1]), v: forte ? VIDA : 0.07, f: forte });
      if (rastroLamina.length > 26) rastroLamina.shift();
    }
    function desenhaRastro(cx) {
      fantasmasEBrilho(cx);
      const r = rastroLamina; if (r.length < 2) return;
      const am = [];
      for (let i = 0; i < r.length - 1; i++) {
        const A = r[i], B = r[i + 1]; let da = B.a - A.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        const n = Math.max(1, Math.min(10, Math.ceil(Math.abs(da) / 0.12)));
        for (let k = 0; k < n; k++) { const t = k / n; am.push({ h: [A.h[0] + (B.h[0] - A.h[0]) * t, A.h[1] + (B.h[1] - A.h[1]) * t], a: A.a + da * t, L: A.L + (B.L - A.L) * t, v: A.v + (B.v - A.v) * t }); }
      }
      am.push(r[r.length - 1]);
      if (am.length < 3) return;
      const s = TR ? TR.s : 1, ponto = (q, fr) => { const cresce = 1 + (1 - Math.max(0, q.v) / VIDA) * 0.22; return [q.h[0] + Math.cos(q.a) * q.L * fr * cresce, q.h[1] + Math.sin(q.a) * q.L * fr * cresce]; };
      cx.save();
      // corpo do borrão: um só contorno (sem emendas), com degradê em volta da mão: velho = cinza transparente, novo = branco
      { const vivos = am.filter(q => q.v > 0.02);
        if (vivos.length >= 2) {
          const fora = vivos.map(q => ponto(q, 1.08)), dentro = vivos.map(q => ponto(q, 0.12)), c0 = vivos[vivos.length - 1].h;
          cx.beginPath(); cx.moveTo(dentro[0][0], dentro[0][1]); for (const p of fora) cx.lineTo(p[0], p[1]); for (let i = dentro.length - 1; i >= 0; i--) cx.lineTo(dentro[i][0], dentro[i][1]); cx.closePath();
          const cor = q => { const vida = Math.max(0, Math.min(1, q.v / VIDA)), c = Math.round(130 + 120 * vida); return `rgba(${c},${c},${Math.min(255, c + 8)},${(0.85 * vida).toFixed(3)})`; };
          let g = null;
          if (cx.createConicGradient) {
            const ang = fora.map(p => Math.atan2(p[1] - c0[1], p[0] - c0[0])), un = [0];
            for (let i = 1; i < ang.length; i++) { let d = ang[i] - ang[i - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; un.push(un[i - 1] + d); }
            const fim = un[un.length - 1], horario = fim >= 0, ini = horario ? ang[0] : ang[0] + fim, tot = Math.min(2 * Math.PI, Math.abs(fim)) || 1e-3;
            g = cx.createConicGradient(ini, c0[0], c0[1]);
            const paradas = vivos.map((q, i) => [Math.max(0, Math.min(1, (horario ? un[i] : un[i] - fim) / (2 * Math.PI))), cor(q)]).sort((x, y) => x[0] - y[0]);
            let ult = -1; for (const [f, c] of paradas) { if (f <= ult) continue; g.addColorStop(f, c); ult = f; }
            if (tot < 2 * Math.PI - 0.01) g.addColorStop(Math.min(1, tot / (2 * Math.PI) + 0.002), 'rgba(0,0,0,0)');
          } else { const A = fora[0], B = fora[fora.length - 1]; g = cx.createLinearGradient(A[0], A[1], B[0], B[1]); g.addColorStop(0, cor(vivos[0])); g.addColorStop(1, cor(vivos[vivos.length - 1])); }
          cx.fillStyle = g; cx.fill();
        } }
      // borda de fumaça escura na ponta e salpicos de tinta
      cx.lineCap = 'round';
      for (let i = 0; i < am.length - 1; i++) {
        const q0 = am[i], q1 = am[i + 1], vida = Math.max(0, Math.min(1, q1.v / VIDA)); if (vida <= 0.02) continue;
        const o0 = ponto(q0, 1.1), o1 = ponto(q1, 1.1);
        cx.strokeStyle = `rgba(14,14,18,${0.55 * vida})`; cx.lineWidth = (3 + 5 * (1 - vida)) * s; cx.beginPath(); cx.moveTo(o0[0], o0[1]); cx.lineTo(o1[0], o1[1]); cx.stroke();
        if (i % 4 === 0 && vida < 0.8) { const p = ponto(q1, 1.18 + (i % 3) * 0.05); cx.fillStyle = `rgba(14,14,18,${0.5 * vida})`; cx.beginPath(); cx.arc(p[0], p[1], (2 + (i % 5)) * s * (1.3 - vida), 0, 7); cx.fill(); }
      }
      // fio de luz da cor do nível na borda nova
      cx.globalCompositeOperation = 'lighter'; cx.strokeStyle = vis.brilho; cx.lineWidth = 1.8 * s; cx.beginPath();
      let ini = false; for (let i = Math.floor(am.length * 0.4); i < am.length; i++) { const q = am[i]; if (q.v <= 0.05) continue; const p = ponto(q, 1.02); if (!ini) { cx.moveTo(p[0], p[1]); ini = true; } else cx.lineTo(p[0], p[1]); }
      cx.stroke();
      cx.restore();
    }

    function desenhaCapa(cx) {
      if (!capa) return;
      const N = capa.length, esq = [], dir = [], meio = [];
      for (let i = 0; i < N; i++) {
        const a = capa[Math.max(0, i - 1)], b = capa[Math.min(N - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
        const w = (4.5 + 13 * Math.pow(i / (N - 1), 0.75)) * TR.s, nx = -dy / l * w, ny = dx / l * w;
        esq.push([capa[i].x + nx, capa[i].y + ny]); dir.push([capa[i].x - nx, capa[i].y - ny]); meio.push([nx / w, ny / w, w]);
      }
      const borda = () => {
        cx.beginPath(); cx.moveTo(esq[0][0], esq[0][1]);
        for (let i = 1; i < N; i++) cx.lineTo(esq[i][0], esq[i][1]);
        // barra rasgada
        const A = esq[N - 1], B = dir[N - 1];
        for (let k = 1; k <= 5; k++) { const t = k / 6, fu = k % 2 ? 7 : 2; cx.lineTo(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t + fu * TR.s); }
        for (let i = N - 1; i >= 0; i--) cx.lineTo(dir[i][0], dir[i][1]);
        cx.closePath();
      };
      if (pecas && pecas.capa && !FANT) { capaPintada(cx); return; }
      // forro (aparece do lado de dentro, deslocado)
      cx.save(); cx.translate(-TR.d * 2.5 * TR.s, 1.5 * TR.s); borda(); cx.fillStyle = tom(capaCor, -0.72); cx.fill(); cx.restore();
      const g = cx.createLinearGradient(capa[0].x, capa[0].y, capa[N - 1].x, capa[N - 1].y); g.addColorStop(0, tom(capaCor, -0.7)); g.addColorStop(0.3, capaCor); g.addColorStop(1, tom(capaCor, -0.25));
      borda(); cx.fillStyle = g; cx.fill();
      // dobras
      cx.save(); cx.strokeStyle = tom(capaCor, -0.55); cx.globalAlpha *= 0.55; cx.lineWidth = 1.4 * TR.s;
      for (const off of [-0.45, 0.15, 0.6]) { cx.beginPath(); for (let i = 2; i < N; i++) { const q = meio[i], px = capa[i].x + q[0] * q[2] * off, py = capa[i].y + q[1] * q[2] * off; i === 2 ? cx.moveTo(px, py) : cx.lineTo(px, py); } cx.stroke(); }
      cx.restore();
      // friso de luz na borda externa
      cx.strokeStyle = vis.brilho + 'aa'; cx.lineWidth = 1.3 * TR.s; cx.beginPath(); cx.moveTo(esq[1][0], esq[1][1]); for (let i = 2; i < N; i++) cx.lineTo(esq[i][0], esq[i][1]); cx.stroke();
    }

    // Capa pintada pela IA: a imagem é fatiada na vertical e cada faixa vai presa a um segmento da corrente da capa,
    // então a pintura dobra e balança com a física (e não fica dura como uma figura).
    function capaPintada(cx) {
      const P = pecas.capa, N = capa.length, W = 36 * TR.s, comp = (N - 1) * 7.8 * TR.s, esc = Math.max(1, comp / (P.h * W / P.w));
      cx.save(); cx.imageSmoothingQuality = 'high';
      for (let i = 0; i < N - 1; i++) {
        const a = capa[i], b = capa[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
        const topo = P.h * 0.3, util = P.h - topo, sy = topo + util * i / (N - 1), sh = util / (N - 1); // sem a ponta fina de cima da pintura (ficava solta atrás das costas)
        cx.save(); cx.translate(a.x, a.y); cx.rotate(Math.atan2(dy, dx) - Math.PI / 2); if (TR.d < 0) cx.scale(-1, 1);
        const sobra = Math.min(sh * 0.6, P.h - sy - sh); if (i === 0) cx.drawImage(P.c, 0, sy, P.w, sh * 1.3, -W / 2, 0, W, l * 1.3); else cx.drawImage(P.c, 0, Math.max(topo, sy - sh * 0.3), P.w, sh * 1.3 + Math.max(0, sobra), -W / 2, -l * 0.35, W, l * 1.75); // faixas sobrepostas: a capa não se parte nas dobras
        cx.restore();
      }
      cx.restore();
      void esc;
    }

    return { atualiza, desenha, desenhaRastro, ponta, cortando, pronto: () => !!op.corpo, _dbg: () => ({ J, pose, cab: CAB.a, capa: capa && capa.map(p => [p.x, p.y]), TR }) };
  }

  window.HeroiRig = { criar, GOLPES, recortaCabeca, recortaPerfil };
})();
