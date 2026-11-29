// Gestão Barber IA — Lendas da Navalha: vídeo animado do herói (fal.ai, imagem → vídeo).
// Dois vídeos por visual (faixa de nível): "parado" (respira, capa e cabelo ao vento; repete) e "golpe" (ataque + vitória).
// Quem chama (com login no app): o gestor (qualquer profissional) ou o próprio profissional (só o dele, uma vez por visual),
// sempre com a autorização do profissional (game_perfis.avatar_ok) e com o herói ilustrado daquele visual já criado.
// Ações: { acao: "gerar", barber_id, tier, palco (imagem JPEG do palco em data URL, montada no app), modelo? }
//        { acao: "perfil", barber_id, tier, refazer? } → rosto de perfil (cabeça virada para a direita) para a luta.
//        { acao: "pecas", barber_id, tier, refazer? } → folha com 8 peças pintadas do herói para a animação por recorte.
//        { acao: "status", barber_id, tier } → confere a fila do fal; quando pronto, guarda o vídeo no armazenamento.
// Segredo (Supabase → Edge Functions → Secrets): FAL_KEY. Opcional: GAME_VIDEO_MODEL.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// "fim": o modelo aceita um quadro final; usamos o próprio palco como fim, então o vídeo volta exatamente à imagem
// inicial (repetição contínua, sem emenda) e o golpe termina na pose de parado (volta sem salto).
export const MODELOS: Record<string, { id: string; fim: string | null }> = {
  kling: { id: "fal-ai/kling-video/o3/standard/image-to-video", fim: "end_image_url" },
  wan: { id: "wan/v2.6/image-to-video", fim: null },
};
const COR: Record<number, string> = { 1: "blue magical energy and sparkles", 2: "violet lightning and electric sparks", 3: "golden and orange fire and flying embers" };
const MANTER = " Keep the character's face, hairstyle, outfit, colors, cape and weapon exactly the same as in the image. Static camera, the full body always in frame, no zoom, no cuts, no text.";
const PROMPTS = (t: number) => ({
  parado: `The anime hero stands on the sky stage, breathing calmly, his cape and hair flowing in the wind, the giant razor blade glowing with ${COR[t]}, a slight weight shift and a small confident smile, light rays and clouds drifting slowly. Gentle, continuous motion; at the end he is back in exactly the same pose, position and framing as the first frame, for a perfectly seamless loop.` + MANTER,
  golpe: `The anime hero raises the giant razor blade and performs a powerful slash to the right, leaving a bright arc of ${COR[t]}, then raises the blade high in a quick triumphant victory pose with a big smile, and finally settles back into exactly the same standing pose and framing as the first frame.` + MANTER,
});
const NEG = "blur, distortion, deformed face, extra limbs, extra fingers, morphing, text, watermark, camera movement, zoom";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ erro: "Entre no app novamente." }, 401);
    const { data: prof } = await db.from("profiles").select("company_id, role, status, barber_id").eq("id", u.user.id).maybeSingle();
    if (!prof || prof.status !== "ativo") return json({ erro: "Sem acesso." }, 403);
    const b = await req.json().catch(() => ({}));
    const bid = String(b.barber_id || "").slice(0, 60), cid = prof.company_id, tier = Math.max(1, Math.min(3, Number(b.tier) || 1)), T = String(tier);
    const gestor = prof.role === "gestor";
    if (!gestor && prof.barber_id !== bid) return json({ erro: "Você só pode animar o seu próprio herói." }, 403);
    if (bid === "dono" && !gestor) return json({ erro: "Só o gestor tem o herói do dono." }, 403);
    const { data: gp } = await db.from("game_perfis").select("avatar_ok, avatar_corpo, avatar_video").eq("company_id", cid).eq("barber_id", bid).maybeSingle();
    if (!gp?.avatar_ok) return json({ erro: gestor ? "Marque antes que o profissional autorizou usar a foto." : "Peça para o gestor marcar a sua autorização." }, 400);
    const key = Deno.env.get("FAL_KEY");
    if (!key) return json({ erro: "A animação em vídeo ainda não foi configurada (falta a chave do fal no servidor)." }, 503);
    const videos = { ...(gp.avatar_video || {}) }, v = { ...(videos[T] || {}) };
    const salvar = async () => { videos[T] = v; const { data: row, error } = await db.from("game_perfis").update({ avatar_video: videos }).eq("company_id", cid).eq("barber_id", bid).select().single(); if (error) throw error; return row; };

    const base = Deno.env.get("SUPABASE_URL") + "/storage/v1/object/public/game/";
    const nomeArq = (k: string, ext: string) => `${cid}/${bid.replace(/[^a-zA-Z0-9_-]/g, "")}-t${tier}-${k}-${Date.now()}.${ext}`;
    // Confere os pedidos na fila do fal; quando prontos, guarda os vídeos no armazenamento.
    async function confere(jobs: any, destino: any, chaves: string[]) {
      let mudou = false;
      for (const k of chaves) {
        const j = jobs && jobs[k]; if (!j || destino[k] || j.erro) continue;
        const st = await fetch(j.status_url, { headers: { Authorization: "Key " + key } }).then((r) => r.json()).catch(() => null);
        if (!st) continue;
        if (st.status === "COMPLETED") {
          const res = await fetch(j.response_url, { headers: { Authorization: "Key " + key } }).then((r) => r.json()).catch(() => null);
          const url = res?.video?.url || res?.videos?.[0]?.url;
          if (!url) { j.erro = res?.detail ? JSON.stringify(res.detail).slice(0, 200) : "o serviço não devolveu o vídeo"; mudou = true; continue; }
          const vid = await fetch(url).then((r) => r.arrayBuffer());
          const path = nomeArq(k, "mp4");
          const up = await db.storage.from("game").upload(path, new Uint8Array(vid), { contentType: "video/mp4", upsert: false });
          if (up.error) { j.erro = "não consegui guardar o vídeo: " + up.error.message; mudou = true; continue; }
          destino[k] = base + path; mudou = true;
        } else if (st.status === "FAILED" || st.error) { j.erro = String(st.error || "falhou").slice(0, 200); mudou = true; }
      }
      return mudou;
    }
    const pede = async (corpo: Record<string, unknown>) => {
      const envia = () => fetch("https://queue.fal.run/" + MODELOS.kling.id, { method: "POST", headers: { Authorization: "Key " + key, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      let r = await envia(); let j = await r.json().catch(() => ({}));
      if (r.status === 422) { corpo.duration = 5; if (/negative_prompt/.test(JSON.stringify(j))) delete corpo.negative_prompt; r = await envia(); j = await r.json().catch(() => ({})); }
      if (!r.ok || !j.status_url) throw new Error("O serviço de vídeo recusou o pedido: " + (j?.detail ? JSON.stringify(j.detail).slice(0, 300) : `erro ${r.status}`));
      return { status_url: j.status_url, response_url: j.response_url, request_id: j.request_id };
    };
    const guardaImagem = async (dataUrl: string, k: string) => {
      const m = String(dataUrl || "").match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
      if (!m || m[2].length > 30_000_000) throw new Error("Imagem inválida.");
      const path = nomeArq(k, m[1] === "jpeg" ? "jpg" : m[1]);
      const up = await db.storage.from("game").upload(path, Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)), { contentType: "image/" + m[1], upsert: false });
      if (up.error) throw new Error("Não consegui guardar a imagem: " + up.error.message);
      return base + path;
    };

    if (b.acao === "status") {
      let mudou = await confere(v.jobs, v, ["parado", "golpe"]);
      if (v.parado && v.golpe) v.gerando = false;
      if (Object.values(v.jobs || {}).some((j: any) => j && j.erro) && !(v.parado && v.golpe)) v.gerando = false;
      if (v.luta_jobs) {
        v.luta = v.luta || {};
        if (await confere(v.luta_jobs, v.luta, ["andar", "golpe"])) mudou = true;
        if (v.luta.andar && v.luta.golpe) v.luta_gerando = false;
        if (Object.values(v.luta_jobs).some((j: any) => j && j.erro) && !(v.luta.andar && v.luta.golpe)) v.luta_gerando = false;
      }
      return json(mudou ? await salvar() : { ...gp, barber_id: bid, avatar_video: videos });
    }

    // Luta, passo 1: o herói de lado (perfil, virado para a direita), desenhado pela IA de imagem a partir do herói do visual.
    if (b.acao === "pose_lado") {
      const ref = (gp.avatar_corpo || {})[T]; if (!ref) return json({ erro: "Crie antes o herói ilustrado desse visual." }, 400);
      if (!gestor && v.lado) return json({ erro: "A pose de luta já foi criada." }, 400);
      const ok = Deno.env.get("OPENAI_API_KEY"); if (!ok) return json({ erro: "Falta a chave do serviço de imagens no servidor." }, 503);
      const img = await (await fetch(ref)).blob();
      const fd = new FormData();
      fd.append("model", Deno.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-1.5"); fd.append("image", new File([img], "heroi.webp", { type: img.type || "image/webp" }));
      fd.append("prompt", "Redraw EXACTLY the same character from the image: identical face, hair, skin tone, beard, outfit, colors, golden details, crown emblem, cape and giant glowing razor blade, same anime art style and shading. Change ONLY the pose and view: SIDE VIEW (profile) facing RIGHT, standing in a ready combat stance, knees slightly bent, holding the giant razor blade forward and low in the right hand, cape behind him. Full body from head to boots with margin. Isolated on a fully transparent background, no scenery, no floor, no shadow. No text, no logos, no watermark.");
      fd.append("size", "1024x1536"); fd.append("quality", "medium"); fd.append("background", "transparent"); fd.append("output_format", "webp"); fd.append("output_compression", "85");
      const ai = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: "Bearer " + ok }, body: fd });
      const aj = await ai.json().catch(() => ({}));
      if (!aj?.data?.[0]?.b64_json) return json({ erro: "O serviço de imagens não gerou a pose: " + (aj?.error?.message || `erro ${ai.status}`) }, 502);
      const path = nomeArq("lado", "webp");
      const up = await db.storage.from("game").upload(path, Uint8Array.from(atob(aj.data[0].b64_json), (c) => c.charCodeAt(0)), { contentType: "image/webp", upsert: false });
      if (up.error) return json({ erro: "Não consegui guardar a pose: " + up.error.message }, 500);
      v.lado = base + path; delete v.luta; delete v.luta_jobs; delete v.sprites;
      return json(await salvar());
    }
    // Rosto de perfil (virado para a direita) para o herói com esqueleto da luta: só cabeça e pescoço, fundo transparente.
    if (b.acao === "perfil") {
      const ref = (gp.avatar_corpo || {})[T]; if (!ref) return json({ erro: "Crie antes o herói ilustrado desse visual." }, 400);
      if (v.perfil && !(gestor && b.refazer)) return json({ ...gp, barber_id: bid, avatar_video: videos });
      if (v.perfil_em && Date.now() - Date.parse(v.perfil_em) < 3 * 60000 && !v.perfil) return json({ erro: "O rosto de perfil já está sendo desenhado." }, 409);
      const ok = Deno.env.get("OPENAI_API_KEY"); if (!ok) return json({ erro: "Falta a chave do serviço de imagens no servidor." }, 503);
      v.perfil_em = new Date().toISOString(); await salvar();
      const img = await (await fetch(ref)).blob();
      const fd = new FormData();
      fd.append("model", Deno.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-1.5"); fd.append("image", new File([img], "heroi.webp", { type: img.type || "image/webp" }));
      fd.append("prompt", "Draw ONLY the HEAD and a short piece of the NECK of EXACTLY the same character from the image, in a strict SIDE PROFILE view facing RIGHT (we see one eye, the nose and the chin pointing to the right edge). Keep the identical face, hairstyle, hair color, skin tone, beard, glasses and accessories if any, same anime art style and shading. No shoulders, no clothes, no collar, no cape, no weapon, no fire or effects. The head centered, filling most of the image. Isolated on a fully transparent background. No text, no logos, no watermark.");
      fd.append("size", "1024x1024"); fd.append("quality", "medium"); fd.append("background", "transparent"); fd.append("output_format", "webp"); fd.append("output_compression", "85");
      const ai = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: "Bearer " + ok }, body: fd });
      const aj = await ai.json().catch(() => ({}));
      if (!aj?.data?.[0]?.b64_json) { delete v.perfil_em; await salvar(); return json({ erro: "O serviço de imagens não gerou o rosto de perfil: " + (aj?.error?.message || `erro ${ai.status}`) }, 502); }
      const path = nomeArq("perfil", "webp");
      const up = await db.storage.from("game").upload(path, Uint8Array.from(atob(aj.data[0].b64_json), (c) => c.charCodeAt(0)), { contentType: "image/webp", upsert: false });
      if (up.error) return json({ erro: "Não consegui guardar o rosto de perfil: " + up.error.message }, 500);
      v.perfil = base + path; delete v.perfil_em;
      return json(await salvar());
    }
    // Peças pintadas (animação por recorte): a IA pinta o herói em 8 peças separadas, de lado, numa folha 4x2.
    // Ordem: cabeça, tronco, braço, antebraço / coxa, canela com bota, espada, capa. O app recorta pela grade.
    if (b.acao === "pecas") {
      const ref = (gp.avatar_corpo || {})[T]; if (!ref) return json({ erro: "Crie antes o herói ilustrado desse visual." }, 400);
      if (v.pecas && (v.pecas_v || 1) >= 2 && !(gestor && b.refazer)) return json({ ...gp, barber_id: bid, avatar_video: videos });
      if (v.pecas_em && Date.now() - Date.parse(v.pecas_em) < 4 * 60000 && !b.refazer) return json({ erro: "As peças já estão sendo pintadas." }, 409);
      const ok = Deno.env.get("OPENAI_API_KEY"); if (!ok) return json({ erro: "Falta a chave do serviço de imagens no servidor." }, 503);
      v.pecas_em = new Date().toISOString(); await salvar();
      const img = await (await fetch(ref)).blob();
      const fd = new FormData();
      fd.append("model", Deno.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-1.5"); fd.append("image", new File([img], "heroi.webp", { type: img.type || "image/webp" }));
      fd.append("prompt", "Create a high-quality 2D cutout-animation PARTS SHEET of EXACTLY the same character from the image: same face, hair, skin tone, beard, glasses, outfit, armor, colors, golden details and the same painterly anime illustration quality, crisp details, consistent soft lighting from the upper left on every part. ALL PARTS MUST BE AT THE SAME SCALE, as if cut from one single heroic body about 7.5 heads tall: the head is small relative to the torso (the torso is about 2.5 times the height of the head), arms and legs slim and athletic, the upper arm and forearm about the same length, the thigh and the lower leg about the same length. Every part is drawn in SIDE VIEW facing RIGHT, completely separated from the others by wide empty transparent gaps (no part touches another part), arranged in a grid of 2 rows x 4 columns, each part centered in its own cell. TOP ROW, left to right: 1) the HEAD in side profile facing right, with a short neck; 2) the TORSO only (chest, jacket, belt and waist; no head, no arms, no legs, no cape), upright, side view facing right; 3) the UPPER ARM only, vertical, shoulder with its shoulder armor at the top, elbow at the bottom; 4) the FOREARM with the gloved closed fist, vertical, elbow at the top, fist at the bottom. BOTTOM ROW, left to right: 5) the THIGH only, vertical, hip at the top, knee at the bottom; 6) the LOWER LEG with the boot, vertical, knee at the top, boot at the bottom with the toe pointing right; 7) the SWORD alone, horizontal, handle on the left, blade tip pointing right; 8) the CAPE alone, hanging vertically. Fully transparent background, no labels, no numbers, no text, no frames, no shadows, no effects.");
      fd.append("size", "1536x1024"); fd.append("quality", Deno.env.get("GAME_PECAS_QUALITY") || "high"); fd.append("background", "transparent"); fd.append("output_format", "webp"); fd.append("output_compression", "90");
      const ai = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: "Bearer " + ok }, body: fd });
      const aj = await ai.json().catch(() => ({}));
      if (!aj?.data?.[0]?.b64_json) { delete v.pecas_em; await salvar(); return json({ erro: "O serviço de imagens não pintou as peças: " + (aj?.error?.message || `erro ${ai.status}`) }, 502); }
      const path = nomeArq("pecas", "webp");
      const up = await db.storage.from("game").upload(path, Uint8Array.from(atob(aj.data[0].b64_json), (c) => c.charCodeAt(0)), { contentType: "image/webp", upsert: false });
      if (up.error) return json({ erro: "Não consegui guardar as peças: " + up.error.message }, 500);
      v.pecas = base + path; v.pecas_v = 2; delete v.pecas_em;
      return json(await salvar());
    }
    // Luta, passo 2: dois vídeos em fundo verde (andar no lugar e golpe), começando e terminando na mesma imagem.
    if (b.acao === "luta") {
      if (!v.lado) return json({ erro: "Crie antes a pose de luta." }, 400);
      if (v.luta_gerando && v.luta_em && Date.now() - Date.parse(v.luta_em) < 20 * 60000) return json({ erro: "A animação de luta já está sendo criada." }, 409);
      if (!gestor && v.sprites) return json({ erro: "Esse visual já tem animação de luta." }, 400);
      const verde = await guardaImagem(b.imagem, "verde");
      const FUNDO = " The background must stay plain solid pure green (chroma key green, #00FF00) the whole time, with no scenery, no floor and no effects drawn on the background. Static camera, the full body always in frame, no zoom, no cuts. Keep the character's face, outfit, colors, cape and weapon exactly the same.";
      const lj: Record<string, unknown> = {};
      lj.andar = await pede({ prompt: "Side view facing right: the character walks in place like on a treadmill with a natural, smooth looping walk cycle, arms and legs swinging, cape flowing, holding the razor blade. He stays in the same spot (no forward travel) and ends in exactly the same pose as the first frame." + FUNDO, image_url: verde, end_image_url: verde, duration: "5", negative_prompt: NEG });
      lj.golpe = await pede({ prompt: "Side view facing right: the character performs one fast and powerful sword slash with the giant razor blade (wind-up, big swing forward, follow-through) and returns to the starting combat stance, staying in place." + FUNDO, image_url: verde, end_image_url: verde, duration: "5", negative_prompt: NEG });
      Object.assign(v, { verde, luta_jobs: lj, luta: {}, luta_gerando: true, luta_em: new Date().toISOString() }); delete v.sprites;
      return json(await salvar());
    }
    // Luta, passo 3: o app recorta os quadros dos vídeos e manda as folhas de animação prontas.
    if (b.acao === "sprites") {
      if (!v.luta || !v.luta.andar || !v.luta.golpe) return json({ erro: "Os vídeos de luta ainda não ficaram prontos." }, 400);
      if (v.sprites && !gestor) return json({ ...gp, barber_id: bid, avatar_video: videos });
      const sp: Record<string, unknown> = {};
      for (const k of ["andar", "golpe"]) { const f = b.folhas && b.folhas[k]; if (!f || !f.imagem || !(Number(f.n) > 0)) return json({ erro: "Folha de animação incompleta." }, 400); sp[k] = { url: await guardaImagem(f.imagem, "folha-" + k), n: Math.min(64, Number(f.n)) }; }
      v.sprites = sp;
      return json(await salvar());
    }

    // gerar
    if (!(gp.avatar_corpo || {})[T]) return json({ erro: "Crie antes o herói ilustrado desse visual." }, 400);
    if (v.gerando && v.em && Date.now() - Date.parse(v.em) < 20 * 60000) return json({ erro: "Esse vídeo já está sendo criado. Aguarde alguns minutos." }, 409);
    if (!gestor && v.parado && v.golpe) return json({ erro: "Esse visual já está animado." }, 400);
    const m = String(b.palco || "").match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!m || m[2].length > 6_000_000) return json({ erro: "Imagem do palco inválida." }, 400);
    const img = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    const pp = `${cid}/${bid.replace(/[^a-zA-Z0-9_-]/g, "")}-t${tier}-palco-${Date.now()}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
    const up = await db.storage.from("game").upload(pp, img, { contentType: "image/" + m[1], upsert: false });
    if (up.error) return json({ erro: "Não consegui guardar o palco: " + up.error.message }, 500);
    const palco = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/game/${pp}`;
    const nomeModelo = MODELOS[b.modelo] ? b.modelo : (Deno.env.get("GAME_VIDEO_MODEL") || "kling");
    const modelo = MODELOS[nomeModelo] || MODELOS.kling, pr = PROMPTS(tier), jobs: Record<string, unknown> = {};
    for (const k of ["parado", "golpe"] as const) {
      const corpo: Record<string, unknown> = { prompt: pr[k], image_url: palco, duration: "5", negative_prompt: NEG };
      if (modelo.fim) corpo[modelo.fim] = palco;
      const envia = () => fetch("https://queue.fal.run/" + modelo.id, { method: "POST", headers: { Authorization: "Key " + key, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      let r = await envia(); let j = await r.json().catch(() => ({}));
      // Alguns modelos querem a duração como número e não aceitam negative_prompt: ajusta e tenta de novo.
      if (r.status === 422) { corpo.duration = 5; if (/negative_prompt/.test(JSON.stringify(j))) delete corpo.negative_prompt; r = await envia(); j = await r.json().catch(() => ({})); }
      if (r.status === 422 && /duration/.test(JSON.stringify(j))) { corpo.duration = "5"; r = await envia(); j = await r.json().catch(() => ({})); }
      if (!r.ok || !j.status_url) return json({ erro: "O serviço de vídeo recusou o pedido: " + (j?.detail ? JSON.stringify(j.detail).slice(0, 300) : `erro ${r.status}`) }, 502);
      jobs[k] = { status_url: j.status_url, response_url: j.response_url, request_id: j.request_id };
    }
    Object.assign(v, { palco, jobs, modelo: nomeModelo, gerando: true, em: new Date().toISOString() }); delete v.parado; delete v.golpe;
    return json(await salvar());
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
