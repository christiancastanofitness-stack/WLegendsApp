/* Shared helpers for the W Legends server: accounts, sessions and coach checks.
   Passwords are stored as PBKDF2 SHA-256 hashes with a random salt. Sessions are random tokens in an HttpOnly cookie;
   the database keeps only a SHA-256 of each token. Coaches are the emails listed in COACH_EMAILS. */
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = h => new Uint8Array((h.match(/../g) || []).map(x => parseInt(x, 16)));
export const json = (o, status = 200, headers = {}) => Response.json(o, { status, headers: { 'cache-control': 'no-store', ...headers } });
export const deny = () => json({ error: 'Not allowed' }, 401);
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function derive(pw, salt, it) { const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']); return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, 256)); }
export async function hashPassword(pw, env) { const it = Math.min(100000, +env.HASH_ITERATIONS || 100000), salt = crypto.getRandomValues(new Uint8Array(16)); return `pbkdf2$${it}$${hex(salt)}$${hex(await derive(pw, salt, it))}`; }
export async function checkPassword(pw, stored) {
  const [kind, it, s, h] = String(stored).split('$'); if (kind !== 'pbkdf2') return false;
  const got = await derive(pw, unhex(s), +it), want = unhex(h); if (got.length !== want.length) return false;
  let d = 0; for (let i = 0; i < got.length; i++) d |= got[i] ^ want[i]; return d === 0;
}
export const isCoach = (env, email) => String(env.COACH_EMAILS || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean).includes(String(email).toLowerCase());
const DAYS = 30;
export const sessionCookie = (v, age) => `wl_s=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export async function newSession(env, userId) {
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(Date.now()).run();
  await env.DB.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)').bind(await sha(raw), userId, Date.now() + DAYS * 864e5).run();
  return sessionCookie(raw, DAYS * 86400);
}
export const tokenOf = request => { const m = /(?:^|;\s*)wl_s=([a-f0-9]{64})/.exec(request.headers.get('cookie') || ''); return m ? m[1] : ''; };
/** The signed in person, or null. role is worked out from COACH_EMAILS every time, so adding a coach needs no database change. */
export async function currentUser(request, env) {
  const t = tokenOf(request); if (!t || !env.DB) return null;
  const r = await env.DB.prepare('SELECT u.id, u.email, u.name, s.expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').bind(await sha(t)).first();
  if (!r || r.expires < Date.now()) return null;
  return { id: r.id, email: r.email, name: r.name, role: isCoach(env, r.email) ? 'coach' : 'client' };
}
const keyOk = (request, env) => {
  const k = request.headers.get('X-Coach-Key') || '', s = env.COACH_KEY || '';
  if (!s || k.length !== s.length) return false;
  let d = 0; for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ k.charCodeAt(i); return d === 0;
};
/** A coach is either someone holding the coach key or a signed in coach account. */
export async function coachOk(request, env) { if (keyOk(request, env)) return true; const u = await currentUser(request, env); return !!u && u.role === 'coach'; }
/** Writes must come from the app's own pages and carry JSON. */
export const sameOrigin = request => { const o = request.headers.get('origin'); return !o || o === new URL(request.url).origin; };
export async function body(request, max = 2e6) {
  if (!sameOrigin(request)) throw 403;
  const t = await request.text(); if (t.length > max) throw 413;
  try { const j = JSON.parse(t); if (!j || typeof j !== 'object' || Array.isArray(j)) throw 0; return j; } catch (e) { throw 400; }
}
export const fail = e => typeof e === 'number' ? json({ error: { 400: 'Bad request', 403: 'Not allowed', 413: 'Too large' }[e] || 'Error' }, e) : json({ error: 'Server error' }, 500);
