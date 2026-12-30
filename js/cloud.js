/* Gestão Barber IA — ligação com o Supabase (login, e-mail e dados na nuvem).
   Sem js/config.js preenchido, o app continua no modo de demonstração local. */
(function () {
  'use strict';
  const CFG = window.GB_CONFIG || {};
  const GB = window.GB;
  // No modo apresentação o app usa só dados fictícios deste navegador; a nuvem fica desligada.
  const enabled = !GB.DB.demo && !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase && window.supabase.createClient);
  const Cloud = { enabled, user: null, profile: null, companyId: null, recovery: false, last: null, onRemote: null, onError: null, onAuth: null };
  GB.Cloud = Cloud;
  // Modo apresentação aberto a partir de uma conta: só lê as músicas do fechamento que o dono salvou na conta
  // (os dados fictícios continuam só neste navegador; nada é gravado na nuvem).
  if (GB.DB.demo && CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase && window.supabase.createClient) {
    let c2 = null;
    const cli = () => c2 || (c2 = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }));
    Cloud.demoMusic = {
      async load() {
        const c3 = cli();
        const { data: { session } } = await c3.auth.getSession();
        if (!session) return null;
        const { data: prof } = await c3.from('profiles').select('company_id, role').eq('id', session.user.id).maybeSingle();
        if (!prof || prof.role !== 'gestor' || !prof.company_id) return null;
        const { data: co } = await c3.from('companies').select('settings').eq('id', prof.company_id).maybeSingle();
        return (co && co.settings && co.settings.music) || null;
      },
      async url(path) { const { data, error } = await cli().storage.from('musicas').createSignedUrl(path, 3600); if (error) throw error; return data.signedUrl; },
      // Marca do cliente da demonstração, guardada na conta (vale em todos os aparelhos logados).
      async ctx() {
        const c3 = cli(), { data: { session } } = await c3.auth.getSession(); if (!session) return null;
        const { data: prof } = await c3.from('profiles').select('company_id, role').eq('id', session.user.id).maybeSingle();
        return prof && prof.role === 'gestor' && prof.company_id ? { c3, cid: prof.company_id } : null;
      },
      async kitLoad() {
        const x = await this.ctx(); if (!x) return undefined;
        const { data: co } = await x.c3.from('companies').select('settings').eq('id', x.cid).maybeSingle();
        return co ? ((co.settings && co.settings.demoKit) || null) : undefined;
      },
      async kitSave(kit) {
        const x = await this.ctx(); if (!x) return undefined;
        let logo = kit && kit.logo;
        if (logo && /^data:/.test(logo)) {
          const blob = await (await fetch(logo)).blob(), path = `${x.cid}/kit-${Date.now().toString(36)}.jpg`;
          const { error } = await x.c3.storage.from('fotos').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
          if (!error) logo = x.c3.storage.from('fotos').getPublicUrl(path).data.publicUrl;
        }
        const { data: co } = await x.c3.from('companies').select('settings').eq('id', x.cid).maybeSingle();
        const settings = { ...((co && co.settings) || {}), demoKit: kit ? { name: kit.name || '', logo: logo || null } : null };
        const { error } = await x.c3.from('companies').update({ settings }).eq('id', x.cid); if (error) throw error;
        return logo || null;
      },
    };
  }
  if (!enabled) return;

  const c = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  });
  Cloud.client = c;
  Cloud.base = () => location.origin + location.pathname;
  Cloud.apiUrl = CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/lancamentos';

  // ---------- mensagens de erro em português ----------
  Cloud.message = function (err, ctx) {
    const m = String((err && (err.message || err.error_description || err)) || '');
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail antes de entrar. Procure a mensagem do Gestão Barber IA na caixa de entrada (e no spam).';
    if (/already registered|already been registered/i.test(m)) return 'Este e-mail já tem conta. Use Entrar ou "Esqueci minha senha".';
    if (/Password should be at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/Database error saving new user/i.test(m)) return ctx === 'invite' ? 'Este convite é inválido ou já foi usado. Peça um novo ao gestor.' : 'Não foi possível criar a conta. Tente de novo.';
    if (/only request this after|rate limit|too many/i.test(m)) return 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.';
    if (/provider is not enabled|Unsupported provider/i.test(m)) return 'Este tipo de login ainda não foi ativado. O gestor pode ativá-lo no painel do Supabase. Por enquanto, entre com e-mail e senha.';
    if (/expired|invalid.*token|otp/i.test(m)) return 'O link expirou ou já foi usado. Peça um novo.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Sem conexão com a internet. Confira a rede e tente de novo.';
    if (/Limite do plano/i.test(m)) return m.replace(/^.*?(Limite do plano)/, '$1');
    if (/só podem ser alterados pelo pagamento|disponível nos planos pagos|Acesso restrito/i.test(m)) return m;
    if (/row-level security|permission denied/i.test(m)) return 'Você não tem permissão para fazer isso. Se a assinatura venceu, atualize a página.';
    return m || 'Algo deu errado. Tente de novo.';
  };

  // ---------- login e conta ----------
  Cloud.init = () => new Promise(resolve => {
    let ready = false;
    c.auth.onAuthStateChange((event, session) => {
      Cloud.user = session ? session.user : null;
      if (event === 'PASSWORD_RECOVERY') Cloud.recovery = true;
      if (!ready && event === 'INITIAL_SESSION') { ready = true; resolve(); return; }
      if (ready && Cloud.onAuth) Cloud.onAuth(event, session);
    });
    setTimeout(() => { if (!ready) { ready = true; resolve(); } }, 6000);
  });
  Cloud.signIn = (email, password) => c.auth.signInWithPassword({ email, password });
  Cloud.signUp = (email, password, data) => c.auth.signUp({ email, password, options: { data, emailRedirectTo: Cloud.base() } });
  Cloud.reset = email => c.auth.resetPasswordForEmail(email, { redirectTo: Cloud.base() + '?redefinir=1' });
  Cloud.updatePassword = password => c.auth.updateUser({ password });
  Cloud.updateEmail = email => c.auth.updateUser({ email }, { emailRedirectTo: Cloud.base() });
  // Confere se o login social está ativo no Supabase antes de sair do app.
  Cloud.oauth = async provider => {
    try {
      const r = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/auth/v1/settings', { headers: { apikey: CFG.supabaseAnonKey } });
      const st = await r.json();
      if (st.external && st.external[provider] === false) return { error: { message: 'provider is not enabled' } };
    } catch (e) { /* segue e deixa o Supabase responder */ }
    return c.auth.signInWithOAuth({ provider, options: { redirectTo: Cloud.base() } });
  };
  Cloud.trocarEmpresa = async cid => { const { error } = await c.rpc('trocar_empresa', { cid }); if (error) throw error; Cloud.unsubscribe(); Cloud.last = null; };
  Cloud.historicoMudanca = async (desde, ate) => { const { data, error } = await c.rpc('historico_mudanca', { desde, ate }); if (error) throw error; return data || {}; };
  Cloud.metaLojaFat = async (desde, ate) => { const { data, error } = await c.rpc('meta_loja_fat', { desde, ate }); if (error) throw error; return Number(data) || 0; };
  Cloud.unidadesRanking = async (desde, ate) => { const { data, error } = await c.rpc('unidades_ranking', { desde, ate }); if (error) throw error; return data || {}; };
  Cloud.signOut = async () => { Cloud.unsubscribe(); Cloud.last = null; Cloud.profile = null; await c.auth.signOut(); Cloud.user = null; };
  Cloud.getInvite = async code => { const { data, error } = await c.rpc('get_invite', { p_code: code }); if (error) throw error; return data; };
  // Assinatura no Asaas (função "assinatura" no Supabase).
  Cloud.billingAction = async (action, payload = {}) => {
    const { data, error } = await c.functions.invoke('assinatura', { body: { action, ...payload } });
    if (error) {
      let msg = error.message;
      try { const b = await error.context.json(); if (b && b.erro) msg = b.erro; } catch (e) { /* usa a mensagem padrão */ }
      if (/Failed to send a request|Function not found|404/i.test(msg)) msg = 'O pagamento ainda não está disponível. Avise o suporte do Gestão Barber IA.';
      throw new Error(msg);
    }
    if (data && data.erro) throw new Error(data.erro);
    return data;
  };
  // Painel do dono do SaaS.
  Cloud.admin = {
    list: async () => { const { data, error } = await c.rpc('admin_companies'); if (error) throw error; return data || []; },
    update: async (id, patch) => { const { error } = await c.rpc('admin_update_company', { p_id: id, p_patch: patch }); if (error) throw error; },
    plans: async () => { const { data, error } = await c.from('plans').select('*').order('sort'); if (error) throw error; return data; },
    savePlan: async (id, patch) => { const { error } = await c.from('plans').update(patch).eq('id', id); if (error) throw error; },
    leads: async () => { const { data, error } = await c.from('leads').select('*').order('created_at', { ascending: false }).limit(500); if (error) throw error; return data || []; },
    leadUpdate: async (id, patch) => { const { error } = await c.from('leads').update(patch).eq('id', id); if (error) throw error; },
  };
  // Provas do checklist (fotos) no armazenamento do Supabase, pasta da barbearia.
  const PROOFS = 'provas';
  const urlCache = {};
  Cloud.uploadProof = async (path, dataUrl) => {
    const blob = await (await fetch(dataUrl)).blob();
    const { error } = await c.storage.from(PROOFS).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    return path;
  };
  Cloud.proofUrl = async path => {
    const hit = urlCache[path];
    if (hit && hit.exp > Date.now()) return hit.url;
    const { data, error } = await c.storage.from(PROOFS).createSignedUrl(path, 3600);
    if (error) throw error;
    urlCache[path] = { url: data.signedUrl, exp: Date.now() + 3500 * 1000 };
    return data.signedUrl;
  };
  Cloud.removeProof = async path => { try { await c.storage.from(PROOFS).remove([path]); } catch (e) { /* segue */ } };
  // Arquivos de outras pastas (ex.: fotos dos POPs).
  Cloud.uploadFile = async (bucket, path, dataUrl) => {
    const blob = await (await fetch(dataUrl)).blob();
    const { error } = await c.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    return path;
  };
  // Arquivo qualquer (ex.: músicas do pódio), com o tipo do próprio arquivo.
  Cloud.uploadBlob = async (bucket, path, blob) => {
    const { error } = await c.storage.from(bucket).upload(path, blob, { contentType: blob.type || 'application/octet-stream', upsert: false });
    if (error) throw error;
    return path;
  };
  Cloud.fileUrl = async (bucket, path) => {
    const key = bucket + '|' + path, hit = urlCache[key];
    if (hit && hit.exp > Date.now()) return hit.url;
    const { data, error } = await c.storage.from(bucket).createSignedUrl(path, 3600);
    if (error) throw error;
    urlCache[key] = { url: data.signedUrl, exp: Date.now() + 3500 * 1000 };
    return data.signedUrl;
  };
  Cloud.removeFile = async (bucket, path) => { try { await c.storage.from(bucket).remove([path]); } catch (e) { /* segue */ } };
  // Fotos dos profissionais e logo (pasta pública "fotos"): o banco guarda só o endereço da imagem.
  const PHOTOS = 'fotos';
  Cloud.uploadPhoto = async (name, dataUrl) => {
    const blob = await (await fetch(dataUrl)).blob(), path = `${Cloud.companyId}/${name}.jpg`;
    const { error } = await c.storage.from(PHOTOS).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
    if (error) throw error;
    return c.storage.from(PHOTOS).getPublicUrl(path).data.publicUrl;
  };
  Cloud.removePhoto = async url => {
    const mark = `/object/public/${PHOTOS}/`, i = typeof url === 'string' ? url.indexOf(mark) : -1;
    if (i < 0 || !url.startsWith(CFG.supabaseUrl.replace(/\/$/, ''))) return;
    try { await c.storage.from(PHOTOS).remove([decodeURIComponent(url.slice(i + mark.length))]); } catch (e) { /* segue */ }
  };
  // Reportar erro e Sugestões de melhorias (com votos).
  const RES = r => { if (r.error) throw r.error; return r.data; };
  Cloud.fb = {
    bugs: async () => RES(await c.from('bug_reports').select('*').order('created_at', { ascending: false }).limit(500)) || [],
    addBug: async row => RES(await c.from('bug_reports').insert(row).select().single()),
    updBug: async (id, patch) => RES(await c.from('bug_reports').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)),
    delBug: async id => RES(await c.from('bug_reports').delete().eq('id', id)),
    shotUp: async (dataUrl) => {
      const blob = await (await fetch(dataUrl)).blob(), path = `${Cloud.companyId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await c.storage.from('reportes').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error; return path;
    },
    shotUrl: async path => { const { data, error } = await c.storage.from('reportes').createSignedUrl(path, 3600); if (error) throw error; return data.signedUrl; },
    sugs: async () => {
      const [s2, v] = await Promise.all([
        c.from('suggestions').select('*').order('created_at', { ascending: false }).limit(1000),
        c.from('suggestion_votes').select('suggestion_id, company_id').limit(50000),
      ]);
      const list = RES(s2) || [], votes = RES(v) || [], cnt = {}, mine = new Set();
      for (const x of votes) { cnt[x.suggestion_id] = (cnt[x.suggestion_id] || 0) + 1; if (x.company_id === Cloud.companyId) mine.add(x.suggestion_id); }
      return list.map(x => ({ ...x, votes: cnt[x.id] || 0, voted: mine.has(x.id), own: x.company_id === Cloud.companyId }));
    },
    addSug: async row => RES(await c.from('suggestions').insert(row).select().single()),
    updSug: async (id, patch) => RES(await c.from('suggestions').update(patch).eq('id', id)),
    delSug: async id => RES(await c.from('suggestions').delete().eq('id', id)),
    vote: async id => RES(await c.from('suggestion_votes').insert({ suggestion_id: id })),
    unvote: async id => RES(await c.from('suggestion_votes').delete().eq('suggestion_id', id).eq('company_id', Cloud.companyId)),
  };
  // Fiscalização (controle disciplinar): só gestor e líderes.
  Cloud.disc = {
    list: async () => {
      const l = RES(await c.from('discipline').select('*').eq('company_id', Cloud.companyId).order('day', { ascending: false }).order('created_at', { ascending: false }).limit(2000)) || [];
      // O profissional não lê a Fiscalização, mas lê os próprios registros (a penalidade entra no pagamento dele).
      const m = await RPC('disc_meus', {}).catch(() => []) || [], ids = new Set(l.map(x => x.id));
      return l.concat(m.filter(x => !ids.has(x.id)));
    },
    add: async row => RES(await c.from('discipline').insert(row).select().single()),
    upd: async (id, patch) => RES(await c.from('discipline').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)),
    del: async id => RES(await c.from('discipline').delete().eq('id', id)),
    pendentes: async () => (await RPC('disc_pendentes', {})) || [],
    ciente: async (id, assinatura, nome) => RPC('disc_ciente', { p_id: id, p_assinatura: assinatura, p_nome: nome }),
    // Horário de chegada › Chegou atrasado: o servidor calcula a gravidade do mês e grava o registro.
    late: async (barber, day, author, tipo) => { const { data, error } = await c.rpc('registrar_atraso', { p_barber: barber, p_day: day, p_author: author || '', p_tipo: tipo || 'atraso' }); if (error) throw error; return data; },
    unlate: async id => { const { data, error } = await c.rpc('desfazer_atraso', { p_id: id }); if (error) throw error; return data; },
  };
  // Checklist de rotina (Líder e Recepção): tarefas com horário e o que foi ticado em cada dia.
  Cloud.rt = {
    tasks: async () => RES(await c.from('routine_tasks').select('*').eq('company_id', Cloud.companyId).order('at').limit(500)) || [],
    addTask: async row => RES(await c.from('routine_tasks').insert(row).select().single()),
    updTask: async (id, patch) => RES(await c.from('routine_tasks').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)),
    delTask: async id => RES(await c.from('routine_tasks').delete().eq('id', id)),
    done: async (from, to) => RES(await c.from('routine_done').select('*').eq('company_id', Cloud.companyId).gte('day', from).lte('day', to).limit(5000)) || [],
    tick: async row => RES(await c.from('routine_done').insert(row).select().single()),
    untick: async id => RES(await c.from('routine_done').delete().eq('id', id)),
  };
  // Sincronização automática pela nuvem (AppBarber): só o gestor vê e altera.
  // Gendo (sistema de agenda): teste de conexão feito pelo servidor (o token não sai do servidor para o Gendo pelo navegador).
  Cloud.gendo = {
    testar: async () => { const { data, error } = await c.functions.invoke('gendo', { body: { acao: 'testar' } });
      if (error) { let msg = error.message; try { const b = await error.context.json(); if (b && b.erro) msg = b.erro; } catch (e) { /* mensagem padrão */ } throw new Error(msg); }
      if (data && data.erro) throw new Error(data.erro); return data; },
    importar: async desde => { const { data, error } = await c.functions.invoke('gendo', { body: { acao: 'importar', desde } });
      if (error) { let msg = error.message; try { const b = await error.context.json(); if (b && b.erro) msg = b.erro; } catch (e) { /* mensagem padrão */ } throw new Error(msg); }
      if (data && data.erro) throw new Error(data.erro); return data; },
  };
  Cloud.integ = {
    get: async () => RES(await c.from('integrations').select('*').eq('company_id', Cloud.companyId).maybeSingle()),
    save: async row => RES(await c.from('integrations').upsert({ ...row, company_id: Cloud.companyId, updated_at: new Date().toISOString() }).select().single()),
  };
  // Lendas da Navalha (game): progresso de cada herói; avatar ilustrado pela função game-avatar.
  Cloud.game = {
    list: async () => RES(await c.from('game_perfis').select('*').eq('company_id', Cloud.companyId)) || [],
    save: async row => RES(await c.from('game_perfis').upsert({ ...row, company_id: Cloud.companyId }).select().single()),
    video: async body => {
      const { data, error } = await c.functions.invoke('game-video', { body: { company_id: Cloud.companyId, ...body } });
      if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.erro) m = j.erro; } catch (e) { /* sem corpo */ } throw new Error(m); }
      if (data && data.erro) throw new Error(data.erro);
      return data;
    },
    avatar: async (barberId, tier) => {
      const { data, error } = await c.functions.invoke('game-avatar', { body: { company_id: Cloud.companyId, barber_id: barberId, tier } });
      if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.erro) m = j.erro; } catch (e) { /* sem corpo */ } throw new Error(m); }
      if (data && data.erro) throw new Error(data.erro);
      return data;
    },
  };
  // Indicação premiada: quem indicou, quantos amigos vieram e prêmios entregues.
  Cloud.indicacoes = {
    list: async () => RES(await c.from('ia_indicacoes').select('*').eq('company_id', Cloud.companyId).order('atualizado', { ascending: false }).limit(1000)) || [],
    entregar: async (codigo, entregues) => RES(await c.from('ia_indicacoes').update({ entregues }).eq('company_id', Cloud.companyId).eq('codigo', codigo).select().single()),
  };
  // Relatório mensal com análise e plano de ação (gerado pelo servidor com IA).
  // Agenda própria (tabelas ag_*). A trava ag_sem_conflito no banco impede dois clientes no mesmo horário do profissional.
  const RPC = async (fn, args) => { const { data, error } = await c.rpc(fn, args || {}); if (error) throw error; return data; };
  Cloud.ag = {
    cfg: async () => RES(await c.from('ag_config').select('*').eq('company_id', Cloud.companyId).maybeSingle()) || { ativo: false, passo: 20, antecedencia: 60, dias_max: 30, cancelar_horas: 2, buraco_min: 40, aviso: '' },
    cfgSave: async row => RES(await c.from('ag_config').upsert({ ...row, company_id: Cloud.companyId, atualizado: new Date().toISOString() }).select().single()),
    servicos: async () => RES(await c.from('ag_servicos').select('*').eq('company_id', Cloud.companyId).order('ordem').order('criado_em')) || [],
    servSave: async row => RES(row.id ? await c.from('ag_servicos').update(row).eq('id', row.id).eq('company_id', Cloud.companyId) : await c.from('ag_servicos').insert({ ...row, company_id: Cloud.companyId })),
    servDel: async id => RES(await c.from('ag_servicos').delete().eq('id', id).eq('company_id', Cloud.companyId)),
    profs: async () => RES(await c.from('ag_profissionais').select('*').eq('company_id', Cloud.companyId)) || [],
    profSave: async row => RES(await c.from('ag_profissionais').upsert({ ...row, company_id: Cloud.companyId, atualizado: new Date().toISOString() })),
    // Agendamentos, bloqueios e clientes passam pelas funções do banco, que conferem os Parâmetros de cada profissional
    // (o que pode ver e fazer) e escondem o telefone de quem não pode ver.
    dia: async (ini, fim) => { const r = await RPC('ag_dia', { p_ini: ini, p_fim: fim }); return { ags: r.ags || [], bloqs: r.bloqs || [], pedidos: r.pedidos || [] }; },
    diaVersao: (ini, fim) => RPC('ag_dia_versao', { p_ini: ini, p_fim: fim }),
    agSave: async row => RPC('ag_salvar', { p: row }),
    vendaProduto: async p => RPC('ag_venda_produto', { p }),
    horaExtra: async (bid, dia, faixas) => RPC('ag_hora_extra', { p_bid: bid, p_dia: dia, p_faixas: faixas }),
    bloqSave: async row => RPC('ag_bloq_salvar', { p: row }),
    // Lista de espera e "cliente não deseja conversar".
    espera: async () => (await RPC('ag_espera_lista')) || [],
    esperaSalvar: async row => RPC('ag_espera_salvar', { p: row }),
    esperaFim: async (id, status) => RPC('ag_espera_fim', { p_id: id, p_status: status }),
    naoConversar: async (cid, v) => RPC('ag_cli_nao_conversar', { p_cliente: cid, p_valor: !!v }),
    avisarAtraso: async id => RPC('ag_avisar_atraso', { p_ag: id }),
    sinal: async (id, pago, valor) => RPC('ag_sinal', { p_ag: id, p_pago: !!pago, p_valor: valor == null ? null : valor }),
    cliTags: async (cid, tags) => RPC('ag_cli_tags', { p_cliente: cid, p_tags: tags }),
    bloqueios: async (ini, fim) => (await RPC('ag_bloq_lista', { p_ini: ini, p_fim: fim })) || [],
    avaliacoes: async () => RES(await c.from('ag_avaliacoes').select('*').eq('company_id', Cloud.companyId).order('criado_em', { ascending: false }).limit(200)) || [],
    avOcultar: async (id, oculto) => RES(await c.from('ag_avaliacoes').update({ oculto }).eq('id', id).eq('company_id', Cloud.companyId)),
    prods: async () => RES(await c.from('ag_produtos').select('*').eq('company_id', Cloud.companyId).order('ordem').order('criado_em')) || [],
    prodSave: async row => RES(row.id ? await c.from('ag_produtos').update(row).eq('id', row.id).eq('company_id', Cloud.companyId) : await c.from('ag_produtos').insert({ ...row, company_id: Cloud.companyId })),
    prodDel: async id => RES(await c.from('ag_produtos').delete().eq('id', id).eq('company_id', Cloud.companyId)),
    cups: async () => { const [l, u] = await Promise.all([c.from('ag_cupons').select('*').eq('company_id', Cloud.companyId).order('criado_em', { ascending: false }), c.from('ag_cupom_usos').select('cupom_id').eq('company_id', Cloud.companyId).limit(20000)]);
      const n = {}; for (const x of RES(u) || []) n[x.cupom_id] = (n[x.cupom_id] || 0) + 1; return (RES(l) || []).map(x => ({ ...x, usos: n[x.id] || 0 })); },
    cupSave: async row => RES(row.id ? await c.from('ag_cupons').update(row).eq('id', row.id).eq('company_id', Cloud.companyId) : await c.from('ag_cupons').insert({ ...row, company_id: Cloud.companyId })),
    cupDel: async id => RES(await c.from('ag_cupons').delete().eq('id', id).eq('company_id', Cloud.companyId)),
    saldo: async cid => { const { data, error } = await c.rpc('ag_saldo', { p_cliente: cid }); if (error) throw error; return Number(data) || 0; },
    existe: async () => { const { count, error } = await c.from('ag_config').select('company_id', { count: 'exact', head: true }).eq('company_id', Cloud.companyId); if (error) throw error; return (count || 0) > 0; },
    linksRanking: async (ini, fim) => (await RPC('ag_links_ranking', { p_ini: ini, p_fim: fim })) || [],
    cliVendas: async (cid, agId) => (await RPC('ag_cli_vendas', { p_cliente: cid || null, p_ag: agId || null })) || { p: [], s: [], top: [] },
    linksResumo: async (ini, fim) => (await RPC('ag_links_resumo', { p_ini: ini, p_fim: fim })) || [],
    slugLivre: async slug => { const { data, error } = await c.rpc('ag_slug_livre', { p_slug: slug }); if (error) throw error; return !!data; },
    // Alterações de valor na comanda feitas pelos profissionais (só o dono lê): as não vistas e as do período.
    precoAlts: async (ini, fim) => RES(await c.from('ag_preco_alteracoes').select('*').eq('company_id', Cloud.companyId).or(`visto.eq.false,and(em.gte.${ini},em.lt.${fim})`).order('em', { ascending: false }).limit(100)) || [],
    precoVisto: async ids => RES(await c.from('ag_preco_alteracoes').update({ visto: true }).eq('company_id', Cloud.companyId).in('id', ids)),
    externa: async () => { const { data, error } = await c.rpc('ag_externa'); if (error) throw error; return !!data; },
    // Clientes: busca por nome (todas as palavras) ou pelos números do telefone (quem não vê telefone: só pelo final).
    clientesBuscar: async q => (await RPC('ag_clientes_buscar', { p_q: String(q || '') })) || [],
    clienteNovo: async row => RPC('ag_cliente_novo', { p_nome: row.nome, p_sobrenome: row.sobrenome || '', p_fone: row.fone }),
    clienteCompletar: async (id, sobrenome, fone) => RPC('ag_cliente_completar', { p_cliente: id, p_sobrenome: sobrenome || '', p_fone: fone || '' }),
    historico: async (cid, agId) => (await RPC('ag_historico', { p_cliente: cid || null, p_ag: agId || null })) || [],
    // Resumo do cliente no sistema anterior (ex.: importado do Gendo).
    antes: async cid => { try { return await RPC('ag_cli_antes', { p_cliente: cid }); } catch { return null; } },
    buscar: async q => (await RPC('ag_buscar', { p_q: String(q || '') })) || [],
    bloqDel: async id => RPC('ag_bloq_tirar', { p_id: id }),
    bloqAjustar: async (id, ini, fim) => RPC('ag_bloq_ajustar', { p_id: id, p_ini: ini, p_fim: fim }),
    pedidos: async () => (await RPC('ag_bloq_pedidos_lista')) || [],
    pedidoDecidir: async (id, ok) => RPC('ag_bloq_decidir', { p_id: id, p_ok: !!ok }),
    descontoPin: async (agId, desconto, pin) => !!(await RPC('ag_desconto_pin', { p_ag: agId, p_desconto: desconto, p_pin: String(pin || '') })),
    meuHorario: async row => RPC('ag_meu_horario', { p: row }),
    minhasGorjetas: async () => (await RPC('ag_minhas_gorjetas')) || {}, // gorjetas do próprio profissional: hoje e no mês
  };
  // Parâmetros: permissões de quem está logado, perfis prontos e o que o dono ajustou para cada profissional.
  Cloud.perm = {
    minhas: async () => (await RPC('perm_minhas')) || {},
    agora: async () => (await RPC('perm_agora')) || {}, // + se a recepção está ausente agora (folga, almoço, hora extra)
    presets: async () => (await RPC('perm_presets')) || {},
    lista: async () => RES(await c.from('perm_profissionais').select('*').eq('company_id', Cloud.companyId)) || [],
    salvar: async row => RES(await c.from('perm_profissionais').upsert({ ...row, company_id: Cloud.companyId, atualizado: new Date().toISOString() })),
    pinExiste: async () => !!(await RPC('perm_pin_existe')),
    pinDefinir: async pin => RPC('perm_pin_definir', { p_pin: String(pin || '') }),
    log: async () => RES(await c.from('ag_log').select('*').eq('company_id', Cloud.companyId).order('em', { ascending: false }).limit(200)) || [],
  };
  // Documentos e endereço do profissional: tabela barber_docs e pasta privada "documentos" (só o dono grava; o profissional lê os dele).
  Cloud.docs = {
    get: async bid => RES(await c.from('barber_docs').select('*').eq('barber_id', bid).maybeSingle()),
    // Lista leve (dono): quem já tem CPF/endereço e a chave Pix de cada um (cadastro incompleto e pagamento da comissão).
    lista: async () => RES(await c.from('barber_docs').select('barber_id, cpf, cep, pix_tipo, pix_chave, banco').eq('company_id', Cloud.companyId)) || [],
    save: async row => RES(await c.from('barber_docs').upsert({ ...row, company_id: Cloud.companyId, atualizado: new Date().toISOString() })),
    enviar: async (bid, lado, file) => {
      let blob = file, ext = 'pdf';
      if (file.type !== 'application/pdf') { blob = await (await fetch(await GB.readImageForDoc(file))).blob(); ext = 'jpg'; }
      const path = `${Cloud.companyId}/${bid}/${lado}-${Date.now()}.${ext}`;
      const { error } = await c.storage.from('documentos').upload(path, blob, { contentType: ext === 'pdf' ? 'application/pdf' : 'image/jpeg', upsert: false });
      if (error) throw error; return path;
    },
    url: async path => { const { data, error } = await c.storage.from('documentos').createSignedUrl(path, 300); if (error) throw error; return data.signedUrl; },
    apagar: async path => { try { await c.storage.from('documentos').remove([path]); } catch (e) { /* segue */ } },
  };
  // Vales (adiantamentos) descontados da comissão; podem sair do caixa. Agendamentos futuros de um profissional (folga, férias, saída).
  Cloud.vales = {
    lista: async (ini, fim) => RES(await c.from('vales').select('*').eq('company_id', Cloud.companyId).gte('data', ini).lte('data', fim).order('data')) || [],
    lancar: async p => RPC('vale_lancar', { p }),
    excluir: async id => RPC('vale_excluir', { p_id: id }),
  };
  // Pagamento quinzenal: lançamentos (parcelamento, consumo, desconto, bônus) e pagamentos registrados por quinzena.
  Cloud.pg = {
    lanc: async () => RES(await c.from('pg_lanc').select('*').eq('company_id', Cloud.companyId).order('data')) || [],
    pagtos: async (ini, fim) => RES(await c.from('pg_pagtos').select('*').eq('company_id', Cloud.companyId).gte('dia', ini).lte('dia', fim)) || [],
    lancSalvar: async p => RPC('pg_lanc_salvar', { p }),
    lancExcluir: async id => RPC('pg_lanc_excluir', { p_id: id }),
    pagar: async p => RPC('pg_pagar', { p }),
    desfazer: async id => RPC('pg_desfazer', { p_id: id }),
  };
  // Cadastros: clientes (lista paginada com só o final do telefone) e pacotes de sessões.
  Cloud.cad = {
    clientes: async (q, off) => (await RPC('cad_clientes', { p_q: q || '', p_off: off || 0 })) || { total: 0, itens: [] },
    clienteSalvar: async p => RPC('cad_cliente_salvar', { p }),
  };
  // Financeiro: fornecedores, categorias e maquininhas (só o dono e o nível Gestor, pela política das tabelas).
  const FIN_T = ['fin_fornecedores', 'fin_categorias', 'fin_maquinas', 'fin_lancamentos', 'fin_recorrentes'];
  Cloud.fin = {
    lista: async t => { if (!FIN_T.includes(t)) throw new Error('tabela'); return RES(await c.from(t).select('*').eq('company_id', Cloud.companyId).order(t === 'fin_recorrentes' || t === 'fin_lancamentos' ? 'descricao' : 'nome')) || []; },
    salvar: async (t, row) => { if (!FIN_T.includes(t)) throw new Error('tabela'); const { id, ...r } = row;
      if (id) { const { error } = await c.from(t).update(r).eq('id', id).eq('company_id', Cloud.companyId); if (error) throw error; return id; }
      const { data, error } = await c.from(t).insert({ ...r, company_id: Cloud.companyId }).select('id').single(); if (error) throw error; return data && data.id; },
    periodo: async (t, ini, fim) => { if (!FIN_T.includes(t)) throw new Error('tabela'); return RES(await c.from(t).select('*').eq('company_id', Cloud.companyId).gte('vencimento', ini).lte('vencimento', fim).order('vencimento')) || []; },
    gerar: async mes => RPC('fin_gerar', { p_mes: mes }),
    maqResumo: async () => (await RPC('fin_maquinas_resumo', {})) || [],
    apagar: async (t, id) => { if (!FIN_T.includes(t)) throw new Error('tabela'); const { error } = await c.from(t).delete().eq('id', id).eq('company_id', Cloud.companyId); if (error) throw error; },
  };
  Cloud.pac = {
    modelos: async () => RES(await c.from('ag_pacotes').select('*').eq('company_id', Cloud.companyId).order('nome')) || [],
    modeloSave: async row => { const r = { company_id: Cloud.companyId, nome: row.nome, servicos: row.servicos || [], sessoes: row.sessoes, preco: row.preco, validade_dias: row.validade_dias, ativo: row.ativo !== false, regras: row.regras || {} };
      const q = row.id ? c.from('ag_pacotes').update(r).eq('id', row.id) : c.from('ag_pacotes').insert(r); const { error } = await q; if (error) throw error; },
    vendas: async () => RES(await c.from('ag_pacote_vendas').select('*').eq('company_id', Cloud.companyId).order('vendido_em', { ascending: false }).limit(500)) || [],
    usos: async vid => RES(await c.from('ag_pacote_usos').select('*').eq('venda_id', vid).order('em', { ascending: false })) || [],
    vender: async p => RPC('pac_vender', { p }),
    usar: async (v, b, ag, max) => RPC('pac_usar', { p_venda: v, p_barber: b || null, p_ag: ag || null, ...(max > 1 ? { p_max: max } : {}) }),
    desfazer: async id => RPC('pac_desfazer', { p_uso: id }),
    cancelar: async id => RPC('pac_cancelar', { p_venda: id }),
    desfazerVenda: async (id, motivo) => RPC('pac_desfazer_venda', { p_venda: id, p_motivo: motivo }),
    cliente: async (cl, ag) => (await RPC('pac_cliente', { p_cliente: cl, p_ag: ag || null })) || [],
    agenda: async ids => (await RPC('pac_agenda', { p_vendas: ids })) || [],
    agendar: async (v, b, ini, nome) => RPC('pac_agendar', { p_venda: v, p_barber: b, p_inicio: ini, p_nome: nome || null }),
    livre: async (v, b) => RPC('pac_agenda_livre', { p_venda: v, p_barber: b }),
    desmarcar: async ag => RPC('pac_desmarcar', { p_ag: ag }),
    remarcar: async (ag, b, ini) => RPC('pac_remarcar', { p_ag: ag, p_barber: b, p_inicio: ini }),
  };
  Cloud.eq = { futuros: async (bid, ini, fim) => (await RPC('eq_futuros', { p_barber: bid, p_ini: ini, p_fim: fim })) || { n: 0, itens: [] } };
  // Comissão pelas comandas: comandas finalizadas do período (dono e nível Gestor: todas; profissional: só as dele).
  Cloud.cm = { comandas: async (ini, fim, bid) => (await RPC('cm_comandas', { p_ini: ini, p_fim: fim, p_barber: bid || null })) || {} };
  Cloud.nvPainel = async ym => (await RPC('nv_painel', { p_ym: ym })) || {};
  // Fluxo de caixa e estoque (dono, nível Gestor e recepção): tudo pelas funções cx_* / est_* do banco.
  Cloud.cx = {
    periodo: async (ini, fim) => (await RPC('cx_periodo', { p_ini: ini, p_fim: fim })) || {},
    alertas: async () => (await RPC('cx_alertas')) || {},
    abrir: async (inicial, obs) => RPC('cx_abrir', { p_inicial: Number(inicial) || 0, p_obs: obs || '' }),
    lancar: async row => RPC('cx_lancar', { p: row }),
    excluir: async id => RPC('cx_excluir', { p_id: id }),
    fechar: async (contado, obs, troco, motivo) => RPC('cx_fechar', { p_contado: Number(contado) || 0, p_obs: obs || '', p_troco: troco == null || troco === '' ? null : Number(troco), p_motivo: motivo || null }),
  };
  Cloud.est = {
    mov: async row => RPC('est_mov', { p: row }),
    contagem: async lista => RPC('est_contagem', { p: lista }),
    produto: async row => RPC('est_produto', { p: row }),
    movs: async () => RES(await c.from('est_movimentos').select('*').eq('company_id', Cloud.companyId).order('em', { ascending: false }).limit(150)) || [],
  };
  Cloud.iaRelatorio = async ym => RES(await c.from('ia_relatorios').select('ym, analise, dados, criado_em').eq('company_id', Cloud.companyId).eq('ym', ym).maybeSingle());
  // Memória dos clientes (atendente IA): o gestor vê, corrige e apaga (o servidor aplica a correção).
  Cloud.memorias = {
    list: async () => RES(await c.from('ia_memorias').select('chave, nome, fone4, notas, atualizado, app_em').eq('company_id', Cloud.companyId).order('atualizado', { ascending: false }).limit(1000)) || [],
    save: async (chave, notas) => RES(await c.from('ia_memorias').update({ notas, app_em: new Date().toISOString(), atualizado: new Date().toISOString() }).eq('company_id', Cloud.companyId).eq('chave', chave).select().single()),
  };
  // Resultado da atendente IA e do totem (eventos gravados pelo servidor): só o gestor lê.
  Cloud.iaEventos = async (desde, ate) => {
    const out = []; let de = 0;
    for (;;) { const { data, error } = await c.from('ia_eventos').select('em, tipo, origem, valor, ref, compareceu, dados').eq('company_id', Cloud.companyId).gte('em', desde).lt('em', ate).order('em').range(de, de + 999); if (error) throw error; out.push(...(data || [])); if (!data || data.length < 1000) break; de += 1000; }
    return out;
  };
  // Agente de tráfego do Google Ads: números por dia, ajustes feitos (com pedido de desfazer) e análises da IA.
  Cloud.ads = {
    dias: async desde => RES(await c.from('ads_dias').select('dia, campanha_id, campanha, custo, cliques, impressoes, conversoes, valor').eq('company_id', Cloud.companyId).gte('dia', desde).order('dia').limit(5000)) || [],
    acoes: async () => RES(await c.from('ads_acoes').select('id, em, tipo, campanha, detalhe, motivo, antes, depois, sistema, status, erro').eq('company_id', Cloud.companyId).order('em', { ascending: false }).limit(150)) || [],
    analises: async () => RES(await c.from('ads_analises').select('em, resumo, dados').eq('company_id', Cloud.companyId).order('em', { ascending: false }).limit(10)) || [],
    desfazer: async id => RES(await c.from('ads_acoes').update({ status: 'desfazer' }).eq('company_id', Cloud.companyId).eq('id', id).eq('status', 'feita').select('id, status').single()),
  };
  Cloud.rotateKey = async () => { const { data, error } = await c.rpc('rotate_api_key'); if (error) throw error; return data; };

  // ---------- conversão entre o app e as tabelas ----------
  // Listas lidas na hora (incluem os indicadores personalizados do dono).
  const ENTRY_KEYS = { [Symbol.iterator]: function* () { for (const f of GB.FIELDS) yield f.key; } };
  const MONTH_KEYS = { [Symbol.iterator]: function* () { for (const f of GB.MONTH_FIELDS) if (!f.calc) yield f.key; } };
  const pick = (o, keys) => { const r = {}; for (const k of keys) if (o[k] !== null && o[k] !== undefined && o[k] !== '') r[k] = Number(o[k]); return r; };

  const TABLES = {
    barbers: { key: b => b.id, row: (b, cid) => ({ id: b.id, company_id: cid, name: b.name, photo: b.photo || null, active: b.active !== false, role: b.role || 'Barbeiro', instagram: b.instagram || '', dream: b.dream || null, unit: b.unit || null, apelido: b.apelido || '', fone: b.fone || '', email: b.email || '', ranking: b.ranking !== false }), list: s => s.barbers, pk: r => ({ id: r.id }) },
    invites: { key: i => i.code, row: (i, cid) => ({ code: i.code, company_id: cid, barber_id: i.barberId, used: !!i.used }), list: s => s.invites, pk: r => ({ code: r.code }) },
    entries: { key: e => e.id, row: (e, cid) => ({ id: e.id, company_id: cid, barber_id: e.barberId, date: e.date, data: { ...pick(e, ENTRY_KEYS), ...(e.svc && typeof e.svc === 'object' ? { svc: e.svc } : {}), ...(e.pag && typeof e.pag === 'object' ? { pag: e.pag } : {}) }, source: e.source || 'api' }), list: s => s.entries, pk: r => ({ id: r.id }) },
    pop: { key: r => r.barberId + '|' + r.day, row: (r, cid) => ({ id: r.barberId + '|' + r.day, company_id: cid, barber_id: r.barberId, day: r.day, data: { ev: r.ev || {}, notes: r.notes || {}, msg: r.msg || {}, res: r.res || null, by: r.by || null, at: r.at || null, ...(r.folga ? { folga: true } : {}), ...(r.folga && r.folgaAuto ? { folgaAuto: r.folgaAuto } : {}), ...(r.autoOff ? { autoOff: true } : {}), ...(Number(r.adj) > 0 ? { adj: Number(r.adj), adjNote: r.adjNote || '', ...(Number(r.adjDays) > 0 ? { adjDays: Number(r.adjDays) } : {}) } : {}) } }), list: s => s.pop || [], pk: r => ({ id: r.id }) },
    monthly: { key: m => m.barberId + '|' + m.month, row: (m, cid) => ({ company_id: cid, barber_id: m.barberId, month: m.month, data: { ...pick(m, MONTH_KEYS), ...(m._adj && Object.keys(m._adj).length ? { _adj: m._adj } : {}) } }), list: s => s.monthly || [], pk: r => ({ barber_id: r.barber_id, month: r.month }) },
    planSales: { key: v => v.id, row: (v, cid) => ({ id: v.id, company_id: cid, barber_id: v.barberId, date: v.date, data: { nome: v.nome, fone: v.fone, plano: v.plano, by: v.by || null } }), list: s => s.planSales || [], pk: r => ({ id: r.id }) },
    termAccepts: { key: v => v.id, row: (v, cid) => ({ id: v.id, company_id: cid, user_id: v.userId, ver: v.ver, data: { name: v.name, cnpj: v.cnpj || '', ...(v.cpf ? { cpf: v.cpf } : {}), sig: v.sig, at: v.at, title: v.title || '', text: v.text || '', company: v.company || '', companyCnpj: v.companyCnpj || '' } }), list: s => s.termAccepts || [], pk: r => ({ id: r.id }) },
    bonusRecs: { key: v => v.id, row: (v, cid) => ({ id: v.id, company_id: cid, barber_id: v.barberId, date: v.date, data: { tipo: v.tipo, valor: v.valor ?? null, item: v.item || '', motivo: v.motivo || '', desc: v.desc || '', by: v.by || null, byUser: v.byUser || null } }), list: s => s.bonusRecs || [], pk: r => ({ id: r.id }) },
    comandaRecs: { key: v => v.id, row: (v, cid) => ({ id: v.id, company_id: cid, barber_id: v.barberId, date: v.date, data: { valor: v.valor, foto: v.foto, by: v.by || null } }), list: s => s.comandaRecs || [], pk: r => ({ id: r.id }) },
  };
  const TNAME = { pop: 'pop_records', planSales: 'plan_sales', comandaRecs: 'comanda_records', bonusRecs: 'bonus_records', termAccepts: 'term_accepts' };
  const tbl = t => TNAME[t] || t;
  const ORDER_UP = ['barbers', 'invites', 'entries', 'monthly', 'pop', 'planSales', 'comandaRecs', 'bonusRecs', 'termAccepts'];
  const ORDER_DEL = ['termAccepts', 'bonusRecs', 'comandaRecs', 'planSales', 'pop', 'monthly', 'entries', 'invites', 'barbers'];

  function snapshot(s, cid) {
    const out = { tables: {}, company: '', users: {} };
    for (const t of ORDER_UP) {
      const map = {};
      for (const item of TABLES[t].list(s)) { const r = TABLES[t].row(item, cid); map[TABLES[t].key(item)] = { json: JSON.stringify(r), row: r }; }
      out.tables[t] = map;
    }
    const co = s.company;
    out.company = JSON.stringify({ name: co.name, cnpj: co.cnpj || '', phone: co.phone || '', email: co.email || '', logo: co.logo || null, settings: { weights: s.weights, goals: s.goals, hidden: s.hidden, org: s.org || null, pop: s.popCfg || null, reveal: s.reveal || null, ocup: s.ocupCfg || null, pops: s.pops || null, precos: Array.isArray(s.precos) && s.precos.length ? s.precos : null, bonusTypes: Array.isArray(s.bonusTypes) && s.bonusTypes.length ? s.bonusTypes : null, bonusTypesAt: s.bonusTypesAt || null, terms: s.terms && s.terms.text ? s.terms : null, brand: s.brand || null, theme: s.theme || null, houseGoals: s.houseGoals || null, houseGoalsM: s.houseGoalsM || null, fcNum: s.fcNum && Object.keys(s.fcNum).length ? s.fcNum : null, music: s.podiumMusic || null, births: s.births || null, transf: s.transf && Object.keys(s.transf).length ? s.transf : null, saidas: s.saidas && Object.keys(s.saidas).length ? s.saidas : null, starts: s.starts || null, demoKit: s.demoKit || null, com: s.comCfg || null, fin: s.finCfg || null, dreams: s.dreams || null, reunioes: s.reunioes && Object.keys(s.reunioes).length ? s.reunioes : null, units: s.units || null, unidadeNome: s.unidadeNome || null, unidadeDe: s.unidadeDe || null, mudancas: Array.isArray(s.mudancas) && s.mudancas.length ? s.mudancas : null, prize: s.prize || null, pacTaxa: s.pacTaxa || null, planos: s.planCatalog || null, customInds: Array.isArray(s.customInds) && s.customInds.length ? s.customInds : null, indMode: s.indMode && (s.indMode.serv === 'valor' || s.indMode.prod === 'valor' || s.indMode.extra === 'valor') ? s.indMode : null, extraInit: s.extraInit || null, retInit: s.retInit || null, extraTrad: Array.isArray(s.extraTrad) && s.extraTrad.length ? s.extraTrad : null, extraCombo: s.extraCombo && Object.keys(s.extraCombo).length ? s.extraCombo : null, notices: s.notices || null, logoColors: s.logoColors === false ? false : null } });
    for (const u of s.users) out.users[u.id] = JSON.stringify({ name: u.name, phone: u.phone || '', status: u.status });
    return out;
  }
  const sameSnap = (a, b) => {
    if (!a || !b || a.company !== b.company) return false;
    if (JSON.stringify(a.users) !== JSON.stringify(b.users)) return false;
    for (const t of ORDER_UP) {
      const x = a.tables[t], y = b.tables[t], kx = Object.keys(x), ky = Object.keys(y);
      if (kx.length !== ky.length) return false;
      for (const k of kx) if (!y[k] || y[k].json !== x[k].json) return false;
    }
    return true;
  };

  async function fetchAll(table, cid) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await c.from(table).select('*').eq('company_id', cid).range(from, from + 999);
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }

  // Carrega a barbearia inteira do usuário logado.
  // Monta o estado do app a partir das linhas do banco (guardadas em Cloud.raw para as atualizações parciais).
  function buildState({ co, profs, barbers, entries, monthly, invites, key, pop, sales, cmds, bonus, terms, billing, plans }) {
    const st = co.settings || {};
    const state = {
      version: 2, demo: false, cloud: true,
      company: { name: co.name, cnpj: co.cnpj, phone: co.phone, email: co.email, logo: co.logo },
      users: profs.map(p => ({ id: p.id, name: p.name, email: p.email, phone: p.phone, role: p.role, status: p.status, barberId: p.barber_id })),
      barbers: barbers.map(b => ({ id: b.id, name: b.name, photo: b.photo, active: b.active, role: b.role, instagram: b.instagram, dream: b.dream || null, unit: b.unit || null, apelido: b.apelido || '', fone: b.fone || '', email: b.email || '', ...(b.ranking === false ? { ranking: false } : {}) })),
      entries: entries.map(e => ({ id: e.id, barberId: e.barber_id, date: e.date, source: e.source, ...e.data })),
      monthly: monthly.map(m => ({ barberId: m.barber_id, month: m.month, ...m.data })),
      invites: invites.map(i => ({ code: i.code, barberId: i.barber_id, used: i.used, createdAt: String(i.created_at).slice(0, 10) })),
      weights: st.weights || Object.fromEntries(GB.INDICATORS.map(i => [i.key, i.weight])),
      goals: st.goals || { team: { ...GB.DEFAULT_GOALS }, byBarber: {} },
      hidden: Array.isArray(st.hidden) ? st.hidden : ['fid'],
      org: st.org || null,
      popCfg: st.pop || null,
      pops: Array.isArray(st.pops) ? st.pops : [],
      precos: Array.isArray(st.precos) ? st.precos : [],
      bonusTypes: Array.isArray(st.bonusTypes) ? st.bonusTypes : [],
      bonusTypesAt: st.bonusTypesAt || null,
      terms: st.terms || null,
      brand: st.brand === 'salao' ? 'salao' : 'barber',
      reveal: st.reveal || null,
      theme: st.theme || null,
      houseGoals: st.houseGoals || null,
      houseGoalsM: st.houseGoalsM || null,
      pacTaxa: st.pacTaxa && typeof st.pacTaxa === 'object' ? st.pacTaxa : null,
      fcNum: st.fcNum || null,
      podiumMusic: st.music || null,
      births: st.births || null,
      saidas: st.saidas || null,
      transf: st.transf || null,
      starts: st.starts || null,
      comCfg: st.com || null,
      finCfg: st.fin || null,
      demoKit: st.demoKit || null,
      dreams: st.dreams || null,
      reunioes: st.reunioes || null,
      notices: Array.isArray(st.notices) ? st.notices : [],
      units: st.units || null,
      unidadeNome: st.unidadeNome || null, unidadeDe: st.unidadeDe || null, mudancas: Array.isArray(st.mudancas) ? st.mudancas : [],
      prize: st.prize || null,
      logoColors: st.logoColors === false ? false : undefined,
      ocupCfg: st.ocup || null,
      pop: pop.map(r => ({ barberId: r.barber_id, day: r.day, ...(r.data || {}) })),
      planSales: sales.map(r => ({ id: r.id, barberId: r.barber_id, date: r.date, ...(r.data || {}) })),
      planCatalog: Array.isArray(st.planos) ? st.planos : [],
      customInds: Array.isArray(st.customInds) ? st.customInds : [],
      indMode: st.indMode || null,
      extraInit: !!st.extraInit,
      retInit: !!st.retInit,
      extraTrad: Array.isArray(st.extraTrad) ? st.extraTrad : [],
      extraCombo: st.extraCombo && typeof st.extraCombo === 'object' ? st.extraCombo : {},
      comandaRecs: cmds.map(r => ({ id: r.id, barberId: r.barber_id, date: r.date, ...(r.data || {}) })),
      termAccepts: terms.map(r => ({ id: r.id, userId: r.user_id, ver: r.ver, ...(r.data || {}) })),
      bonusRecs: bonus.map(r => ({ id: r.id, barberId: r.barber_id, date: r.date, ...(r.data || {}) })),
      apiKey: key ? key.key : '',
      billing, plans,
    };
    return state;
  }

  Cloud.load = async function () {
    if (!Cloud.user) return { status: 'sem-login' };
    const { data: prof, error } = await c.from('profiles').select('*').eq('id', Cloud.user.id).maybeSingle();
    if (error) throw error;
    if (!prof) return { status: 'sem-perfil' };
    Cloud.profile = prof; Cloud.companyId = prof.company_id;
    if (prof.status !== 'ativo') return { status: prof.status };
    const cid = prof.company_id, gestor = prof.role === 'gestor';
    const q = (p) => p.then(r => { if (r.error) throw r.error; return r.data; });
    // Situação da assinatura: bloqueada mostra só a tela de pagamento.
    const [billing, plans] = await Promise.all([
      q(c.rpc('company_access')),
      q(c.from('plans').select('*').eq('active', true).order('sort')),
    ]);
    Cloud.billing = billing; Cloud.plans = plans;
    // Unidades (empresas) em que este login tem acesso: com mais de uma, o app mostra a troca de unidade.
    Cloud.empresas = await c.rpc('minhas_empresas').then(r => (r.error || !Array.isArray(r.data) ? [] : r.data), () => []);
    if (billing && billing.access === 'blocked') {
      const co = await q(c.from('companies').select('name, email, phone, logo').eq('id', cid).single());
      Cloud.last = null;
      if (billing.approved === false) return { status: 'aprovacao', company: co, role: prof.role }; // cadastro aguardando o dono do SaaS
      return { status: 'bloqueado', billing, plans, company: co, role: prof.role };
    }
    const [co, profs, barbers, entries, monthly, invites, key, pop, sales, cmds, bonus, terms] = await Promise.all([
      q(c.from('companies').select('*').eq('id', cid).single()),
      q(c.from('profiles').select('*').eq('company_id', cid)),
      q(c.from('barbers').select('*').eq('company_id', cid).order('created_at')),
      fetchAll('entries', cid),
      fetchAll('monthly', cid),
      gestor ? q(c.from('invites').select('*').eq('company_id', cid)) : Promise.resolve([]),
      gestor ? q(c.from('api_keys').select('key').eq('company_id', cid).maybeSingle()) : Promise.resolve(null),
      fetchAll('pop_records', cid).catch(() => []),
      fetchAll('plan_sales', cid).catch(() => []),
      fetchAll('comanda_records', cid).catch(() => []),
      fetchAll('bonus_records', cid).catch(() => []),
      fetchAll('term_accepts', cid).catch(() => []),
    ]);
    Cloud.raw = { cid, co, profs, barbers, entries, monthly, invites, key, pop, sales, cmds, bonus, terms, billing, plans };
    const state = buildState(Cloud.raw);
    Cloud.last = snapshot(state, cid);
    return { status: 'ativo', state };
  };

  // ---------- salvar: envia só o que mudou ----------
  let timer = null, running = false, again = null;
  Cloud.save = function (state) {
    if (!Cloud.companyId || !Cloud.last) return;
    clearTimeout(timer);
    timer = setTimeout(() => run(state), 500);
  };
  Cloud.busy = () => running || !!timer;
  // Grava agora (sem esperar os 500 ms) e espera terminar: usado quando o passo seguinte precisa da linha no banco.
  Cloud.saveNow = async function (state) {
    if (!Cloud.companyId || !Cloud.last) return;
    clearTimeout(timer); timer = null;
    for (let i = 0; running && i < 100; i++) await new Promise(r => setTimeout(r, 100));
    await run(state);
    if (Cloud.error) throw new Error(Cloud.error);
  };
  // Cria o login do profissional com a senha que o dono escolheu: usa o convite (fica ligado ao cadastro dele) num
  // cliente separado, para não trocar a sessão do dono, e já aprova o acesso.
  Cloud.criarAcesso = async ({ email, senha, code, name, phone, barberId }) => {
    const c2 = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'gb-nb-' + Date.now() } });
    const { data, error } = await c2.auth.signUp({ email, password: senha, options: { data: { invite_code: code, name, phone }, emailRedirectTo: Cloud.base() } });
    if (error) throw error;
    if (!data || !data.user || (Array.isArray(data.user.identities) && !data.user.identities.length)) throw new Error('email_existe');
    const { error: e2 } = await c.from('profiles').update({ status: 'ativo' }).eq('company_id', Cloud.companyId).eq('barber_id', barberId).eq('status', 'pendente');
    if (e2) throw e2;
    return { confirmar: !data.session };
  };

  async function run(state) {
    timer = null;
    if (running) { again = state; return; }
    running = true;
    const cid = Cloud.companyId, cur = snapshot(state, cid), last = Cloud.last;
    const gestor = Cloud.profile && Cloud.profile.role === 'gestor';
    try {
      for (const t of ORDER_UP) {
        const now = cur.tables[t], was = last.tables[t];
        const added = [], changed = [];
        for (const k of Object.keys(now)) { if (!was[k]) added.push(now[k].row); else if (was[k].json !== now[k].json) changed.push(now[k].row); }
        if (added.length) { const { error } = await c.from(tbl(t)).upsert(added); if (error) throw error; }
        for (const r of changed) {
          let qb = c.from(tbl(t)).update(r);
          for (const [col, v] of Object.entries(TABLES[t].pk(r))) qb = qb.eq(col, v);
          const { error } = await qb; if (error) throw error;
        }
      }
      if (gestor) {
        for (const t of ORDER_DEL) {
          const now = cur.tables[t], was = last.tables[t];
          const gone = Object.keys(was).filter(k => !now[k]).map(k => was[k].row);
          for (const r of gone) {
            let qb = c.from(tbl(t)).delete();
            for (const [col, v] of Object.entries(TABLES[t].pk(r))) qb = qb.eq(col, v);
            const { error } = await qb; if (error) throw error;
          }
        }
        if (cur.company !== last.company) {
          const { error } = await c.from('companies').update(JSON.parse(cur.company)).eq('id', cid);
          if (error) throw error;
        }
      }
      for (const id of Object.keys(cur.users)) {
        if (cur.users[id] === last.users[id]) continue;
        const u = JSON.parse(cur.users[id]), old = last.users[id] ? JSON.parse(last.users[id]) : {};
        const patch = {};
        if (u.name !== old.name) patch.name = u.name;
        if (u.phone !== old.phone) patch.phone = u.phone;
        if (u.status !== old.status) patch.status = u.status;
        if ((u.barberId || null) !== (old.barberId || null)) patch.barber_id = u.barberId || null; // dono que também atende (Meu cadastro)
        if (Object.keys(patch).length) { const { error } = await c.from('profiles').update(patch).eq('id', id); if (error) throw error; }
      }
      Cloud.last = cur;
      Cloud.error = null;
    } catch (err) {
      Cloud.error = Cloud.message(err);
      if (Cloud.onError) Cloud.onError(Cloud.error);
    } finally {
      running = false;
      if (again) { const s = again; again = null; run(s); }
    }
  }

  // ---------- tempo real: outro aparelho mudou algo ----------
  let channel = null, rtTimer = null;
  Cloud.subscribe = function () {
    Cloud.unsubscribe();
    const cid = Cloud.companyId;
    channel = c.channel('company-' + cid);
    for (const t of ['entries', 'monthly', 'barbers', 'profiles', 'pop_records', 'plan_sales', 'comanda_records', 'bonus_records']) channel.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: 'company_id=eq.' + cid }, p => remote(p, t));
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'companies', filter: 'id=eq.' + cid }, remote);
    // Agenda: o banco manda um aviso curto "agenda" neste canal a cada horário/bloqueio que muda (gatilho ag_aviso_agenda);
    // a agenda aberta confere a versão do dia e recarrega se precisar.
    channel.on('broadcast', { event: 'agenda' }, () => { if (Cloud.onAgenda) Cloud.onAgenda(); });
    // Revelação do pódio ao vivo: o gestor avisa cada passo e os celulares da equipe acompanham.
    channel.on('broadcast', { event: 'reveal' }, ({ payload }) => { if (Cloud.onReveal) Cloud.onReveal(payload); });
    channel.subscribe();
  };
  Cloud.sendReveal = payload => { if (channel) channel.send({ type: 'broadcast', event: 'reveal', payload }).catch(() => {}); };
  Cloud.unsubscribe = () => { if (channel) { c.removeChannel(channel); channel = null; } };
  // Mudança vinda de outro aparelho. Nas tabelas de lançamentos (entries, monthly, POP, planos, comandas, bônus) o
  // aviso já traz a linha: aplica só ela, sem baixar tudo de novo (economiza a cota de saída do Supabase).
  // Empresa, perfis e profissionais (ou aviso sem a linha) recarregam tudo, como antes.
  const RT_ROWS = { entries: 'entries', monthly: 'monthly', pop_records: 'pop', plan_sales: 'sales', comanda_records: 'cmds', bonus_records: 'bonus' };
  const rtKey = (t, r) => (t === 'monthly' ? r && r.barber_id && r.month && r.barber_id + '|' + r.month : r && r.id);
  let rtPend = [], rtFull = false;
  function remote(p, table) {
    const k = RT_ROWS[table], row = p && (p.eventType === 'DELETE' ? p.old : p.new);
    if (k && Cloud.raw && rtKey(table, row)) rtPend.push({ k, table, ev: p.eventType, row }); else rtFull = true;
    clearTimeout(rtTimer);
    rtTimer = setTimeout(rtFlush, 700);
  }
  async function rtFlush() {
    if (Cloud.busy()) { clearTimeout(rtTimer); rtTimer = setTimeout(rtFlush, 700); return; }
    const before = Cloud.last, beforeBilling = JSON.stringify(Cloud.billing);
    const pend = rtPend, full = rtFull || !Cloud.raw || Cloud.raw.cid !== Cloud.companyId; rtPend = []; rtFull = false;
    try {
      let r;
      if (full) r = await Cloud.load();
      else {
        for (const x of pend) {
          const list = Cloud.raw[x.k], id = rtKey(x.table, x.row), i = list.findIndex(v => rtKey(x.table, v) === id);
          if (x.ev === 'DELETE') { if (i >= 0) list.splice(i, 1); }
          else if (x.row.company_id === Cloud.raw.cid) { if (i >= 0) list[i] = x.row; else list.push(x.row); }
        }
        const state = buildState(Cloud.raw);
        Cloud.last = snapshot(state, Cloud.raw.cid);
        r = { status: 'ativo', state };
      }
      if (r.status !== 'ativo') { if (Cloud.onAuth) Cloud.onAuth('PROFILE_CHANGED'); return; }
      if (sameSnap(before, Cloud.last) && beforeBilling === JSON.stringify(Cloud.billing)) return; // eco do que este aparelho salvou
      if (Cloud.onRemote) Cloud.onRemote(r.state);
    } catch (e) { /* tenta de novo na próxima mudança */ }
  }
})();
