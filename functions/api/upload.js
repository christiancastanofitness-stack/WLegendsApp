/* The coach key is a secret set in Cloudflare (COACH_KEY). Uploads and library changes need it. */
const coachOk = (request, env) => {
  const k = request.headers.get("X-Coach-Key") || "", s = env.COACH_KEY || "";
  if (!s || k.length !== s.length) return false;
  let d = 0; for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ k.charCodeAt(i);
  return d === 0;
};
const deny = () => Response.json({ error: "Wrong or missing coach key" }, { status: 401 });
/* POST /api/upload?kind=clips|thumbs with the file as the body. Stores it in R2 under a random name and returns its path. */
const MAX = 100 * 1024 * 1024;
const TYPES = { clips: /^video\/[a-z0-9.+-]+$/, thumbs: /^image\/(jpeg|png|webp)$/ };
const EXT = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-m4v": "m4v", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export async function onRequestPost({ request, env }) {
  if (!coachOk(request, env)) return deny();
  if (!env.MEDIA) return Response.json({ error: "Storage is not connected" }, { status: 503 });
  const kind = new URL(request.url).searchParams.get("kind") === "thumbs" ? "thumbs" : "clips";
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!TYPES[kind].test(type)) return Response.json({ error: "That file type is not allowed here" }, { status: 415 });
  const size = +request.headers.get("content-length") || 0;
  if (!size) return Response.json({ error: "Empty upload" }, { status: 411 });
  if (size > MAX) return Response.json({ error: "Over 100 MB" }, { status: 413 });
  const path = kind + "/" + crypto.randomUUID() + "." + (EXT[type] || "bin");
  await env.MEDIA.put(path, request.body, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
  return Response.json({ path, size });
}
