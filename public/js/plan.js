/* W Legends client portal: the suggested 8 week plan. Claude drafts it from a new client's profile answers.
   It waits at the top of Program builder: the coach reads it, loads a block into the week, edits, then publishes.
   Server only, coaches only. Loads after js/voice.js. */
(() => {
'use strict';
const X = window.WLX, D = window.WLD, V = window.WLV; if (!X || !D || !V) return;
const W = () => window.WL, esc = v => W().esc(v), $id = id => document.getElementById(id), first = n => W().first(n);
const api = (p, o = {}) => fetch('/api/' + p, { cache: 'no-store', credentials: 'same-origin', ...o, headers: { 'content-type': 'application/json', ...(o.headers || {}) } });
const on = () => D.onServer() && W().user && W().user.coach;

/* ---------- state, per client ---------- */
const S = {}; // id -> { status, plan, error, asked, loading }
let poll = null, armed = '', armT = null, hidden = false, opened = { 0: true };
const st = id => S[id] || (S[id] = { status: 'unknown' });
function fetchPlan(id) {
  const s = st(id); if (s.loading) return; s.loading = true;
  api('ai/plan?client=' + encodeURIComponent(id)).then(r => r.ok ? r.json() : null).then(j => {
    s.loading = false; if (!j) { s.status = 'error'; s.error = 'Could not load the plan.'; return paint(); }
    Object.assign(s, { status: j.status, plan: j.plan || s.plan, error: j.error || '' });
    if (j.status === 'none' && !s.asked) return build(id, false);
    paint();
  }).catch(() => { s.loading = false; });
}
function build(id, force) {
  const s = st(id); s.asked = true; s.status = 'pending'; s.error = ''; paint();
  api('ai/plan', { method: 'POST', body: JSON.stringify({ client: id, force }) }).then(async r => {
    const j = await r.json().catch(() => ({}));
    if (r.status === 409 || r.status === 400) { s.status = 'none'; s.error = j.error || ''; return paint(); }
    if (j.status) Object.assign(s, { status: j.status, plan: j.plan || s.plan, error: j.error || '' });
    paint();
  }).catch(() => { /* the request can drop while Claude works; polling picks up the result */ });
}
function paint() {
  const c = W().coachClient; if (!$id('plCard') || !c) return;
  const s = st(c.id);
  clearTimeout(poll); if (s.status === 'pending') poll = setTimeout(() => { if ($id('plCard')) fetchPlan(c.id); }, 8000);
  const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.closest('#plCard')) { setTimeout(paint, 3000); return; }
  W().render();
}

/* ---------- Claude's compact plan into the app's workout shape ---------- */
function workout(w) {
  const items = (w.items || []).map(i => {
    const n = i.group ? 1 : Math.max(1, Math.min(10, +i.sets || 3)), row = { kind: i.kind, v: i.v, w: '', rest: i.rest };
    return { ...i, sets: Array.from({ length: n }, () => ({ ...row })) };
  });
  return D.cloneWorkout(V.toWorkout({ ...w, items }));
}
const weekOne = b => Math.max(1, Math.min(8, parseInt(String(b.weeks || '1'), 10) || 1));
function load(c, s, bi) {
  const P = s.plan, b = P.blocks[bi]; if (!b) return;
  const days = b.workouts.map(workout); days.forEach((d, i) => { d.n = 'Day ' + (i + 1); });
  const phases = P.blocks.map(x => ({ n: String(x.name || 'Block').slice(0, 40), w: 'Weeks ' + String(x.weeks || '').slice(0, 12) }));
  const cardio = P.cardio && +P.cardio.z2 ? { z2: +P.cardio.z2, hard: +P.cardio.hard || 1, hr: String(P.cardio.hr || 'zone 2') } : { z2: 120, hard: 1, hr: 'zone 2' };
  const recovery = (Array.isArray(P.recovery) ? P.recovery : []).filter(r => r && r.n).map(r => ({ n: String(r.n).slice(0, 40), x: String(r.x || '').slice(0, 200) }));
  const flags = (Array.isArray(P.flags) ? P.flags : []).map(f => String(f).slice(0, 240)).filter(Boolean);
  let p = c.program;
  if (!p) p = c.program = { start: W().today(), cardio, corrective: [], flags: [], recovery: recovery.length ? recovery : [{ n: 'Mobility', x: '10 minutes of hips and upper back daily' }], protein: null };
  else if (!c.assess) { p.cardio = cardio; if (recovery.length) p.recovery = recovery; }
  Object.assign(p, { name: String(P.name || 'Your 8 week plan').slice(0, 60), ai: true, weeks: 8, phases, phase: bi, week: weekOne(b), days, published: false });
  p.flags = [...new Set([...(p.flags || []), ...flags])];
  p.aiBase = { days: V.snap(p.days), ask: 'Suggested 8 week plan, ' + (b.name || 'block ' + (bi + 1)) };
  delete c.dayIx; W().save(); W().render();
  W().toast(b.name ? b.name + ' is in. Edit, then publish.' : 'Block loaded. Edit, then publish.');
}

/* ---------- the card ---------- */
function blockHtml(b, i) {
  return `<details class="pl-b" data-i="${i}" ${opened[i] ? 'open' : ''}><summary><span><strong>${esc(b.name || 'Block ' + (i + 1))}</strong> <span class="soft small">Weeks ${esc(b.weeks || '')}</span></span><span class="soft small">${(b.workouts || []).length} workouts</span></summary>
    ${b.focus ? `<p style="margin:8px 0 0">${esc(b.focus)}</p>` : ''}${b.progression ? `<p class="soft small" style="margin-top:4px">Progression: ${esc(b.progression)}</p>` : ''}
    ${(b.workouts || []).map(w => `<div class="vb-w"><strong>${esc(w.name)}</strong>${w.mins ? ` <span class="soft small">· ${esc(w.mins)} min</span>` : ''}<ul>${(w.items || []).map(x => `<li>${esc(x.ex)} <span class="soft small">${x.group ? 'Circuit ' + esc(x.group) + ' · ' : esc(x.sets || '') + ' x '}${esc(x.v || '')}${x.kind === 'time' ? ' s' : x.kind === 'dist' ? ' m' : ''}${D.byName(String(x.ex || '')) ? '' : ' · not in your library yet'}</span></li>`).join('')}</ul></div>`).join('')}
    <div class="x-cta" style="margin-top:12px"><button class="btn${i ? ' ghost' : ''}" type="button" data-pl="load" data-i="${i}">${armed === 'load' + i ? 'Tap again to replace the current week' : 'Load this block'}</button></div></details>`;
}
function card(c) {
  if (!on() || !c || !c.intake || !c.intake.goal) return '';
  const s = st(c.id), f = esc(first(c.name));
  if (s.status === 'unknown') fetchPlan(c.id);
  const head = (sub, h) => `<section class="card vb pl" id="plCard"><div class="head" style="margin-bottom:8px"><div><p class="soft small">${sub}</p><h2>${h}</h2></div>${s.status === 'ready' ? `<button class="chip" type="button" data-pl="hide" aria-expanded="${!hidden}">${hidden ? 'Show' : 'Hide'}</button>` : ''}</div>`;
  if (s.status === 'unknown' || (s.loading && !s.plan)) return head('Suggested 8 week plan', 'Checking for ' + f + '\'s plan') + '</section>';
  if (s.status === 'pending') return head('Suggested 8 week plan', 'Claude is writing ' + f + '\'s plan') + `<p class="soft" role="status">It reads every answer in ${f}'s profile and builds 8 weeks around them. About a minute. You can keep working, it shows here when it lands.</p></section>`;
  if (s.status === 'none') return head('Suggested 8 week plan', 'No plan for ' + f + ' yet') + `<p class="soft">${esc(s.error || '')}</p><div class="x-cta" style="margin-top:10px"><button class="btn" type="button" data-pl="build">Build it from ${f}'s profile</button></div></section>`;
  if (s.status === 'error' && !s.plan) return head('Suggested 8 week plan', 'The plan did not build') + `<p class="soft" role="status">${esc(s.error || 'Something went wrong.')}</p><div class="x-cta" style="margin-top:10px"><button class="btn" type="button" data-pl="rebuild">Try again</button></div></section>`;
  const P = s.plan || {};
  if (hidden) return head('Suggested 8 week plan', esc(P.name || 'Plan for ' + f)) + '</section>';
  return head('Suggested 8 week plan, from ' + f + '\'s profile', esc(P.name || 'Plan for ' + f))
    + (s.status === 'error' ? `<p class="soft small" role="status">The rebuild failed: ${esc(s.error)} This is the last good plan.</p>` : '')
    + (P.summary ? `<p style="max-width:70ch">${esc(P.summary)}</p>` : '')
    + ((P.flags || []).length ? `<div style="margin-top:10px">${P.flags.map(x => `<span class="flag hold">${esc(x)}</span>`).join('')}</div>` : '')
    + (P.blocks || []).map(blockHtml).join('')
    + `<div class="x-cta" style="margin-top:14px"><button class="btn ghost" type="button" data-pl="rebuild">${armed === 'rebuild' ? 'Tap again to rebuild' : 'Rebuild from the profile'}</button></div>
    <p class="soft small" style="margin-top:8px">Loading a block puts its workouts in ${f}'s week as a draft. Edit anything, then publish. Your edits teach Claude how you program. Load the next block when ${f} gets there.</p></section>`;
}

/* ---------- taps ---------- */
const arm = k => { if (armed === k) { armed = ''; return true; } armed = k; clearTimeout(armT); armT = setTimeout(() => { armed = ''; if ($id('plCard')) W().render(); }, 4000); W().render(); return false; };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pl]'); if (!b || !on()) return;
  const c = W().coachClient; if (!c) return; const s = st(c.id), k = b.dataset.pl;
  if (k === 'hide') { hidden = !hidden; return W().render(); }
  if (k === 'build') return build(c.id, false);
  if (k === 'rebuild') { if (s.status === 'ready' && !arm('rebuild')) return; return build(c.id, true); }
  if (k === 'load' && s.plan) {
    const i = +b.dataset.i, busy = c.program && c.program.days.some(d => d.items.length);
    if (busy && !arm('load' + i)) return;
    return load(c, s, i);
  }
});

document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('.pl-b')) opened[d.dataset.i] = d.open; }, true);

/* ---------- register ---------- */
const prev = X.toolViews.program;
X.toolViews.program = c => card(c) + prev(c);
})();
