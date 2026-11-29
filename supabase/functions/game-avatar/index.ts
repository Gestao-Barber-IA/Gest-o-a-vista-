// Gestão Barber IA — Lendas da Navalha: herói ilustrado (IA de imagem) a partir da foto do profissional.
// Corpo inteiro, estilo anime, fundo transparente (para animar no app e nas fases), com o uniforme da casa.
// Três visuais pela faixa de nível: 1 Guardião Azul (1–4), 2 Tempestade Violeta (5–7), 3 Chama Dourada (8+).
// Quem chama: o gestor (qualquer profissional, qualquer faixa) ou o próprio profissional (só o dele, uma vez por faixa).
// Sempre com a autorização do profissional marcada (game_perfis.avatar_ok).
// Segredo (Supabase → Edge Functions → Secrets): OPENAI_API_KEY. Opcional: OPENAI_IMAGE_MODEL.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const BASE = "Turn the person in this photo into a heroic anime-style fantasy RPG character, high quality anime game character art (cel shading, clean line art, vibrant colors). " +
  "Most important: keep his or her face clearly recognizable and similar to the photo: same face shape, skin tone, hairstyle and hair texture, beard or no beard, eyebrows, eyes and expression; draw the face large enough and detailed. " +
  "FULL BODY from head to boots, standing in a confident heroic pose facing the viewer, whole figure visible and centered with a little margin around. " +
  "Outfit based on the barbershop uniform: black shirt and black armored vest with polished gold trim, a golden tie turned into a golden chest emblem, black leather gauntlets, black armored boots, a small golden crown emblem on the shoulder, and a flowing cape. ";
export const TIERS: Record<number, string> = {
  1: "Blue guardian look: deep blue cape, holding a giant straight razor blade like a sword glowing with blue magical energy and sparkles.",
  2: "Violet storm look: deep purple cape with silver details, holding a giant straight razor blade like a sword crackling with violet lightning and electric sparks.",
  3: "Golden flame look: crimson red cape with golden embroidery, holding a giant straight razor blade like a sword blazing with golden and orange fire and flying embers, golden aura.",
};
const FIM = " Isolated character on a fully transparent background, no scenery, no floor, no shadow box. No text, no letters, no logos, no watermark.";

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
    const bid = String(b.barber_id || "").slice(0, 60), cid = prof.company_id, tier = Math.max(1, Math.min(3, Number(b.tier) || 1));
    const gestor = prof.role === "gestor";
    if (!gestor && prof.barber_id !== bid) return json({ erro: "Você só pode criar o seu próprio herói." }, 403);
    // Herói do dono: só o gestor; a foto é a que ele enviou no jogo (game_perfis.foto_url).
    let barber: any = null;
    if (bid === "dono") { if (!gestor) return json({ erro: "Só o gestor tem o herói do dono." }, 403); const { data: d } = await db.from("game_perfis").select("foto_url, nome").eq("company_id", cid).eq("barber_id", "dono").maybeSingle(); barber = { id: "dono", name: d?.nome || "Dono", photo: d?.foto_url || null }; }
    else ({ data: barber } = await db.from("barbers").select("id, name, photo").eq("company_id", cid).eq("id", bid).maybeSingle());
    if (!barber) return json({ erro: "Profissional não encontrado." }, 404);
    if (!barber.photo) return json({ erro: "Coloque uma foto no cadastro do profissional antes." }, 400);
    const { data: gp } = await db.from("game_perfis").select("avatar_ok, avatar_corpo").eq("company_id", cid).eq("barber_id", bid).maybeSingle();
    if (!gp?.avatar_ok) return json({ erro: gestor ? "Marque antes que o profissional autorizou usar a foto." : "Peça para o gestor marcar a sua autorização para usar a foto." }, 400);
    if (!gestor && gp.avatar_corpo && gp.avatar_corpo[String(tier)]) return json({ erro: "Esse visual já foi criado." }, 400);
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return json({ erro: "A geração de avatares ainda não foi configurada (falta a chave do serviço de imagens no servidor)." }, 503);
    let foto: Blob;
    if (String(barber.photo).startsWith("data:")) { const [h, d] = String(barber.photo).split(","); foto = new Blob([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], { type: (h.match(/data:([^;]+)/) || [])[1] || "image/jpeg" }); }
    else { const r = await fetch(barber.photo); if (!r.ok) return json({ erro: "Não consegui abrir a foto do cadastro." }, 400); foto = await r.blob(); }
    // Fundo transparente: só alguns modelos fazem (gpt-image-1.5 sim; gpt-image-2 não). Tenta na ordem.
    const modelos = [...new Set([Deno.env.get("OPENAI_IMAGE_MODEL"), "gpt-image-1.5", "gpt-image-1-mini", "gpt-image-1"].filter(Boolean) as string[])];
    let ai: Response | null = null, aj: any = {};
    for (const modelo of modelos) {
      const fd = new FormData();
      fd.append("model", modelo);
      fd.append("image", new File([foto], "foto." + (foto.type.includes("png") ? "png" : foto.type.includes("webp") ? "webp" : "jpg"), { type: foto.type || "image/jpeg" }));
      fd.append("prompt", BASE + TIERS[tier] + FIM);
      fd.append("size", "1024x1536");
      fd.append("quality", "medium");
      fd.append("background", "transparent");
      fd.append("output_format", "webp");
      fd.append("output_compression", "85");
      ai = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: "Bearer " + key }, body: fd });
      aj = await ai.json().catch(() => ({}));
      if (ai.ok || !/does not exist|not found|invalid_value|model_not_found|not supported/i.test(String(aj?.error?.message || aj?.error?.code || ""))) break;
    }
    if (!ai || !aj?.data?.[0]?.b64_json) return json({ erro: "O serviço de imagens não gerou o avatar: " + (aj?.error?.message || `erro ${ai ? ai.status : "?"}`) }, 502);
    const img = Uint8Array.from(atob(aj.data[0].b64_json), (c) => c.charCodeAt(0));
    const path = `${cid}/game-${bid.replace(/[^a-zA-Z0-9_-]/g, "")}-t${tier}-${Date.now()}.webp`;
    const up = await db.storage.from("fotos").upload(path, img, { contentType: "image/webp", upsert: false });
    if (up.error) return json({ erro: "Não consegui guardar o avatar: " + up.error.message }, 500);
    const url = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/fotos/${path}`;
    const corpo = { ...((gp && gp.avatar_corpo) || {}), [String(tier)]: url };
    const { data: row, error } = await db.from("game_perfis").upsert({ company_id: cid, barber_id: bid, avatar_corpo: corpo, avatar_ok: true, avatar_em: new Date().toISOString() }, { onConflict: "company_id,barber_id" }).select().single();
    if (error) return json({ erro: error.message }, 500);
    return json(row);
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
