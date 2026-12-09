/* The W Legends connector for AI agents such as Meta Muse and Claude: a Model Context Protocol server over HTTP.
   Address: /mcp/<access code>, or /mcp with "Authorization: Bearer <access code>". Codes come from the coach view.
   Everything an AI writes is tagged src "ai" so the app keeps it even if a coach's screen saves an older copy. */
import { coachFromCode } from './api/connect.js';
import { isCoach } from './api/_lib.js';
import { summarize } from './api/ai.js';
import { library, buildProgram, toJson, first, DAYS_ALL, addExercise, EXERCISE_FIELDS } from './api/programs.js';
const EXERCISE = { type: 'object', description: 'One exercise. The name must match the W Legends exercise library; add new ones with add_exercise first. Exercises without their own demo play a video coming soon clip.', properties: { exercise: { type: 'string', description: 'Exercise name as it is in the library, like Back squat' }, sets: { type: 'integer', description: 'Number of sets. Any number: the coach decides the volume.' }, reps: { description: 'Per set: "5", "8 to 10", "45 s", "500 m", "3 km", "15 cal". Or a list with one value per set, like ["5","5","3"].' }, load: { description: 'Like "225 lb", "20 kg", 135, "bodyweight", "RPE 8". Numbers alone are lb unless unit says kg.' }, unit: { type: 'string', enum: ['lb', 'kg'] }, rest_seconds: { type: 'integer' }, note: { type: 'string', description: 'Coach note the client sees under the exercise' }, rpe: { type: 'number' }, tempo: { type: 'string' }, group: { type: 'string', description: 'Same letter on two or more exercises makes them a superset or circuit, like "A"' } }, required: ['exercise'] };
const DAY = { type: 'object', properties: { day: { type: 'string', enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] }, title: { type: 'string', description: 'Workout name, like Squat + Overhead' }, rest: { type: 'boolean', description: 'true for a rest day, with no exercises' }, note: { type: 'string', description: 'Coach note for the whole day' }, minutes: { type: 'integer' }, groups: { type: 'object', description: 'Rounds and rest for each group letter, like {"A": {"rounds": 3, "rest_seconds": 90}}' }, exercises: { type: 'array', items: EXERCISE } }, required: ['day'] };
const PROGRAM = { type: 'object', properties: { name: { type: 'string' }, note: { type: 'string' }, weeks: { type: 'array', description: 'One entry per week. Each week lists all 7 days, Monday to Sunday; mark days off with rest: true.', items: { type: 'object', properties: { days: { type: 'array', items: DAY } }, required: ['days'] } } }, required: ['name', 'weeks'] };
const TOOLS = [
  { name: 'list_clients', description: 'List every W Legends client with their goal and current program.', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_client', description: "Get one client's details: intake, assessment, current program, recent sessions and coach notes.", inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' } }, required: ['client'] } },
  { name: 'log_session', description: "Add a training session to a client's training log, as the coach. Use this for what happened in a session: exercises, sets, reps, loads, how it went.", inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' }, title: { type: 'string', description: 'Short session name, like Lower strength' }, details: { type: 'string', description: 'What was done, for example: Deadlift 3 x 5 at 225 lb. Knee caved on rep 4.' }, effort: { type: 'number', description: 'Session effort 1 to 10, optional' }, date: { type: 'string', description: 'YYYY-MM-DD, defaults to today in Los Angeles' } }, required: ['client', 'details'] } },
  { name: 'add_exercise', description: 'Add a new exercise to the W Legends exercise library, for a program that uses one the library does not have yet. Check the name first: if the library already has it under a close name, use that instead. A new exercise shows a video coming soon clip until the coach uploads its demo.', inputSchema: { type: 'object', properties: { name: { type: 'string', description: 'Plain name, like Sandbag squat' }, muscle: { type: 'string', enum: EXERCISE_FIELDS.muscles }, secondary: { type: 'array', items: { type: 'string', enum: EXERCISE_FIELDS.muscles } }, equipment: { type: 'string', enum: EXERCISE_FIELDS.equipment }, pattern: { type: 'string', enum: EXERCISE_FIELDS.patterns }, difficulty: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] }, cues: { type: 'string', description: 'Two or three short coaching cues' }, mistakes: { type: 'string' } }, required: ['name', 'muscle', 'equipment'] } },
  { name: 'create_program', description: 'Create a full training program from JSON: weeks, each with 7 days, each day a list of exercises with sets, reps, load, rest and a coach note. Every exercise must be in the W Legends exercise library (add missing ones with add_exercise); the app links each one to its demo video by name, and ones without a demo yet play a video coming soon clip. If anything is off, nothing is saved and every problem is listed so you can fix them all and send it again. Returns the program id. Then call assign_program.', inputSchema: { type: 'object', properties: { program: PROGRAM }, required: ['program'] } },
  { name: 'assign_program', description: "Put a program on a client so it shows in their app: the week strip, each day's workout and the full workout with demo videos. Replaces the client's current program.", inputSchema: { type: 'object', properties: { program_id: { type: 'string' }, client: { type: 'string', description: 'Client name or id' }, start: { type: 'string', description: 'YYYY-MM-DD the program starts, defaults to this Monday' }, publish: { type: 'boolean', description: 'Show it to the client now. Default true.' } }, required: ['program_id', 'client'] } },
  { name: 'get_program', description: "Get a client's current program as JSON: weeks, days and every exercise with sets, reps, load, rest and notes. The same shape create_program takes.", inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' } }, required: ['client'] } },
  { name: 'update_program_day', description: "Replace one day of a client's current program with a corrected day. Same checks as create_program.", inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' }, week: { type: 'integer', description: 'Week number, 1 for the first week' }, day: DAY }, required: ['client', 'week', 'day'] } },
  { name: 'add_coach_note', description: 'Post a note from the coach that the client sees in their app, such as a cue for next week.', inputSchema: { type: 'object', properties: { client: { type: 'string', description: 'Client name or id' }, note: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD, optional' } }, required: ['client', 'note'] } }
];
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };
/* a coach's AI only sees that coach's clients: the client's coach is in their record, by name */
const mine = (coach, c) => !c.trainer || first(c.trainer) === first(coach.name);
async function findClient(env, q, coach) {
  const { results } = await env.DB.prepare('SELECT id, data FROM clients').all(), all = results.map(r => parse(r.data)).filter(c => c && (!coach || mine(coach, c))), s = String(q || '').trim().toLowerCase();
  const exact = all.filter(c => c.id === q || String(c.name).toLowerCase() === s); if (exact.length === 1) return { c: exact[0] };
  const part = all.filter(c => String(c.name).toLowerCase().includes(s) || String(c.email || '').toLowerCase() === s);
  if (part.length === 1) return { c: part[0] };
  return { err: part.length ? 'More than one client matches: ' + part.map(c => c.name).join(', ') + '. Say the full name.' : 'No client matches "' + q + '". Clients: ' + all.map(c => c.name).join(', ') };
}
async function saveClient(env, c) { await env.DB.prepare('UPDATE clients SET data = ?, updated = ? WHERE id = ?').bind(JSON.stringify(c), new Date().toISOString(), c.id).run(); }
const text = t => ({ content: [{ type: 'text', text: t }] });
/* programs the AI made but has not assigned yet, and a log of every program write: server side rows, never sent to the app */
async function sharedGet(env, k) { const r = await env.DB.prepare('SELECT data FROM shared WHERE k = ?').bind(k).first(); return (r && parse(r.data)) || {}; }
async function sharedPut(env, k, v) { await env.DB.prepare('INSERT INTO shared (k, data, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET data = excluded.data, updated = excluded.updated').bind(k, JSON.stringify(v), new Date().toISOString()).run(); }
async function logWrite(env, coach, action, x) { const L = await sharedGet(env, 'programlog'), list = Array.isArray(L.list) ? L.list : []; list.push({ at: new Date().toISOString(), coach: coach.name, coachId: coach.id, action, ...x }); await sharedPut(env, 'programlog', { list: list.slice(-500) }); }
const monday = () => { const t = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }) + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
const date = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : today();
async function call(env, coach, name, a) {
  a = a || {};
  if (name === 'list_clients') { const { results } = await env.DB.prepare('SELECT data FROM clients ORDER BY updated DESC').all(); const cs = results.map(r => parse(r.data)).filter(c => c && mine(coach, c)); return text(cs.length ? cs.map(c => `${c.name} (id ${c.id}): goal ${(c.intake || {}).goal || 'not set'}, program ${c.program ? c.program.name || 'drafted' : 'none yet'}`).join('\n') : 'No clients yet.'); }
  if (name === 'add_exercise') {
    const r = await addExercise(env, a, coach); if (r.err) return { ...text(r.err), isError: true };
    if (r.existed) return text(`The library already has ${r.x.name}${r.x.video ? ', with its demo video' : ''}. Use that name in the program.`);
    await logWrite(env, coach, 'add_exercise', { exercise: r.x.id, name: r.x.name });
    return text(`Added ${r.x.name} to the exercise library. It shows a video coming soon clip until its demo is uploaded. Use the name "${r.x.name}" in the program.`);
  }
  if (name === 'create_program') {
    const lib = await library(env), b = buildProgram(lib, a.program);
    if (b.errs) return { ...text('Nothing saved. Fix these and send the whole program again:\n' + b.errs.slice(0, 60).map(e => '- ' + e).join('\n')), isError: true };
    const id = 'p' + crypto.randomUUID().replace(/-/g, '').slice(0, 12), all = await sharedGet(env, 'programs');
    all[id] = { id, owner: coach.id, by: coach.name, at: new Date().toISOString(), name: b.name, note: b.note, plan: b.plan };
    await sharedPut(env, 'programs', all); await logWrite(env, coach, 'create_program', { program: id, name: b.name });
    return text(`Program saved: ${b.name}, id ${id}. ${b.plan.length} week${b.plan.length === 1 ? '' : 's'}. Week 1: ${b.counts[0]}. ${b.soon.length ? 'Showing video coming soon until their demo is filmed: ' + b.soon.join(', ') + '.' : 'Every exercise has its demo video.'} Now call assign_program with this id and the client.`);
  }
  const f = await findClient(env, a.client, coach); if (f.err) return { ...text(f.err), isError: true };
  const c = f.c;
  if (name === 'get_client') return text(summarize(c));
  if (name === 'assign_program') {
    const all = await sharedGet(env, 'programs'), pr = all[String(a.program_id || '')];
    if (!pr || pr.owner !== coach.id) return { ...text('No program with that id. Create it with create_program first.'), isError: true };
    const start = /^\d{4}-\d{2}-\d{2}$/.test(a.start || '') ? a.start : monday(), now = new Date().toISOString(), n = pr.plan.length;
    c.program = { name: pr.name, note: pr.note, start, weeks: n, week: 1, phases: [{ n: pr.name, w: n === 1 ? 'Week 1' : 'Weeks 1 to ' + n }], phase: 0, days: JSON.parse(JSON.stringify(pr.plan[0])), plan: JSON.parse(JSON.stringify(pr.plan)),
      cardio: { z2: 120, hard: 1, hr: 'zone 2' }, corrective: [], flags: [], recovery: [], protein: null, published: a.publish !== false, aiId: pr.id, aiAt: now, by: coach.name, src: 'ai' };
    c.aiSeen = c.aiSeen || ''; await saveClient(env, c); await logWrite(env, coach, 'assign_program', { program: pr.id, client: c.id, name: c.name });
    return text(`${pr.name} is on ${c.name}'s account, starting ${start}${a.publish === false ? ', as a draft only the coach sees' : ', and showing in their app now'}. ${c.program.days.length} training days in week 1.`);
  }
  if (name === 'get_program') { if (!c.program) return text(`${c.name} has no program yet.`); return text(JSON.stringify({ client: c.name, start: c.program.start, published: !!c.program.published, program: toJson(c.program) })); }
  if (name === 'update_program_day') {
    const p = c.program; if (!p) return { ...text(`${c.name} has no program yet. Use create_program and assign_program.`), isError: true };
    const plan = (p.plan || [p.days || []]).map((d, i) => i === (p.week || 1) - 1 && p.days ? p.days : d), wi = Math.round(+a.week || 0) - 1; if (wi < 0 || wi >= plan.length) return { ...text(`Week must be 1 to ${plan.length}.`), isError: true };
    const lib = await library(env), one = JSON.parse(JSON.stringify(toJson({ ...p, plan: [plan[wi]] }).weeks[0])), dn = String(a.day && a.day.day || '').toLowerCase();
    one.days = one.days.map(d => d.day.toLowerCase() === dn ? a.day : d);
    const b = buildProgram(lib, { name: p.name, weeks: [one] });
    if (b.errs) return { ...text('Nothing saved. Fix these and send the day again:\n' + b.errs.map(e => '- ' + e).join('\n')), isError: true };
    const day = DAYS_ALL.find(n => n.toLowerCase() === dn), old = plan[wi].filter(w => (w.day || w.n) !== day), nw = b.plan[0].find(w => w.day === day);
    plan[wi] = DAYS_ALL.map(n => n === day ? nw : old.find(w => (w.day || w.n) === n)).filter(Boolean);
    p.plan = plan; if (wi === Math.max(0, (p.week || 1) - 1) || !p.plan[1]) p.days = JSON.parse(JSON.stringify(plan[wi])); p.aiAt = new Date().toISOString();
    await saveClient(env, c); await logWrite(env, coach, 'update_program_day', { client: c.id, name: c.name, week: wi + 1, day });
    return text(`Updated week ${wi + 1}, ${day} for ${c.name}: ${nw ? nw.name + ', ' + nw.items.reduce((s, it) => s + it.sets.length, 0) + ' sets' : 'rest day'}.`);
  }
  if (name === 'log_session') {
    const details = String(a.details || '').trim().slice(0, 2000); if (!details) return { ...text('Say what happened in the session.'), isError: true };
    (c.workouts = c.workouts || []).push({ id: 'ai' + crypto.randomUUID().slice(0, 8), src: 'ai', by: coach.name, d: date(a.date), t: String(a.title || 'Session').slice(0, 60), x: details, rpe: a.effort ? Math.max(1, Math.min(10, +a.effort)) : '' });
    await saveClient(env, c); return text(`Logged for ${c.name} on ${date(a.date)}: ${details}`);
  }
  if (name === 'add_coach_note') {
    const note = String(a.note || '').trim().slice(0, 1000); if (!note) return { ...text('The note is empty.'), isError: true };
    (c.notes = c.notes || []).push({ id: 'ai' + crypto.randomUUID().slice(0, 8), src: 'ai', by: coach.name, d: date(a.date), x: note });
    await saveClient(env, c); return text(`Note posted for ${c.name}. They will see it in their app.`);
  }
  return { ...text('Unknown tool ' + name), isError: true };
}
const rpc = (id, result) => ({ jsonrpc: '2.0', id, result }), rpcErr = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
export async function mcp(request, env, code) {
  if (request.method === 'GET' || request.method === 'DELETE') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  /* The code can come in the address, a ?key= on it, or any of the usual API key headers. Muse and other agents
     put a pasted key in Authorization (with or without "Bearer"), X-API-Key or API-Key. If someone pasted the whole
     connector address as the key, the code is pulled out of it. */
  const url = new URL(request.url), h = n => request.headers.get(n) || '';
  const found = [code, url.searchParams.get('key'), h('authorization'), h('x-api-key'), h('api-key'), h('x-wl-key')]
    .map(v => (/wl_[a-f0-9]{48}/i.exec(String(v || '')) || [])[0]).find(Boolean);
  const coach = await coachFromCode(env, found ? found.toLowerCase() : '');
  if (!coach || !isCoach(env, coach.email)) return Response.json(rpcErr(null, -32001, 'Unknown or revoked W Legends access code. Make a new one in the coach view under Connect AI.'), { status: 401 });
  let msg; try { msg = JSON.parse(await request.text()); } catch (e) { return Response.json(rpcErr(null, -32700, 'Parse error'), { status: 400 }); }
  const one = async m => {
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return rpcErr(m && m.id != null ? m.id : null, -32600, 'Invalid request');
    if (m.id === undefined) return null; /* notifications need no answer */
    if (m.method === 'initialize') return rpc(m.id, { protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'w-legends', version: '1.0.0' }, instructions: `W Legends coaching app. You act for coach ${coach.name}. Log sessions and post notes only for the client the coach names. Confirm the client if a name is unclear. To build a program: write it as JSON with all 7 days of each week, call create_program, fix anything it lists, then call assign_program. Use exercise names from the W Legends library. If the plan needs one the library does not have, check for a close match, then add it with add_exercise. Exercises without a demo yet play a video coming soon clip, so tell the coach which ones need filming. The coach decides the volume, so never add or cut sets on your own.` });
    if (m.method === 'ping') return rpc(m.id, {});
    if (m.method === 'tools/list') return rpc(m.id, { tools: TOOLS });
    if (m.method === 'tools/call') { try { return rpc(m.id, await call(env, coach, m.params && m.params.name, m.params && m.params.arguments)); } catch (e) { return rpc(m.id, { ...text('Something went wrong saving that. Try again.'), isError: true }); } }
    return rpcErr(m.id, -32601, 'Method not found');
  };
  const out = Array.isArray(msg) ? (await Promise.all(msg.map(one))).filter(Boolean) : await one(msg);
  if (out === null || (Array.isArray(out) && !out.length)) return new Response(null, { status: 202 });
  return Response.json(out, { headers: { 'cache-control': 'no-store' } });
}
