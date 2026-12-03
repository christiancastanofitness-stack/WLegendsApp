/* The coach key is a secret set in Cloudflare (COACH_KEY). Uploads and library changes need it. */
const coachOk = (request, env) => {
  const k = request.headers.get("X-Coach-Key") || "", s = env.COACH_KEY || "";
  if (!s || k.length !== s.length) return false;
  let d = 0; for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ k.charCodeAt(i);
  return d === 0;
};
const deny = () => Response.json({ error: "Wrong or missing coach key" }, { status: 401 });
/* The exercise library, demo video pointers and workout templates, kept as one JSON file in R2.
   GET is open so clients see the videos. PUT needs the coach key. */
const KEY = "data/library.json";
export async function onRequestGet({ env }) {
  const o = env.MEDIA ? await env.MEDIA.get(KEY) : null;
  return new Response(o ? o.body : "{}", { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
export async function onRequestPut({ request, env }) {
  if (!coachOk(request, env)) return deny();
  if (!env.MEDIA) return Response.json({ error: "Storage is not connected" }, { status: 503 });
  const text = await request.text();
  if (text.length > 4 * 1024 * 1024) return Response.json({ error: "Library is too large" }, { status: 413 });
  try { const j = JSON.parse(text); if (!j || typeof j !== "object" || Array.isArray(j)) throw 0; } catch (e) { return Response.json({ error: "Not a library" }, { status: 400 }); }
  await env.MEDIA.put(KEY, text, { httpMetadata: { contentType: "application/json" } });
  return Response.json({ ok: true });
}
