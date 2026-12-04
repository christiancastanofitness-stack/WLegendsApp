/* The suggested 8 week plan. When a client finishes their profile, Claude reads every intake answer and drafts a
   full plan for the coach: blocks, workouts, cardio, recovery and flags. Coaches see it in Program builder and load it to edit.
   Stored in the plans table, apart from the client record, so the client never sees an unreviewed plan. */
import { json, deny, currentUser, coachOk, body, fail } from './_lib.js';
import { getPrefs, claude, exerciseNames } from './ai.js';
const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };
const STALE = 4 * 60 * 1000; // a draft still "building" after this is treated as dropped and can start again
let ready = false;
async function table(env) {
  if (ready) return; ready = true;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS plans (client_id TEXT PRIMARY KEY, data TEXT, status TEXT, error TEXT, updated TEXT)').run();
}
const row = (env, id) => env.DB.prepare('SELECT client_id, data, status, error, updated FROM plans WHERE client_id = ?').bind(id).first();
const put = (env, id, status, data, error) => env.DB.prepare('INSERT INTO plans (client_id, data, status, error, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(client_id) DO UPDATE SET data = excluded.data, status = excluded.status, error = excluded.error, updated = excluded.updated')
  .bind(id, data ? JSON.stringify(data) : null, status, error || null, new Date().toISOString()).run();
const out = r => r ? { status: r.status, plan: r.data ? parse(r.data) : null, error: r.error || '', updated: r.updated } : { status: 'none' };

/* every intake answer goes in, so new questions reach Claude without code changes */
const SKIP = new Set(['pass', 'password', 'email', 'checked', 'consent', 'done']);
function profile(c) {
  const q = c.intake || {}, lines = [`Client: ${c.name}`, `Profile filled in: ${q.done || c.since || 'recently'}`];
  const answers = Object.fromEntries(Object.entries(q).filter(([k, v]) => !SKIP.has(k) && v != null && v !== '' && !(Array.isArray(v) && !v.length)));
  lines.push('Intake answers: ' + JSON.stringify(answers).slice(0, 6000));
  if ((q.parq || []).some(Boolean)) lines.push('Health screen: answered yes to at least one PAR-Q question. Keep intensity conservative and flag it for the coach.');
  const a = c.assess && c.assess.last; if (a) lines.push('Latest assessment: ' + JSON.stringify(a).slice(0, 1200));
  return lines.join('\n');
}
const SYSTEM = `You are the head programmer for W Legends, a luxury personal training studio in Los Angeles run by Christian Castano and Matt Tralli. Their style: functional movement, core strength, hypertrophy and variety. The studio has a full Technogym gym: barbells, dumbbells, kettlebells, cables, machines, landmine, sleds, rower, SkiErg, Skillrun treadmill, bikes.
A new client just filled in their profile. Write the best possible 8 week plan for this exact person from their answers: their goal, experience, schedule, days per week, session length, injuries, health screen, likes and dislikes, lifestyle. A coach will review and edit it before the client sees it.
Plan 3 blocks over 8 weeks (for example weeks 1 to 3, 4 to 6, 7 to 8 with a lighter week where it makes sense). Each block has one workout per training day the client said they can train, never more than 6. Each workout has 4 to 8 exercises including warm up and core or finisher work as fits. Progress from block to block in exercise choice, sets, reps, load and density.
Pick whatever exercises are best for this person. Use a name from EXERCISE LIBRARY, spelled exactly, when one fits; otherwise use a clear standard exercise name. Work around injuries; never load a painful pattern.
Reply with only JSON, no prose, in this exact shape:
{"name":"plan name","summary":"three sentences on the plan and why it fits this person","flags":["anything the coach must check before training, like a health screen answer or an injury"],
"cardio":{"z2":120,"hard":1,"hr":"125 to 145 bpm"},"recovery":[{"n":"Mobility","x":"10 minutes of hips and upper back daily"}],
"blocks":[{"name":"Foundation","weeks":"1 to 3","focus":"one sentence","progression":"how to progress week to week inside the block","workouts":[{"name":"Lower strength","mins":60,"note":"what the day is for","sections":["Warm-up","Main Work","Finisher"],
"items":[{"ex":"Goblet squat","section":"Main Work","group":null,"sets":4,"kind":"reps","v":"8","rest":90,"rpe":7,"tempo":"","note":"short cue"}],"groups":{"A":{"rounds":3,"rest":60}}}]}]}
Rules: sets is how many sets. kind is "reps", "time" (seconds in v) or "dist" (meters in v). v is a string like "8" or "8 to 10". rest is seconds. For a superset or circuit give each exercise the same group letter, set sets to 1, and put the letter in that workout's groups with rounds and rest. section is one of that workout's sections or null. cardio.z2 is weekly zone 2 minutes, hard is interval sessions a week, hr from the client's age. Keep notes short. Use no dashes in any text.`;

async function generate(env, origin, c) {
  const P = await getPrefs(env), names = await exerciseNames(env, origin);
  const user = [profile(c), P.rules ? 'HOUSE RULES:\n' + P.rules : '', P.learned.length ? 'LEARNED FROM PAST COACH EDITS (newest last):\n' + P.learned.slice(-40).map(x => '- ' + x.t).join('\n') : '',
    'EXERCISE LIBRARY:\n' + names.join('; ')].filter(Boolean).join('\n\n');
  const raw = (await claude(env, SYSTEM, user, 16000)).replace(/\s*[\u2010-\u2015]\s*/g, m => /\s/.test(m) ? ', ' : ' '), m = raw.match(/\{[\s\S]*\}/), p = m && parse(m[0]);
  if (!p || !Array.isArray(p.blocks) || !p.blocks.length || !p.blocks.every(b => Array.isArray(b.workouts) && b.workouts.length)) throw { error: 'The plan came back garbled. Rebuild to try again.' };
  p.blocks = p.blocks.slice(0, 4).map(b => ({ ...b, workouts: b.workouts.slice(0, 6) }));
  p.made = new Date().toISOString();
  return p;
}

/* POST {client, force}: start a plan. A client may start only their own, once. A coach may start or rebuild any. */
export async function start({ request, env, ctx }) {
  await table(env);
  const me = await currentUser(request, env), coach = await coachOk(request, env);
  if (!me && !coach) return deny();
  let b; try { b = await body(request, 2000); } catch (e) { return fail(e); }
  const id = String(b.client || (me && me.id) || '');
  if (!coach && id !== me.id) return deny();
  const r = await env.DB.prepare('SELECT data FROM clients WHERE id = ?').bind(id).first(), c = r && parse(r.data);
  if (!c) return json({ status: 'waiting', error: 'Profile not saved yet' }, 409);
  if (!c.intake) return json({ status: 'none', error: 'No profile answers yet' }, 400);
  const cur = await row(env, id), busy = cur && cur.status === 'pending' && Date.now() - Date.parse(cur.updated) < STALE;
  if (busy) return json(out(cur));
  if (cur && cur.status === 'ready' && !(coach && b.force)) return json(coach ? out(cur) : { status: 'ready' });
  await put(env, id, 'pending', cur && cur.data ? parse(cur.data) : null);
  const job = generate(env, new URL(request.url).origin, c)
    .then(p => put(env, id, 'ready', p))
    .catch(e => put(env, id, 'error', cur && cur.data ? parse(cur.data) : null, e.error || 'Something went wrong. Rebuild to try again.'));
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
  await job; // the page waits; if it leaves early, waitUntil buys a little more time and a coach can rebuild
  const done = await row(env, id);
  return json(coach ? out(done) : { status: done.status });
}
/* GET ?client=id: coach only */
export async function get({ request, env }) {
  await table(env);
  if (!(await coachOk(request, env))) return deny();
  const id = new URL(request.url).searchParams.get('client') || '';
  return json(out(await row(env, id)));
}
