/* W Legends client portal: data for the exercise library and the workout builder.
   The one file that knows how exercises, workouts and templates are stored. Today it saves in this browser and, when the
   portal's shared store is on, in one shared document. A real backend replaces store(), persist() and upload() here
   and nothing else in the portal changes. Loads after js/exercise-data.js.

   @typedef {Object} Exercise
   @property {string} id           stable key, made from the first name the exercise had
   @property {string} name
   @property {string} videoUrl     demo video: "/_blob/<asset id>" for an uploaded clip, or an https link
   @property {string} thumbUrl     thumbnail image
   @property {string} muscle       primary muscle group, a key of MUSCLES
   @property {string[]} secondary  secondary muscle groups, keys of MUSCLES
   @property {string} equipment    a key of GEAR
   @property {string} pattern      movement pattern, a key of PATTERNS
   @property {''|'beginner'|'intermediate'|'advanced'} difficulty
   @property {string} cues         coaching cues
   @property {string} mistakes     common mistakes
   @property {boolean} favorite
   @property {boolean} custom      added by a coach, not part of the built in list

   @typedef {Object} SetRow
   @property {'reps'|'time'|'dist'} kind   reps, seconds or meters
   @property {string} v                    the target: "8", "8 to 10", "30", "400"
   @property {number|''} w                 weight in lb, empty when the app should suggest it
   @property {number|''} rest              rest in seconds

   @typedef {Object} WorkoutExercise
   @property {string} id
   @property {string} exId          Exercise.id
   @property {string} ex            exercise name, kept so a workout still reads if the exercise is later removed
   @property {SetRow[]} sets
   @property {string|null} group    superset or circuit id, shared by the linked exercises
   @property {string|null} section  one of Workout.sections
   @property {string} note          what the client sees under the lift
   @property {number|''} rpe        target effort, 1 to 10
   @property {string} tempo
   @property {string} rx            short summary such as "4 x 8", kept for the screens that only need one line

   @typedef {Object} Workout
   @property {string} id
   @property {string} name          also mirrored to .t, the field the client screens read
   @property {string} note          coach note for the whole workout
   @property {number|''} mins       estimated duration
   @property {string[]} sections    section headers, in order
   @property {WorkoutExercise[]} items  in the order the client does them
   @property {Object<string,{rounds:number,rest:number}>} groups  rounds and rest between rounds, by group id

   @typedef {Workout & {updated:string}} Template   a workout in the template library. Assigning one always copies it. */
(() => {
'use strict';
if (!window.WLE) return;
const W = () => window.WL;
const MUSCLES = { L: 'Legs', G: 'Glutes and hamstrings', C: 'Chest', B: 'Back', S: 'Shoulders', A: 'Arms', K: 'Core', P: 'Full body', X: 'Conditioning', M: 'Mobility' };
const GEAR = { bb: 'Barbell', db: 'Dumbbell', kb: 'Kettlebell', cb: 'Cable', mc: 'Machine', lm: 'Landmine', bw: 'Bodyweight', bd: 'Bands', sl: 'Sled', rw: 'Rower', sm: 'Smith machine', tr: 'Rings or TRX', mb: 'Med ball', cd: 'Cardio machine', ot: 'Other' };
const PATTERNS = { squat: 'Squat', hinge: 'Hinge', push: 'Push', pull: 'Pull', lunge: 'Lunge', carry: 'Carry', rotation: 'Rotation', cardio: 'Cardio', core: 'Core', power: 'Jump and power', mobility: 'Mobility' };
const LEVELS = ['beginner', 'intermediate', 'advanced'], SECTIONS = ['Warm-up', 'Main Work', 'Finisher', 'Cool-down'];
const key = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const copy = o => JSON.parse(JSON.stringify(o));
function patternOf(name, a) {
  const s = name.toLowerCase();
  if (a === 'X') return 'cardio'; if (a === 'M') return 'mobility'; if (/carry/.test(s)) return 'carry';
  if ((a === 'K' || a === 'P') && /twist|woodchop|pallof|rotation|side bend/.test(s)) return 'rotation';
  if (a === 'A') return /curl|pinch/.test(s) ? 'pull' : 'push';
  if (/lunge|split squat|step up|step down|skater squat|shrimp|cossack|pistol/.test(s)) return 'lunge';
  if (a === 'P') return 'power'; if (a === 'K') return 'core'; if (a === 'L') return /jump/.test(s) ? 'power' : 'squat'; if (a === 'G') return 'hinge'; if (a === 'B') return 'pull';
  return a === 'S' && /face pull|pull apart|rear delt|reverse pec|upright row|external rotation|y raise|prone y/.test(s) ? 'pull' : 'push';
}
const gearOf = (name, a, e) => /landmine/i.test(name) ? 'lm' : a === 'X' && /^row/i.test(name) ? 'rw' : e;
const BASE = window.WLE.trim().split('\n').map(l => { const [name, a, e] = l.split('|'); return { id: key(name), name, muscle: a, equipment: gearOf(name, a, e), pattern: patternOf(name, a) }; });

/* ---------- storage ---------- */
const EMPTY = () => ({ custom: [], edits: {}, hidden: {}, favs: {}, vids: {}, thumbs: {}, templates: [], workouts: [] });
function store() {
  const db = W().db; if (!db.lib || typeof db.lib !== 'object') db.lib = {};
  const L = db.lib, e = EMPTY();
  for (const k in e) if (Array.isArray(e[k]) ? !Array.isArray(L[k]) : !L[k] || typeof L[k] !== 'object' || Array.isArray(L[k])) L[k] = e[k];
  return L;
}
const use = n => window.claude && typeof window.claude.use === 'function' ? Promise.resolve(window.claude.use(n)).catch(() => null) : Promise.resolve(null);
/* Two ways to store: the W Legends server (Cloudflare, see functions/ and DEPLOY.md) when the app is served from it,
   otherwise Claude's own storage when the app runs inside Claude. Opened as a plain file, it saves in this browser only. */
const KEYNAME = 'wl-coach-key';
const getKey = () => { try { return localStorage.getItem(KEYNAME) || ''; } catch (e) { return ''; } };
const api = (path, opt = {}) => fetch('/api/' + path, { ...opt, cache: 'no-store', headers: { ...(opt.headers || {}), 'X-Coach-Key': getKey() } });
const serverP = (/^https?:$/.test(location.protocol) ? fetch('/api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => j && j.ok && j.media ? j : null) : Promise.resolve(null)).catch(() => null);
let pulled = false, server = null, coachSession = false, remote = null, shared = false, writing = false, dirty = false, sent = '', uploads = null, keyBad = false;
const pack = () => { const L = store(), o = {}; for (const k in EMPTY()) o[k] = L[k]; return o; };
async function push() {
  /* never send before this screen has the server's library: an empty copy would replace everyone's */
  if (!(server ? (getKey() || coachSession) && pulled : remote)) return; if (writing) { dirty = true; return; }
  const body = JSON.stringify(pack()); if (body === sent) return;
  writing = true;
  try {
    if (server) { const r = await api('library', { method: 'PUT', headers: { 'content-type': 'application/json' }, body }); if (r.status === 401) { keyBad = true; uploads = false; listeners.forEach(f => f()); throw 0; } if (!r.ok) throw 0; }
    else await remote.set(JSON.parse(body));
    shared = true; sent = body;
  } catch (e) { if (!server && e && e.code !== 'unavailable') { remote = null; shared = false; } }
  writing = false; if (dirty) { dirty = false; push(); }
}
const saveLocal = () => W().save();
function persist() { saveLocal(); push(); }
const listeners = [];
function apply(d) {
  const e = EMPTY(), next = {};
  for (const k in e) next[k] = Array.isArray(e[k]) ? (Array.isArray(d[k]) ? d[k] : []) : (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? d[k] : {});
  sent = JSON.stringify(next); if (sent === JSON.stringify(pack())) return;
  Object.assign(store(), copy(next)); saveLocal(); listeners.forEach(f => f());
}
async function pull() { try { const r = await fetch('/api/library', { cache: 'no-store' }); if (!r.ok) return; const d = await r.json(); shared = true; pulled = true; if (d && Object.keys(d).length) apply(d); else if (getKey()) push(); } catch (e) {} }
const assetsP = serverP.then(s => {
  if (s) {
    server = s; uploads = !!getKey(); pull();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !writing) pull(); });
    listeners.forEach(f => f()); return null;
  }
  use('db').then(db => {
    if (!db) return; let ref; try { ref = db.doc('lib/coach'); } catch (e) { return; }
    remote = ref;
    ref.onSnapshot(snap => { if (!snap || !snap.exists || (snap.metadata && snap.metadata.hasPendingWrites)) return; shared = true; apply(snap.data() || {}); }, () => { remote = null; shared = false; });
  });
  return use('assets').then(a => { uploads = !!a; listeners.forEach(f => f()); return a; });
});
/** Save the coach key on this device and check it with the server. Resolves true when it works. */
async function setKey(k) {
  try { if (k) localStorage.setItem(KEYNAME, k); else localStorage.removeItem(KEYNAME); } catch (e) {}
  if (!server) return false;
  let good = false; try { good = (await api('auth')).ok; } catch (e) {}
  keyBad = !good && !!k; uploads = good || coachSession; if (good) push(); listeners.forEach(f => f()); return good;
}
/* one stored file: an uploaded clip or image. Returns {path} on the server, {id} inside Claude. */
async function putFile(file, kind) {
  if (server) {
    if (!getKey() && !coachSession) throw 'key';
    const r = await api('upload?kind=' + kind, { method: 'POST', headers: { 'content-type': file.type || (kind === 'thumbs' ? 'image/jpeg' : 'video/mp4') }, body: file });
    if (r.status === 401) { keyBad = true; uploads = false; throw 'key'; }
    if (!r.ok) throw 0; const j = await r.json(); if (!j || !/^(clips|thumbs)\//.test(j.path || '')) throw 0; return { path: j.path };
  }
  const A = await assetsP; if (!A) throw 'off'; const r = await A.upload(file); if (!r || !r.id) throw 0; return { id: String(r.id) };
}
function dropFile(v) {
  if (!v) return;
  if (v.path && server) api('media/' + v.path, { method: 'DELETE' }).catch(() => {});
  else if (v.id) assetsP.then(A => { if (A) A.delete(v.id).catch(() => {}); });
}

/* ---------- exercises ---------- */
function media(v) {
  if (!v || typeof v !== 'object') return '';
  if (typeof v.path === 'string' && /^(clips|thumbs)\/[A-Za-z0-9-]+\.[a-z0-9]{1,5}$/.test(v.path)) return '/api/media/' + v.path;
  if (typeof v.id === 'string' && /^[^\s"'<>\\/]+$/.test(v.id)) return '/_blob/' + v.id;
  if (typeof v.link === 'string' && /^https:\/\//i.test(v.link)) return v.link;
  return typeof v.data === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v.data) ? v.data : '';
}
const rawCustom = c => ({ id: c.id || key(c.n || c.name), name: String(c.name || c.n || ''), muscle: c.muscle || c.a, secondary: c.secondary, equipment: c.equipment || c.e, pattern: c.pattern || patternOf(String(c.name || c.n || ''), c.muscle || c.a), difficulty: c.difficulty, cues: c.cues, mistakes: c.mistakes, custom: true });
function shape(raw, L) {
  const m = { ...raw, ...(raw.custom ? {} : L.edits[raw.id] || {}) }, local = (W().db.thumbsLocal || {})[raw.id];
  return { id: raw.id, name: String(m.name || raw.name), muscle: MUSCLES[m.muscle] ? m.muscle : 'P', secondary: Array.isArray(m.secondary) ? m.secondary.filter(x => MUSCLES[x]) : [], equipment: GEAR[m.equipment] ? m.equipment : 'ot', pattern: PATTERNS[m.pattern] ? m.pattern : 'power',
    difficulty: LEVELS.includes(m.difficulty) ? m.difficulty : '', cues: String(m.cues || ''), mistakes: String(m.mistakes || ''), videoUrl: media(L.vids[raw.id]), thumbUrl: media(L.thumbs[raw.id]) || media(local), favorite: !!L.favs[raw.id], custom: !!raw.custom };
}
/** @returns {Exercise[]} every exercise the coaches can pick, their own first */
function exercises() {
  const L = store(), seen = new Set(), out = [];
  const add = raw => { if (!raw.id || seen.has(raw.id) || L.hidden[raw.id]) return; seen.add(raw.id); out.push(shape(raw, L)); };
  L.custom.forEach(c => add(rawCustom(c))); BASE.forEach(add); return out;
}
const exercise = id => exercises().find(x => x.id === id) || null;
const byName = name => exercise(key(name)) || exercises().find(x => key(x.name) === key(name)) || null;
/** Search by name, with the muscle, equipment and pattern words counting too, so "dumbbell lateral raise" finds Lateral raise. */
function search(f) {
  const words = String(f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return exercises().filter(x => (f.muscle === 'All' || !f.muscle || x.muscle === f.muscle || x.secondary.includes(f.muscle)) && (f.gear === 'Any' || !f.gear || x.equipment === f.gear) && (f.pattern === 'Any' || !f.pattern || x.pattern === f.pattern) && (!f.fav || x.favorite)
    && (!words.length || (t => words.every(w => t.includes(w)))((x.name + ' ' + MUSCLES[x.muscle] + ' ' + GEAR[x.equipment] + ' ' + PATTERNS[x.pattern]).toLowerCase())))
    .sort((a, b) => (b.favorite - a.favorite));
}
/** Create an exercise, or update one when id is given. Returns the id, or '' when the name is taken. */
function saveExercise(d, id) {
  const L = store(), rec = { name: String(d.name || '').trim().replace(/\s+/g, ' ').slice(0, 60), muscle: MUSCLES[d.muscle] ? d.muscle : 'P', secondary: (d.secondary || []).filter(x => MUSCLES[x] && x !== d.muscle), equipment: GEAR[d.equipment] ? d.equipment : 'ot', pattern: PATTERNS[d.pattern] ? d.pattern : 'power', difficulty: LEVELS.includes(d.difficulty) ? d.difficulty : '', cues: String(d.cues || '').slice(0, 600), mistakes: String(d.mistakes || '').slice(0, 600) };
  if (!key(rec.name)) return '';
  if (exercises().some(x => x.id !== id && key(x.name) === key(rec.name))) return '';
  if (id) { const i = L.custom.findIndex(c => rawCustom(c).id === id); if (i >= 0) L.custom[i] = { id, ...rec }; else L.edits[id] = rec; }
  else { id = key(rec.name); if (L.hidden[id]) { delete L.hidden[id]; L.edits[id] = rec; } else if (BASE.some(b => b.id === id) || L.custom.some(c => rawCustom(c).id === id)) id = uid('e'); if (!L.edits[id]) L.custom.unshift({ id, ...rec }); }
  persist(); return id;
}
function clearMedia(L, id) { for (const k of ['vids', 'thumbs']) { const v = L[k][id]; delete L[k][id]; dropFile(v); } if (W().db.thumbsLocal) delete W().db.thumbsLocal[id]; }
function deleteExercise(id) { const L = store(), n = L.custom.length; L.custom = L.custom.filter(c => rawCustom(c).id !== id); if (L.custom.length === n) L.hidden[id] = 1; delete L.edits[id]; delete L.favs[id]; clearMedia(L, id); persist(); }
function toggleFav(id) { const L = store(); if (L.favs[id]) delete L.favs[id]; else L.favs[id] = 1; persist(); return !!L.favs[id]; }
function setLink(id, url) { const L = store(), old = L.vids[id]; L.vids[id] = { link: url }; dropFile(old); persist(); }
function clearVideo(id) { const L = store(), v = L.vids[id]; delete L.vids[id]; dropFile(v); persist(); }
/* a still from the clip, for the thumbnail */
function frame(file) {
  return new Promise(res => {
    const v = document.createElement('video'), url = URL.createObjectURL(file), end = b => { URL.revokeObjectURL(url); res(b); }; let done = false;
    const grab = () => { if (done) return; done = true; try { const c = document.createElement('canvas'), s = Math.min(1, 480 / (v.videoWidth || 480)); c.width = Math.round((v.videoWidth || 480) * s); c.height = Math.round((v.videoHeight || 270) * s); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(b => end(b), 'image/jpeg', .8); } catch (e) { end(null); } };
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { grab(); } }; v.onseeked = grab; v.onerror = () => { done = true; end(null); };
    setTimeout(() => { if (!done) { done = true; end(null); } }, 6000); v.src = url;
  });
}
const limit = () => (server ? 100 : 20) * 1024 * 1024, limitMB = () => limit() / 1048576;
const why = (e, name) => e === 'key' ? 'Your coach key is missing or wrong. Enter it at the top of the Exercise library.' : e === 'off' ? 'Uploads are not open in this view. Paste a link instead.' : `${name} did not upload. Check that the file is a video and try again.`;
/** Upload a demo clip for an exercise and take its thumbnail from the clip. Resolves '' or the reason it failed. */
async function uploadVideo(id, file) {
  const x = exercise(id), name = x ? x.name : file.name;
  if (file.size > limit()) return `${file.name} is ${Math.round(file.size / 1048576)} MB. The limit is ${limitMB()} MB a clip, so trim it or export it at 1080p or 720p.`;
  try {
    const f = await putFile(file, 'clips'), L = store(), old = L.vids[id]; L.vids[id] = f; dropFile(old);
    if (!L.thumbs[id]) { const still = await frame(file); if (still) { try { L.thumbs[id] = await putFile(still, 'thumbs'); } catch (e) {} } }
    persist(); return '';
  } catch (e) { return why(e, name); }
}
/** Set the thumbnail from an image file. Uploads it when uploads are open, otherwise keeps a small copy in this browser. */
async function uploadThumb(id, file, shrink) {
  const L = store();
  try {
    if (uploads) { const f = await putFile(file, 'thumbs'), old = L.thumbs[id]; L.thumbs[id] = f; dropFile(old); persist(); return ''; }
    if (!shrink) return 'Uploads are not open in this view.';
    (W().db.thumbsLocal = W().db.thumbsLocal || {})[id] = { data: await shrink(file) }; saveLocal(); return '';
  } catch (e) { return e === 'key' || e === 'off' ? why(e) : 'That image could not be opened.'; }
}

/* ---------- workouts ---------- */
const DEFAULT = { cardio: ['time', '600', 1], mobility: ['reps', '10', 2], power: ['reps', '3', 4], core: ['reps', '12', 3] };
const setRow = (kind, v) => ({ kind: kind || 'reps', v: String(v == null ? '' : v), w: '', rest: '' });
const fmt = s => s.kind === 'time' ? (+s.v >= 60 && +s.v % 60 === 0 ? +s.v / 60 + ' min' : s.v + ' s') : s.kind === 'dist' ? (+s.v >= 1000 && +s.v % 1000 === 0 ? +s.v / 1000 + ' km' : s.v + ' m') : String(s.v);
function rxOf(it) {
  const s = it.sets || []; if (!s.length) return it.rx || '';
  return s.every(x => String(x.v) === String(s[0].v)) ? (s.length === 1 && s[0].kind !== 'reps' ? fmt(s[0]) : s.length + ' x ' + fmt(s[0])) : s.map(fmt).join(', ') + (s[0].kind === 'reps' ? ' reps' : '');
}
/* older programs carry one line such as "4 x 8", "6 x 20 m" or "10 min". Turn it into set rows. */
function toSets(rx) {
  const t = String(rx || '').trim(); let m;
  const rows = (n, kind, v) => Array.from({ length: Math.max(1, Math.min(20, +n || 1)) }, () => setRow(kind, v));
  if ((m = /^(\d+) x (\d+(?:\.\d+)?) ?(km|min|m|s)\b\s*(.*)$/.exec(t))) return { sets: rows(m[1], m[3] === 's' || m[3] === 'min' ? 'time' : 'dist', m[3] === 'min' ? m[2] * 60 : m[3] === 'km' ? m[2] * 1000 : m[2]), note: m[4] ? (m[2] + ' ' + m[3] + ' ' + m[4]).trim() : '' };
  if ((m = /^(\d+) x (.+)$/.exec(t))) return { sets: rows(m[1], 'reps', m[2]), note: '' };
  if ((m = /^(\d+(?:\.\d+)?) ?(km|min|m|s)\b\s*(.*)$/.exec(t))) return { sets: rows(1, m[2] === 's' || m[2] === 'min' ? 'time' : 'dist', m[2] === 'min' ? m[1] * 60 : m[2] === 'km' ? m[1] * 1000 : m[1]), note: m[3] || '' };
  return { sets: rows(3, 'reps', '10'), note: t };
}
/** @returns {WorkoutExercise} */
function newItem(x) { const d = DEFAULT[x.pattern] || ['reps', '10', 3], it = { id: uid('x'), exId: x.id, ex: x.name, sets: Array.from({ length: d[2] }, () => setRow(d[0], d[1])), group: null, section: null, note: '', rpe: '', tempo: '' }; it.rx = rxOf(it); return it; }
/** Bring a workout, old or new, to the full shape. Safe to run more than once. */
function upgrade(w) {
  if (!w.id) w.id = uid('w'); w.name = w.name || w.t || ''; w.t = w.name; w.note = w.note || ''; if (w.mins == null) w.mins = '';
  if (!Array.isArray(w.sections)) w.sections = []; if (!w.groups || typeof w.groups !== 'object') w.groups = {}; if (!Array.isArray(w.items)) w.items = [];
  w.items.forEach(it => {
    if (!it.id) it.id = uid('x'); if (!it.exId) it.exId = key(it.ex);
    if (!Array.isArray(it.sets) || !it.sets.length) { const c = toSets(it.rx); it.sets = c.sets; if (c.note && !it.note) it.note = c.note; }
    it.group = it.group || null; it.section = it.section || null; it.note = it.note || ''; if (it.rpe == null) it.rpe = ''; it.tempo = it.tempo || '';
  });
  return normalize(w);
}
/** @returns {Workout} */
const newWorkout = (name, note, mins) => upgrade({ name: String(name || '').slice(0, 60), note: String(note || '').slice(0, 300), mins: mins || '', items: [] });
/* keep the order honest: sections in their order, linked exercises together, groups of one dissolved, summaries fresh */
function normalize(w) {
  const first = {}, count = {};
  w.items.forEach((it, i) => { if (it.section != null && !w.sections.includes(it.section)) it.section = null; if (it.group) { if (first[it.group] == null) first[it.group] = i; count[it.group] = (count[it.group] || 0) + 1; } });
  w.items.forEach(it => { if (it.group && count[it.group] < 2) it.group = null; else if (it.group) { it.section = w.items[first[it.group]].section; if (!w.groups[it.group]) w.groups[it.group] = { rounds: 3, rest: 60 }; } });
  for (const g in w.groups) if (!(count[g] >= 2)) delete w.groups[g];
  const ord = s => s == null ? -1 : w.sections.indexOf(s);
  w.items = w.items.map((it, i) => ({ it, a: ord(it.section), b: it.group ? first[it.group] : i, c: i })).sort((x, y) => x.a - y.a || x.b - y.b || x.c - y.c).map(x => x.it);
  w.items.forEach(it => { it.rx = rxOf(it); }); w.t = w.name;
  return w;
}
/** A deep copy with fresh ids, so the copy and the original never touch each other again. */
function cloneWorkout(w) {
  const c = copy(w), map = {}; c.id = uid('w'); c.groups = {};
  c.items.forEach(it => { it.id = uid('x'); if (it.group) { if (!map[it.group]) { map[it.group] = uid('g'); c.groups[map[it.group]] = { ...(w.groups[it.group] || { rounds: 3, rest: 60 }) }; } it.group = map[it.group]; } });
  return c;
}
/* a workout as the coach sees it: single exercises and linked blocks, in order */
function blocks(w) { const out = []; w.items.forEach(it => { const last = out[out.length - 1]; if (it.group && last && last.gid === it.group) last.items.push(it); else out.push({ bid: it.group ? 'g:' + it.group : 'i:' + it.id, gid: it.group || '', section: it.section, items: [it] }); }); return out; }
/* A1, A2, B1: a letter for each linked block, a number for each exercise in it */
function labels(w) { const out = {}; let n = 0; blocks(w).forEach(b => { if (!b.gid) return; const L = String.fromCharCode(65 + (n++ % 26)); b.items.forEach((it, i) => { out[it.id] = L + (i + 1); }); }); return out; }
function link(w, ids) { const pickd = w.items.filter(it => ids.includes(it.id) && !it.group); if (pickd.length < 2) return ''; const g = uid('g'); pickd.forEach(it => { it.group = g; }); w.groups[g] = { rounds: 3, rest: 60 }; normalize(w); return g; }
function unlink(w, g) { w.items.forEach(it => { if (it.group === g) it.group = null; }); delete w.groups[g]; normalize(w); }
const blockOf = (w, bid) => blocks(w).find(b => b.bid === bid) || null;
/* Drop a block in front of another block, or at the end of a section ("s:Name", "s:" for no section).
   A linked exercise only moves inside its own block. */
function move(w, src, dst) {
  if (src === dst) return false;
  const item = id => w.items.find(it => it.id === id);
  if (src.startsWith('i:') && item(src.slice(2)) && item(src.slice(2)).group) {
    const a = item(src.slice(2)), b = dst.startsWith('i:') ? item(dst.slice(2)) : null; if (!b || b.group !== a.group) return false;
    w.items.splice(w.items.indexOf(a), 1); w.items.splice(w.items.indexOf(b), 0, a); normalize(w); return true;
  }
  const sb = blockOf(w, src); if (!sb) return false;
  let at, section;
  if (dst.startsWith('s:')) { section = dst.slice(2) || null; at = null; }
  else { const t = dst.startsWith('g:') ? (blockOf(w, dst) || {}).items : [item(dst.slice(2))]; if (!t || !t[0]) return false; const head = t[0].group ? w.items.find(it => it.group === t[0].group) : t[0]; if (sb.items.includes(head)) return false; at = head; section = head.section; }
  w.items = w.items.filter(it => !sb.items.includes(it)); sb.items.forEach(it => { it.section = section; });
  if (at) w.items.splice(w.items.indexOf(at), 0, ...sb.items); else { let i = w.items.length; if (section == null) { const j = w.items.findIndex(it => it.section != null); if (j >= 0) i = j; } else { const idx = w.items.map(it => it.section).lastIndexOf(section); i = idx >= 0 ? idx + 1 : w.items.length; } w.items.splice(i, 0, ...sb.items); }
  normalize(w); return true;
}
/* one step up or down among the blocks of the same section */
function step(w, bid, dir) { const bs = blocks(w), i = bs.findIndex(b => b.bid === bid), j = i + dir; if (i < 0 || !bs[j] || bs[j].section !== bs[i].section) return false; const a = bs[i], b = bs[j], rest = w.items.filter(it => !a.items.includes(it)), at = dir < 0 ? rest.indexOf(b.items[0]) : rest.indexOf(b.items[b.items.length - 1]) + 1; rest.splice(at, 0, ...a.items); w.items = rest; normalize(w); return true; }
function dupItem(w, id) { const i = w.items.findIndex(it => it.id === id); if (i < 0) return; const c = copy(w.items[i]); c.id = uid('x'); w.items.splice(i + 1, 0, c); normalize(w); }
function dupBlock(w, g) { const mem = w.items.filter(it => it.group === g); if (!mem.length) return; const ng = uid('g'), cs = mem.map(it => ({ ...copy(it), id: uid('x'), group: ng })); w.groups[ng] = { ...(w.groups[g] || { rounds: 3, rest: 60 }) }; w.items.splice(w.items.indexOf(mem[mem.length - 1]) + 1, 0, ...cs); normalize(w); }
function removeItems(w, test) { w.items = w.items.filter(it => !test(it)); normalize(w); }
/** Swap the exercise and keep every set, weight and note already entered. */
function swap(w, id, x) { const it = w.items.find(i => i.id === id); if (it && x) { it.exId = x.id; it.ex = x.name; } }
function addSection(w, name) { name = String(name || '').trim().slice(0, 30); if (name && !w.sections.includes(name)) w.sections.push(name); return name; }
function removeSection(w, name) { w.sections = w.sections.filter(s => s !== name); normalize(w); }

/* ---------- templates ---------- */
/** @returns {Template[]} */
const templates = () => store().workouts;
function saveAsTemplate(w) { const t = cloneWorkout(upgrade(w)); t.updated = W().today(); delete t.n; store().workouts.unshift(t); persist(); return t.id; }
function deleteTemplate(id) { const L = store(); L.workouts = L.workouts.filter(t => t.id !== id); persist(); }
const touchTemplate = t => { t.updated = W().today(); };

window.WLD = { MUSCLES, GEAR, PATTERNS, LEVELS, SECTIONS, key, uid, store, persist, saveLocal, onChange: f => listeners.push(f), isShared: () => shared, canUpload: () => uploads, viaSession: () => coachSession && !getKey(), coachSignedIn(f) { coachSession = !!f; if (server) { uploads = coachSession || !!getKey(); if (f) push(); listeners.forEach(fn => fn()); } }, onServer: () => !!server, hasKey: () => !!getKey(), keyBad: () => keyBad, setKey, limitMB,
  exercises, exercise, byName, search, saveExercise, deleteExercise, toggleFav, setLink, clearVideo, uploadVideo, uploadThumb,
  setRow, fmt, rxOf, toSets, newItem, newWorkout, upgrade, normalize, cloneWorkout, blocks, labels, link, unlink, move, step, dupItem, dupBlock, removeItems, swap, addSection, removeSection,
  templates, saveAsTemplate, deleteTemplate, touchTemplate };
})();
