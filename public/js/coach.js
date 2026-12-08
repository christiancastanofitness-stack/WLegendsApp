/* W Legends client portal: the coach's home screen.
   A triage board that sorts every client by who needs attention first, with a nudge ready to send,
   and a weekly note drafted from the client's own numbers that the coach edits and approves.
   Loads after js/train.js. */
(() => {
'use strict';
const X = window.WLX; if (!X) return;
const W = () => window.WL, esc = v => W().esc(v), $id = id => document.getElementById(id);
const addDays = (s, n) => { const d = W().pd(s); d.setDate(d.getDate() + n); return W().iso(d); };
const gap = (a, b) => Math.round((W().pd(b) - W().pd(a)) / 864e5);
const fmtN = n => Math.round(n).toLocaleString('en-US'), first = n => W().first(n), lb = v => Math.abs(v).toFixed(1) + ' lb';
const dayName = d => W().DAY[W().pd(d).getDay()];

/* ---------- triage: every reason a client might need the coach, weighted ---------- */
function assess(c) {
  X.ensure(c);
  const t = W().today(), N = window.WLNX, n = N ? N.nutri(c) : null, f = first(c.name), R = [], add = (pts, text, nudge) => R.push({ pts, text, nudge });
  const lastMsg = c.msgs.length ? W().byDate(c.msgs)[0] : null, lastNote = c.notes.length ? W().byDate(c.notes)[0] : null;
  if (lastMsg && (!lastNote || lastNote.d < lastMsg.d)) add(5, `Message waiting: "${lastMsg.x.slice(0, 70)}"`);
  if (!c.assess) add(3, 'Intake is in, assessment not done', `${f}, your intake is in. Book your assessment and your program builds from your numbers.`);
  else if (!c.program || !c.program.published) add(4, 'Program is waiting for your approval');
  if (c.assess) {
    const last = c.workouts.length ? W().byDate(c.workouts)[0].d : null, g = last ? gap(last, t) : 99;
    if (g >= 7) add(g >= 14 ? 5 : 3, last ? `No session logged in ${g} days` : 'No session logged yet', `${f}, it has been ${last ? g + ' days' : 'a while'} since your last session. Pick a time this week and get back in the room.`);
    const due = addDays(c.assess.last.d, X.CONFIG.reassessWeeks * 7);
    if (due < t) add(2, 'Reassessment is overdue', `${f}, it is time to retest. Book your reassessment and see what the work did.`);
  }
  if (n && n.review && !n.plan) add(5, 'Nutrition is waiting for your review');
  if (n && n.plan) {
    const lastLog = Object.keys(n.logs).filter(d => (n.logs[d] || []).length).sort().at(-1), g = lastLog ? gap(lastLog, t) : 99;
    if (g >= 2) add(g >= 5 ? 4 : 2, lastLog ? `No food logged in ${g} days` : 'No food logged yet', `${f}, no food log since ${lastLog ? dayName(lastLog) : 'you started'}. Snap your next meal, even a rough one. Off plan days still count.`);
    N.flags(c).filter(x => x.hold).forEach(x => add(3, x.t));
    const r = N.recommend(c); if (r && r.delta && n.plan.src !== 'coach') add(2, 'Target change ready for your call: ' + r.t.toLowerCase());
  }
  const ci = c.checkins.find(x => x.d === t);
  if (ci && /lighter/i.test(X.ready(ci).call)) add(2, `Checked in low today: sleep ${ci.sleep}, energy ${ci.energy}, soreness ${ci.sore}`);
  else if (c.assess && !c.checkins.some(x => x.d >= addDays(t, -4))) add(1, 'No check in for 4 days', `${f}, quick one: how are sleep, energy and soreness today? The check in takes ten seconds.`);
  try { const st = window.WLW && c.wear ? window.WLW.stats(c) : null; if (st && st.read && /under/i.test(st.read.t) && st.end >= addDays(t, -2)) add(2, 'Watch says under recovered'); } catch (e) {}
  R.sort((a, b) => b.pts - a.pts);
  const score = R.reduce((s, r) => s + r.pts, 0), nudge = (R.find(r => r.nudge) || {}).nudge || '';
  return { c, score, R, nudge, nudged: !!nudge && c.notes.some(x => x.d === t && x.x === nudge), status: score >= 6 ? 'Needs you' : score >= 2 ? 'Slipping' : 'On track' };
}
function triage() {
  const rows = W().db.clients.map(assess).sort((a, b) => b.score - a.score), sel = W().coachClient;
  return `<section class="card co-triage" id="coTriage"><div class="head" style="margin-bottom:6px"><div><p class="soft small">Sorted by who needs you first</p><h2>Today's triage</h2></div><p class="soft small">${rows.filter(r => r.status !== 'On track').length} of ${rows.length} need a look</p></div>
    ${rows.map(r => `<div class="co-row${sel && sel.id === r.c.id ? ' on' : ''}"><div class="co-who"><span class="flag${r.status === 'Needs you' ? ' hold' : ''}">${r.status}</span><h3>${esc(r.c.name)}</h3></div>
      <div class="co-why">${r.R.length ? `<ul>${r.R.slice(0, 3).map(x => `<li>${esc(x.text)}</li>`).join('')}</ul>${r.R.length > 3 ? `<p class="soft small">and ${r.R.length - 3} more</p>` : ''}` : '<p class="soft">Training, logging and checking in. Nothing to chase.</p>'}${r.nudge ? `<p class="soft small co-nudge">${r.nudged ? 'Nudge sent today.' : 'Nudge: ' + esc(r.nudge)}</p>` : ''}</div>
      <div class="co-act"><button class="chip" type="button" data-co="open" data-id="${esc(r.c.id)}">Open</button>${r.nudge && !r.nudged ? `<button class="chip" type="button" data-co="nudge" data-id="${esc(r.c.id)}">Send nudge</button>` : ''}</div></div>`).join('')}</section>`;
}

/* ---------- the weekly note ---------- */
function facts(c) {
  const t = W().today(), wk = addDays(t, -7), N = window.WLNX, n = N ? N.nutri(c) : null, out = [];
  const ws = c.workouts.filter(w => w.d > wk), vol = ws.reduce((s, w) => s + (w.vol || 0), 0);
  out.push(`${ws.length} session${ws.length === 1 ? '' : 's'} logged in the last 7 days${ws.length ? ': ' + ws.map(w => w.t).join(', ') : ''}${vol ? '. ' + fmtN(vol) + ' lb moved' : ''}`);
  const prs = c.prs.filter(p => p.d > addDays(t, -14) && p.now !== p.start); if (prs.length) out.push('New bests in the last 2 weeks: ' + prs.map(p => p.lift + (p.u === 'time' ? '' : ' ' + p.now + ' lb')).join(', '));
  if (N) {
    const tr = N.trend(c), bc = N.bodyChange(c, false), b = N.burn(c);
    if (tr) out.push('Weight trend over 2 weeks: ' + (Math.abs(tr.perWeek) < .15 ? 'holding steady' : (tr.perWeek < 0 ? 'down ' : 'up ') + lb(tr.perWeek) + ' a week'));
    if (bc) out.push(`Since the first Checkup on ${W().fd(bc.from)}: fat ${bc.fat < 0 ? 'down' : 'up'} ${lb(bc.fat)}, lean mass ${Math.abs(bc.lean) < .05 ? 'unchanged' : (bc.lean < 0 ? 'down ' : 'up ') + lb(bc.lean)}`);
    if (n && n.plan) {
      const w = N.week(n); out.push(`Food log: ${w.logged} of the last 7 days logged${w.avg != null ? ', ' + w.avg + '% adherence' : ''}. Target ${fmtN(n.plan.kcal)} calories and ${n.plan.p} g protein`);
      if (b && b.ready) out.push(`Measured burn about ${fmtN(b.tdee)} calories a day, average intake ${fmtN(b.intake)}`);
      const r = N.recommend(c); if (r) out.push('Nutrition read: ' + r.t);
    }
  }
  const ci = c.checkins.filter(x => x.d > wk); if (ci.length) out.push(`${ci.length} check in${ci.length === 1 ? '' : 's'} this week, average sleep ${(ci.reduce((s, x) => s + x.sleep, 0) / ci.length).toFixed(1)} and energy ${(ci.reduce((s, x) => s + x.energy, 0) / ci.length).toFixed(1)} out of 5`);
  const hab = [...Array(7)].filter((_, i) => (c.habits[addDays(t, i - 6)] || []).length >= 3).length; out.push(`Daily habits on target ${hab} of 7 days`);
  if (c.intake && c.intake.success) out.push('Their goal, in their words: ' + c.intake.success);
  return out;
}
/* a plain draft from the numbers, for when Claude is not on the page */
function plainDraft(c) {
  const f = first(c.name), t = W().today(), N = window.WLNX, n = N ? N.nutri(c) : null, ws = c.workouts.filter(w => w.d > addDays(t, -7)), tr = N && N.trend(c), bc = N && N.bodyChange(c, false), r = N && N.recommend(c), s = [`${f}, here is your week.`];
  s.push(ws.length ? `You got ${ws.length} session${ws.length === 1 ? '' : 's'} in: ${ws.map(w => w.t.toLowerCase()).join(', ')}.` : 'No sessions logged this week. That is the first thing to fix.');
  if (tr) s.push(Math.abs(tr.perWeek) < .15 ? 'The scale is holding steady.' : `The scale is ${tr.perWeek < 0 ? 'down' : 'up'} ${lb(tr.perWeek)} a week.`);
  if (bc) s.push(`Since your first Checkup you are ${bc.fat < 0 ? 'down' : 'up'} ${lb(bc.fat)} of fat${Math.abs(bc.lean) >= .1 ? ' and ' + (bc.lean < 0 ? 'down ' : 'up ') + lb(bc.lean) + ' of lean mass' : ', with lean mass holding'}.`);
  if (n && n.plan) s.push(`You logged food on ${N.week(n).logged} of the last 7 days. Every one of those days makes your plan smarter.`);
  if (r && r.delta && n.plan.src !== 'coach') s.push(`Your calorie target moves ${r.delta > 0 ? 'up' : 'down'} ${Math.abs(r.delta)} this week.`);
  s.push('Keep showing up.');
  return s.join(' ');
}
let ai = 'unknown', sampleP = null, busy = false, msg = '', drafts = {};
const getSample = () => sampleP || (sampleP = (window.claude && typeof window.claude.use === 'function' ? Promise.resolve(window.claude.use('sample')).catch(() => null) : Promise.resolve(null)));
function weekly(c) {
  const fx = facts(c), f = esc(first(c.name));
  return `<section class="card co-week" id="coWeek"><div class="head" style="margin-bottom:10px"><div><p class="soft small">${esc(c.name)}</p><h2>This week's note</h2></div><p class="soft small" style="max-width:40ch">A draft from ${f}'s numbers. You edit it. Nothing reaches ${f} until you send it.</p></div>
    <div class="grid g2" style="grid-template-columns:minmax(0,2fr) minmax(0,3fr)"><div><p class="soft small" style="margin-bottom:6px">What the note is built from</p><ul class="co-facts">${fx.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
    <form data-cof="note"><div class="field"><label for="coNote">Note to ${f}</label><textarea id="coNote" required maxlength="900" style="min-height:190px">${esc(drafts[c.id] || '')}</textarea></div>
      <div class="x-cta">${ai !== 'no' ? `<button class="btn ghost" type="button" data-co="draft" ${busy ? 'disabled' : ''}>${busy ? 'Writing' : 'Draft with Claude'}</button>` : ''}<button class="btn ghost" type="button" data-co="plain">Draft from the numbers</button><button class="btn" type="submit">Send to ${f}</button></div><p class="soft small" role="status" style="margin-top:8px;min-height:1.2em">${esc(msg)}</p></form></div></section>`;
}
async function aiDraft(c) {
  if (busy) return; busy = true; msg = 'Thinking. This can take up to a minute.'; W().render();
  const s = await getSample(), coach = first(c.trainer);
  const prompt = `You are ${coach}, a coach at W Legends, a personal training studio. Write this week's check in note to your client ${first(c.name)}.
Use only the facts below. Do not invent numbers, sessions or events. If a fact is missing, leave the subject out.
Voice: direct, warm, second person, confident. Short sentences. No dashes, no emojis, no exclamation marks, no hashtags.
Never shame a missed day or an off plan meal. Name one thing that went well and one or two clear focus points for the coming week.
Do not give medical advice. 70 to 110 words.
Reply with only JSON in this shape: {"note":"the note as plain text"}

FACTS
${facts(c).map(x => '- ' + x).join('\n')}`;
  try {
    if (!s) throw { code: 'not_granted' };
    const res = await s.json(prompt, { cache: false }); if (!res || typeof res.note !== 'string' || !res.note.trim()) throw { code: 'invalid_json' };
    drafts[c.id] = res.note.trim().slice(0, 900); msg = 'Draft ready. Edit it before you send.';
  } catch (e) {
    const code = e && e.code; if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) ai = 'no';
    msg = code === 'rate_limited' ? 'Claude is busy or at its limit. Try again in a minute.' : ai === 'no' ? 'Claude is not available in this view. Use the draft from the numbers.' : 'That did not come back clean. Try again, or use the draft from the numbers.';
  }
  busy = false; W().render();
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-co]'); if (!b) return;
  const k = b.dataset.co, t = W().today();
  if (k === 'open' && W().openClient) return W().openClient(b.dataset.id, 'week');
  if (k === 'open') { W().pickClient(b.dataset.id); const chip = document.querySelector('#tools [data-t="week"]'); if (chip) chip.click(); const w = $id('tools'); if (w) w.scrollIntoView({ block: 'start' }); return; }
  if (k === 'nudge') { const c = W().db.clients.find(x => x.id === b.dataset.id), a = c && assess(c); if (!a || !a.nudge || a.nudged) return; c.notes.push({ d: t, x: a.nudge }); W().save(); W().render(); return W().toast('Nudge sent to ' + first(c.name)); }
  const c = W().coachClient; if (!c) return;
  const keepText = () => { const el = $id('coNote'); if (el) drafts[c.id] = el.value; };
  if (k === 'plain') { drafts[c.id] = plainDraft(c); msg = 'Draft ready. Edit it before you send.'; return W().render(); }
  if (k === 'draft') { keepText(); return aiDraft(c); }
});
document.addEventListener('input', e => { if (e.target.id === 'coNote' && W().coachClient) drafts[W().coachClient.id] = e.target.value; });
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-cof]'); if (!f) return;
  e.preventDefault(); if (!f.reportValidity()) return;
  const c = W().coachClient, el = $id('coNote'); if (!c || !el.value.trim()) return;
  c.notes.push({ d: W().today(), x: el.value.trim() }); delete drafts[c.id]; msg = ''; W().save(); W().render(); W().toast('Note sent to ' + first(c.name));
});

/* ---------- register: the board sits at the top of the coach view, the note is a coach tool ---------- */
X.tools.push(['week', 'Weekly note']);
X.toolViews.week = c => weekly(c);
const prevAfter = X.after;
X.after = (tab, c) => {
  prevAfter(tab, c);
  if (tab !== 'coach' || c) return;
  /* the board lives on the Inbox tab of the coach home */
  const slot = $id('cxTriage'); if (slot) slot.innerHTML = triage();
};
getSample().then(s => { ai = s ? 'yes' : 'no'; if (!s && $id('coWeek')) W().render(); });
window.WLC = { assess, facts };
})();
