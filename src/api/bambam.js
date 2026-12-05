/* Bam Bam, the live intake host. LemonSlice renders and voices him in a Daily room; Claude reads the conversation
   and fills in the intake answers as the client talks.
   Needs the LEMONSLICE_API_KEY secret. LEMONSLICE_AGENT_ID picks the avatar, and the Bam Bam agent is the default.
   Reading the answers uses Claude (see claude() in ai.js): the fast model, through the key or Cloudflare. */
import { json, body, fail } from './_lib.js';
import { claude } from './ai.js';

const LS = 'https://lemonslice.com/api';
const AGENT = 'agent_d874611bef322294';
const ipOf = request => request.headers.get('cf-connecting-ip') || 'unknown';

/* a small per visitor limit, kept in the shared table, so a stranger can't run up the LemonSlice bill */
async function allowed(env, key, max, windowMs) {
  const k = 'rl:' + key, now = Date.now();
  const r = await env.DB.prepare('SELECT data FROM shared WHERE k = ?').bind(k).first();
  let s = { n: 0, t: now }; try { if (r) s = JSON.parse(r.data); } catch (e) {}
  if (now - s.t > windowMs) s = { n: 0, t: now };
  if (s.n >= max) return false;
  s.n++;
  await env.DB.prepare('INSERT INTO shared (k, data, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(k, JSON.stringify(s), new Date().toISOString()).run();
  return true;
}

/** Start a consultation: creates the LemonSlice room Bam Bam joins. */
export async function room({ request, env }) {
  if (!env.LEMONSLICE_API_KEY) return json({ error: 'Bam Bam is not switched on yet. Fill it out on your own for now.' }, 503);
  try { await body(request, 4000); } catch (e) { return fail(e); }
  /* the daily welcome is a short one way call, so it gets its own, looser limit */
  const welcome = new URL(request.url).searchParams.get('for') === 'welcome';
  if (!(await allowed(env, (welcome ? 'bb-wel:' : 'bb-room:') + ipOf(request), welcome ? 12 : 4, 3600e3))) return json({ error: 'Bam Bam needs a breather. Try again in a little while, or fill it out on your own.' }, 429);
  const agent = env.LEMONSLICE_AGENT_ID || AGENT;
  for (const path of ['/liveai/rooms', '/rooms']) {
    let r;
    try { r = await fetch(LS + path, { method: 'POST', headers: { 'X-API-Key': env.LEMONSLICE_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ agent_id: agent }) }); }
    catch (e) { return json({ error: 'Could not reach Bam Bam. Try again.' }, 502); }
    if (r.status === 404 && path === '/liveai/rooms') continue;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: r.status === 402 ? 'Bam Bam is out of minutes. Fill it out on your own for now.' : 'Could not start the consultation. Try again.' }, 502);
    if (!j.room_url) return json({ error: 'Could not start the consultation. Try again.' }, 502);
    return json({ room_url: j.room_url, token: j.token || null, session_id: j.session_id || null });
  }
  return json({ error: 'Could not start the consultation. Try again.' }, 502);
}

/* ---------- reading the conversation into intake answers ---------- */
const GOALS = ['strength', 'muscle', 'fatloss', 'hybrid', 'health'];
const CHOICES = {
  goal: GOALS, work: ['Mostly sitting', 'Mixed', 'On my feet'], food: ['Cooks most meals', 'Mix of both', 'Eats out most days'],
  exp: ['New to training', '1 to 3 years', 'More than 3 years'], days: ['3', '4', '5', '6'], times: ['Early morning', 'Midday', 'Evening'],
  diet: ['none', 'pescatarian', 'vegetarian', 'vegan']
};
const AREAS = ['Lower back', 'Neck', 'Shoulder', 'Elbow or wrist', 'Hip', 'Knee', 'Ankle or foot'];
const NUMS = { sleep: [2, 14], stress: [1, 10], alcohol: [0, 60], water: [0, 30] };
const TEXTS = ['success', 'event', 'why', 'injNote', 'meds', 'likes', 'dislikes'];
/* the same lists as the nutrition form (js/nutrition.js) */
const ALLERGENS = { d: 'Dairy', e: 'Eggs', g: 'Gluten', n: 'Tree nuts', p: 'Peanuts', y: 'Soy', f: 'Fish', s: 'Shellfish' };
const NHEALTH = { ed: 'a history of an eating disorder', preg: 'pregnant or breastfeeding', diab: 'diabetes', kidney: 'kidney disease', glp1: 'taking a GLP-1 medication such as Ozempic, Wegovy, Mounjaro or Zepbound', other: 'another condition that needs a medical diet' };
const SYSTEM = `You read a live intake conversation between Bam Bam, the W Legends host, and a new client, and pull out the client's answers.
Only record what the client actually said. Never guess. Leave out any field the client has not answered yet.
Reply with only JSON, no prose, using any of these keys:
goal: one of "strength" (get stronger), "muscle" (build muscle), "fatloss" (lose body fat), "hybrid" (hybrid, HYROX or endurance), "health" (feel better and move well)
success: what a win looks like in 12 weeks, in their words, one or two short sentences
event: an event they are training for with its date, or "" if they said none
why: why they are starting now
parq: an object with any of the keys "0" to "5" set to 1 for yes or 0 for no, for these questions: 0 heart condition or high blood pressure, 1 chest pain, 2 dizziness or losing consciousness in the last 12 months, 3 another chronic condition such as diabetes or a lung condition, 4 prescribed medication for a chronic condition, 5 told by a doctor to only do medically supervised activity
injuries: a list of body areas with current pain or past injuries, only from ${AREAS.map(a => `"${a}"`).join(', ')}, or [] if they said none
injNote: what happened with any pain or injury, in their words, or "" if none
meds: medications or supplements, or "" if none
sleep: hours a night, a number
stress: 1 to 10
work: one of "Mostly sitting", "Mixed", "On my feet"
food: one of "Cooks most meals", "Mix of both", "Eats out most days"
alcohol: drinks a week, a number
water: glasses of water a day, a number
exp: one of "New to training", "1 to 3 years", "More than 3 years"
days: one of "3", "4", "5", "6"
times: one of "Early morning", "Midday", "Evening"
likes: what they love and hate in training
diet: one of "none" (no restrictions), "pescatarian", "vegetarian", "vegan"
allergies: a list of food allergies or intolerances, only from ${Object.entries(ALLERGENS).map(([k, v]) => `"${k}" (${v})`).join(', ')}, or [] if they said none
dislikes: foods they won't eat, or "" if none
nhealth: the nutrition health screen, a list from ${Object.entries(NHEALTH).map(([k, v]) => `"${k}" (${v})`).join(', ')}, or [] if they said none of these apply. Leave it out until they have answered that question
Write text in plain sentences with no dashes. If they corrected an earlier answer, use the latest one.`;

function clean(o) {
  const out = {}; if (!o || typeof o !== 'object') return out;
  const str = v => String(v ?? '').replace(/\s*[—–]\s*|\s+-\s+/g, ', ').replace(/\s+/g, ' ').trim().slice(0, 500);
  for (const [k, list] of Object.entries(CHOICES)) if (o[k] != null && list.includes(String(o[k]))) out[k] = String(o[k]);
  for (const [k, [lo, hi]] of Object.entries(NUMS)) { const v = Number(o[k]); if (o[k] !== '' && o[k] != null && isFinite(v) && v >= lo && v <= hi) out[k] = String(Math.round(v * 2) / 2); }
  for (const k of TEXTS) if (typeof o[k] === 'string') out[k] = str(o[k]);
  if (Array.isArray(o.allergies)) out.allergies = [...new Set(o.allergies.map(String).filter(a => a in ALLERGENS))];
  if (Array.isArray(o.nhealth)) out.nhealth = [...new Set(o.nhealth.map(String).filter(a => a in NHEALTH))];
  if (Array.isArray(o.injuries)) out.injuries = [...new Set(o.injuries.filter(a => AREAS.includes(a)))];
  if (o.parq && typeof o.parq === 'object') { out.parq = {}; for (let i = 0; i < 6; i++) { const v = o.parq[i] ?? o.parq[String(i)]; if (v === 0 || v === 1 || v === true || v === false) out.parq[i] = v ? 1 : 0; } }
  return out;
}

/** Read the conversation so far and return the answers it holds. */
export async function extract({ request, env }) {
  if (!env.ANTHROPIC_API_KEY && !env.AI) return json({ error: 'Reading answers needs the ANTHROPIC_API_KEY secret.' }, 503);
  let b; try { b = await body(request, 80000); } catch (e) { return fail(e); }
  if (!(await allowed(env, 'bb-read:' + ipOf(request), 150, 3600e3))) return json({ error: 'Too many requests' }, 429);
  const lines = (Array.isArray(b.transcript) ? b.transcript : []).slice(-160)
    .map(m => `${m && m.who === 'you' ? 'CLIENT' : 'BAM BAM'}: ${String((m && m.text) || '').slice(0, 800)}`).join('\n');
  if (!lines.trim()) return json({ answers: {} });
  const user = `CLIENT FIRST NAME: ${String(b.name || '').slice(0, 60)}\n\nCONVERSATION:\n${lines}`;
  let t = '';
  try { t = await claude(env, SYSTEM, user, 1500, true); }
  catch (e) { return json({ error: 'Could not read the answers.', detail: String((e && e.error) || e).slice(0, 200) }, 502); }
  const m = t.match(/\{[\s\S]*\}/);
  let o = null; try { o = m && JSON.parse(m[0]); } catch (e) {}
  return json({ answers: clean(o) });
}
