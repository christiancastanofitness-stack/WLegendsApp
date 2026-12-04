/* Claude on the server: drafts programs from a coach's spoken request, and keeps what the coaches teach it.
   Uses the ANTHROPIC_API_KEY secret when set, otherwise Claude through Cloudflare's AI binding. AI_MODEL picks the model. */
import { json, deny, currentUser, coachOk, body, fail } from './_lib.js';
const MODEL = env => env.AI_MODEL || 'claude-sonnet-5-5';
const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };

/* ---------- what the coaches have taught it ---------- */
export async function getPrefs(env) { const r = await env.DB.prepare("SELECT data FROM shared WHERE k = 'ai_prefs'").first(); const p = (r && parse(r.data)) || {}; return { rules: String(p.rules || ''), learned: Array.isArray(p.learned) ? p.learned : [] }; }
async function setPrefs(env, p) { await env.DB.prepare("INSERT INTO shared (k, data, updated) VALUES ('ai_prefs', ?, ?) ON CONFLICT(k) DO UPDATE SET data = excluded.data, updated = excluded.updated").bind(JSON.stringify(p), new Date().toISOString()).run(); }
export async function prefs({ request, env }) {
  if (!(await coachOk(request, env))) return deny();
  if (request.method === 'GET') return json(await getPrefs(env));
  let b; try { b = await body(request, 20000); } catch (e) { return fail(e); }
  const p = await getPrefs(env);
  if (typeof b.rules === 'string') p.rules = b.rules.slice(0, 4000);
  if (Array.isArray(b.remove)) p.learned = p.learned.filter(x => !b.remove.includes(x.id));
  if (Array.isArray(b.learn)) {
    const who = (await currentUser(request, env)) || { name: 'Coach' }, d = new Date().toISOString().slice(0, 10);
    for (const line of b.learn.slice(0, 20)) { const t = String(line || '').trim().slice(0, 240); if (t && !p.learned.some(x => x.t === t)) p.learned.push({ id: crypto.randomUUID().slice(0, 8), d, by: who.name, t }); }
    p.learned = p.learned.slice(-80);
  }
  await setPrefs(env, p); return json(p);
}

/* ---------- a client, in a few lines ---------- */
export function summarize(c) {
  if (!c) return 'No client selected. Build a general program.';
  const q = c.intake || {}, a = c.assess && c.assess.last, out = [`Client: ${c.name}`];
  const keep = ['age', 'sex', 'height', 'goal', 'success', 'days', 'times', 'experience', 'work', 'likes', 'injuries', 'injuryNotes', 'equipment'];
  const intake = Object.fromEntries(keep.filter(k => q[k] != null && q[k] !== '' && !(Array.isArray(q[k]) && !q[k].length)).map(k => [k, q[k]]));
  out.push('Intake: ' + JSON.stringify(intake).slice(0, 1500));
  if ((q.parq || []).some(Boolean)) out.push('Health screen: answered yes to at least one PAR-Q question. Keep intensity conservative until cleared.');
  if (a) out.push('Latest assessment: ' + JSON.stringify(a).slice(0, 900));
  if (c.program && Array.isArray(c.program.days)) out.push('Current program "' + (c.program.name || '') + '": ' + c.program.days.map(d => (d.name || d.t || d.n) + ' [' + (d.items || []).map(i => i.ex + ' ' + (i.rx || '')).join('; ') + ']').join(' | ').slice(0, 2500));
  const w = (c.workouts || []).slice(-5); if (w.length) out.push('Recent sessions: ' + w.map(x => `${x.d} ${x.t}: ${String(x.x || '').slice(0, 200)}`).join(' | '));
  const n = (c.notes || []).slice(-3); if (n.length) out.push('Recent coach notes: ' + n.map(x => `${x.d}: ${String(x.x || '').slice(0, 200)}`).join(' | '));
  return out.join('\n');
}
export async function exerciseNames(env, origin) {
  let names = [];
  try { const t = await (await env.ASSETS.fetch(new Request(origin + '/js/exercise-data.js'))).text(); names = t.split('`')[1].trim().split('\n').map(l => l.split('|')[0]); } catch (e) {}
  try { const o = await env.MEDIA.get('data/library.json'); const L = o ? await o.json() : {}; const hidden = L.hidden || {}; for (const c of L.custom || []) if (c && (c.name || c.n)) names.unshift(String(c.name || c.n)); names = names.filter(n => !hidden[n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')]); } catch (e) {}
  return [...new Set(names)];
}
/* Claude, two ways. With the ANTHROPIC_API_KEY secret it calls Anthropic directly. Without it, it runs Claude through
   Cloudflare's AI binding: Claude when the account has AI Gateway credits, otherwise gpt-oss-120b hosted by Cloudflare,
   so every AI feature works with no extra key.
   WORKERS_AI_CLAUDE and WORKERS_AI_CLAUDE_FAST pick the Cloudflare models. */
const CF_MODEL = env => env.WORKERS_AI_CLAUDE || 'anthropic/claude-sonnet-4.6';
const CF_FAST = env => env.WORKERS_AI_CLAUDE_FAST || 'anthropic/claude-haiku-4.5';
export const aiReady = env => !!(env.ANTHROPIC_API_KEY || env.AI);
export async function claude(env, system, user, maxTokens = 8000, fast = false) {
  if (env.ANTHROPIC_API_KEY) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: fast ? (env.AI_FAST_MODEL || 'claude-haiku-5-5') : MODEL(env), max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw { status: 502, error: 'Claude did not answer: ' + ((j && j.error && j.error.message) || r.status) };
    return (j.content || []).filter(x => x.type === 'text').map(x => x.text).join('');
  }
  if (!env.AI) throw { status: 503, error: 'AI is not switched on. Add the AI binding or the ANTHROPIC_API_KEY secret in Cloudflare.' };
  /* Claude on Cloudflare needs prepaid AI Gateway credits. Without them, a model Cloudflare hosts itself takes over. */
  if (Date.now() > cfClaudeOffUntil) {
    try { return text(await env.AI.run(fast ? CF_FAST(env) : CF_MODEL(env), { max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }, { gateway: { id: env.AI_GATEWAY || 'default' } })); }
    catch (e) { cfClaudeOffUntil = Date.now() + 10 * 60e3; }
  }
  try { return text(await env.AI.run(env.WORKERS_AI_MODEL || '@cf/openai/gpt-oss-120b', { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: maxTokens })); }
  catch (e) { throw { status: 502, error: 'The AI did not answer: ' + String((e && e.message) || e).slice(0, 200) }; }
}
let cfClaudeOffUntil = 0;
/* the text out of any of the reply shapes Cloudflare returns: Anthropic messages, chat completions, responses, or plain */
function text(j) {
  if (typeof j === 'string') return j;
  if (!j) return '';
  if (Array.isArray(j.content)) return j.content.filter(x => x.type === 'text').map(x => x.text).join('');
  if (j.choices && j.choices[0]) return String((j.choices[0].message && j.choices[0].message.content) || j.choices[0].text || '');
  if (Array.isArray(j.output)) return j.output.filter(x => x.type === 'message').flatMap(x => x.content || []).map(c => c.text || '').join('');
  if (typeof j.response === 'string') return j.response;
  if (j.response && typeof j.response === 'object') return JSON.stringify(j.response);
  return JSON.stringify(j);
}
const PROGRAM_SYSTEM = `You are the programming assistant for W Legends, a luxury personal training studio in Los Angeles run by Christian Castano and Matt Tralli. Their style: functional movement, core strength, hypertrophy and variety. Equipment: full Technogym gym with barbells, dumbbells, kettlebells, cables, machines, landmine, sleds, rower, SkiErg, Skillrun treadmill.
A coach speaks a request out loud. Turn it into a program the coach will review and edit. Follow the request exactly where it is specific, and follow the house rules and learned preferences. Respect injuries and health flags.
Use exercise names from EXERCISE LIBRARY whenever one fits, spelled exactly. Only invent a name when nothing fits.
Reply with only JSON, no prose, in this shape:
{"name":"program name","summary":"two sentences on the plan, in the coach's voice, no dashes","workouts":[{"name":"Lower strength","mins":60,"note":"what this day is for","sections":["Warm-up","Main Work","Finisher","Cool-down"],
"items":[{"ex":"Back squat","section":"Main Work","group":null,"sets":[{"kind":"reps","v":"5","w":"","rest":150}],"rpe":8,"tempo":"","note":"cue the client sees"}],
"groups":{"A":{"rounds":3,"rest":90}}}]}
Rules for the JSON: kind is "reps", "time" (seconds) or "dist" (meters). v is a string like "8" or "8 to 10". w is a number in lb or "" to let the app suggest it. rest is seconds. One object in sets per set. For a superset or circuit give each exercise the same group letter and put that letter in groups with rounds and rest between rounds; give linked exercises one set row each. section must be one of that workout's sections, or null. Use no dashes in any text.`;
export async function draftProgram(env, origin, { text, client, mode }) {
  const P = await getPrefs(env), names = await exerciseNames(env, origin);
  const user = [`REQUEST (spoken by the coach): ${String(text).slice(0, 4000)}`, `WANTED: ${mode === 'workout' ? 'exactly one workout' : 'a full training week, one workout per training day'}`,
    summarize(client), P.rules ? 'HOUSE RULES:\n' + P.rules : '', P.learned.length ? 'LEARNED FROM PAST EDITS (newest last):\n' + P.learned.slice(-40).map(x => '- ' + x.t).join('\n') : '',
    'EXERCISE LIBRARY:\n' + names.join('; ')].filter(Boolean).join('\n\n');
  const raw = await claude(env, PROGRAM_SYSTEM, user), m = raw.match(/\{[\s\S]*\}/), out = m && parse(m[0]);
  if (!out || !Array.isArray(out.workouts) || !out.workouts.length) throw { status: 502, error: 'The draft came back garbled. Try again.' };
  out.workouts = out.workouts.slice(0, mode === 'workout' ? 1 : 7);
  return out;
}
export async function program({ request, env }) {
  if (!(await coachOk(request, env))) return deny();
  let b; try { b = await body(request, 40000); } catch (e) { return fail(e); }
  if (!String(b.text || '').trim()) return json({ error: 'Say or type what you want first.' }, 400);
  let client = null;
  if (b.client) { const r = await env.DB.prepare('SELECT data FROM clients WHERE id = ?').bind(String(b.client)).first(); client = r ? parse(r.data) : null; }
  try { return json(await draftProgram(env, new URL(request.url).origin, { text: b.text, client, mode: b.mode })); }
  catch (e) { return json({ error: e.error || 'Something went wrong. Try again.' }, e.status || 500); }
}
