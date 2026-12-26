/* Web app do cliente — modo demonstração (agendar.html#e=demo&m=barber|salao).
   Roda tudo no aparelho, sem a nuvem: usa os profissionais, serviços e a agenda da demonstração do sistema
   (mesmo navegador) e grava os horários marcados nela, para aparecerem na Agenda da demonstração.
   Nada é enviado: o código de confirmação é sempre 1234. */
(function () {
  'use strict';
  var p = {}; try { p = Object.fromEntries(new URLSearchParams(location.hash.slice(1))); } catch (e) { p = {}; }
  var marca = p.m === 'salao' ? 'salao' : p.m === 'barber' ? 'barber' : '';
  function chave() { if (marca) return 'gbia.demo.' + marca; try { if (localStorage.getItem('gbia.demo.barber')) return 'gbia.demo.barber'; if (localStorage.getItem('gbia.demo.salao')) return 'gbia.demo.salao'; } catch (e) { /* segue */ } return 'gbia.demo.barber'; }
  var KEY = chave(), LOCAL = 'gbia.demo.agendar';

  // Mesmo relógio da demonstração: o "hoje" é o último dia útil do mês (o sistema mostra o mês fechado).
  (function () {
    var Real = Date, now = new Real(), end = new Real(now.getFullYear(), now.getMonth() + 1, 0, now.getHours(), now.getMinutes(), now.getSeconds());
    if (end.getDay() === 0) end.setDate(end.getDate() - 1);
    var OFF = Math.max(0, end.getTime() - now.getTime()); if (!OFF) return;
    function DemoDate() { var a = [].slice.call(arguments); return a.length ? new (Function.prototype.bind.apply(Real, [null].concat(a)))() : new Real(Real.now() + OFF); }
    DemoDate.prototype = Real.prototype; DemoDate.now = function () { return Real.now() + OFF; }; DemoDate.UTC = Real.UTC; DemoDate.parse = Real.parse;
    window.Date = DemoDate;
  })();

  function ler() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.demo) return { s: s, k: KEY }; } catch (e) { /* segue */ }
    try { var x = JSON.parse(localStorage.getItem(LOCAL) || 'null'); if (x) return { s: x, k: LOCAL }; } catch (e) { /* segue */ }
    return { s: { demo: true, company: { name: marca === 'salao' ? 'Salão Demonstração' : 'Barbearia Demonstração' }, barbers: [
      { id: 'dm_b1', name: 'Rafael Lima', active: true }, { id: 'dm_b2', name: 'Bruno Costa', active: true }, { id: 'dm_b3', name: 'Diego Alves', active: true }] }, k: LOCAL }; }
  function gravar(x) { try { localStorage.setItem(x.k, JSON.stringify(x.s)); } catch (e) { /* sem espaço: segue só na memória */ } }
  function L(s) { var v = s.agLocal = s.agLocal || {}; v.cfg = v.cfg || { ativo: true, passo: 20, antecedencia: 60, dias_max: 30, cancelar_horas: 2, buraco_min: 40, aviso: '' };
    ['servicos', 'profs', 'ags', 'bloqs', 'clientes'].forEach(function (k) { v[k] = v[k] || []; }); return v; }
  var PADRAO = { barber: [['Corte', 40, 45], ['Barba', 30, 35], ['Corte + barba', 70, 75], ['Pezinho', 15, 15], ['Sobrancelha', 10, 15], ['Pigmentação', 30, 40]],
    salao: [['Corte feminino', 60, 90], ['Escova', 40, 60], ['Manicure', 40, 35], ['Pedicure', 40, 40], ['Coloração', 90, 180], ['Design de sobrancelha', 20, 35]] };
  // Mesmo cálculo do agenda-app: preço promocional por dia da semana (precos.dias menor que o preço base).
  function promoDe(s) { var base = Number(s.preco) || 0, ds = (s.precos && s.precos.dias) || {}, g = {};
    Object.keys(ds).forEach(function (k) { var n = Number(ds[k]), d = Number(k); if (ds[k] === null || ds[k] === '' || !isFinite(n) || !(n < base) || !(d >= 0 && d <= 6)) return; (g[n] = g[n] || []).push(d); });
    return Object.keys(g).map(function (p) { return { preco: Number(p), dias: g[p].sort(function (a, b) { return a - b; }) }; }).sort(function (a, b) { return a.preco - b.preco; }); }
  function uid(p) { return (p || 'dm_') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  // Sem serviços na agenda da demonstração: cria os mais comuns (eles passam a aparecer também na Agenda do sistema).
  function servicos(x) { var v = L(x.s);
    if (!v.servicos.some(function (s) { return s.ativo !== false; })) { (PADRAO[x.s.brand === 'salao' || marca === 'salao' ? 'salao' : 'barber']).forEach(function (a, i) { v.servicos.push({ id: uid('sv_'), nome: a[0], duracao: a[1], preco: a[2], ativo: true, online: true, ordem: i, icone: '', descricao: '' }); }); gravar(x); }
    return v.servicos.filter(function (s) { return s.ativo !== false && s.online !== false; }).sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); }); }
  function profs(x) { var v = L(x.s); return (x.s.barbers || []).filter(function (b) { return b.active !== false; }).map(function (b) { var c = v.profs.filter(function (q) { return q.barber_id === b.id; })[0] || {};
    return { id: b.id, nome: b.name, foto: b.photo && !/^data:/.test(b.photo) ? b.photo : '', servicos: c.servicos || [], horarios: c.horarios || null }; }).filter(function (q) { var c = v.profs.filter(function (k) { return k.barber_id === q.id; })[0]; return !c || c.ativo !== false; }); }
  var pad = function (n) { return String(n).padStart(2, '0'); };
  function isoDe(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hoje() { return isoDe(new Date()); }
  function soma(dia, n) { var d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDe(d); }
  function mins(h) { var a = String(h).split(':'); return Number(a[0]) * 60 + Number(a[1]); }
  function hhmm(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function quando(dia, m) { var a = dia.split('-'); return new Date(Number(a[0]), Number(a[1]) - 1, Number(a[2]), Math.floor(m / 60), m % 60).toISOString(); }
  function ocup(x) { var o = x.s.ocupCfg || {}; return { abre: /^\d\d:\d\d$/.test(o.open || '') ? o.open : '09:00', fecha: /^\d\d:\d\d$/.test(o.close || '') ? o.close : '20:00', fech: Array.isArray(o.closed) ? o.closed.map(Number) : [0], dias: o.dias || {} }; }
  function hDia(O, dow) { var d = O.dias[dow]; return Array.isArray(d) && /^\d\d:\d\d$/.test(d[0] || '') && /^\d\d:\d\d$/.test(d[1] || '') ? [d[0], d[1]] : [O.abre, O.fecha]; }
  // Movimento de mentira (para a agenda não parecer vazia): blocos ocupados fixos por profissional e dia.
  function rnd(t) { var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; }
  function ocupados(x, pid, dia, ignorar) {
    var v = L(x.s), ini = new Date(dia + 'T00:00:00'), fim = new Date(dia + 'T23:59:59'), out = [], O = ocup(x);
    v.ags.concat(v.bloqs).forEach(function (a) { if (a.id === ignorar || (a.barber_id && a.barber_id !== pid) || ['cancelado', 'faltou'].indexOf(a.status) >= 0) return;
      var i = new Date(a.inicio), f = new Date(a.fim); if (!(i < fim && f > ini)) return;
      out.push([i < ini ? 0 : i.getHours() * 60 + i.getMinutes(), f > fim ? 1440 : f.getHours() * 60 + f.getMinutes()]); });
    var hd = hDia(O, new Date(dia + 'T12:00:00').getDay()); for (var t = mins(hd[0]); t + 40 <= mins(hd[1]); t += 40) if (rnd(pid + dia + t) < 0.33) out.push([t, t + 40]);
    return out;
  }
  function livres(x, p, dia, dur) {
    var O = ocup(x), cfg = L(x.s).cfg, dow = new Date(dia + 'T12:00:00').getDay(), faixas = p.horarios && Array.isArray(p.horarios[dow]) ? p.horarios[dow] : O.fech.indexOf(dow) >= 0 ? [] : [hDia(O, dow)];
    var passo = Math.max(5, Number(cfg.passo) || 20), agora = new Date(), desde = dia === hoje() ? agora.getHours() * 60 + agora.getMinutes() + (Number(cfg.antecedencia) || 0) : 0, oc = ocupados(x, p.id, dia), r = [];
    faixas.forEach(function (f) { for (var t = Math.ceil(mins(f[0]) / passo) * passo; t + dur <= mins(f[1]); t += passo) { if (t < desde) continue; if (oc.some(function (o) { return t < o[1] && t + dur > o[0]; })) continue; r.push(t); } });
    return r;
  }
  function erro(m, st) { var e = new Error(m); e.status = st || 400; return Promise.reject(e); }
  function eu(x, token) { var id = String(token || '').replace(/^demo:/, ''); return L(x.s).clientes.filter(function (c) { return c.id === id; })[0] || null; }
  function cliJ(c) { return { nome: c.nome, sobrenome: c.sobrenome, fone: c.fone, email: c.email || '', nascimento: c.nascimento || null, favorito: c.favorito || null }; }

  var pend = {};
  window.GBAgDemo = function (acao, d, token) {
    d = d || {}; var x = ler(), v = L(x.s), cfg = v.cfg, sv = servicos(x), ps = profs(x), O = ocup(x), c = eu(x, token), H = hoje();
    var lim = soma(H, Math.max(1, Number(cfg.dias_max) || 30)), porId = function (id) { return sv.filter(function (s) { return s.id === id; })[0]; };
    var esc = (Array.isArray(d.servicos) ? d.servicos : []).map(porId).filter(Boolean), dur = esc.reduce(function (t, s) { return t + (Number(s.duracao) || 30); }, 0);
    var profsDe = function (prefer) { return ps.filter(function (p) { return (!prefer || p.id === prefer) && (!p.servicos.length || esc.every(function (s) { return p.servicos.indexOf(s.id) >= 0; })); }); };
    if (acao === 'info') return Promise.resolve({ ok: true, demo: true, empresa: 'demo', slug: '', teste: false, nome: (x.s.company || {}).name || 'Demonstração', logo: '', marca: x.s.brand || marca || 'barber',
      aviso: cfg.aviso || '', tema: cfg.tema || 'escuro', dias_max: Number(cfg.dias_max) || 30, cancelar_horas: Number(cfg.cancelar_horas) || 0, hoje: H, fechados: O.fech, abre: O.abre, fecha: O.fecha, semana: [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return O.fech.indexOf(d) < 0; }).reduce(function (m, d) { m[d] = hDia(O, d); return m; }, {}), chegar_antes: 10, tem_cupom: false, cashback: null,
      capa: '', banners: [], endereco: 'Rua da Demonstração, 100 · Centro', mapa: '', whatsapp: '', instagram: '', faq: [{ p: 'Isto é uma demonstração?', r: 'Sim. Nada é enviado e o código de confirmação é sempre 1234. Os horários marcados aparecem na Agenda da demonstração do sistema, neste mesmo navegador.' }],
      termos: '', planos: (Array.isArray(x.s.planCatalog) ? x.s.planCatalog : []).filter(function (q) { return q && q.n; }).map(function (q) { return { id: q.id, nome: q.n, valor: Number(q.v) || 0, desc: '' }; }),
      unidades: [], avaliacoes: null, servicos: sv.map(function (s) { return { id: s.id, nome: s.nome, duracao: Number(s.duracao) || 30, preco: Number(s.preco) || 0, icone: s.icone || '', descricao: s.descricao || '', categoria: s.categoria || '', sem_tempo: !!s.extra_sem_tempo, promo: promoDe(s) }; }),
      profissionais: ps.map(function (p) { return { id: p.id, nome: p.nome, foto: p.foto, servicos: p.servicos, unidade: '' }; }), cliente: c ? cliJ(c) : null });
    if (acao === 'fone_existe') { if (String(d.fone || '').replace(/\D/g, '').length < 10) return erro('Confira o número de WhatsApp com DDD.'); return Promise.resolve({ ok: true, cadastrado: false }); }
    if (acao === 'codigo') { if (String(d.fone || '').replace(/\D/g, '').length < 10) return erro('Confira o número de WhatsApp com DDD.'); pend[String(d.fone).replace(/\D/g, '')] = { nome: d.nome, sobrenome: d.sobrenome }; return Promise.resolve({ ok: true }); }
    if (acao === 'verificar') {
      if (String(d.codigo) !== '1234') return erro('Código errado. Na demonstração, o código é 1234.');
      var fone = String(d.fone || '').replace(/\D/g, ''), ja = v.clientes.filter(function (k) { return k.fone === fone; })[0];
      if (!ja) { ja = { id: uid('cl_'), nome: '', sobrenome: '', fone: fone, email: '', criado_em: new Date().toISOString() }; v.clientes.push(ja); }
      var pn = pend[fone] || {}; ja.nome = ja.nome || String(pn.nome || 'Cliente').slice(0, 40); ja.sobrenome = ja.sobrenome || String(pn.sobrenome || '').slice(0, 60); gravar(x);
      return Promise.resolve({ ok: true, token: 'demo:' + ja.id });
    }
    if (!c) return erro('Entre de novo, por favor.', 401);
    if (acao === 'sair') return Promise.resolve({ ok: true });
    if (acao === 'senha_criar') return Promise.resolve({ ok: true });
    if (acao === 'entrar_senha') return erro('Na demonstração, entre pelo código 1234.');
    if (acao === 'eu') { var lc = (Number(cfg.cancelar_horas) || 0) * 3600000, nm = {}; (x.s.barbers || []).forEach(function (b) { nm[b.id] = b.name; });
      return Promise.resolve({ ok: true, cliente: cliJ(c), cashback: { saldo: 0, extrato: [] }, agendamentos: v.ags.filter(function (a) { return a.cliente_id === c.id; }).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; }).map(function (a) {
        return { id: a.id, inicio: a.inicio, profissional: nm[a.barber_id] || '', servicos: (a.servicos || []).map(function (s) { return s.nome; }), produtos: (a.produtos || []).map(function (q) { return (q.qtd > 1 ? q.qtd + 'x ' : '') + q.nome; }), valor: Number(a.valor) || 0, cashback: 0,
          status: a.status || 'agendado', profissional_id: a.barber_id, servico_ids: (a.servicos || []).filter(function (s) { return !s.extra; }).map(function (s) { return s.id; }), avaliado: false, pode_avaliar: false,
          pode_cancelar: ['agendado', 'confirmado'].indexOf(a.status || 'agendado') >= 0 && new Date(a.inicio).getTime() - Date.now() > lc }; }) }); }
    if (acao === 'favorito') { c.favorito = d.profissional || null; gravar(x); return Promise.resolve({ ok: true }); }
    if (acao === 'perfil') { ['nome', 'sobrenome', 'email', 'nascimento'].forEach(function (k) { if (d[k] !== undefined) c[k] = d[k] || (k === 'nascimento' ? null : ''); }); gravar(x); return Promise.resolve({ ok: true }); }
    if (acao === 'avaliar') return erro('As avaliações estão desligadas na demonstração.');
    if (acao === 'oferta') return Promise.resolve({ ok: true, oferta: null });
    if (acao === 'cancelar') { var a = v.ags.filter(function (k) { return k.id === d.id && k.cliente_id === c.id; })[0]; if (!a) return erro('Horário não encontrado.', 404);
      a.status = 'cancelado'; a.obs = 'Cancelado pelo cliente no app'; gravar(x); return Promise.resolve({ ok: true }); }
    var data = String(d.data || ''), dataOk = /^\d{4}-\d{2}-\d{2}$/.test(data) && data >= H && data <= lim;
    if (acao === 'horarios') { if (!esc.length) return erro('Escolha pelo menos um serviço.'); if (!dataOk) return erro('Escolha um dia dentro do período de agendamento.');
      return Promise.resolve({ ok: true, data: data, duracao: dur, profissionais: profsDe(d.profissional).map(function (p) { return { id: p.id, nome: p.nome, foto: p.foto, horarios: livres(x, p, data, dur).map(hhmm) }; }) }); }
    if (acao === 'mapa') { if (!esc.length) return erro('Escolha pelo menos um serviço.'); var de = /^\d{4}-\d{2}-\d{2}$/.test(d.de || '') && d.de > H ? d.de : H, ate = /^\d{4}-\d{2}-\d{2}$/.test(d.ate || '') && d.ate < lim ? d.ate : lim, dias = {};
      for (var dia = de, n = 0; dia <= ate && n < 62; dia = soma(dia, 1), n++) dias[dia] = profsDe(d.profissional).reduce(function (t, p) { return t + livres(x, p, dia, dur).length; }, 0);
      return Promise.resolve({ ok: true, dias: dias }); }
    if (acao === 'cotar' || acao === 'agendar') {
      if (!esc.length || !dataOk || !/^\d{2}:\d{2}$/.test(String(d.hora || ''))) return erro('Confira o serviço, o dia e o horário.');
      var prods = (v.prods || []).filter(function (q) { return q.ativo !== false && q.online !== false; });
      var produtos = (Array.isArray(d.produtos) ? d.produtos : []).map(function (q) { var k = prods.filter(function (y) { return y.id === (q && q.id); })[0]; return k ? { id: k.id, nome: k.nome, preco: Number(k.preco) || 0, qtd: Math.max(1, Math.min(5, Math.round(Number(q.qtd) || 1))) } : null; }).filter(Boolean);
      var vServ = esc.reduce(function (t, s) { return t + (Number(s.preco) || 0); }, 0), sub = Math.round((vServ + produtos.reduce(function (t, q) { return t + q.preco * q.qtd; }, 0)) * 100) / 100;
      if (acao === 'cotar') return Promise.resolve({ ok: true, subtotal: sub, servicos: vServ, extras: [], produtos: produtos, desconto: 0, cupom: null, saldo: 0, credito: 0, total: sub, duracao: dur, cashback: null,
        recomendados: prods.slice(0, 3).map(function (q) { return { tipo: 'produto', id: q.id, nome: q.nome, descricao: q.descricao || '', preco: Number(q.preco) || 0, foto: /^https:/.test(q.foto || '') ? q.foto : '' }; }) });
      var t = mins(d.hora), cands = profsDe(d.profissional).filter(function (p) { return livres(x, p, data, dur).indexOf(t) >= 0; });
      if (!cands.length) return erro('Esse horário acabou de ser ocupado. Escolha outro, por favor.', 409);
      var p = cands[0], ag = { id: uid('ag_'), barber_id: p.id, cliente_id: c.id, cliente_nome: (c.nome + ' ' + c.sobrenome).trim(), cliente_fone: c.fone, inicio: quando(data, t), fim: quando(data, t + dur),
        servicos: esc.map(function (s) { return { id: s.id, nome: s.nome, duracao: s.duracao, preco: Number(s.preco) || 0 }; }), produtos: produtos, subtotal: sub, desconto: 0, credito_usado: 0, cashback: 0, valor: sub, status: 'agendado', origem: 'app', criado_em: new Date().toISOString() };
      v.ags.push(ag); gravar(x);
      return Promise.resolve({ ok: true, id: ag.id, profissional: p.nome, data: data, hora: d.hora, total: sub, cashback: 0, duracao: dur });
    }
    return erro('Ação desconhecida.');
  };
})();
