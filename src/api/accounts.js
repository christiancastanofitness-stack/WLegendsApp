/* Sign up, sign in, sign out, who am I, and email checks. */
import { json, deny, hashPassword, checkPassword, isCoach, newSession, sessionCookie, currentUser, tokenOf, sha, body, fail } from './_lib.js';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const me = (u, env) => ({ id: u.id, email: u.email, name: u.name, role: isCoach(env, u.email) ? 'coach' : 'client' });
export async function signup({ request, env }) {
  let b; try { b = await body(request, 4000); } catch (e) { return fail(e); }
  const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').trim().slice(0, 60), pw = String(b.password || '');
  if (!EMAIL.test(email) || email.length > 120) return json({ error: 'Enter a valid email' }, 400);
  if (!name) return json({ error: 'Enter your name' }, 400);
  if (pw.length < 8 || pw.length > 200) return json({ error: 'Use a password of 8 characters or more' }, 400);
  if (await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) return json({ error: 'That email already has a profile. Sign in instead.' }, 409);
  const u = { id: 'u_' + crypto.randomUUID().replace(/-/g, '').slice(0, 20), email, name };
  await env.DB.prepare('INSERT INTO users (id, email, name, hash, role, created) VALUES (?, ?, ?, ?, ?, ?)').bind(u.id, email, name, await hashPassword(pw, env), isCoach(env, email) ? 'coach' : 'client', new Date().toISOString()).run();
  return json({ me: me(u, env) }, 200, { 'set-cookie': await newSession(env, u.id) });
}
export async function login({ request, env }) {
  let b; try { b = await body(request, 4000); } catch (e) { return fail(e); }
  const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
  const u = await env.DB.prepare('SELECT id, email, name, hash FROM users WHERE email = ?').bind(email).first();
  if (!u || !(await checkPassword(pw, u.hash))) return json({ error: "That email and password don't match." }, 401);
  return json({ me: me(u, env) }, 200, { 'set-cookie': await newSession(env, u.id) });
}
export async function logout({ request, env }) {
  const t = tokenOf(request); if (t) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha(t)).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
}
export async function whoami({ request, env }) { const u = await currentUser(request, env); return u ? json({ me: u }) : deny(); }
export async function checkEmail({ request, env }) {
  let b; try { b = await body(request, 1000); } catch (e) { return fail(e); }
  const email = String(b.email || '').trim().toLowerCase(); if (!EMAIL.test(email)) return json({ error: 'Enter a valid email' }, 400);
  const exists = !!(await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first());
  return json({ exists, coach: isCoach(env, email) });
}
