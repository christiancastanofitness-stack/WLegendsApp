/* POST /api/call/room {coach}: a signed in client starts a video call with the AI version of a coach.
   LemonSlice renders the coach in a Daily room, like Bam Bam. The coach picks each avatar's agent ID in the app
   (shared "calls"). The key is the LEMONSLICE_API_KEY secret, or LEMONSLICE_API_KEY_MATT / _CHRISTIAN / _BAMBAM when that
   coach's avatar lives in a different LemonSlice account. */
import { json, body, fail, currentUser, deny } from './_lib.js';
import { allowed } from './bambam.js';

const LS = 'https://lemonslice.com/api';
const COACHES = ['christian', 'matt', 'bambam'];
export async function room({ request, env }) {
  const u = await currentUser(request, env); if (!u) return deny();
  let b; try { b = await body(request, 2000); } catch (e) { return fail(e); }
  const coach = String(b && b.coach || '').toLowerCase(); if (!COACHES.includes(coach)) return json({ error: 'Pick a coach to call.' }, 400);
  const key = env['LEMONSLICE_API_KEY_' + coach.toUpperCase()] || env.LEMONSLICE_API_KEY;
  const r0 = await env.DB.prepare('SELECT data FROM shared WHERE k = ?').bind('calls').first();
  let cfg = {}; try { cfg = r0 ? JSON.parse(r0.data) || {} : {}; } catch (e) {}
  const agent = cfg[coach] && /^agent_[A-Za-z0-9]+$/.test(cfg[coach].agent || '') ? cfg[coach].agent : '';
  if (!key || !agent) return json({ error: 'Video calls with this coach aren\'t switched on yet.' }, 503);
  if (!(await allowed(env, 'call:' + u.id, 6, 3600e3))) return json({ error: 'That is a lot of calls this hour. Try again in a little while, or message your coach.' }, 429);
  for (const path of ['/liveai/rooms', '/rooms']) {
    let r;
    try { r = await fetch(LS + path, { method: 'POST', headers: { 'X-API-Key': key, 'content-type': 'application/json' }, body: JSON.stringify({ agent_id: agent }) }); }
    catch (e) { return json({ error: 'Could not reach the call. Try again.' }, 502); }
    if (r.status === 404 && path === '/liveai/rooms') continue;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: r.status === 402 ? 'Video calls are out of minutes right now. Message your coach instead.' : 'Could not start the call. Try again.' }, 502);
    if (!j.room_url) return json({ error: 'Could not start the call. Try again.' }, 502);
    return json({ room_url: j.room_url, token: j.token || null });
  }
  return json({ error: 'Could not start the call. Try again.' }, 502);
}
