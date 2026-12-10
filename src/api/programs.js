/* Full training programs written by a coach's AI (Muse, Claude) through the MCP connector.
   A program is weeks of 7 days; each training day is a workout in the app's own shape (see public/js/exercise-library.js),
   so the coach builder, the client home and the full workout view show it like any other program.
   Every exercise must be in the exercise library (add_exercise adds new ones). One without its own demo plays the video coming soon clip until it is filmed.
   Volume is the coach's call: no minimum or maximum on sets. */
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const key = n => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const parse = t => { try { return JSON.parse(t); } catch (e) { return null; } };
export const first = n => String(n || '').trim().split(/\s+/)[0].toLowerCase();

/** The exercise library as the app sees it: the built in list, the coaches' own exercises and renames, and which have a video. */
export async function library(env) {
  let base = [];
  try { const r = await env.ASSETS.fetch(new Request('https://assets.local/js/exercise-data.js')); const t = await r.text(), m = /`([\s\S]*?)`/.exec(t);
    base = (m ? m[1] : '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('/*') && l.includes('|')).map(l => l.split('|')[0].trim()).filter(Boolean); } catch (e) {}
  let L = {}; try { const o = env.MEDIA ? await env.MEDIA.get('data/library.json') : null; L = o ? parse(await o.text()) || {} : {}; } catch (e) {}
  const vids = L.vids || {}, thumbs = L.thumbs || {}, edits = L.edits || {}, hidden = L.hidden || {}, out = [], seen = new Set();
  const add = (id, name, custom) => { if (!id || seen.has(id) || hidden[id]) return; seen.add(id); const nm = String((!custom && edits[id] && edits[id].name) || name);
    out.push({ id, name: nm, k: key(nm), video: !!vids[id], thumb: !!thumbs[id] }); };
  (L.custom || []).forEach(c => add(c.id || key(c.name || c.n), c.name || c.n, true)); base.forEach(n => add(key(n), n, false));
  return out;
}
/** Find one library exercise for a name: exact first, then a unique match on all the words. */
export function resolve(lib, name) {
  const q = key(name); if (!q) return { err: 'An exercise has no name.' };
  const hit = lib.find(x => x.id === q || x.k === q); if (hit) return { x: hit };
  const words = q.split('-'), part = lib.filter(x => words.every(w => x.k.split('-').includes(w)));
  if (part.length === 1) return { x: part[0] };
  const near = lib.map(x => ({ x, s: words.filter(w => x.k.includes(w)).length })).filter(o => o.s).sort((a, b) => b.s - a.s).slice(0, 5).map(o => o.x.name);
  return { err: `"${name}" is not in the exercise library${near.length ? '. Closest: ' + near.join(', ') : ''}. Use one of those, or add it with add_exercise first.` };
}
/* "5", "8 to 10", "45 s", "1:30", "500 m", "3 km", "45 cal" into the app's set row */
function setOf(reps) {
  const s = String(reps == null ? '' : reps).trim().toLowerCase();
  let m;
  if ((m = /^(\d+):(\d{2})$/.exec(s))) return { kind: 'time', v: String(+m[1] * 60 + +m[2]) };
  if ((m = /^(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds)$/.exec(s))) return { kind: 'time', v: String(Math.round(+m[1])) };
  if ((m = /^(\d+(?:\.\d+)?)\s*(min|mins|minute|minutes)$/.exec(s))) return { kind: 'time', v: String(Math.round(+m[1] * 60)) };
  if ((m = /^(\d+(?:\.\d+)?)\s*km$/.exec(s))) return { kind: 'dist', v: String(Math.round(+m[1] * 1000)) };
  if ((m = /^(\d+(?:\.\d+)?)\s*m$/.exec(s))) return { kind: 'dist', v: String(Math.round(+m[1])) };
  return { kind: 'reps', v: String(reps == null ? '' : reps).trim().slice(0, 20) };
}
/* "225 lb", "20 kg", 135, "bodyweight", "RPE 8": a weight in lb for the set rows, and words for the note when it isn't a weight */
function loadOf(load, unit) {
  if (load == null || load === '') return { w: '', text: '' };
  const s = String(load).trim(), m = /^(\d+(?:\.\d+)?)\s*(lb|lbs|kg|kgs)?$/i.exec(s);
  if (!m) return { w: '', text: s.slice(0, 40) };
  const u = (m[2] || unit || 'lb').toLowerCase().startsWith('kg') ? 'kg' : 'lb', n = +m[1];
  return u === 'kg' ? { w: Math.round(n * 2.20462 * 2) / 2, text: n + ' kg' } : { w: n, text: '' };
}
const fmt = s => s.kind === 'time' ? (+s.v >= 60 && +s.v % 60 === 0 ? +s.v / 60 + ' min' : s.v + ' s') : s.kind === 'dist' ? (+s.v >= 1000 && +s.v % 1000 === 0 ? +s.v / 1000 + ' km' : s.v + ' m') : String(s.v);
const rxOf = sets => sets.length ? (sets.length === 1 && sets[0].kind !== 'reps' ? fmt(sets[0]) : sets.length + ' x ' + fmt(sets[0])) : '';

/** Check one day and turn it into the app's workout. Errors are collected, not thrown, so the AI can fix them all at once. */
function buildDay(lib, d, where, errs, soon) {
  const day = DAYS.find(n => n.toLowerCase() === String(d && d.day || '').trim().toLowerCase());
  if (!day) { errs.push(`${where}: "day" must be one of ${DAYS.join(', ')}.`); return null; }
  const at = `${where}, ${day}`, list = Array.isArray(d.exercises) ? d.exercises : [];
  if (d.rest) { if (list.length) errs.push(`${at} is marked rest but has exercises. Pick one.`); return { day, rest: true }; }
  if (!list.length) { errs.push(`${at} has no exercises. Add at least one, or set "rest": true.`); return null; }
  const groups = {}, gmap = {}, items = [];
  list.forEach((e, i) => {
    const r = resolve(lib, e && e.exercise); if (r.err) { errs.push(`${at}, exercise ${i + 1}: ${r.err}`); return; }
    if (!r.x.video && soon) soon.add(r.x.name);
    let g = null; const gk = e.group != null && e.group !== '' ? String(e.group) : '';
    const cfg = gk && d.groups && d.groups[gk] || {}, rounds = Math.max(1, Math.min(50, +cfg.rounds || 0));
    if (gk) { g = gmap[gk] || (gmap[gk] = uid('g')); groups[g] = { rounds: rounds || 3, rest: Math.max(0, Math.min(900, +cfg.rest_seconds || 60)) }; }
    const n = Math.max(1, Math.min(50, Math.round(+e.sets || (gk && rounds) || 1))), L = loadOf(e.load, e.unit), rest = e.rest_seconds === '' || e.rest_seconds == null ? '' : Math.max(0, Math.min(900, Math.round(+e.rest_seconds) || 0));
    const reps = Array.isArray(e.reps) ? e.reps : Array.from({ length: n }, () => e.reps);
    const sets = reps.slice(0, 50).map(v => ({ ...setOf(v), w: L.w, rest }));
    const note = [L.text, String(e.note || '').trim()].filter(Boolean).join('. ').slice(0, 300);
    items.push({ id: uid('x'), exId: r.x.id, ex: r.x.name, sets, group: g, section: null, note, rpe: e.rpe ? Math.max(1, Math.min(10, +e.rpe)) : '', tempo: String(e.tempo || '').slice(0, 12), rx: rxOf(sets) });
  });
  const title = String(d.title || day).trim().slice(0, 60);
  return { day, rest: false, w: { id: uid('w'), n: day, day, name: title, t: title, note: String(d.note || '').slice(0, 300), mins: +d.minutes || '', sections: [], groups, items } };
}
/** Validate a whole program. Returns { plan, counts } or { errs }. */
export function buildProgram(lib, p) {
  const errs = [], plan = [], counts = [], soon = new Set();
  if (!p || typeof p !== 'object') return { errs: ['Send the program as a JSON object.'] };
  const name = String(p.name || '').trim(); if (!name) errs.push('The program needs a "name".');
  const weeks = Array.isArray(p.weeks) ? p.weeks : []; if (!weeks.length) errs.push('Add "weeks": a list of weeks, each with "days".');
  if (weeks.length > 52) errs.push('A program can have up to 52 weeks.');
  weeks.slice(0, 52).forEach((wk, wi) => {
    const where = 'Week ' + (wi + 1), days = Array.isArray(wk && wk.days) ? wk.days : [], got = {};
    days.forEach(d => { const b = buildDay(lib, d, where, errs, soon); if (b) { if (got[b.day]) errs.push(`${where}: ${b.day} is in there twice.`); got[b.day] = b; } });
    DAYS.forEach(n => { if (!got[n] && !errs.some(e => e.startsWith(where + ', ' + n))) errs.push(`${where}: ${n} is missing. Add it, or add it with "rest": true.`); });
    plan.push(DAYS.filter(n => got[n] && !got[n].rest).map(n => got[n].w));
    counts.push(DAYS.map(n => got[n] ? (got[n].rest ? n + ' rest' : `${n} ${got[n].w.items.reduce((a, it) => a + it.sets.length, 0)} sets`) : n + ' ?').join(', '));
  });
  return errs.length ? { errs } : { name: name.slice(0, 60), note: String(p.note || '').slice(0, 500), plan, counts, soon: [...soon] };
}
/** Read a program back as JSON in the same shape create_program takes. */
export function toJson(prog) {
  const plan = (prog.plan || [prog.days || []]).map((d, i) => i === (prog.week || 1) - 1 && prog.days ? prog.days : d);
  return { name: prog.name, note: prog.note || '', weeks: plan.map(days => ({ days: DAYS.map(n => { const w = days.find(d => (d.day || d.n) === n); if (!w) return { day: n, rest: true };
    const gk = {}; let gi = 0; const groups = {};
    const exercises = (w.items || []).map(it => { let group; if (it.group) { group = gk[it.group] || (gk[it.group] = String.fromCharCode(65 + gi++)); const g = (w.groups || {})[it.group] || {}; groups[group] = { rounds: g.rounds, rest_seconds: g.rest }; }
      const s = it.sets || [], s0 = s[0] || {}; return { exercise: it.ex, sets: s.length, reps: s.every(x => x.v === s0.v && x.kind === s0.kind) ? fmt(s0) : s.map(fmt), load: s0.w === '' || s0.w == null ? undefined : s0.w + ' lb', rest_seconds: s0.rest === '' ? undefined : s0.rest, note: it.note || undefined, group }; });
    return { day: n, title: w.name || w.t, note: w.note || undefined, groups: Object.keys(groups).length ? groups : undefined, exercises }; }) })) };
}
export const DAYS_ALL = DAYS;

const MUSCLE = { legs: 'L', 'glutes and hamstrings': 'G', glutes: 'G', hamstrings: 'G', chest: 'C', back: 'B', shoulders: 'S', arms: 'A', core: 'K', 'full body': 'P', conditioning: 'X', mobility: 'M' };
const GEAR = { barbell: 'bb', dumbbell: 'db', kettlebell: 'kb', cable: 'cb', machine: 'mc', landmine: 'lm', bodyweight: 'bw', bands: 'bd', sled: 'sl', rower: 'rw', 'smith machine': 'sm', 'rings or trx': 'tr', 'med ball': 'mb', 'cardio machine': 'cd', sandbag: 'ot', other: 'ot' };
const PATTERN = ['squat', 'hinge', 'push', 'pull', 'lunge', 'carry', 'rotation', 'cardio', 'core', 'power', 'mobility'];
export const EXERCISE_FIELDS = { muscles: Object.keys(MUSCLE), equipment: Object.keys(GEAR), patterns: PATTERN };
/** Add an exercise to the library, the same record the coach's Add exercise form saves. Returns { x } or { err }. */
export async function addExercise(env, a, coach) {
  if (!env.MEDIA) return { err: 'Storage is not connected.' };
  const name = String(a.name || '').trim().replace(/\s+/g, ' ').slice(0, 60); if (name.length < 3) return { err: 'Give the exercise a name.' };
  const lib = await library(env), dup = lib.find(x => x.k === key(name)); if (dup) return { x: dup, existed: true };
  const o = await env.MEDIA.get('data/library.json'), prevText = o ? await o.text() : '', L = prevText ? parse(prevText) : {};
  /* never write over a library this could not read: that would wipe the coach's videos */
  if (!L || typeof L !== 'object' || Array.isArray(L)) return { err: 'Could not read the exercise library just now. Try again in a minute.' };
  if (prevText) await env.MEDIA.put('data/library.prev.json', prevText, { httpMetadata: { contentType: 'application/json' } });
  const m = MUSCLE[String(a.muscle || '').toLowerCase()] || 'P', id = key(name);
  const rec = { id, name, muscle: m, secondary: (Array.isArray(a.secondary) ? a.secondary : []).map(v => MUSCLE[String(v).toLowerCase()]).filter(v => v && v !== m).slice(0, 4),
    equipment: GEAR[String(a.equipment || '').toLowerCase()] || 'ot', pattern: PATTERN.includes(String(a.pattern || '').toLowerCase()) ? String(a.pattern).toLowerCase() : '',
    difficulty: ['beginner', 'intermediate', 'advanced'].includes(a.difficulty) ? a.difficulty : '', cues: String(a.cues || '').slice(0, 400), mistakes: String(a.mistakes || '').slice(0, 400),
    src: 'ai', by: coach.name, at: new Date().toISOString() };
  L.custom = [rec, ...(L.custom || [])]; if (L.hidden) delete L.hidden[id]; L.aiAt = rec.at;
  await env.MEDIA.put('data/library.json', JSON.stringify(L), { httpMetadata: { contentType: 'application/json' } });
  return { x: { id, name, video: false } };
}

/* ---------- a session the coach's AI logged: what the client actually did, written into their program on that date ---------- */
/** Turn logged exercises into a day in the app's workout shape. Unlike a program, any name is allowed:
    names the library knows get their demo video, the rest show the video coming soon clip. Reps and load can be one value or one per set. */
export function buildLoggedDay(lib, a, date, by) {
  const list = Array.isArray(a.exercises) ? a.exercises.filter(e => e && String(e.exercise || '').trim()) : [];
  if (!list.length) return { err: 'List the exercises that were done, each with its sets, reps and load.' };
  const groups = {}, gmap = {}, items = [], soon = [], unknown = [];
  list.slice(0, 40).forEach(e => {
    const r = resolve(lib, e.exercise), name = r.x ? r.x.name : String(e.exercise).trim().slice(0, 60);
    if (!r.x) unknown.push(name); else if (!r.x.video) soon.push(name);
    let g = null; const gk = e.group != null && e.group !== '' ? String(e.group) : '';
    if (gk) { g = gmap[gk] || (gmap[gk] = uid('g')); groups[g] = groups[g] || { rounds: Math.max(1, Math.min(50, +e.sets || 3)), rest: 60 }; }
    const repsList = Array.isArray(e.reps) ? e.reps : null, loadList = Array.isArray(e.load) ? e.load : null;
    const n = Math.max(1, Math.min(50, Math.round(+e.sets || (repsList && repsList.length) || (loadList && loadList.length) || 1)));
    const rest = e.rest_seconds === '' || e.rest_seconds == null ? '' : Math.max(0, Math.min(900, Math.round(+e.rest_seconds) || 0)), notes = [];
    const sets = Array.from({ length: n }, (_, i) => {
      const L = loadOf(loadList ? loadList[Math.min(i, loadList.length - 1)] : e.load, e.unit); if (L.text && !notes.includes(L.text)) notes.push(L.text);
      return { ...setOf(repsList ? repsList[Math.min(i, repsList.length - 1)] : e.reps), w: L.w, rest, done: true };
    });
    const note = [...notes, String(e.note || '').trim()].filter(Boolean).join('. ').slice(0, 300);
    items.push({ id: uid('x'), exId: r.x ? r.x.id : null, ex: name, sets, group: g, section: null, note, rpe: e.rpe ? Math.max(1, Math.min(10, +e.rpe)) : '', tempo: String(e.tempo || '').slice(0, 12), rx: rxOf(sets) });
  });
  const day = DAYS[(new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7], title = String(a.title || 'Session').trim().slice(0, 60);
  return { w: { id: uid('w'), n: day, day, name: title, t: title, note: String(a.details || '').trim().slice(0, 300), mins: +a.minutes || '', sections: [], groups, items,
    done: { d: date, by, rpe: a.effort ? Math.max(1, Math.min(10, +a.effort)) : '' } }, soon, unknown };
}
/** Put a logged day into the program on its date, replacing whatever was planned for that day.
    Returns { week } (1 based) or { err }. A client with no program gets a simple training log program to hold it. */
export function placeDay(c, date, w) {
  const mon = d => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
  if (!c.program || !Array.isArray(c.program.days) && !Array.isArray(c.program.plan)) {
    c.program = { name: 'Training log', note: '', start: mon(date), weeks: 1, week: 1, phases: [{ n: 'Training log', w: 'Week 1' }], phase: 0, days: [], plan: [[]],
      cardio: { z2: 120, hard: 1, hr: 'zone 2' }, corrective: [], flags: [], recovery: [], protein: null, published: true, src: 'ai' };
  }
  const p = c.program; if (!p.start) p.start = mon(date);
  const cur = Math.max(1, p.week || 1), plan = (Array.isArray(p.plan) && p.plan.length ? p.plan : [p.days || []]).map((d, i) => i === cur - 1 && Array.isArray(p.days) ? p.days : d);
  const wi = Math.floor((Date.parse(mon(date)) - Date.parse(mon(p.start))) / 6048e5);
  if (wi < 0) return { err: `That date is before ${c.name}'s program starts (${p.start}).` };
  if (wi > 103) return { err: 'That date is too far past the program.' };
  while (plan.length <= wi) plan.push([]);
  /* days the coach named Day 1, Day 2... sit on the weekdays the app spreads them over: name them so the logged day replaces the right one */
  const SPREAD = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] }, wk = plan[wi] || [];
  const named = wk.map(x => DAYS.findIndex(n => new RegExp('\\b' + n.slice(0, 3), 'i').test((x.n || '') + ' ' + (x.day || ''))));
  if (wk.length && wk.length <= 7 && !named.every(i => i >= 0)) wk.forEach((x, i) => { x.day = DAYS[SPREAD[wk.length][i]]; });
  else wk.forEach((x, i) => { if (!x.day && named[i] >= 0) x.day = DAYS[named[i]]; });
  plan[wi] = DAYS.map(n => n === w.day ? w : (plan[wi] || []).find(x => (x.day || x.n) === n)).filter(Boolean);
  p.plan = plan; p.weeks = Math.max(+p.weeks || 0, plan.length);
  if (wi === cur - 1 || plan.length === 1) p.days = JSON.parse(JSON.stringify(plan[wi]));
  if (!p.published) p.published = true;
  return { week: wi + 1 };
}
