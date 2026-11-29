// Gestão Barber IA — Lendas da Navalha: vídeo animado do herói (fal.ai, imagem → vídeo).
// Dois vídeos por visual (faixa de nível): "parado" (respira, capa e cabelo ao vento; repete) e "golpe" (ataque + vitória).
// Quem chama (com login no app): o gestor (qualquer profissional) ou o próprio profissional (só o dele, uma vez por visual),
// sempre com a autorização do profissional (game_perfis.avatar_ok) e com o herói ilustrado daquele visual já criado.
// Ações: { acao: "gerar", barber_id, tier, palco (imagem JPEG do palco em data URL, montada no app), modelo? }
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

    if (b.acao === "status") {
      const jobs = v.jobs || {}; let mudou = false;
      for (const k of ["parado", "golpe"]) {
        const j = jobs[k]; if (!j || v[k] || j.erro) continue;
        const st = await fetch(j.status_url, { headers: { Authorization: "Key " + key } }).then((r) => r.json()).catch(() => null);
        if (!st) continue;
        if (st.status === "COMPLETED") {
          const res = await fetch(j.response_url, { headers: { Authorization: "Key " + key } }).then((r) => r.json()).catch(() => null);
          const url = res?.video?.url || res?.videos?.[0]?.url;
          if (!url) { j.erro = res?.detail ? JSON.stringify(res.detail).slice(0, 200) : "o serviço não devolveu o vídeo"; mudou = true; continue; }
          const vid = await fetch(url).then((r) => r.arrayBuffer());
          const path = `${cid}/${bid.replace(/[^a-zA-Z0-9_-]/g, "")}-t${tier}-${k}-${Date.now()}.mp4`;
          const up = await db.storage.from("game").upload(path, new Uint8Array(vid), { contentType: "video/mp4", upsert: false });
          if (up.error) { j.erro = "não consegui guardar o vídeo: " + up.error.message; mudou = true; continue; }
          v[k] = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/game/${path}`; mudou = true;
        } else if (st.status === "FAILED" || st.error) { j.erro = String(st.error || "falhou").slice(0, 200); mudou = true; }
      }
      if (v.parado && v.golpe) v.gerando = false;
      if (Object.values(jobs).some((j: any) => j && j.erro) && !(v.parado && v.golpe)) v.gerando = false;
      return json(mudou ? await salvar() : { ...gp, barber_id: bid, avatar_video: videos });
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
