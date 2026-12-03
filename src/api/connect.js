/* Access codes that let a coach's AI (Muse, Claude) reach the app through /mcp/<code>.
   The code is shown once. The database keeps only a SHA-256 of it. */
import { json, deny, currentUser, sha, body, fail } from './_lib.js';
export async function tokens({ request, env }) {
  const u = await currentUser(request, env); if (!u || u.role !== 'coach') return deny();
  if (request.method === 'GET') { const { results } = await env.DB.prepare('SELECT substr(token, 1, 8) AS id, label, created, last_used FROM api_tokens WHERE user_id = ? ORDER BY created DESC').bind(u.id).all(); return json({ tokens: results }); }
  let b; try { b = await body(request, 2000); } catch (e) { return fail(e); }
  if (request.method === 'DELETE') { await env.DB.prepare('DELETE FROM api_tokens WHERE user_id = ? AND substr(token, 1, 8) = ?').bind(u.id, String(b.id || '')).run(); return json({ ok: true }); }
  const raw = 'wl_' + [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT INTO api_tokens (token, user_id, label, created) VALUES (?, ?, ?, ?)').bind(await sha(raw), u.id, String(b.label || 'My AI').slice(0, 40), new Date().toISOString()).run();
  return json({ code: raw, url: new URL(request.url).origin + '/mcp/' + raw });
}
export async function coachFromCode(env, code) {
  if (!/^wl_[a-f0-9]{48}$/.test(code || '')) return null; const h = await sha(code);
  const r = await env.DB.prepare('SELECT u.id, u.name, u.email FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token = ?').bind(h).first();
  if (r) await env.DB.prepare('UPDATE api_tokens SET last_used = ? WHERE token = ?').bind(new Date().toISOString(), h).run();
  return r;
}
