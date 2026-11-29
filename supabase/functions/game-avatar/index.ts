// Gestão Barber IA — Lendas da Navalha: personagem ilustrado (IA de imagem) a partir da foto do profissional.
// Chamada pelo app, só pelo gestor, e só com a autorização do profissional marcada (game_perfis.avatar_ok).
// Segredo (Supabase → Edge Functions → Secrets): OPENAI_API_KEY. Opcional: OPENAI_IMAGE_MODEL (padrão gpt-image-2, com alternativas).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const PROMPT = "Turn the person in this photo into the heroic main character of a bright, epic fantasy adventure game. " +
  "Keep the face clearly recognizable: same face shape, skin tone, hairstyle, beard and natural smile or expression. " +
  "Outfit inspired by the barbershop uniform (black shirt, black vest, golden tie, black leather gloves): a sleek black armored vest " +
  "with polished gold trim, a golden sash or emblem on the chest in place of the tie, black leather gauntlets, a small golden crown emblem " +
  "on the chest or shoulder, and a short heroic cape. Confident, friendly, victorious look, bust or half-body portrait facing the viewer. " +
  "Bright heroic atmosphere: sunrise sky with warm golden light, sun rays, soft clouds, golden sparkles in the air, city rooftops far below. " +
  "Polished colorful painted illustration like a premium mobile RPG hero splash art, vibrant but natural colors, clean details. " +
  "Not dark, not gloomy, no night, no horror. No text, no letters, no logos, no watermark. Square composition, face centered.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ erro: "Entre no app novamente." }, 401);
    const { data: prof } = await db.from("profiles").select("company_id, role, status").eq("id", u.user.id).maybeSingle();
    if (!prof || prof.role !== "gestor" || prof.status !== "ativo") return json({ erro: "Somente o gestor pode gerar os avatares." }, 403);
    const b = await req.json().catch(() => ({}));
    const bid = String(b.barber_id || "").slice(0, 60), cid = prof.company_id;
    const { data: barber } = await db.from("barbers").select("id, name, photo").eq("company_id", cid).eq("id", bid).maybeSingle();
    if (!barber) return json({ erro: "Profissional não encontrado." }, 404);
    if (!barber.photo) return json({ erro: "Coloque uma foto no cadastro do profissional antes." }, 400);
    const { data: gp } = await db.from("game_perfis").select("avatar_ok").eq("company_id", cid).eq("barber_id", bid).maybeSingle();
    if (!gp?.avatar_ok) return json({ erro: "Marque antes que o profissional autorizou usar a foto." }, 400);
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return json({ erro: "A geração de avatares ainda não foi configurada (falta a chave do serviço de imagens no servidor)." }, 503);
    // Foto do cadastro (URL pública do armazenamento ou imagem embutida).
    let foto: Blob;
    if (String(barber.photo).startsWith("data:")) { const [h, d] = String(barber.photo).split(","); foto = new Blob([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], { type: (h.match(/data:([^;]+)/) || [])[1] || "image/jpeg" }); }
    else { const r = await fetch(barber.photo); if (!r.ok) return json({ erro: "Não consegui abrir a foto do cadastro." }, 400); foto = await r.blob(); }
    // Modelos de imagem em ordem de preferência (se um sair do ar, tenta o próximo).
    const modelos = [Deno.env.get("OPENAI_IMAGE_MODEL"), "gpt-image-2", "gpt-image-1.5", "chatgpt-image-latest", "gpt-image-1"].filter(Boolean) as string[];
    let ai: Response | null = null, aj: any = {};
    for (const modelo of [...new Set(modelos)]) {
      const fd = new FormData();
      fd.append("model", modelo);
      fd.append("image", new File([foto], "foto." + (foto.type.includes("png") ? "png" : foto.type.includes("webp") ? "webp" : "jpg"), { type: foto.type || "image/jpeg" }));
      fd.append("prompt", PROMPT);
      fd.append("size", "1024x1024");
      fd.append("quality", "medium");
      ai = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: "Bearer " + key }, body: fd });
      aj = await ai.json().catch(() => ({}));
      if (ai.ok || !/does not exist|not found|invalid_value|model_not_found/i.test(String(aj?.error?.message || aj?.error?.code || ""))) break;
    }
    if (!ai) return json({ erro: "Sem modelo de imagem disponível." }, 502);
    if (!ai.ok || !aj?.data?.[0]?.b64_json) return json({ erro: "O serviço de imagens não gerou o avatar: " + (aj?.error?.message || `erro ${ai.status}`) }, 502);
    const png = Uint8Array.from(atob(aj.data[0].b64_json), (c) => c.charCodeAt(0));
    const path = `${cid}/game-${bid.replace(/[^a-zA-Z0-9_-]/g, "")}-${Date.now()}.png`;
    const up = await db.storage.from("fotos").upload(path, png, { contentType: "image/png", upsert: false });
    if (up.error) return json({ erro: "Não consegui guardar o avatar: " + up.error.message }, 500);
    const url = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/fotos/${path}`;
    const { data: row, error } = await db.from("game_perfis").upsert({ company_id: cid, barber_id: bid, avatar_url: url, avatar_ok: true, avatar_em: new Date().toISOString() }, { onConflict: "company_id,barber_id" }).select().single();
    if (error) return json({ erro: error.message }, 500);
    return json(row);
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
