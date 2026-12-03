/* The coach key is a secret set in Cloudflare (COACH_KEY). Uploads and library changes need it. */
const coachOk = (request, env) => {
  const k = request.headers.get("X-Coach-Key") || "", s = env.COACH_KEY || "";
  if (!s || k.length !== s.length) return false;
  let d = 0; for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ k.charCodeAt(i);
  return d === 0;
};
const deny = () => Response.json({ error: "Wrong or missing coach key" }, { status: 401 });
/* GET /api/media/<path> streams a clip or thumbnail from R2, with byte ranges so video can seek.
   DELETE /api/media/<path> removes one, coach key required. Only clips/ and thumbs/ are reachable here. */
const pathOf = params => { const p = [].concat(params.path || []).join("/"); return /^(clips|thumbs)\/[A-Za-z0-9-]+\.[a-z0-9]{1,5}$/.test(p) ? p : ""; };
export async function onRequestGet({ request, env, params }) {
  const key = pathOf(params); if (!key || !env.MEDIA) return new Response("Not found", { status: 404 });
  let obj;
  try { obj = await env.MEDIA.get(key, { range: request.headers, onlyIf: request.headers }); }
  catch (e) { obj = await env.MEDIA.get(key); }
  if (obj === null) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers); headers.set("etag", obj.httpEtag); headers.set("accept-ranges", "bytes");
  if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });
  let status = 200;
  const r = obj.range;
  if (r && request.headers.has("range")) {
    let off, len;
    if ("suffix" in r && r.suffix != null) { len = Math.min(r.suffix, obj.size); off = obj.size - len; }
    else { off = r.offset || 0; len = r.length != null ? r.length : obj.size - off; }
    headers.set("content-range", "bytes " + off + "-" + (off + len - 1) + "/" + obj.size); headers.set("content-length", String(len)); status = 206;
  } else headers.set("content-length", String(obj.size));
  return new Response(obj.body, { status, headers });
}
export async function onRequestDelete({ request, env, params }) {
  if (!coachOk(request, env)) return deny();
  const key = pathOf(params); if (!key || !env.MEDIA) return new Response("Not found", { status: 404 });
  await env.MEDIA.delete(key); return Response.json({ ok: true });
}
