/* W Legends client portal: Train.
   One tab for everything a client does in the gym: today's session, the program, booked sessions and the video library.
   The session logger suggests each load from the last session, shows the reason, starts the rest clock, offers coach
   approved swaps and eases the day when readiness is low. Loads after js/nutrition.js. */
(() => {
'use strict';
const X = window.WLX; if (!X) return;
const W = () => window.WL, esc = v => W().esc(v), $id = id => document.getElementById(id);
const NX = () => window.WLNX || null;
const addDays = (s, n) => { const d = W().pd(s); d.setDate(d.getDate() + n); return W().iso(d); };
const r5 = n => Math.round(n / 5) * 5, fmtN = n => Math.round(n).toLocaleString('en-US');
const h2 = html => html.replace('<h1>', '<h2>').replace('</h1>', '</h2>');
const first = n => W().first(n || 'your coach');

/* ---------- exercise knowledge: a starter list for the coaches to edit ---------- */
const BARBELL = ['Back squat', 'Box squat', 'Front squat', 'Deadlift', 'Romanian deadlift', 'Bench press', 'Overhead press', 'Barbell row', 'Hip thrust'];
const LOWER = /squat|deadlift|hip thrust|leg press|lunge|step up/i;
/* coach approved swaps, grouped by movement. A swap keeps the sets and reps and tracks its own loads. */
const SWAPS = [
  ['Back squat', 'Box squat', 'Front squat', 'Goblet squat', 'Leg press'], ['Deadlift', 'Trap bar deadlift', 'Romanian deadlift', 'Hip thrust'],
  ['Bulgarian split squat', 'Step up', 'Reverse lunge', 'Split squat'], ['Bench press', 'Neutral grip dumbbell press', 'Incline dumbbell press', 'Machine chest press'],
  ['Overhead press', 'Landmine press', 'Seated dumbbell press', 'Machine shoulder press'], ['Weighted pull up', 'Lat pulldown', 'Neutral grip pulldown', 'Assisted pull up'],
  ['Barbell row', 'Chest supported row', 'Single arm cable row', 'Seated cable row'], ['Hamstring curl', 'Stability ball leg curl', 'Glute ham raise'],
  ['Dips', 'Close grip push up', 'Rope pushdown'], ['Kettlebell swing', 'Cable pull through', 'Hip thrust'], ['Wall balls', 'Dumbbell thruster', 'Goblet squat'],
  ['Hanging knee raise', 'Dead bug', 'Pallof press'], ['Sled push', 'Assault bike', 'Farmers carry']
];
/* movements each sore area should stay away from */
const HARD_ON = {
  'Lower back': ['Back squat', 'Front squat', 'Deadlift', 'Romanian deadlift', 'Barbell row', 'Kettlebell swing'], Shoulder: ['Overhead press', 'Bench press', 'Dips', 'Weighted pull up', 'Wall balls'],
  Knee: ['Back squat', 'Bulgarian split squat', 'Reverse lunge', 'Split squat', 'Wall balls'], Hip: ['Bulgarian split squat', 'Back squat'], 'Elbow or wrist': ['Dips', 'Close grip push up', 'Weighted pull up'],
  Neck: ['Overhead press'], 'Ankle or foot': ['Step up', 'Reverse lunge', 'Sled push']
};
function parseRx(rx) {
  const mx = /^(\d+) x max/.exec(rx || ''); if (mx) return { kind: 'lift', sets: +mx[1], reps: 0 };
  const m = /^(\d+) x (\d+)(?: to (\d+))?\s*(.*)$/.exec(rx || ''); if (!m) return { kind: 'task' };
  if (/^(m|s|min|km)\b/.test(m[4])) return { kind: 'work', sets: +m[1], label: rx.replace(/^\d+ x /, '') };
  return { kind: 'lift', sets: +m[1], reps: +m[2] };
}

/* ---------- lift history ---------- */
function history(c) {
  if (!c.lifts) {
    c.lifts = {};
    /* sessions the coach logged by voice or by hand read like "Deadlift 5 x 3 at 345 lb" */
    c.workouts.forEach(w => { const re = /([A-Z][A-Za-z ]+?) (\d+) x (\d+) at (\d+(?:\.\d+)?) lb/g; let m; while ((m = re.exec(w.x || ''))) (c.lifts[m[1].trim()] = c.lifts[m[1].trim()] || []).push({ d: w.d, tgt: +m[3], feel: 'solid', sets: Array.from({ length: +m[2] }, () => ({ w: +m[4], r: +m[3] })) }); });
  }
  return c.lifts;
}
const lastOf = (c, ex) => (history(c)[ex] || []).slice().sort((a, b) => a.d < b.d ? 1 : -1)[0];
/* The next load, with the reason. Hit every rep with room to spare and it goes up. Miss reps and it holds or drops.
   A new rep target converts the last load through an estimated max. Low readiness never adds weight. */
function suggest(c, ex, reps, low) {
  const h = lastOf(c, ex), pr = c.prs.find(p => p.lift === ex && p.u !== 'time'), big = LOWER.test(ex);
  if (h && h.sets.some(s => s.w)) {
    const top = Math.max(...h.sets.map(s => +s.w || 0)), done = h.sets.filter(s => +s.w === top), tgt = h.tgt || done[0].r, missed = done.filter(s => s.r < tgt).length;
    const last = `Last time: ${h.sets.length} x ${tgt} at ${top} lb.`;
    let w, why;
    if (tgt !== reps) { w = r5(top * (1 + tgt / 30) / (1 + reps / 30)); why = `${reps < tgt ? 'Fewer' : 'More'} reps this phase, so the load ${w >= top ? 'goes up' : 'comes down'} to match.`; }
    else if (missed >= 2) { w = r5(top * .95); why = 'You missed reps on two sets. Drop 5% and own every rep.'; }
    else if (missed || h.feel === 'max') { w = top; why = missed ? 'One set came up short. Same load, every rep this time.' : 'That was all out. Same load until it moves better.'; }
    else if (h.feel === 'easy') { w = top + (big ? 10 : 5); why = `Every rep, with 3 or more left. Add ${big ? 10 : 5} lb.`; }
    else { w = top + 5; why = 'Every rep, with 1 or 2 left. Add 5 lb.'; }
    if (low && w > top) { w = top; why = 'Readiness is low today, so hold the load.'; }
    return { w, why: last + ' ' + why };
  }
  if (pr) { const w = r5(pr.now * (reps <= 3 ? .88 : reps <= 6 ? .8 : .68)); return { w, why: `No log for this one yet. Start near ${w} lb, built from your best of ${pr.now}.` }; }
  return { w: '', why: 'First time logging this. Pick a load that leaves 2 reps in the tank.' };
}
const plates = w => { let side = (w - 45) / 2; if (!(side > 0)) return w >= 45 ? 'Bar only' : ''; const out = []; for (const p of [45, 35, 25, 10, 5, 2.5]) while (side >= p - .01) { out.push(p); side -= p; } return out.join(', ') + ' a side'; };
const warmup = w => w >= 95 ? ['Bar x 10', ...[[.4, 5], [.6, 3], [.8, 1]].map(([f, r]) => Math.max(45, r5(w * f)) + ' x ' + r)].join(' · ') : '';

/* ---------- readiness: check in, watch and yesterday's food ---------- */
function readiness(c) {
  const t = W().today(), out = { low: false, why: [], call: '' }, ci = (c.checkins || []).find(x => x.d === t);
  if (ci) { out.call = X.ready(ci).call; if (/lighter/i.test(out.call)) { out.low = true; out.why.push('your check in'); } }
  try { const st = window.WLW ? window.WLW.stats(window.WLW.ensure(c)) : null; if (st && st.read && st.end >= addDays(t, -2)) { out.watch = st.read.t; if (/under/i.test(st.read.t)) { out.low = true; out.why.push('your watch'); } } } catch (e) {}
  const N = NX(), n = N && N.nutri(c).plan ? N.nutri(c) : null;
  if (n) { const y = addDays(t, -1), tot = N.dayTotals(n, y), tg = N.targetFor(n, y); if (tot.meals >= 2 && tot.k < tg.kcal * .7) { out.low = true; out.why.push(`yesterday's food, ${fmtN(tot.k)} of ${fmtN(tg.kcal)} calories`); } }
  return out;
}

/* ---------- a session ---------- */
let tsec = 'today', pick = null, sess = null, done = null, rest = null, tick = null;
const live = c => { if (sess && sess.cid !== c.id) sess = null; if (!sess && c.live && c.live.cid === c.id) sess = c.live; return sess; };
function nextDay(c) {
  const days = c.program.days; if (c.dayIx != null) return c.dayIx % days.length;
  const last = c.workouts.length ? W().byDate(c.workouts)[0] : null, i = last ? days.findIndex(d => d.t === last.t) : -1;
  return i < 0 ? 0 : (i + 1) % days.length;
}
function build(c, ex, rxText, low, main) {
  const rx = parseRx(rxText), o = { ex, rx: rxText, kind: rx.kind, main: main ? 1 : 0 };
  if (rx.kind === 'lift') {
    const sg = rx.reps ? suggest(c, ex, rx.reps, low) : { w: '', why: 'As many clean reps as you can.' }, n = low ? Math.max(2, rx.sets - 1) : rx.sets;
    Object.assign(o, { tgt: rx.reps, why: sg.why, feel: 'solid', cut: n < rx.sets ? 1 : 0, sets: Array.from({ length: n }, () => ({ w: sg.w, r: rx.reps || '', done: 0 })) });
  } else if (rx.kind === 'work') Object.assign(o, { label: rx.label, sets: Array.from({ length: rx.sets }, () => ({ done: 0 })) });
  else o.sets = [{ done: 0 }];
  return o;
}
/* A workout built in the coach's builder: per set targets, coach set weights and rest, linked blocks and sections. */
const workText = s => s.kind === 'time' ? (+s.v >= 60 && +s.v % 60 === 0 ? +s.v / 60 + ' min' : s.v + ' s') : (+s.v >= 1000 && +s.v % 1000 === 0 ? +s.v / 1000 + ' km' : s.v + ' m');
function buildItem(c, day, it, low, main, labels) {
  if (!Array.isArray(it.sets) || !it.sets.length) return Object.assign(build(c, it.ex, it.rx, low, main), it.note ? { note: it.note } : {});
  const g = it.group && day.groups ? day.groups[it.group] : null, rows = g ? Array.from({ length: Math.max(1, +g.rounds || 1) }, (_, r) => it.sets[Math.min(r, it.sets.length - 1)]) : it.sets, kind = rows[0].kind || 'reps';
  const o = { ex: it.ex, rx: it.rx, main: main ? 1 : 0, note: it.note || '', lab: labels[it.id] || '', sec: it.section || '', gid: it.group || '', meta: [it.tempo ? 'Tempo ' + it.tempo : '', it.rpe ? 'Target RPE ' + it.rpe : ''].filter(Boolean).join(' · ') };
  if (g) { const mem = day.items.filter(x => x.group === it.group); o.ginfo = mem[0] === it ? `${mem.length > 2 ? 'Circuit' : 'Superset'} ${o.lab.charAt(0)}: ${rows.length} round${rows.length === 1 ? '' : 's'}, rest ${+g.rest || 0} s between rounds` : ''; o.glast = mem[mem.length - 1] === it ? 1 : 0; o.grest = +g.rest || 0; }
  if (kind === 'reps') {
    const reps = parseInt(rows[0].v, 10) || 0, sg = reps ? suggest(c, it.ex, reps, low) : { w: '', why: 'As many clean reps as you can.' }, setByCoach = rows.some(s => s.w !== '' && s.w != null), n = low && !g && rows.length > 2 ? rows.length - 1 : rows.length;
    return Object.assign(o, { kind: 'lift', tgt: reps, feel: 'solid', cut: n < rows.length ? 1 : 0, why: setByCoach ? 'Your coach set this load.' : sg.why, sets: rows.slice(0, n).map(s => ({ w: s.w !== '' && s.w != null ? +s.w : sg.w, r: parseInt(s.v, 10) || '', rest: +s.rest || 0, done: 0 })) });
  }
  return Object.assign(o, { kind: 'work', label: workText(rows[0]), sets: rows.map(s => ({ done: 0, what: workText(s), rest: +s.rest || 0 })) });
}
function start(c, i, full) {
  const day = c.program.days[i], rd = readiness(c), low = rd.low && !full;
  sess = { cid: c.id, i, t: day.t, d: W().today(), low: low ? 1 : 0, why: rd.why, effort: 8, note: '', items: (labels => day.items.map((it, k) => buildItem(c, day, it, low, k === 0, labels)))(window.WLD && day.groups ? window.WLD.labels(day) : {}) };
  c.live = sess; done = null; W().save();
}
const keep = c => { c.live = sess; W().save(); };
const counts = () => { const all = sess.items.flatMap(i => i.sets); return [all.filter(s => s.done).length, all.length]; };
function swapsFor(c, o) {
  const inj = (c.intake && c.intake.injuries) || [], bad = new Set(inj.flatMap(a => HARD_ON[a] || [])), src = o.orig || o.ex;
  const opts = [...new Set(SWAPS.filter(g => g.includes(src) || g.includes(o.ex)).flat())].filter(x => x !== o.ex && !bad.has(x));
  return opts.map(x => [x, bad.has(src) ? 'Easier on your ' + inj.filter(a => (HARD_ON[a] || []).includes(src)).join(' and ').toLowerCase() : '']);
}
function exCard(c, o, i) {
  const allDone = o.sets.every(s => s.done), w0 = +((o.sets[0] || {}).w) || 0, bar = o.kind === 'lift' && BARBELL.includes(o.ex) && w0 >= 45;
  const rows = o.sets.map((s, k) => o.kind === 'lift'
    ? `<div class="tr-set${s.done ? ' on' : ''}" data-s="${k}"><span class="disp">${k + 1}</span><label><span>lb</span><input type="number" inputmode="decimal" step="2.5" min="0" data-trf="w" value="${s.w}" aria-label="Set ${k + 1} weight in pounds"></label><label><span>reps</span><input type="number" inputmode="numeric" min="0" data-trf="r" value="${s.r}" aria-label="Set ${k + 1} reps"></label><button class="chip" type="button" data-tr="done" aria-pressed="${!!s.done}">${s.done ? 'Done' : 'Log set'}</button></div>`
    : `<div class="tr-set tr-plain${s.done ? ' on' : ''}" data-s="${k}"><span class="disp">${o.sets.length > 1 ? k + 1 : ''}</span><span class="tr-what">${esc(o.kind === 'work' ? s.what || o.label : o.rx)}</span><button class="chip" type="button" data-tr="done" aria-pressed="${!!s.done}">${s.done ? 'Done' : 'Mark done'}</button></div>`).join('');
  const sw = o.swap ? swapsFor(c, o) : null;
  return `<article class="card tr-ex" data-i="${i}" id="trEx${i}"><div class="tr-ex-top"><div><p class="soft small">${o.lab ? '<strong>' + esc(o.lab) + '</strong> · ' : ''}${esc(o.rx)}${o.meta ? ' · ' + esc(o.meta) : ''}${o.cut ? ' · one set less today' : ''}${o.orig ? ' · swapped from ' + esc(o.orig) : ''}</p><h3>${esc(o.ex)}</h3></div><div class="chips">${window.WLB && window.WLB.video(o.ex) ? `<button class="chip" type="button" data-pb="demo" data-x="${esc(o.ex)}">Demo</button>` : ''}${SWAPS.some(g => g.includes(o.orig || o.ex)) ? `<button class="chip" type="button" data-tr="swap" aria-expanded="${!!o.swap}">Swap</button>` : ''}</div></div>
    ${o.note ? `<p class="small tr-why"><strong>Coach note:</strong> ${esc(o.note)}</p>` : ''}${window.WLB && window.WLB.cues(o.ex) ? `<p class="soft small tr-why"><strong>Cues:</strong> ${esc(window.WLB.cues(o.ex))}</p>` : ''}${o.why ? `<p class="small tr-why">${esc(o.why)}</p>` : ''}${bar ? `<p class="soft small">Bar math for ${w0} lb: ${plates(w0)}.${o.main && warmup(w0) ? ' Warm up: ' + warmup(w0) + '.' : ''}</p>` : ''}
    ${sw ? `<div class="tr-swaps"><p class="soft small">Coach approved swaps. Same sets and reps.</p>${sw.map(([x, note]) => `<button type="button" class="nx-res" data-tr="useswap" data-x="${esc(x)}"><span>${esc(x)}</span><small class="soft">${esc(note)}</small></button>`).join('') || '<p class="soft small">Nothing on the list fits. Message your coach.</p>'}</div>` : ''}
    <div class="tr-sets">${rows}</div>
    ${o.kind === 'lift' && allDone ? `<div class="tr-feel"><span class="soft small">Last set felt</span><div class="chips" role="group" aria-label="How the last set felt">${[['easy', 'Easy, 3 or more left'], ['solid', 'Solid, 1 or 2 left'], ['max', 'All out']].map(([k, l]) => `<button class="chip" type="button" data-tr="feel" data-k="${k}" aria-pressed="${o.feel === k}">${l}</button>`).join('')}</div></div>` : ''}</article>`;
}
const restBar = () => rest ? `<div class="tr-rest" id="trRest" role="timer" aria-live="off"><span class="soft small">Rest</span><span class="disp" id="trClock"></span><button class="chip" type="button" data-tr="rest30">Add 30 s</button><button class="chip" type="button" data-tr="restskip">Skip</button></div>` : '';
function sessionHTML(c) {
  const [d, all] = counts(), day = c.program.days[sess.i];
  return `<div class="tr-session"><div class="head"><div><p class="soft">${esc(day.n)} · Week ${c.program.week} · ${d} of ${all} sets</p><h2>${esc(sess.t)}</h2></div><button class="chip" type="button" data-tr="leave">Leave session</button></div>
    <div class="prog" aria-hidden="true" style="margin:0 0 16px"><i id="trBar" style="width:${Math.round(d / all * 100)}%"></i></div>
    ${sess.low ? `<div class="card tr-low"><p class="soft small">Readiness</p><h3 style="margin:6px 0 6px">Go lighter today</h3><p>That call comes from ${esc(sess.why.join(' and '))}. One set less on every lift, loads hold, and stop 2 reps short. Your coach can see this.</p><button class="chip" type="button" data-tr="full" style="margin-top:12px">I feel good, run it as written</button></div>` : ''}
    <div class="grid">${sess.items.map((o, i) => `${o.sec && (!i || sess.items[i - 1].sec !== o.sec) ? `<h3 class="tr-sec">${esc(o.sec)}</h3>` : ''}${o.ginfo ? `<p class="small tr-ginfo"><strong>${esc(o.ginfo)}.</strong> One set of each, back to back, then rest.</p>` : ''}${exCard(c, o, i)}`).join('')}</div>
    <div class="card x-row"><h3>Finish</h3><p class="soft small" style="margin:6px 0 10px">How hard was the whole session? Your next loads use this.</p><div class="chips" role="group" aria-label="Effort out of 10">${[5, 6, 7, 8, 9, 10].map(v => `<button class="chip" type="button" data-tr="effort" data-v="${v}" aria-pressed="${sess.effort === v}">${v}</button>`).join('')}</div>
      <div class="field" style="margin:14px 0"><label for="trNote">Anything your coach should know?</label><input id="trNote" maxlength="200" value="${esc(sess.note || '')}"></div><button class="btn" type="button" data-tr="finish">Finish session</button></div>${restBar()}</div>`;
}
function finish(c) {
  const lifts = history(c), t = W().today(), lines = [], prs = []; let vol = 0, n = 0;
  sess.items.forEach(o => {
    const ds = o.sets.filter(s => s.done); if (!ds.length) return; n += ds.length;
    if (o.kind !== 'lift') return lines.push(o.kind === 'work' ? `${o.ex} ${ds.length} x ${o.label}` : o.ex);
    const sets = ds.map(s => ({ w: +s.w || 0, r: +s.r || 0 })), top = Math.max(...sets.map(s => s.w)), tr = sets.find(s => s.w === top).r;
    sets.forEach(s => { vol += s.w * s.r; });
    (lifts[o.ex] = lifts[o.ex] || []).push({ d: t, tgt: o.tgt, feel: o.feel, sets });
    lines.push(`${o.ex} ${sets.length} x ${tr}${top ? ' at ' + top + ' lb' : ''}${o.orig ? ' (swapped from ' + o.orig + ')' : ''}`);
    const pr = c.prs.find(p => p.lift === o.ex && p.u !== 'time');
    if (top && pr && top > pr.now) { pr.now = top; pr.d = t; prs.push(`${o.ex} ${top} lb`); }
    else if (top && !pr && o.main) c.prs.push({ lift: o.ex, u: 'lb', start: top, now: top, d: t });
  });
  if (!n) return W().toast('Log at least one set first');
  c.workouts.push({ d: t, t: sess.t, x: lines.join(' · ') + (sess.low ? ' · Lighter day on a low readiness call' : '') + (sess.note ? ' · Note: ' + sess.note : ''), rpe: sess.effort, vol, app: 1 });
  c.dayIx = (sess.i + 1) % c.program.days.length; done = { t: sess.t, n, vol, prs }; sess = null; delete c.live; stopRest(); pick = null;
  W().save(); W().render(); window.scrollTo(0, 0); W().toast('Session logged');
}

/* ---------- rest clock ---------- */
function stopRest() { rest = null; clearInterval(tick); tick = null; const el = $id('trRest'); if (el) el.remove(); }
function paintRest() {
  const el = $id('trClock'); if (!rest) return; const left = Math.round((rest - Date.now()) / 1000);
  if (el) el.textContent = left > 0 ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'Go';
  if (left === 0 && navigator.vibrate) { try { navigator.vibrate(200); } catch (e) {} }
  if (left < -4) stopRest();
}
function startRest(sec) {
  rest = Date.now() + sec * 1000; clearInterval(tick); tick = setInterval(paintRest, 500);
  if (!$id('trRest')) { const s = document.querySelector('.tr-session'); if (s) s.insertAdjacentHTML('beforeend', restBar()); }
  paintRest();
}

/* ---------- the tab ---------- */
const SECS = [['today', 'Today'], ['program', 'Program'], ['sessions', 'Sessions'], ['library', 'Video library']];
function strip(c) {
  const t = W().today(), rd = readiness(c), next = c.sessions.slice().sort((a, b) => a.d > b.d ? 1 : -1).find(s => s.d >= t), p = c.program, N = NX(), n = N ? N.nutri(c) : null;
  const cell = (k, v, sub, act) => `<div class="card stat tr-cell"><div class="k">${k}</div><div class="v">${v}</div><div class="soft small">${sub}</div>${act || ''}</div>`;
  let fuel = cell('Today\'s fuel', 'Set it up', 'Calories, macros and a food log', '<button class="x-link" type="button" data-tr="nutri" data-k="plan">Open nutrition</button>');
  if (n && n.plan) { const tg = N.targetFor(n, t), tot = N.dayTotals(n, t); fuel = cell('Today\'s fuel', fmtN(Math.max(0, tg.kcal - tot.k)), `calories left · protein ${Math.round(tot.p)} of ${tg.p} g`, '<button class="x-link" type="button" data-tr="nutri" data-k="log">Log a meal</button>'); }
  return `<div class="grid g4 tr-strip">${cell('Readiness', rd.low ? 'Go lighter' : rd.call ? (/push/i.test(rd.call) ? 'Green light' : 'As planned') : rd.watch || 'Check in', rd.low ? 'From ' + rd.why.join(' and ') : rd.call ? 'From today\'s check in' : rd.watch ? 'From your watch' : 'Tell your coach how you feel')}
    ${cell('Next session', next ? W().DAY[W().pd(next.d).getDay()].slice(0, 3) + ' ' + W().fd(next.d) : 'None booked', next ? esc(next.time) + ' · ' + esc(next.t) : 'Lock in your next one', next ? '' : X.bookBtn('book', 'Book session', 'ghost'))}
    ${fuel}${cell('Program', p && p.published ? 'Week ' + p.week : 'Soon', p && p.published ? esc(p.phases[p.phase].n) + ' · ' + esc(p.name) : 'Your coach is finishing it')}</div>`;
}
function nextCard(c) {
  const p = c.program, i = pick == null ? nextDay(c) : pick, day = p.days[i], rd = readiness(c);
  return `<div class="card tr-next"><p class="soft small">${pick == null ? 'Up next' : 'Your pick'} · ${esc(day.n)} of ${p.days.length}</p><h2 style="margin:6px 0 12px">${esc(day.t)}</h2>
    <div class="chips" role="group" aria-label="Pick a day">${p.days.map((d, k) => `<button class="chip" type="button" data-tr="pick" data-i="${k}" aria-pressed="${k === i}">${esc(d.n)}</button>`).join('')}</div>
    <ul class="x-miles" style="margin-top:14px">${day.items.map(it => { const rx = parseRx(it.rx), sg = rx.kind === 'lift' && rx.reps ? suggest(c, it.ex, rx.reps, rd.low) : null; const cw = Array.isArray(it.sets) ? it.sets.find(s => s.w !== '' && s.w != null) : null; return `<li class="on"><span>${esc(it.ex)}</span><span class="soft small">${esc(it.rx)}${cw ? ' · ' + cw.w + ' lb' : sg && sg.w ? ' · ' + sg.w + ' lb' : ''}</span></li>`; }).join('')}</ul>
    ${rd.low ? `<p class="small" style="margin-top:12px"><strong>Go lighter today.</strong> The call comes from ${esc(rd.why.join(' and '))}. You can still run it as written.</p>` : ''}
    <div class="x-cta" style="margin-top:16px"><button class="btn" type="button" data-tr="start" data-i="${i}">Start session</button>${X.bookBtn('book', 'Book with your coach', 'ghost')}</div>
    <p class="soft small" style="margin-top:12px">Every load comes from your last session, with the reason shown. Your coach can change any of them.</p></div>`;
}
function todaySec(c) {
  X.ensure(c);
  const K = X.cards, p = c.program && c.program.published ? c.program : null, note = W().byDate(c.notes)[0];
  if (!c.assess && !p) return `<div class="grid g2"><div class="card"><p class="soft small">Next step</p><h2 style="margin:8px 0 12px">Your assessment</h2><p>Your intake is in. Your coach takes you through three tests at the studio, about an hour in total.</p>
    <div class="list" style="margin-top:16px"><div><strong>Technogym Checkup</strong><p class="soft small">Weight, body fat and lean mass</p></div><div><strong>Movement screen</strong><p class="soft small">Seven mobility and stability tests</p></div><div><strong>VO2 max test</strong><p class="soft small">Your engine, measured on the Technogym Skillrun</p></div></div>
    <div class="x-cta" style="margin-top:16px">${X.bookBtn('assessment', 'Book your assessment')}</div></div><div class="grid" style="align-content:start">${K.coach(c)}${K.homework(c)}</div></div>`;
  const s = live(c);
  if (s) return sessionHTML(c);
  const summary = done ? `<div class="card tr-done"><p class="soft small">Session logged</p><h2 style="margin:6px 0 8px">${esc(done.t)}, done</h2><p>${done.n} sets${done.vol ? ', ' + fmtN(done.vol) + ' lb moved' : ''}.${done.prs.length ? ' New best: ' + esc(done.prs.join(', ')) + '.' : ''} It is in your training log and your coach can see it.</p><div class="x-cta" style="margin-top:14px"><button class="btn ghost" type="button" data-act="go" data-k="coaches" data-to="xMsg">Tell ${esc(first(c.trainer))} how it went</button><button class="btn ghost" type="button" data-tr="nutri" data-k="log">Log your next meal</button></div></div>` : '';
  return `${strip(c)}<div class="grid g2 x-row" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)"><div class="grid" style="align-content:start">${summary}${p ? nextCard(c) : '<div class="card"><h3>Your program</h3><p class="soft" style="margin-top:8px">Your coach is reviewing your program. Your first session shows here once it is approved.</p></div>'}
    ${note ? `<div class="card"><p class="soft small">Latest from ${esc(first(c.trainer))} · ${W().fd(note.d)}</p><p style="margin-top:8px">${esc(note.x)}</p><button class="chip" type="button" data-act="go" data-k="coaches" data-to="xMsg" style="margin-top:12px">Reply</button></div>` : ''}</div>
    <div class="grid" style="align-content:start">${K.checkin(c)}${K.habits(c)}${K.homework(c)}</div></div>`;
}
function view(c) {
  const secs = c.assess || (c.program && c.program.published) ? SECS : SECS.filter(s => s[0] !== 'program'); if (!secs.some(s => s[0] === tsec)) tsec = 'today';
  const body = tsec === 'program' ? h2(W().views.program(c)) : tsec === 'sessions' ? X.cards.booking(c) + h2(W().views.sessions(c)) : tsec === 'library' ? h2(X.views.library(c)) : todaySec(c);
  return `<div class="head"><div><p class="soft">${W().DAY[new Date().getDay()]}, ${W().fd(W().today())}</p><h1>${esc(W().first(c.name))}, keep showing up</h1></div><div class="chips" role="group" aria-label="Train sections">${secs.map(([k, l]) => `<button class="chip" type="button" data-tr="sec" data-k="${k}" aria-pressed="${k === tsec}">${l}</button>`).join('')}</div></div>${body}`;
}

/* ---------- progress: what the weight change is made of ---------- */
function splitCard(c) {
  const N = NX(), bc = N && N.bodyChange(c, false); if (!bc) return '';
  const lb = v => Math.abs(v).toFixed(1) + ' lb', dir = v => Math.abs(v) < .05 ? 'No change' : (v < 0 ? 'Down ' : 'Up ') + lb(v), max = Math.max(Math.abs(bc.fat), Math.abs(bc.lean), .1);
  const row = (l, v) => `<div class="tr-split"><span>${l}</span><span class="tr-track" aria-hidden="true"><i style="width:${Math.max(3, Math.round(Math.abs(v) / max * 100))}%"></i></span><strong>${dir(v)}</strong></div>`;
  const say = bc.fat < -.5 && bc.lean >= -.5 ? (Math.abs(bc.wt) < 1 ? 'The scale barely moved, but you traded fat for lean mass. That is the result a scale cannot show you.' : 'It came from fat. Your lean mass held. That is the result a scale cannot show you.')
    : bc.lean < -.5 && bc.wt < 0 ? `${lb(bc.lean)} of that was lean mass. Your coach adjusts protein and training to protect it.` : bc.lean > .5 ? 'You added lean mass. That is the work showing up.' : 'Your next Checkup sharpens this picture.';
  return `<div class="card"><p class="soft small">What your weight change is made of · since ${W().fd(bc.from)}</p><h3 style="margin:6px 0 12px">${dir(bc.wt)} on the scale</h3>${row('Fat', bc.fat)}${row('Lean mass', bc.lean)}<p class="small" style="margin-top:12px">${say}</p><p class="soft small" style="margin-top:6px">From your Technogym Checkups. Your nutrition targets use the same numbers.</p></div>`;
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tr]'); if (!b) return;
  const k = b.dataset.tr, c = W().current; if (!c) return;
  if (k === 'sec') { tsec = b.dataset.k; return W().render(); }
  if (k === 'nutri') { if (NX()) NX().open(b.dataset.k); return W().go('nutrition'); }
  if (k === 'pick') { pick = +b.dataset.i; return W().render(); }
  if (k === 'start') { start(c, +b.dataset.i); tsec = 'today'; W().go('train'); return; }
  if (!sess) return;
  const card = b.closest('.tr-ex'), o = card ? sess.items[+card.dataset.i] : null, redraw = () => { if (card) card.outerHTML = exCard(c, o, +card.dataset.i); const [d, all] = counts(), bar = $id('trBar'); if (bar) bar.style.width = Math.round(d / all * 100) + '%'; keep(c); };
  if (k === 'leave') { sess = null; delete c.live; stopRest(); W().save(); return W().render(); }
  if (k === 'full') { const i = sess.i; start(c, i, true); return W().render(); }
  if (k === 'effort') { sess.effort = +b.dataset.v; keep(c); return b.parentElement.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }
  if (k === 'finish') { const nt = $id('trNote'); sess.note = nt ? nt.value.trim() : ''; return finish(c); }
  if (k === 'rest30' && rest) { rest += 30000; return paintRest(); }
  if (k === 'restskip') return stopRest();
  if (!o) return;
  if (k === 'done') { const s = o.sets[+b.closest('.tr-set').dataset.s]; s.done = s.done ? 0 : 1; redraw(); if (s.done && sess.items.some(i => i.sets.some(x => !x.done))) { const rs = o.gid ? (o.glast ? o.grest : 0) : s.rest || (o.kind !== 'lift' ? 60 : o.tgt && o.tgt <= 5 ? 150 : o.tgt <= 8 ? 120 : 75); if (rs > 0) startRest(rs); } return; }
  if (k === 'feel') { o.feel = b.dataset.k; return redraw(); }
  if (k === 'swap') { o.swap = o.swap ? 0 : 1; return redraw(); }
  if (k === 'useswap') { const orig = o.orig || o.ex, fresh = build(c, b.dataset.x, o.rx, !!sess.low, o.main); sess.items[+card.dataset.i] = Object.assign(fresh, b.dataset.x === orig ? {} : { orig }, o.note ? { note: o.note } : {}, o.gid ? { lab: o.lab, gid: o.gid, ginfo: o.ginfo, glast: o.glast, grest: o.grest } : {}, { sec: o.sec || '', meta: o.meta || '' }); card.outerHTML = exCard(c, sess.items[+card.dataset.i], +card.dataset.i); return keep(c); }
});
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.trf; if (!k || !sess) return;
  const card = e.target.closest('.tr-ex'), row = e.target.closest('.tr-set'), o = sess.items[+card.dataset.i], s = o.sets[+row.dataset.s];
  s[k] = e.target.value === '' ? '' : +e.target.value;
  /* a new load on one set carries down to the sets not logged yet */
  if (k === 'w') o.sets.forEach((x, j) => { if (j > +row.dataset.s && !x.done) { x.w = s.w; const f = card.querySelector(`.tr-set[data-s="${j}"] [data-trf="w"]`); if (f) f.value = s.w; } });
});

/* ---------- register ---------- */
X.views.train = view;
X.route = k => { const m = { overview: 'today', train: 'today', program: 'program', sessions: 'sessions', library: 'library' }[k]; if (m) { if (k !== 'train') tsec = m; return 'train'; } return k === 'wearables' ? 'progress' : k; };
const prevAfter = X.after;
X.after = (tab, c) => {
  prevAfter(tab, c);
  if (tab !== 'train') { stopRest(); if (tab === 'coach') sess = null; }
  if (!c) return;
  const v = $id('view'); if (!v) return;
  if (tab === 'train') {
    if (tsec === 'program' && c.program && c.program.published) v.querySelectorAll('.day').forEach((el, i) => el.insertAdjacentHTML('beforeend', `<button class="chip" type="button" data-tr="start" data-i="${i}" style="margin-top:10px">Start this session</button>`));
    if (rest && live(c)) { clearInterval(tick); tick = setInterval(paintRest, 500); paintRest(); }
  }
  if (tab === 'progress') {
    X.ensure(c); const hero = v.querySelector('.x-hero') || v.firstElementChild, split = splitCard(c);
    if (hero && c.assess) hero.insertAdjacentHTML('afterend', `<div class="grid g2" style="margin-bottom:8px">${split}${X.cards.miles(c)}</div>`);
  }
};
window.WLT = { suggest, parseRx, readiness, history, plates };
})();
