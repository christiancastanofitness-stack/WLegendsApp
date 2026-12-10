/* The week in review PDF, from the server.
   GET /api/review?week=YYYY-MM-DD[&client=id]  a signed in client gets their own week; a coach can ask for any client
   GET /api/review/<link code>                 the link sent by text: no sign in, good for 30 days, one client and one week
   weekly(env)                                 runs Sunday evening: texts every client who opted in a link to their week
   Texts go out through Twilio once TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM (a phone number or a
   Messaging Service SID starting MG) are set as secrets. Until then weekly() only records who it would have texted. */
import { json, deny, currentUser } from './_lib.js';
import { buildWeekReview, renderWeekReview, mondayOf } from '../../public/js/week-review.mjs';

const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const enc = new TextEncoder();
const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const LINK_DAYS = 30;

async function font(env) { const r = await env.ASSETS.fetch(new Request('https://assets.local/fonts/anton-review.ttf')); return new Uint8Array(await r.arrayBuffer()); }
async function clientById(env, id) { const r = await env.DB.prepare('SELECT data FROM clients WHERE id = ?').bind(id).first(); return r ? parse(r.data) : null; }
/** The week a review covers by default: the one ending today on Sunday, otherwise the week just finished. */
export const reviewWeek = (d = today()) => { const mon = mondayOf(d), sunday = new Date(d + 'T12:00:00Z').getUTCDay() === 0; if (sunday) return mon; const t = new Date(mon + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - 7); return t.toISOString().slice(0, 10); };

async function pdfFor(env, c, week) {
  const s = buildWeekReview(c, week, today()), bytes = renderWeekReview(s, await font(env));
  const name = `W Legends week in review ${s.from}.pdf`;
  return new Response(bytes, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${name}"`, 'cache-control': 'private, no-store' } });
}

/* the link code signs the client and the week, so a texted link opens only that one review */
async function signer(env) {
  const secret = env.REVIEW_SECRET || env.COACH_KEY; if (!secret) return null;
  return crypto.subtle.importKey('raw', enc.encode('week-review:' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
async function linkCode(env, id, week) {
  const k = await signer(env); if (!k) return null;
  const body = `${id}.${week}`, sig = b64url((await crypto.subtle.sign('HMAC', k, enc.encode(body))).slice(0, 18));
  return `${b64url(enc.encode(body))}.${sig}`;
}
async function readCode(env, code) {
  const [b, sig] = String(code || '').split('.'); if (!b || !sig) return null;
  let body; try { body = atob(b.replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return null; }
  const m = /^(u_[a-z0-9]{6,40})\.(\d{4}-\d{2}-\d{2})$/.exec(body); if (!m) return null;
  const want = await linkCode(env, m[1], m[2]); if (!want || want.split('.')[1] !== sig) return null;
  if (Date.parse(today()) - Date.parse(m[2]) > (LINK_DAYS + 7) * 864e5) return null;
  return { id: m[1], week: m[2] };
}

export async function get({ request, env, params }) {
  if (params.code) {
    const r = await readCode(env, params.code); if (!r) return new Response('This link has expired. Open the W Legends app to download your week in review.', { status: 404 });
    const c = await clientById(env, r.id); return c ? pdfFor(env, c, r.week) : new Response('Not found', { status: 404 });
  }
  const u = await currentUser(request, env); if (!u) return deny();
  const url = new URL(request.url), week = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('week') || '') ? url.searchParams.get('week') : reviewWeek();
  const id = u.role === 'coach' ? url.searchParams.get('client') || '' : u.id; if (!id) return json({ error: 'Say which client' }, 400);
  const c = await clientById(env, id); if (!c) return json({ error: 'No such client' }, 404);
  return pdfFor(env, c, week);
}

/** A US number typed any way, as +1XXXXXXXXXX. Numbers already starting with + are kept. */
export const phoneOf = v => { const s = String(v || '').trim(), d = s.replace(/\D/g, ''); if (s.startsWith('+') && d.length >= 10 && d.length <= 15) return '+' + d; if (d.length === 10) return '+1' + d; if (d.length === 11 && d[0] === '1') return '+' + d; return ''; };

async function text(env, to, body) {
  const from = env.TWILIO_FROM || '', form = new URLSearchParams({ To: to, Body: body });
  form.set(from.startsWith('MG') ? 'MessagingServiceSid' : 'From', from);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST', body: form, headers: { authorization: 'Basic ' + btoa(env.TWILIO_ACCOUNT_SID + ':' + env.TWILIO_AUTH_TOKEN), 'content-type': 'application/x-www-form-urlencoded' } });
  return r.ok ? 'sent' : 'failed ' + r.status;
}

/** Sunday evening: text each opted in client who trained or had training planned this week a link to their review. */
export async function weekly(env, origin) {
  const week = reviewWeek(), ready = !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM), log = [];
  const base = origin || env.APP_URL || 'https://wlegendsapp.christiancastanofitness.workers.dev';
  const { results } = await env.DB.prepare('SELECT data FROM clients').all();
  for (const row of results) {
    const c = parse(row.data); if (!c || !c.id) continue;
    const to = phoneOf(c.phone); if (!to || !c.textReview) continue;
    const s = buildWeekReview(c, week, today()); if (!s.stats.planned && !s.stats.done) continue;
    const code = await linkCode(env, c.id, week); if (!code) { log.push({ id: c.id, status: 'no signing secret' }); continue; }
    const name = String(c.name || '').trim().split(/\s+/)[0], link = `${base}/api/review/${code}`;
    const body = `W Legends: ${name}, your week in review is ready. ${s.stats.done} of ${s.stats.planned} workouts done. ${link} Reply STOP to opt out.`;
    log.push({ id: c.id, status: ready ? await text(env, to, body).catch(() => 'failed') : 'waiting for Twilio' });
  }
  await env.DB.prepare('INSERT INTO shared (k, data, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET data = excluded.data, updated = excluded.updated')
    .bind('reviewtexts', JSON.stringify({ week, at: new Date().toISOString(), log }), new Date().toISOString()).run();
  return log;
}
