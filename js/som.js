/* Lendas da Navalha — sons do jogo, sintetizados no próprio navegador (Web Audio): nada para baixar, sem licença de terceiros.
   Som.liga() precisa ser chamado num toque do usuário (regra do iPhone). Som.mudo(true/false) fica lembrado no aparelho.
   Também faz a vibração do celular (onde o navegador permite). Exposto em window.Som. */
(function () {
  'use strict';
  let ctx = null, mestre = null, musica = null, ruidoBuf = null;
  let calado = false; try { calado = localStorage.getItem('lg.mudo') === '1'; } catch (e) { /* sem armazenamento */ }

  function liga() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC(); mestre = ctx.createGain(); mestre.gain.value = calado ? 0 : 0.7;
        const comp = ctx.createDynamicsCompressor(); mestre.connect(comp); comp.connect(ctx.destination);
        ruidoBuf = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate); const d = ruidoBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { ctx = null; }
  }
  const pronto = () => ctx && mestre && !calado;
  const agora = () => ctx.currentTime;

  // blocos de som
  function ruido(dur, { f0 = 2000, f1 = 600, q = 1, tipo = 'bandpass', vol = 0.5, ataque = 0.005 } = {}) {
    const t = agora(), src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = ruidoBuf; fl.type = tipo; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(mestre); src.start(t); src.stop(t + dur + 0.02);
  }
  function tom(f0, f1, dur, { tipo = 'sine', vol = 0.4, atraso = 0, ataque = 0.004 } = {}) {
    const t = agora() + atraso, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(mestre); o.start(t); o.stop(t + dur + 0.02);
  }
  const vibra = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* sem vibração */ } };

  const Som = {
    liga,
    mudo(v) { if (v === undefined) return calado; calado = !!v; try { localStorage.setItem('lg.mudo', calado ? '1' : '0'); } catch (e) { /* segue */ } if (mestre) mestre.gain.value = calado ? 0 : 0.7; if (calado) Som.paraMusica(); },
    // lâmina cortando o ar (mais grave e longo no golpe pesado)
    corte(forte) { if (!pronto()) return; ruido(forte ? 0.26 : 0.16, { f0: forte ? 3200 : 4200, f1: forte ? 400 : 900, q: 1.4, vol: forte ? 0.55 : 0.4 }); },
    // acerto: pancada + estalo; crítico com brilho metálico
    acerto(critico, forte) {
      if (!pronto()) return;
      tom(forte ? 150 : 210, 55, forte ? 0.2 : 0.12, { tipo: 'triangle', vol: forte ? 0.75 : 0.55 });
      ruido(0.09, { f0: 2500, f1: 800, q: 0.8, vol: 0.45 });
      if (critico) { tom(1760, 1320, 0.25, { tipo: 'square', vol: 0.12, atraso: 0.01 }); tom(2640, 2200, 0.3, { vol: 0.12, atraso: 0.02 }); }
      if (forte || critico) vibra(critico ? 30 : 20);
    },
    morte(pesado) { if (!pronto()) return; ruido(pesado ? 0.5 : 0.3, { f0: 900, f1: 120, tipo: 'lowpass', q: 0.7, vol: 0.5 }); tom(pesado ? 90 : 140, 40, pesado ? 0.45 : 0.25, { tipo: 'sawtooth', vol: 0.25 }); if (pesado) vibra(45); },
    dano() { if (!pronto()) return; tom(260, 90, 0.22, { tipo: 'sawtooth', vol: 0.35 }); ruido(0.12, { f0: 1200, f1: 300, vol: 0.4 }); vibra(60); },
    pulo() { if (!pronto()) return; ruido(0.12, { f0: 600, f1: 2200, q: 1, vol: 0.18 }); },
    pouso() { if (!pronto()) return; tom(120, 50, 0.1, { tipo: 'triangle', vol: 0.35 }); },
    investida() { if (!pronto()) return; ruido(0.22, { f0: 300, f1: 3000, q: 0.9, vol: 0.35 }); },
    redemoinho() { if (!pronto()) return; for (let k = 0; k < 3; k++) { const t0 = k * 0.2; setTimeout(() => pronto() && ruido(0.18, { f0: 3800, f1: 700, q: 1.6, vol: 0.35 }), t0 * 1000); } },
    moeda() { if (!pronto()) return; tom(1320, 1320, 0.07, { tipo: 'square', vol: 0.07 }); tom(1980, 1980, 0.12, { tipo: 'square', vol: 0.07, atraso: 0.06 }); },
    habilidade() { if (!pronto()) return; tom(220, 880, 0.35, { tipo: 'sawtooth', vol: 0.18 }); ruido(0.4, { f0: 500, f1: 4000, q: 0.7, vol: 0.3 }); vibra(40); },
    furia() { if (!pronto()) return; tom(70, 35, 0.9, { tipo: 'sawtooth', vol: 0.5 }); ruido(0.9, { f0: 200, f1: 3000, q: 0.5, vol: 0.5 }); vibra([60, 40, 120]); },
    chefe() { if (!pronto()) return; tom(55, 50, 1.4, { tipo: 'sawtooth', vol: 0.35 }); tom(82, 78, 1.4, { tipo: 'sawtooth', vol: 0.25 }); vibra(80); },
    vitoria() { if (!pronto()) return; [523, 659, 784, 1047].forEach((f, i) => tom(f, f, 0.3, { tipo: 'triangle', vol: 0.3, atraso: i * 0.12 })); tom(1047, 1047, 0.8, { tipo: 'triangle', vol: 0.25, atraso: 0.5 }); },
    derrota() { if (!pronto()) return; [392, 330, 262].forEach((f, i) => tom(f, f * 0.97, 0.4, { tipo: 'triangle', vol: 0.28, atraso: i * 0.22 })); },
    // música de fundo: zumbido grave + acordes lentos e um tambor marcando o ritmo
    musica() {
      if (!pronto() || musica) return;
      const t = agora(), saida = ctx.createGain(); saida.gain.value = 0.0001; saida.gain.exponentialRampToValueAtTime(0.16, t + 2); saida.connect(mestre);
      const notas = [55, 82.4, 110], osc = notas.map((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = f; g.gain.value = i ? 0.25 : 0.18; const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 500; o.connect(fl); fl.connect(g); g.connect(saida); o.start(); return o; });
      const ACORDES = [[220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 246.9, 329.6]]; let passo = 0;
      const pulso = setInterval(() => {
        if (!ctx || calado) return;
        const tt = agora();
        if (passo % 8 === 0) ACORDES[(passo / 8) % 4].forEach(f => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.09, tt + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, tt + 3.6); o.connect(g); g.connect(saida); o.start(tt); o.stop(tt + 3.7); });
        if (passo % 2 === 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(110, tt); o.frequency.exponentialRampToValueAtTime(45, tt + 0.18); g.gain.setValueAtTime(passo % 8 === 0 ? 0.9 : 0.45, tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.2); o.connect(g); g.connect(saida); o.start(tt); o.stop(tt + 0.22); }
        passo++;
      }, 450);
      musica = { saida, osc, pulso };
    },
    paraMusica() {
      if (!musica) return; const m = musica; musica = null; clearInterval(m.pulso);
      try { const t = agora(); m.saida.gain.cancelScheduledValues(t); m.saida.gain.setValueAtTime(Math.max(0.0001, m.saida.gain.value), t); m.saida.gain.exponentialRampToValueAtTime(0.0001, t + 0.8); setTimeout(() => m.osc.forEach(o => { try { o.stop(); } catch (e) { /* já parou */ } }), 900); } catch (e) { /* sem áudio */ }
    },
    // esquiva perfeita: brilho subindo; guarda quebrada: estalo metálico; aviso do chefe: rugido grave
    esquiva() { if (!pronto()) return; [880, 1320, 1760].forEach((f, i) => tom(f, f * 1.02, 0.2, { tipo: 'sine', vol: 0.18, atraso: i * 0.05 })); ruido(0.25, { f0: 6000, f1: 2000, q: 2, vol: 0.15 }); },
    quebra() { if (!pronto()) return; tom(900, 300, 0.18, { tipo: 'square', vol: 0.18 }); ruido(0.3, { f0: 5000, f1: 900, q: 3, vol: 0.4 }); vibra(50); },
    aviso() { if (!pronto()) return; tom(70, 55, 0.6, { tipo: 'sawtooth', vol: 0.35 }); ruido(0.5, { f0: 300, f1: 120, tipo: 'lowpass', q: 0.8, vol: 0.3 }); },
    vibra,
  };
  window.Som = Som;
})();
