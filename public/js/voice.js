/* W Legends client portal: build programs by voice with Claude, teach it how W Legends programs,
   and connect outside AI agents (Meta Muse, Claude) to the app. Server only: needs the W Legends server and a coach account.
   Loads after js/builder.js. */
(() => {
'use strict';
const X = window.WLX, D = window.WLD; if (!X || !D) return;
const W = () => window.WL, esc = v => W().esc(v), $id = id => document.getElementById(id), first = n => W().first(n);
const api = (p, o = {}) => fetch('/api/' + p, { cache: 'no-store', credentials: 'same-origin', ...o, headers: { 'content-type': 'application/json', ...(o.headers || {}) } });
const on = () => D.onServer() && W().user && W().user.coach;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

/* ---------- state ---------- */
let mode = 'week', text = '', busy = false, msg = '', draft = null, draftFor = '', rec = null, listening = false, base = '';
let prefs = null, prefsLoading = false, showRules = false;
function loadPrefs() { if (prefs || prefsLoading) return; prefsLoading = true; api('ai/prefs').then(r => r.ok ? r.json() : null).then(p => { prefs = p || { rules: '', learned: [] }; prefsLoading = false; if ($id('vbCard')) W().render(); }).catch(() => { prefsLoading = false; }); }

/* ---------- voice ---------- */
function listen() {
  if (!SR) return W().toast('Voice needs Chrome or Safari. You can type instead.');
  if (listening) { rec && rec.stop(); return; }
  rec = new SR(); rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true; base = text ? text.trim() + ' ' : '';
  rec.onresult = e => { let fin = '', mid = ''; for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (mid += e.results[i][0].transcript)); text = (base + fin + mid).replace(/\s+/g, ' '); const t = $id('vbText'); if (t) t.value = text; };
  rec.onend = () => { listening = false; base = ''; paintMic(); };
  rec.onerror = e => { listening = false; paintMic(); if (e.error === 'not-allowed') W().toast('Allow the microphone for this site, then try again.'); };
  try { rec.start(); listening = true; paintMic(); } catch (e) { listening = false; }
}
const paintMic = () => { const b = $id('vbMic'); if (b) { b.textContent = listening ? 'Stop' : 'Talk'; b.setAttribute('aria-pressed', String(listening)); b.classList.toggle('vb-live', listening); } };

/* ---------- Claude's draft into the app's workout shape ---------- */
function toWorkout(w) {
  const ids = {}, out = { name: String(w.name || 'Workout').slice(0, 60), note: String(w.note || '').slice(0, 300), mins: +w.mins || '', sections: (Array.isArray(w.sections) ? w.sections : []).map(s => String(s).slice(0, 30)).filter(Boolean).slice(0, 6), groups: {}, items: [] };
  for (const i of (Array.isArray(w.items) ? w.items : []).slice(0, 20)) {
    if (!i || !i.ex) continue; const x = D.byName(String(i.ex)), g = i.group ? String(i.group).slice(0, 4) : '';
    if (g && !ids[g]) { ids[g] = D.uid('g'); const gi = (w.groups || {})[g] || {}; out.groups[ids[g]] = { rounds: Math.max(1, Math.min(20, +gi.rounds || 3)), rest: Math.max(0, Math.min(600, +gi.rest || 60)) }; }
    const sets = (Array.isArray(i.sets) && i.sets.length ? i.sets : [{ kind: 'reps', v: '10' }]).slice(0, 12).map(s => ({ kind: ['reps', 'time', 'dist'].includes(s && s.kind) ? s.kind : 'reps', v: String((s && s.v) ?? '10').slice(0, 12), w: s && s.w !== '' && s.w != null && isFinite(+s.w) ? +s.w : '', rest: s && isFinite(+s.rest) && +s.rest > 0 ? +s.rest : '' }));
    out.items.push({ ex: x ? x.name : String(i.ex).slice(0, 60), exId: x ? x.id : D.key(i.ex), sets, group: g ? ids[g] : null, section: out.sections.includes(i.section) ? i.section : null, note: String(i.note || '').slice(0, 160), rpe: isFinite(+i.rpe) && +i.rpe > 0 ? +i.rpe : '', tempo: String(i.tempo || '').slice(0, 20), unknown: !x });
  }
  return D.upgrade(out);
}
/* a short picture of a week, so the edits a coach makes afterwards can be compared and learned */
const snap = days => days.map(d => ({ name: d.name || d.t || '', items: d.items.map(i => ({ ex: i.ex, rx: i.rx || D.rxOf(i) })) }));
function diff(before, after) {
  const lines = [];
  before.forEach((b, i) => {
    const a = after[i]; if (!a) return lines.push(`Removed the whole "${b.name}" workout`);
    const bx = new Map(b.items.map(x => [x.ex, x.rx])), ax = new Map(a.items.map(x => [x.ex, x.rx]));
    for (const [ex] of bx) if (!ax.has(ex)) lines.push(`On "${a.name}", took out ${ex}`);
    for (const [ex, rx] of ax) { if (!bx.has(ex)) lines.push(`On "${a.name}", added ${ex} (${rx})`); else if (bx.get(ex) !== rx) lines.push(`On "${a.name}", changed ${ex} from ${bx.get(ex)} to ${rx}`); }
    if (b.name && a.name && b.name !== a.name) lines.push(`Renamed "${b.name}" to "${a.name}"`);
  });
  after.slice(before.length).forEach(a => lines.push(`Added a "${a.name}" workout`));
  return lines.slice(0, 20);
}
function learnFrom(c) {
  const p = c && c.program; if (!p || !p.aiBase) return;
  const lines = diff(p.aiBase.days, snap(p.days)); delete p.aiBase; W().save();
  if (!lines.length) return;
  api('ai/prefs', { method: 'PUT', body: JSON.stringify({ learn: lines }) }).then(r => r.ok ? r.json() : null).then(j => { if (j) { prefs = j; W().toast('Saved ' + lines.length + ' note' + (lines.length === 1 ? '' : 's') + ' on how you program'); } }).catch(() => {});
}

/* ---------- the card at the top of Program builder ---------- */
function preview() {
  if (!draft) return '';
  return `<div class="vb-draft"><p class="soft small">Claude's draft${draft.name ? ': ' + esc(draft.name) : ''}</p>${draft.summary ? `<p style="margin:6px 0 12px">${esc(draft.summary)}</p>` : ''}
    ${draft.workouts.map(w => `<div class="vb-w"><strong>${esc(w.name)}</strong>${w.mins ? ` <span class="soft small">· ${esc(w.mins)} min</span>` : ''}<ul>${w.items.map(i => `<li>${esc(i.ex)} <span class="soft small">${esc(D.rxOf(i))}${i.unknown ? ' · not in your library yet' : ''}</span></li>`).join('')}</ul></div>`).join('')}
    <div class="x-cta" style="margin-top:12px"><button class="btn" type="button" data-vb="use">${mode === 'week' ? 'Use this week' : 'Add this workout'}</button><button class="btn ghost" type="button" data-vb="drop">Discard</button></div>
    <p class="soft small" style="margin-top:8px">${mode === 'week' ? 'It replaces the current week and goes in as a draft. ' : ''}Edit anything, then publish. Your edits teach it how you program.</p></div>`;
}
function rulesPanel() {
  if (!showRules) return '';
  if (!prefs) { loadPrefs(); return '<p class="soft small" style="margin-top:12px">Loading.</p>'; }
  return `<div class="vb-rules"><form data-vbf="rules"><div class="field"><label for="vbRules">House rules. Claude follows these on every program.</label><textarea id="vbRules" maxlength="4000" placeholder="Start every lower day with a hip hinge warm up. Supersets for accessories. Finish with core. No more than 5 lifts a day.">${esc(prefs.rules)}</textarea></div><button class="btn ghost" type="submit">Save rules</button></form>
    <p class="soft small" style="margin:14px 0 6px">Learned from your edits (${prefs.learned.length})</p>${prefs.learned.length ? `<ul class="vb-learned">${prefs.learned.slice().reverse().map(x => `<li><span>${esc(x.t)} <span class="soft small">· ${esc(x.by || '')} ${esc(x.d || '')}</span></span><button class="x-link" type="button" data-vb="forget" data-id="${esc(x.id)}">Remove</button></li>`).join('')}</ul>` : '<p class="soft small">Nothing yet. Publish a program you edited from a draft and the changes show up here.</p>'}</div>`;
}
function card(c) {
  if (!on()) return '';
  if (draftFor !== c.id) { draft = null; msg = ''; draftFor = c.id; }
  return `<section class="card vb" id="vbCard"><div class="head" style="margin-bottom:8px"><div><p class="soft small">Build with your voice</p><h2>Tell Claude what ${esc(first(c.name))} needs</h2></div><button class="chip" type="button" data-vb="rules" aria-expanded="${showRules}">How we program</button></div>
    <div class="chips" role="group" aria-label="What to build" style="margin-bottom:10px"><button class="chip" type="button" data-vb="mode" data-k="week" aria-pressed="${mode === 'week'}">Whole week</button><button class="chip" type="button" data-vb="mode" data-k="workout" aria-pressed="${mode === 'workout'}">One workout</button></div>
    <div class="vb-talk"><button class="btn vb-mic" type="button" id="vbMic" data-vb="mic" aria-pressed="false">Talk</button><textarea id="vbText" maxlength="4000" placeholder="${mode === 'week' ? '4 days, upper lower split, hypertrophy focus, protect the left shoulder, finish each day with core.' : 'Leg day, heavy squats, then a 3 round circuit of lunges, sled push and plank.'}" aria-label="What you want, by voice or typed">${esc(text)}</textarea></div>
    <div class="x-cta" style="margin-top:10px"><button class="btn" type="button" data-vb="build" ${busy ? 'disabled' : ''}>${busy ? 'Building' : 'Build it'}</button><span class="soft small" role="status">${esc(msg)}</span></div>
    ${preview()}${rulesPanel()}</section>`;
}

/* ---------- Connect AI: Muse, Claude ---------- */
let tokens = null, fresh = null;
function loadTokens() { api('tokens').then(r => r.ok ? r.json() : { tokens: [] }).then(j => { tokens = j.tokens || []; if ($id('caCard')) W().render(); }).catch(() => { tokens = []; }); }
function connectTool() {
  if (!on()) return '<div class="card"><p>Connect AI works on the live W Legends app, signed in as a coach.</p></div>';
  if (tokens === null) loadTokens();
  return `<section class="card" id="caCard"><p class="soft small">Connect AI</p><h2 style="margin:6px 0 10px">Let Muse or Claude log for you</h2>
    <p style="max-width:70ch">Give your AI an access code and it can log sessions and post notes to your clients while you coach. Say it like: "Log for Sam: deadlift 3 by 5 at 225, knee caved on rep 4." It lands in Sam's training log from your account.</p>
    <form data-vbf="token" class="wb-key" style="margin-top:14px"><div class="field" style="margin:0"><label for="caLabel">Name this code</label><input id="caLabel" maxlength="40" required value="Muse"></div><button class="btn" type="submit">Create access code</button></form>
    ${fresh ? `<div class="vb-code"><p class="small"><strong>Copy these now.</strong> The key is shown once. Anyone with it can write to your clients' logs.</p>
      ${[['caSrv', 'Server URL', fresh.server], ['caKey', 'API key', fresh.code]].map(([id, n, v]) => `<div class="field" style="margin:12px 0 0"><label for="${id}">${n}</label><div class="vb-copy"><input id="${id}" readonly value="${esc(v)}" spellcheck="false"><button class="btn" type="button" data-vb="copy" data-for="${id}">Copy</button></div></div>`).join('')}
      <p class="small" style="margin-top:14px"><strong>Muse:</strong> start a new chat and send the message below. When Muse opens the secure credentials store, paste the <strong>Server URL</strong> in the URL box and the <strong>API key</strong> in the API key box. Don't paste the key into the chat.</p>
      <div class="vb-copy" style="margin-top:8px"><textarea id="caMuse" readonly rows="6" style="width:100%">${esc(`Create a Custom Connector for the W Legends remote MCP server and connect to it:\n- Name: W Legends\n- Transport: remote streamable HTTP\n- URL: ${fresh.server}\n- Auth: API key sent as Authorization: Bearer <key>\nOpen the secure credentials store so I can enter the API key there, not in this chat. Then list its tools to confirm the connection works.`)}</textarea><button class="btn" type="button" data-vb="copy" data-for="caMuse">Copy</button></div>
      <p class="small" style="margin-top:12px"><strong>Claude:</strong> Settings, Connectors, Add custom connector, and paste this address. The key is already in it.</p>
      <div class="vb-copy" style="margin-top:8px"><input id="caUrl" readonly value="${esc(fresh.url)}" spellcheck="false" aria-label="Claude connector address"><button class="btn" type="button" data-vb="copy" data-for="caUrl">Copy</button></div></div>` : ''}
    <p class="soft small" style="margin:16px 0 6px">Your codes</p>${tokens === null ? '<p class="soft small">Loading.</p>' : tokens.length ? `<ul class="vb-learned">${tokens.map(t => `<li><span>${esc(t.label)} <span class="soft small">· made ${esc(String(t.created).slice(0, 10))}${t.last_used ? ', last used ' + esc(String(t.last_used).slice(0, 10)) : ', not used yet'}</span></span><button class="x-link" type="button" data-vb="revoke" data-id="${esc(t.id)}">Revoke</button></li>`).join('')}</ul>` : '<p class="soft small">None yet.</p>'}
    <p class="soft small" style="margin-top:14px">What an AI can do: list your clients, read a client's program and recent sessions, log a session, post a coach note. It cannot delete anything or change programs.</p></section>`;
}

/* ---------- taps ---------- */
document.addEventListener('click', async e => {
  const pub = e.target.closest('#pub'); if (pub && on()) learnFrom(W().coachClient);
  const b = e.target.closest('[data-vb]'); if (!b || !on()) return;
  const k = b.dataset.vb, c = W().coachClient, R = () => W().render();
  if (k === 'mic') return listen();
  if (k === 'mode') { mode = b.dataset.k; draft = null; return R(); }
  if (k === 'rules') { showRules = !showRules; return R(); }
  if (k === 'forget') { const r = await api('ai/prefs', { method: 'PUT', body: JSON.stringify({ remove: [b.dataset.id] }) }); if (r.ok) { prefs = await r.json(); R(); } return; }
  if (k === 'copy') { const i = $id(b.dataset.for || 'caUrl'); i.select(); try { await navigator.clipboard.writeText(i.value); W().toast('Copied'); } catch (x) { document.execCommand && document.execCommand('copy'); } return; }
  if (k === 'revoke') { const r = await api('tokens', { method: 'DELETE', body: JSON.stringify({ id: b.dataset.id }) }); if (r.ok) { tokens = null; fresh = null; loadTokens(); W().toast('Code revoked'); } return; }
  if (!c) return;
  if (k === 'build') {
    const t = $id('vbText'); text = t ? t.value.trim() : text; if (!text) return W().toast('Say or type what you want first');
    if (listening && rec) rec.stop();
    busy = true; msg = 'Claude is building it. Up to a minute.'; draft = null; R();
    try {
      const r = await api('ai/program', { method: 'POST', body: JSON.stringify({ text, client: c.id, mode }) }); const j = await r.json().catch(() => ({}));
      if (!r.ok) throw j.error || 'Something went wrong. Try again.';
      draft = { name: j.name || '', summary: j.summary || '', workouts: j.workouts.map(toWorkout), ask: text }; msg = '';
    } catch (x) { msg = typeof x === 'string' ? x : 'Could not reach the server. Try again.'; }
    busy = false; return R();
  }
  if (k === 'drop') { draft = null; return R(); }
  if (k === 'use' && draft) {
    if (c.program && c.program.aiBase) learnFrom(c);
    if (!c.program) { const p = W().buildProgram(c); if (!p) return W().toast('Run the assessment first'); c.program = p; }
    const p = c.program;
    if (mode === 'week') { p.days = draft.workouts.map(w => D.cloneWorkout(w)); if (draft.name) p.name = draft.name; p.published = false; delete c.dayIx; }
    else p.days.push(D.cloneWorkout(draft.workouts[0]));
    p.days.forEach((d, i) => { d.n = 'Day ' + (i + 1); });
    p.aiBase = { days: snap(p.days), ask: draft.ask }; draft = null; text = ''; W().save(); R();
    return W().toast(mode === 'week' ? 'Draft week in. Edit, then publish.' : 'Workout added. Edit, then publish.');
  }
});
document.addEventListener('input', e => { if (e.target.id === 'vbText') text = e.target.value; });
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-vbf]'); if (!f || !on()) return; e.preventDefault();
  if (f.dataset.vbf === 'rules') { const r = await api('ai/prefs', { method: 'PUT', body: JSON.stringify({ rules: $id('vbRules').value }) }); if (r.ok) { prefs = await r.json(); W().toast('Rules saved'); W().render(); } else W().toast('Could not save. Try again.'); }
  if (f.dataset.vbf === 'token') { const r = await api('tokens', { method: 'POST', body: JSON.stringify({ label: $id('caLabel').value.trim() }) }); const j = await r.json().catch(() => ({})); if (r.ok) { fresh = { url: j.url, code: j.code, server: j.url.replace(/\/mcp\/.*$/, '/mcp') }; tokens = null; loadTokens(); W().render(); } else W().toast('Could not make a code. Try again.'); }
});

/* ---------- register ---------- */
const prevProgram = X.toolViews.program;
X.toolViews.program = c => (c && (c.assess || c.program) ? card(c) : '') + prevProgram(c);
X.tools.push(['connect', 'Connect AI']);
X.toolViews.connect = () => connectTool();
window.WLV = { toWorkout, diff, snap };
})();
