/* Lendas da Navalha — monstros do Desleixo com esqueleto (andam, preparam e desferem o golpe, recuam ao apanhar).
   Desenho procedural em vetor: silhueta escura com borda de luz e olhos brilhando.
   Exposto em window.MonstrosRig.desenha(cx, e, { x, y, s }) → devolve o y (pixels) do topo, para a barra de vida. */
(function () {
  'use strict';
  const TIPOS = {
    desgrenhado: { sc: 1, coxa: 13, canela: 12, tronco: 22, cab: 11, braco: 15, ante: 15, larg: 21, curva: 0.45, arma: 'pente', cabelo: true },
    bruto: { sc: 1.5, coxa: 15, canela: 13, tronco: 26, cab: 9, braco: 19, ante: 19, larg: 32, curva: 0.35, arma: 'porrete', chifres: true, cabelo: true },
    chefe: { sc: 2.05, coxa: 15, canela: 14, tronco: 27, cab: 10, braco: 19, ante: 20, larg: 32, curva: 0.3, arma: 'tesourao', chifres: true, coroa: true, nucleo: true, cabelo: true },
    arqueiro: { sc: 1, coxa: 16, canela: 16, tronco: 22, cab: 8.5, braco: 15, ante: 14, larg: 12, curva: 0.1, arma: 'arco', capuz: true },
  };
  const COR = '#050506', BORDA = 'rgba(57,255,176,.35)', OLHO = '#39ffb0';
  const suave = t => t * t * (3 - 2 * t), rapido = t => 1 - Math.pow(1 - t, 3), lerp = (a, b, t) => a + (b - a) * t;
  const v = (a, l) => [Math.sin(a) * l, Math.cos(a) * l], soma = (a, b) => [a[0] + b[0], a[1] + b[1]];

  function membro(cx, a, b, w1, w2) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, an = Math.atan2(ny, nx);
    cx.beginPath(); cx.moveTo(a[0] + nx * w1 / 2, a[1] + ny * w1 / 2); cx.lineTo(b[0] + nx * w2 / 2, b[1] + ny * w2 / 2);
    cx.arc(b[0], b[1], w2 / 2, an, an + Math.PI, true); cx.lineTo(a[0] - nx * w1 / 2, a[1] - ny * w1 / 2); cx.arc(a[0], a[1], w1 / 2, an + Math.PI, an, true); cx.closePath(); cx.fill();
  }

  function desenha(cx, e, o) {
    if (e.t === 'piolho') return piolho(cx, e, o);
    if (e.t === 'tesoura') return tesoura(cx, e, o);
    const T = TIPOS[e.t] || TIPOS.desgrenhado, s = o.s * T.sc, d = e.dir || -1;
    // andando? (mede o deslocamento entre quadros)
    const anda = e._px != null && Math.abs(e.x - e._px) > 0.05 && !e.morto; e._px = e.x;
    e._f = (e._f || Math.random() * 6) + (anda ? (T.sc > 1.2 ? 0.16 : 0.26) : 0);
    const f = e._f, bate = e.golpe > 0, u = bate ? 1 - e.golpe / (e.golpeDur || 0.4) : 0, hit = e.hit > 0 ? e.hit / 0.16 : 0;
    const resp = Math.sin((e.fase || 0) * 2.2);
    // pose
    let tr = T.curva + resp * 0.03, bF = 0.5 + (anda ? Math.sin(f) * 0.35 : resp * 0.06), aF = 0.7, bT = anda ? -Math.sin(f) * 0.5 : -0.2, aT = 0.6, esp = 0.4;
    let pF = anda ? Math.sin(f) * 0.55 : 0.25, jF = anda ? 0.2 + 0.9 * Math.max(0, Math.cos(f)) : 0.35, pT = anda ? Math.sin(f + Math.PI) * 0.55 : -0.25, jT = anda ? 0.2 + 0.9 * Math.max(0, Math.cos(f + Math.PI)) : 0.3;
    let avanco = 0;
    if (T.arma === 'arco') {
      bF = 1.57 + tr * -1; aF = 0; esp = 0; bT = 1.35 - tr; aT = bate ? lerp(0.2, 1.9, suave(Math.min(1, u * 1.4))) : 0.4;
      if (!bate) { bF = 0.9; bT = 0.2; aT = 0.6; }
    } else if (bate) {
      const pesado = T.sc > 1.2, corte = pesado ? 0.7 : 0.55;
      if (u < corte) { const k = suave(u / corte); bF = lerp(0.5, 3.3, k); aF = lerp(0.7, 0.4, k); tr = T.curva - 0.35 * k; bT = lerp(-0.2, 0.8, k); pF = 0.45; jF = 0.5; pT = -0.4; jT = 0.4; avanco = -3 * k; }
      else { const k = rapido((u - corte) / (1 - corte)); bF = lerp(3.3, 0.7, k); aF = 0.2; tr = T.curva + 0.4 * k; bT = lerp(0.8, -0.8, k); pF = 0.75; jF = 0.75; pT = -0.55; jT = 0.3; avanco = 6 * k; }
    }
    if (hit) { tr -= 0.45 * hit; bF += 0.6 * hit; bT += 0.8 * hit; avanco -= 4 * hit; }
    // atordoado: cambaleia para trás com os braços soltos
    const at = e.atord > 0 ? Math.min(1, e.atord / 0.3) : 0;
    if (at) { const bal = Math.sin((e.fase || 0) * 18) * 0.15; tr = tr - 0.55 * at + bal; bF = 2.2 * at + bF * (1 - at); bT = 2.6 * at + bT * (1 - at); pF = 0.6; jF = 0.3; pT = -0.6 * at; avanco -= 4 * at; }
    // guarda quebrada: de joelhos, cabeça baixa
    if (e.joelho > 0) { pF = 1.45; jF = 2.25; pT = -0.15; jT = 2.05; tr = T.curva + 0.55; bF = 0.25; aF = 0.2; bT = 0.15; aT = 0.2; }
    // chefe: agacha antes da investida, inclina disparando, encolhe no ar no salto
    if (e.t === 'chefe' && e.padrao === 'investida') { if (e.pt < 0.8) { pF = 0.95; jF = 1.5; pT = -0.5; jT = 1.2; tr = T.curva + 0.6; bF = -0.6; bT = -0.9; } else if (e.pt < 1.5) { tr = T.curva + 0.95; bF = 1.4; aF = 0; bT = -1.2; const f2 = (e.fase || 0) * 30; pF = 0.8 * Math.sin(f2); pT = 0.8 * Math.sin(f2 + Math.PI); jF = 0.6; jT = 0.6; } else { tr = T.curva + 0.3; bF = 0.3; bT = 0.2; } }
    if (e.t === 'chefe' && e.padrao === 'salto') { if (e.pt < 0.45) { pF = 1.0; jF = 1.6; pT = -0.4; jT = 1.4; tr = T.curva + 0.4; bF = -1.0; bT = -1.2; } else if (e.noAr) { pF = 1.3; jF = 2.0; pT = 0.4; jT = 1.8; bF = 3.2; aF = 0.3; bT = 3.0; tr = T.curva - 0.2; } }
    if (e.t === 'chefe' && e.padrao === 'tesouras') { const k = Math.min(1, e.pt / 0.55); bF = e.pt < 0.55 ? -1.4 * k : 1.6; aF = 0.1; tr = T.curva + (e.pt < 0.55 ? -0.2 : 0.4); }
    // esqueleto
    const q = [avanco, 0];
    const jFp = soma(q, v(pF, T.coxa)), tFp = soma(jFp, v(pF - jF, T.canela)), jTp = soma(q, v(pT, T.coxa)), tTp = soma(jTp, v(pT - jT, T.canela));
    const dy = -(Math.max(tFp[1], tTp[1]) + 3) - (anda ? Math.abs(Math.sin(f)) * 2 : 0);
    const S = p => [p[0], p[1] + dy], Q = S(q);
    const topo = soma(Q, [Math.sin(tr) * T.tronco, -Math.cos(tr) * T.tronco]);
    const oF = soma(topo, [Math.cos(tr) * T.larg * 0.18, Math.sin(tr) * T.larg * 0.18]), oT = soma(topo, [-Math.cos(tr) * T.larg * 0.2, -Math.sin(tr) * T.larg * 0.2]);
    const cF = soma(oF, v(bF + tr, T.braco)), mF = soma(cF, v(bF + tr + aF, T.ante));
    const cT = soma(oT, v(bT + tr, T.braco)), mT = soma(cT, v(bT + tr + aT, T.ante));
    const cab = soma(topo, [Math.sin(tr + 0.5) * T.cab * 0.9, -Math.cos(tr + 0.5) * T.cab * 0.9]);
    // desenho
    cx.save(); cx.translate(o.x, o.y); cx.scale(d * s, s);
    const claro = e.morto ? COR : e.hit > 0.1 ? '#d9dde2' : e.hit > 0 ? '#4a4f55' : COR;
    cx.fillStyle = claro; cx.strokeStyle = claro; cx.lineCap = 'round';
    const bl = T.sc > 1.2 ? 1.25 : 1;
    // perna e braço de trás
    membro(cx, Q, S(jTp), 8 * bl, 6.5 * bl); membro(cx, S(jTp), S(tTp), 6.5 * bl, 5 * bl); pe(cx, S(tTp), bl);
    membro(cx, oT, cT, 6 * bl, 5 * bl); membro(cx, cT, mT, 5 * bl, 4.5 * bl); garra(cx, mT, bl);
    if (T.arma === 'arco') { // corda puxada até a mão de trás
      cx.save(); cx.strokeStyle = '#8f8f8f'; cx.lineWidth = 0.7; const ang = bF + tr + aF, dv = v(ang, 1), nv = [dv[1], -dv[0]];
      cx.beginPath(); cx.moveTo(mF[0] + nv[0] * 15, mF[1] + nv[1] * 15); cx.lineTo(bate ? mT[0] : mF[0] - dv[0] * 3, bate ? mT[1] : mF[1] - dv[1] * 3); cx.lineTo(mF[0] - nv[0] * 15, mF[1] - nv[1] * 15); cx.stroke(); cx.restore();
    }
    // tronco (corcunda)
    cx.save(); cx.translate(Q[0], Q[1]); cx.rotate(tr);
    const L2 = T.larg / 2;
    cx.beginPath(); cx.moveTo(-L2 * 0.6, 3); cx.lineTo(L2 * 0.6, 3); cx.quadraticCurveTo(L2 * 1.1, -T.tronco * 0.5, L2 * 0.8, -T.tronco); cx.quadraticCurveTo(0, -T.tronco * 1.2, -L2 * 1.05, -T.tronco * 0.85); cx.quadraticCurveTo(-L2 * 1.2, -T.tronco * 0.4, -L2 * 0.6, 3); cx.closePath(); cx.fill();
    cx.strokeStyle = BORDA; cx.lineWidth = 0.9; cx.stroke();
    if (T.cabelo) { // juba desgrenhada nas costas
      cx.beginPath(); for (let k = 0; k <= 9; k++) { const a = -Math.PI * 0.95 + k * 0.17, rr = (k % 2 ? 0.75 : 1.15) * T.larg * 0.55, bal = Math.sin((e.fase || 0) * 5 + k) * 1.5; cx.lineTo(-L2 * 0.3 + Math.cos(a) * rr + bal, -T.tronco * 0.8 + Math.sin(a) * rr * 0.9); } cx.closePath(); cx.fillStyle = claro; cx.fill();
    }
    if (T.nucleo) { const g = cx.createRadialGradient(L2 * 0.3, -T.tronco * 0.55, 0, L2 * 0.3, -T.tronco * 0.55, 7); g.addColorStop(0, '#ffd2c0'); g.addColorStop(0.4, '#ff3b2b'); g.addColorStop(1, 'rgba(255,40,30,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(L2 * 0.3, -T.tronco * 0.55, 7, 0, 7); cx.fill(); }
    cx.restore();
    // perna da frente
    cx.fillStyle = claro;
    membro(cx, Q, S(jFp), 9 * bl, 7 * bl); membro(cx, S(jFp), S(tFp), 7 * bl, 5.5 * bl); pe(cx, S(tFp), bl);
    // cabeça
    cx.save(); cx.translate(cab[0], cab[1]); cx.rotate(tr * 0.4 + (hit ? -0.3 * hit : 0));
    if (T.capuz) { cx.beginPath(); cx.moveTo(-T.cab, T.cab * 0.6); cx.quadraticCurveTo(-T.cab * 1.4, -T.cab * 1.4, T.cab * 0.2, -T.cab * 1.5); cx.quadraticCurveTo(T.cab * 1.3, -T.cab * 0.4, T.cab * 1.05, T.cab * 0.6); cx.closePath(); cx.fill(); }
    else { cx.beginPath(); cx.ellipse(0, 0, T.cab, T.cab * 0.92, 0, 0, 7); cx.fill(); }
    if (T.cabelo) { cx.beginPath(); for (let k = 0; k <= 10; k++) { const a = -Math.PI * 1.05 + k * 0.13, rr = T.cab * (k % 2 ? 1.25 : 1.85), bal = Math.sin((e.fase || 0) * 6 + k * 1.3) * 1.2; cx.lineTo(Math.cos(a) * rr - 2 + bal, Math.sin(a) * rr); } cx.lineTo(-T.cab * 0.4, T.cab * 0.3); cx.closePath(); cx.fill(); }
    if (T.chifres) { cx.beginPath(); cx.moveTo(-2, -T.cab * 0.7); cx.quadraticCurveTo(-T.cab * 1.2, -T.cab * 1.9, -T.cab * 0.2, -T.cab * 2.4); cx.quadraticCurveTo(-T.cab * 0.4, -T.cab * 1.5, 3, -T.cab * 0.8); cx.closePath(); cx.fill(); cx.beginPath(); cx.moveTo(3, -T.cab * 0.8); cx.quadraticCurveTo(T.cab * 1.4, -T.cab * 1.6, T.cab * 1.3, -T.cab * 2.3); cx.quadraticCurveTo(T.cab * 0.9, -T.cab * 1.3, 7, -T.cab * 0.4); cx.closePath(); cx.fill(); }
    if (T.coroa) { cx.fillStyle = '#c9a227'; cx.beginPath(); cx.moveTo(-T.cab * 0.8, -T.cab * 0.75); for (let k = 0; k < 5; k++) cx.lineTo(-T.cab * 0.8 + k * T.cab * 0.4, -T.cab * 0.75 - (k % 2 ? 0 : T.cab * 0.8)); cx.lineTo(T.cab * 0.8, -T.cab * 0.75); cx.closePath(); cx.fill(); }
    if (!e.morto) { const bravo = (e.golpe > 0 && e.golpe / (e.golpeDur || 0.4) > 0.3) || (e.t === 'chefe' && (e.padrao || e.etapa === 3)); cx.fillStyle = bravo ? '#ff3b2b' : OLHO; cx.shadowColor = bravo ? '#ff3b2b' : OLHO; cx.shadowBlur = 8; const r = Math.max(1.4, T.cab * 0.2); cx.beginPath(); cx.ellipse(T.cab * 0.25, -T.cab * 0.05, r, r * 0.55, -0.2, 0, 7); cx.ellipse(T.cab * 0.75, -T.cab * 0.02, r * 0.85, r * 0.5, -0.2, 0, 7); cx.fill(); cx.shadowBlur = 0; }
    // boca com dentes no ataque
    if (bate && T.arma !== 'arco') { cx.fillStyle = '#9b0f14'; cx.beginPath(); cx.ellipse(T.cab * 0.55, T.cab * 0.45, T.cab * 0.35, T.cab * 0.2, 0, 0, 7); cx.fill(); }
    cx.restore();
    // braço da frente com a arma
    cx.fillStyle = claro;
    membro(cx, oF, cF, 7 * bl, 6 * bl); membro(cx, cF, mF, 6 * bl, 5 * bl);
    arma(cx, T, mF, bF + tr + aF + esp, claro, bate && u < 0.7);
    garra(cx, mF, bl);
    cx.restore();
    return o.y - (T.tronco + T.coxa + T.canela + T.cab * 2.4) * s;
  }

  function pe(cx, t, bl) { cx.beginPath(); cx.moveTo(t[0] - 3 * bl, t[1] - 2); cx.lineTo(t[0] + 7 * bl, t[1] + 2.5); cx.lineTo(t[0] - 3 * bl, t[1] + 3); cx.closePath(); cx.fill(); }
  function garra(cx, m, bl) { cx.beginPath(); cx.arc(m[0], m[1], 3.2 * bl, 0, 7); cx.fill(); for (let k = -1; k <= 1; k++) { cx.beginPath(); cx.moveTo(m[0] + 1, m[1] + k * 2); cx.lineTo(m[0] + 6 * bl, m[1] + k * 3 + 1); cx.lineTo(m[0] + 1, m[1] + k * 2 + 1.2); cx.fill(); } }
  function arma(cx, T, m, ang, cor, carrega) {
    cx.save(); cx.translate(m[0], m[1]); cx.rotate(Math.atan2(Math.cos(ang), Math.sin(ang)));
    cx.fillStyle = cor;
    if (T.arma === 'pente') { cx.fillRect(-3, -2, 30, 5); for (let k = 0; k < 9; k++) cx.fillRect(9 + k * 2.2, 3, 1.3, 6); }
    else if (T.arma === 'porrete') { cx.beginPath(); cx.moveTo(-4, -2.5); cx.lineTo(30, -6.5); cx.quadraticCurveTo(38, 0, 30, 6.5); cx.lineTo(-4, 2.5); cx.closePath(); cx.fill(); for (let k = 0; k < 4; k++) { cx.beginPath(); cx.moveTo(14 + k * 5, -5 - k * 0.5); cx.lineTo(16 + k * 5, -10 - k * 0.6); cx.lineTo(18 + k * 5, -5.4 - k * 0.5); cx.fill(); } if (carrega) { cx.fillStyle = 'rgba(255,60,40,.75)'; cx.beginPath(); cx.arc(31, 0, 5, 0, 7); cx.fill(); } }
    else if (T.arma === 'tesourao') { cx.fillRect(-4, -2.5, 12, 5); for (const k of [-1, 1]) { cx.beginPath(); cx.moveTo(6, k * 1.5); cx.lineTo(46, k * 7); cx.lineTo(8, k * 6.5); cx.closePath(); cx.fill(); } cx.fillStyle = carrega ? '#ff3b2b' : '#2a2d33'; cx.beginPath(); cx.arc(7, 0, 2.6, 0, 7); cx.fill(); }
    else if (T.arma === 'arco') { cx.strokeStyle = cor; cx.lineWidth = 2.2; cx.beginPath(); cx.arc(-6, 0, 15, -1.25, 1.25); cx.stroke(); }
    cx.restore();
  }

  function piolho(cx, e, o) {
    const s = o.s * 1.05, d = e.dir || -1, f = (e.fase || 0) * 16, bate = e.golpe > 0, u = bate ? 1 - e.golpe / (e.golpeDur || 0.35) : 0;
    const claro = e.morto ? COR : e.hit > 0.1 ? '#d9dde2' : e.hit > 0 ? '#4a4f55' : COR, bote = bate ? Math.sin(u * Math.PI) * 8 : 0;
    cx.save(); cx.translate(o.x, o.y); cx.scale(d * s, s); cx.fillStyle = claro; cx.strokeStyle = claro; cx.lineCap = 'round'; cx.lineWidth = 2;
    // pernas articuladas (3 pares, alternando)
    for (let k = 0; k < 3; k++) for (const lado of [0, 1]) {
      const fase = f + k * 2.1 + lado * Math.PI, bx = -6 + k * 6, by = -10, joelho = [bx + Math.cos(fase) * 4 + 3, by - 6 - Math.max(0, Math.sin(fase)) * 2], pe = [bx + Math.cos(fase) * 6 + 4, -Math.max(0, Math.sin(fase)) * 3];
      cx.globalAlpha = lado ? 0.55 : 1; cx.beginPath(); cx.moveTo(bx, by); cx.lineTo(joelho[0], joelho[1]); cx.lineTo(pe[0], pe[1]); cx.stroke();
    }
    cx.globalAlpha = 1;
    cx.save(); cx.translate(bote, -13 + Math.sin(f * 0.5) * 0.8);
    cx.beginPath(); cx.ellipse(-4, 0, 13, 8, -0.1, 0, 7); cx.fill(); // abdômen
    cx.strokeStyle = BORDA; cx.lineWidth = 0.7; for (let k = 0; k < 3; k++) { cx.beginPath(); cx.arc(-4, 0, 9 - k * 3, -1.2, 1.2); cx.stroke(); }
    cx.fillStyle = claro; cx.beginPath(); cx.ellipse(10, 0.5, 6, 5, 0, 0, 7); cx.fill(); // cabeça
    cx.strokeStyle = claro; cx.lineWidth = 1.2; const ab = bate ? 0.6 : 0.25 + Math.sin(f * 0.7) * 0.1;
    cx.beginPath(); cx.moveTo(15, 2); cx.lineTo(19, 2 - ab * 6); cx.moveTo(15, 3); cx.lineTo(19, 3 + ab * 6); cx.stroke(); // pinças
    cx.beginPath(); cx.moveTo(12, -3); cx.quadraticCurveTo(16, -12, 22, -10 + Math.sin(f * 0.3) * 2); cx.stroke(); // antena
    if (!e.morto) { const bravo = (e.golpe > 0 && e.golpe / (e.golpeDur || 0.4) > 0.3) || (e.t === 'chefe' && (e.padrao || e.etapa === 3)); cx.fillStyle = bravo ? '#ff3b2b' : OLHO; cx.shadowColor = bravo ? '#ff3b2b' : OLHO; cx.shadowBlur = 6; cx.beginPath(); cx.ellipse(12, -1.5, 1.6, 1.1, 0, 0, 7); cx.fill(); cx.shadowBlur = 0; }
    cx.restore(); cx.restore();
    return o.y - 30 * s;
  }

  function tesoura(cx, e, o) {
    const s = o.s * 1.1, d = e.dir || -1, bate = e.golpe > 0, f = (e.fase || 0), abre = bate ? 0.15 + Math.sin((1 - e.golpe / (e.golpeDur || 0.35)) * Math.PI) * 0.7 : 0.25 + Math.abs(Math.sin(f * 7)) * 0.35;
    const claro = e.morto ? COR : e.hit > 0.1 ? '#d9dde2' : e.hit > 0 ? '#4a4f55' : COR;
    cx.save(); cx.translate(o.x, o.y - 20 * o.s); cx.scale(d * s, s); cx.rotate(Math.sin(f * 3) * 0.15 + (bate ? 0.4 : 0));
    // asas de morcego batendo
    const asa = Math.sin(f * 14) * 0.6;
    cx.fillStyle = claro; for (const k of [-1, 1]) { cx.save(); cx.scale(1, k); cx.rotate(asa * 0.6); cx.beginPath(); cx.moveTo(-2, -3); cx.quadraticCurveTo(-14, -26, -30, -20); cx.lineTo(-24, -14); cx.lineTo(-26, -8); cx.lineTo(-18, -7); cx.closePath(); cx.globalAlpha = 0.85; cx.fill(); cx.restore(); }
    cx.globalAlpha = 1;
    for (const k of [-1, 1]) {
      cx.save(); cx.rotate(k * abre * 0.5);
      cx.fillStyle = claro; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(40, k * 4); cx.lineTo(4, k * 4.5); cx.closePath(); cx.fill();
      cx.strokeStyle = 'rgba(220,230,240,.55)'; cx.lineWidth = 0.8; cx.beginPath(); cx.moveTo(4, k * 0.8); cx.lineTo(39, k * 3.6); cx.stroke();
      cx.strokeStyle = claro; cx.lineWidth = 3; cx.beginPath(); cx.arc(-7, k * 7, 5.5, 0, 7); cx.stroke();
      cx.restore();
    }
    if (!e.morto) { const bravo = (e.golpe > 0 && e.golpe / (e.golpeDur || 0.4) > 0.3) || (e.t === 'chefe' && (e.padrao || e.etapa === 3)); cx.fillStyle = bravo ? '#ff3b2b' : OLHO; cx.shadowColor = bravo ? '#ff3b2b' : OLHO; cx.shadowBlur = 8; cx.beginPath(); cx.ellipse(-7, -7, 1.8, 1.1, 0, 0, 7); cx.ellipse(-7, 7, 1.8, 1.1, 0, 0, 7); cx.fill(); cx.shadowBlur = 0; }
    cx.restore();
    return o.y - 52 * o.s;
  }

  window.MonstrosRig = { desenha };
})();
