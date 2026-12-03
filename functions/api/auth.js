/* The coach key is a secret set in Cloudflare (COACH_KEY). Uploads and library changes need it. */
const coachOk = (request, env) => {
  const k = request.headers.get("X-Coach-Key") || "", s = env.COACH_KEY || "";
  if (!s || k.length !== s.length) return false;
  let d = 0; for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ k.charCodeAt(i);
  return d === 0;
};
const deny = () => Response.json({ error: "Wrong or missing coach key" }, { status: 401 });
/* GET /api/auth: checks a coach key without changing anything. */
export const onRequestGet = ({ request, env }) => coachOk(request, env) ? Response.json({ ok: true }) : deny();
