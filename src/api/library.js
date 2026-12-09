import { coachOk, deny } from './_lib.js';
/* The exercise library, demo video pointers and workout templates, kept as one JSON file in R2.
   GET is open so clients see the videos. PUT needs the coach key. */
const KEY = "data/library.json";
export async function onRequestGet({ env }) {
  const o = env.MEDIA ? await env.MEDIA.get(KEY) : null;
  return new Response(o ? o.body : "{}", { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
export async function onRequestPut({ request, env }) {
  if (!(await coachOk(request, env))) return deny();
  if (!env.MEDIA) return Response.json({ error: "Storage is not connected" }, { status: 503 });
  const text = await request.text();
  if (text.length > 4 * 1024 * 1024) return Response.json({ error: "Library is too large" }, { status: 413 });
  let j; try { j = JSON.parse(text); if (!j || typeof j !== "object" || Array.isArray(j)) throw 0; } catch (e) { return Response.json({ error: "Not a library" }, { status: 400 }); }
  /* exercises a coach's AI added (src "ai") after this screen loaded the library are kept, not saved over */
  let out = text;
  try { const o = await env.MEDIA.get(KEY), prev = o ? JSON.parse(await o.text()) : null;
    if (prev && prev.aiAt && String(j.aiAt || "") < prev.aiAt) {
      const have = new Set((j.custom || []).map(c => c && (c.id || c.name))), hidden = j.hidden || {};
      for (const c of prev.custom || []) if (c && c.src === "ai" && !have.has(c.id || c.name) && !hidden[c.id]) (j.custom = j.custom || []).unshift(c);
      j.aiAt = prev.aiAt; out = JSON.stringify(j);
    } } catch (e) {}
  await env.MEDIA.put(KEY, out, { httpMetadata: { contentType: "application/json" } });
  return Response.json({ ok: true });
}
