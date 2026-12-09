/* Client records and the coach's shared data (events, photo wall, recipes, supplements).
   A client reads and writes only their own record. A coach reads every record and writes any of them. */
import { json, deny, currentUser, body, fail } from './_lib.js';
const SHARED = ['events', 'gallery', 'recipes', 'supps', 'calls'];
const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };
async function shared(env) { const { results } = await env.DB.prepare('SELECT k, data FROM shared').all(); const o = {}; for (const r of results) if (SHARED.includes(r.k)) o[r.k] = parse(r.data); return o; }
export async function state({ request, env }) {
  const u = await currentUser(request, env); if (!u) return deny();
  if (u.role === 'coach') { const { results } = await env.DB.prepare('SELECT data FROM clients ORDER BY updated DESC').all(); return json({ me: u, clients: results.map(r => parse(r.data)).filter(Boolean), shared: await shared(env) }); }
  const r = await env.DB.prepare('SELECT data FROM clients WHERE id = ?').bind(u.id).first();
  return json({ me: u, client: r ? parse(r.data) : null, shared: await shared(env) });
}
export async function putClient({ request, env, params }) {
  const u = await currentUser(request, env); if (!u) return deny();
  const id = String(params.id || ''); if (!/^u_[a-z0-9]{6,40}$/.test(id)) return json({ error: 'Bad id' }, 400);
  if (u.role !== 'coach' && id !== u.id) return deny();
  if (u.role === 'coach' && !(await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(id).first())) return json({ error: 'No such client' }, 404);
  let rec; try { rec = await body(request, 1.8e6); } catch (e) { return fail(e); }
  rec.id = id; delete rec.pass;
  /* keep what an AI logged (src "ai") even if a screen with an older copy saves over it */
  const old = await env.DB.prepare('SELECT data FROM clients WHERE id = ?').bind(id).first(), prev = old ? parse(old.data) : null;
  if (prev) for (const k of ['workouts', 'notes']) { const have = new Set((rec[k] || []).map(x => x && x.id).filter(Boolean)), gone = new Set(rec.aiGone || []); for (const x of prev[k] || []) if (x && x.src === 'ai' && !have.has(x.id) && !gone.has(x.id)) (rec[k] = rec[k] || []).push(x); }
  /* a program the coach's AI put on the account wins over a screen that loaded before it arrived */
  if (prev && prev.program && prev.program.aiAt && String(rec.aiSeen || '') < prev.program.aiAt && (!rec.program || rec.program.aiAt !== prev.program.aiAt)) { rec.program = prev.program; }
  await env.DB.prepare('INSERT INTO clients (id, data, updated) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(id, JSON.stringify(rec), new Date().toISOString()).run();
  return json({ ok: true });
}
export async function putShared({ request, env }) {
  const u = await currentUser(request, env); if (!u || u.role !== 'coach') return deny();
  let b; try { b = await body(request, 1.8e6); } catch (e) { return fail(e); }
  const now = new Date().toISOString();
  for (const k of Object.keys(b)) if (SHARED.includes(k)) await env.DB.prepare('INSERT INTO shared (k, data, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(k, JSON.stringify(b[k]), now).run();
  return json({ ok: true });
}
