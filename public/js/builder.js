/* W Legends client portal: the coach's exercise library, workout builder and template library.
   Library first, then a builder where a workout is assembled exercise by exercise: sets with reps, time or distance,
   weight and rest, supersets and circuits, sections, swap, duplicate, templates. All data goes through
   js/exercise-library.js (window.WLD). This file only draws screens and handles taps. */
(() => {
'use strict';
const X = window.WLX, D = window.WLD; if (!X || !D) return;
const W = () => window.WL, esc = v => W().esc(v), $id = id => document.getElementById(id), first = n => W().first(n);
const opts = (map, cur) => Object.entries(map).map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const isFile = u => /^\/(_blob|api\/media)\//.test(u || '');

/* ---------- state ---------- */
let ed = null;                       /* the workout being edited: {kind:'day', i} or {kind:'tpl', id} */
let openItem = '', sel = new Set(), pick = null, armed = '', drag = '', lmsg = '', busy = false;
const F = { q: '', muscle: 'All', gear: 'Any', pattern: 'Any', fav: false }, P = { q: '', muscle: 'All', gear: 'Any', pattern: 'Any', fav: false };
const coach = () => !!(W().user && W().user.coach);
function cur() { if (!ed) return null; const c = W().coachClient; if (ed.kind === 'day') { if (!c || ed.cid !== c.id) { ed = null; return null; } return c.program ? c.program.days[ed.i] || null : null; } return D.templates().find(t => t.id === ed.id) || null; }
const commit = w => { D.normalize(w); if (ed && ed.kind === 'tpl') { D.touchTemplate(w); D.persist(); } else D.saveLocal(); };
const arm = (k, b, label) => { if (armed === k) { armed = ''; return true; } armed = k; b.textContent = label; setTimeout(() => { if (armed === k) armed = ''; }, 5000); return false; };
const renumber = p => p.days.forEach((d, i) => { d.n = 'Day ' + (i + 1); });
const openEd = e => { if (e.kind === 'day') e.cid = (W().coachClient || {}).id; ed = e; openItem = ''; sel = new Set(); const w = cur(); if (w) D.upgrade(w); };

/* ---------- shared bits ---------- */
const filters = (S, p) => `<div class="wb-filters"><input type="search" id="${p}Q" value="${esc(S.q)}" placeholder="Search by name" aria-label="Search exercises by name" autocomplete="off">
  <select id="${p}M" aria-label="Muscle group"><option value="All">All muscle groups</option>${opts(D.MUSCLES, S.muscle)}</select><select id="${p}G" aria-label="Equipment"><option value="Any">Any equipment</option>${opts(D.GEAR, S.gear)}</select>
  <select id="${p}P" aria-label="Movement pattern"><option value="Any">Any movement</option>${opts(D.PATTERNS, S.pattern)}</select><button class="chip" type="button" data-wb="favf" data-p="${p}" aria-pressed="${S.fav}">Favorites</button></div>`;
const meta = x => [D.MUSCLES[x.muscle], D.GEAR[x.equipment], D.PATTERNS[x.pattern], cap(x.difficulty)].filter(Boolean).join(' · ');
const thumb = x => x && x.thumbUrl ? `<img class="wb-thumb" src="${esc(x.thumbUrl)}" alt="" loading="lazy">` : `<span class="wb-thumb wb-nothumb" aria-hidden="true">${x && x.videoUrl ? 'Video' : ''}</span>`;
/* every exercise without its own demo plays this until the real one is filmed and uploaded */
const SOON = 'media/video-coming-soon.mp4';
const more = (n, cap2) => n > cap2 ? `<p class="soft small" style="padding:10px 0">Showing ${cap2} of ${n}. Search or filter to narrow it down.</p>` : '';
function watch(x) {
  if (!x) return; if (!x.videoUrl) x = { ...x, videoUrl: SOON }; else if (!isFile(x.videoUrl)) return window.open(x.videoUrl, '_blank', 'noopener');
  document.querySelectorAll('.ev-box').forEach(b => b.remove());
  const box = document.createElement('div'); box.className = 'ev-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', x.name + ' demo');
  box.innerHTML = `<video src="${esc(x.videoUrl)}" controls playsinline loop></video><div class="ev-box-bar"><span class="small"><strong>${esc(x.name)}</strong>${x.cues ? ' · ' + esc(x.cues) : ''}</span><span class="x-cta"><button class="btn" type="button" data-ev="close">Close</button></span></div>`;
  document.body.appendChild(box); box.querySelector('[data-ev=close]').focus(); const pl = box.querySelector('video').play(); if (pl) pl.catch(() => {});
}
const closeBox = () => { document.querySelectorAll('.pb-box').forEach(b => b.remove()); pick = null; };
function overlay(html, label) { document.querySelectorAll('.pb-box').forEach(b => b.remove()); const box = document.createElement('div'); box.className = 'pb-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', label); box.innerHTML = `<div class="nx-sheet" id="wbSheet">${html}</div>`; document.body.appendChild(box); return box; }

/* ---------- part 1: the exercise library ---------- */
function libRows() {
  const list = D.search(F);
  return (list.slice(0, 60).map(x => `<div class="wb-lrow" data-id="${esc(x.id)}">${thumb(x)}<button class="wb-star" type="button" data-wb="star" aria-pressed="${x.favorite}" aria-label="${x.favorite ? 'Remove ' + esc(x.name) + ' from favorites' : 'Add ' + esc(x.name) + ' to favorites'}">${x.favorite ? '★' : '☆'}</button>
    <div class="wb-lname"><strong>${esc(x.name)}</strong><p class="soft small">${meta(x)}${x.custom ? ' · yours' : ''} · ${x.videoUrl ? 'video ready' : 'no video yet'}</p></div>
    <div class="chips">${x.videoUrl ? '<button class="chip" type="button" data-wb="watch">Watch</button>' : ''}${D.canUpload() ? `<label class="chip pb-file"><input type="file" accept="video/*" data-wbup="1" ${busy ? 'disabled' : ''}>${x.videoUrl ? 'Replace clip' : 'Upload clip'}</label>` : ''}<button class="chip" type="button" data-wb="editex">Edit</button><button class="chip" type="button" data-wb="delex">Delete</button></div></div>`).join('') || '<p class="empty">Nothing matches. Clear a filter, or add it.</p>') + more(list.length, 60);
}
/* on the W Legends server, uploads need the coach key, entered once per device */
function keyForm() {
  if (D.onServer() && D.viaSession()) return '';
  if (!D.onServer() || (D.canUpload() && !D.keyBad())) return D.onServer() ? '<p class="soft small" style="margin-bottom:6px">Uploads are on for this device. <button class="x-link" type="button" data-wb="forgetkey">Sign this device out of uploads</button></p>' : '';
  return `<form data-wbx="key" class="wb-key"><div class="field" style="margin:0"><label for="wbKey">${D.keyBad() ? 'That coach key did not work. Try again.' : 'Coach key, to turn on uploads on this device'}</label><input id="wbKey" type="password" required autocomplete="current-password" maxlength="200"></div><button class="btn" type="submit">Turn on uploads</button></form>`;
}
function library() {
  const A = D.exercises(), up = D.canUpload();
  return `<div class="card wb-lib"><div class="head" style="margin-bottom:10px"><div><p class="soft small">${A.length} exercises · ${A.filter(x => x.videoUrl).length} with a video · ${A.filter(x => x.favorite).length} favorites</p><h2>Exercise library</h2></div><button class="btn" type="button" data-wb="newex">Add exercise</button></div>
    ${up ? `<div class="pb-bulk"><label class="btn ghost pb-file"><input type="file" id="wbBulk" accept="video/*" multiple ${busy ? 'disabled' : ''}>${busy ? 'Uploading' : 'Upload many clips at once'}</label><span class="soft small">Name each file after its exercise, like <strong>back squat.mp4</strong>, and it attaches itself. ${D.limitMB()} MB a clip. The thumbnail comes from the clip.</span></div>` : (D.onServer() ? '' : `<p class="small" style="margin-bottom:12px">${up === false ? 'Clip uploads open when you are in the portal as its owner or an editor. Until then, paste a video link in any exercise.' : 'Checking whether uploads are open.'}</p>`)}
    ${keyForm()}<p class="small" role="status" style="min-height:1.3em;margin-bottom:8px">${esc(lmsg)}</p>${filters(F, 'f')}<div id="wbLib" class="pb-lib">${libRows()}</div>
    <p class="soft small" style="margin-top:12px">${D.isShared() ? 'Saved in the portal for every coach and client.' : 'Saved in this browser.'} Clients see the video, cues and your notes inside their session.</p></div>`;
}
function openForm(id, name) {
  const x = id ? D.exercise(id) : null, v = x || { name: name || '', muscle: F.muscle !== 'All' ? F.muscle : 'L', secondary: [], equipment: 'bb', pattern: 'squat', difficulty: '', cues: '', mistakes: '', videoUrl: '' };
  overlay(`<form data-wbx="ex" data-id="${esc(x ? x.id : '')}"><p class="soft small">Exercise library</p><h2 style="margin:6px 0 16px">${x ? 'Edit exercise' : 'Add exercise'}</h2>
    <div class="field"><label for="xN">Name</label><input id="xN" required maxlength="60" value="${esc(v.name)}"></div>
    <div class="wb-f3"><div class="field"><label for="xM">Primary muscle group</label><select id="xM">${opts(D.MUSCLES, v.muscle)}</select></div><div class="field"><label for="xG">Equipment</label><select id="xG">${opts(D.GEAR, v.equipment)}</select></div><div class="field"><label for="xP">Movement pattern</label><select id="xP">${opts(D.PATTERNS, v.pattern)}</select></div></div>
    <div class="field"><label for="xD">Difficulty</label><select id="xD"><option value="">Not set</option>${D.LEVELS.map(l => `<option value="${l}" ${l === v.difficulty ? 'selected' : ''}>${cap(l)}</option>`).join('')}</select></div>
    <fieldset><legend>Secondary muscles</legend><div class="opts">${Object.entries(D.MUSCLES).map(([k, l]) => `<label class="opt"><input type="checkbox" name="xS" value="${k}" ${v.secondary.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
    <div class="field"><label for="xC">Coaching cues</label><textarea id="xC" maxlength="600" placeholder="Brace. Knees track over toes. Drive the floor away.">${esc(v.cues)}</textarea></div>
    <div class="field"><label for="xX">Common mistakes</label><textarea id="xX" maxlength="600" placeholder="Heels lifting. Chest dropping out of the hole.">${esc(v.mistakes)}</textarea></div>
    <fieldset><legend>Demo video</legend>${v.videoUrl ? `<p class="small" style="margin-bottom:8px">${isFile(v.videoUrl) ? 'A clip is uploaded.' : 'A link is saved.'} Adding a new one replaces it. <label class="opt" style="display:inline-flex;margin-left:8px"><input type="checkbox" id="xRm">Remove it</label></p>` : ''}
      ${D.canUpload() ? '<div class="field"><label for="xV">Upload a clip, ${D.limitMB()} MB or less</label><input id="xV" type="file" accept="video/*"></div>' : (D.onServer() ? '<p class="soft small" style="margin-bottom:8px">Enter your coach key in the Exercise library to turn on uploads.</p>' : '<p class="soft small" style="margin-bottom:8px">Clip uploads open when you are in the portal as its owner or an editor.</p>')}
      <div class="field"><label for="xL">Or paste a video link</label><input id="xL" type="url" placeholder="https://" value="${esc(v.videoUrl && !isFile(v.videoUrl) ? v.videoUrl : '')}"></div>
      <div class="field"><label for="xT">Thumbnail image. Leave empty and it comes from the clip.</label><input id="xT" type="file" accept="image/*"></div></fieldset>
    <p class="small" role="status" id="xMsg" style="min-height:1.3em"></p><div class="x-cta"><button class="btn" type="submit">Save exercise</button><button class="btn ghost" type="button" data-wb="closebox">Cancel</button></div></form>`, x ? 'Edit exercise' : 'Add exercise');
  $id('xN').focus();
}
async function uploadMany(files, id) {
  if (busy) return; busy = true; const A = D.exercises(), miss = [], errs = []; let ok = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i], x = id ? D.exercise(id) : A.find(e => D.key(e.name) === D.key(f.name.replace(/\.[a-z0-9]+$/i, '')));
    lmsg = `Uploading ${i + 1} of ${files.length}: ${f.name}`; if ($id('wbLib')) W().render();
    if (!x) { miss.push(f.name); continue; }
    const err = await D.uploadVideo(x.id, f); if (err) errs.push(err); else ok++;
  }
  busy = false; lmsg = [ok ? `${ok} clip${ok === 1 ? '' : 's'} attached.` : '', miss.length ? `No exercise matched: ${miss.join(', ')}. Rename the file, or upload it on the exercise itself.` : '', ...errs].filter(Boolean).join(' ');
  W().render();
}

/* ---------- the picker: the library inside the builder ---------- */
function pickRows() {
  const list = D.search(P), w = cur(), have = new Set(w ? w.items.map(i => i.exId) : []);
  return (list.slice(0, 60).map(x => `<button type="button" class="wb-prow" data-wb="pickadd" data-id="${esc(x.id)}">${thumb(x)}<span><strong>${x.favorite ? '★ ' : ''}${esc(x.name)}</strong><small class="soft">${meta(x)}${have.has(x.id) ? ' · in this workout' : ''}</small></span></button>`).join('') || '<p class="soft small" style="padding:12px 0">Nothing matches. Add it below.</p>') + more(list.length, 60);
}
function pickBody() {
  const w = cur(), it = pick && pick.mode === 'swap' && w ? w.items.find(i => i.id === pick.id) : null;
  return `<p class="soft small">${esc(w ? w.name || 'Workout' : '')}</p><h2 style="margin:6px 0 14px">${it ? 'Swap ' + esc(it.ex) : 'Add exercises'}</h2>${it ? '<p class="soft small" style="margin-bottom:10px">Sets, weights, rest and notes stay exactly as they are.</p>' : ''}
    ${filters(P, 'p')}<div id="wbPick" class="pb-list">${pickRows()}</div>
    <form data-wbx="quick" class="wb-quick"><input id="wbQuick" required maxlength="60" placeholder="Not in the library? Type a name" aria-label="New exercise name"><button class="btn ghost" type="submit">Add it</button></form>
    <div class="x-cta" style="margin-top:16px"><button class="btn" type="button" data-wb="closebox">Done</button></div>`;
}
function openPick(mode, id) { pick = { mode, id }; overlay(pickBody(), mode === 'swap' ? 'Swap exercise' : 'Add exercises'); pick = { mode, id }; $id('pQ').focus(); }
function choose(x) {
  const w = cur(); if (!w || !x || !pick) return;
  if (pick.mode === 'swap') { D.swap(w, pick.id, x); commit(w); closeBox(); W().render(); return W().toast('Swapped in ' + x.name); }
  const it = D.newItem(x); w.items.push(it); commit(w); W().render(); const l = $id('wbPick'); if (l) l.innerHTML = pickRows(); W().toast('Added: ' + x.name);
}

/* ---------- part 2: the workout editor ---------- */
const summary = it => `${it.rx}${it.sets.some(s => s.w !== '' && s.w != null) ? ' · ' + [...new Set(it.sets.map(s => s.w).filter(v => v !== '' && v != null))].join(', ') + ' lb' : ''}${it.rpe ? ' · RPE ' + it.rpe : ''}${it.tempo ? ' · tempo ' + it.tempo : ''}`;
function setRows(it) {
  const k = it.sets[0].kind, unit = k === 'time' ? 'Seconds' : k === 'dist' ? 'Meters' : 'Reps';
  return it.sets.map((s, j) => `<div class="wb-set" data-j="${j}"><span class="disp">${j + 1}</span><label><span>${unit}</span><input data-wbf="v" value="${esc(s.v)}" inputmode="${k === 'reps' ? 'text' : 'numeric'}" maxlength="12" aria-label="Set ${j + 1} ${unit.toLowerCase()}"></label>
    <label><span>Weight, lb</span><input type="number" step="2.5" min="0" data-wbf="w" value="${esc(s.w)}" placeholder="Auto" aria-label="Set ${j + 1} weight in pounds"></label><label><span>Rest, s</span><input type="number" min="0" step="5" data-wbf="rest" value="${esc(s.rest)}" placeholder="Auto" aria-label="Set ${j + 1} rest in seconds"></label>
    <button class="chip" type="button" data-wb="rmset" ${it.sets.length < 2 ? 'disabled' : ''} aria-label="Delete set ${j + 1}">Delete</button></div>`).join('');
}
function itemHTML(w, it, lab) {
  const open = openItem === it.id, x = D.exercise(it.exId), k = it.sets[0].kind, n = esc(it.ex);
  return `<div class="wb-item${open ? ' open' : ''}" data-id="${it.id}" data-drag="i:${it.id}" data-drop="i:${it.id}">
    <div class="wb-row"><span class="wb-grip" aria-hidden="true">≡</span>${it.group ? `<span class="disp wb-lab">${lab}</span>` : `<input type="checkbox" data-wb="sel" ${sel.has(it.id) ? 'checked' : ''} aria-label="Select ${n} to link">`}${thumb(x)}
      <button class="wb-title" type="button" data-wb="toggle" aria-expanded="${open}"><strong>${n}</strong><small class="soft">${esc(summary(it))}</small></button>
      <div class="chips"><button class="chip" type="button" data-wb="up" aria-label="Move ${n} up">Up</button><button class="chip" type="button" data-wb="down" aria-label="Move ${n} down">Down</button><button class="chip" type="button" data-wb="swap">Swap</button><button class="chip" type="button" data-wb="dup">Duplicate</button><button class="chip" type="button" data-wb="rm" aria-label="Remove ${n}">Remove</button></div></div>
    ${open ? `<div class="wb-body"><div class="chips" role="group" aria-label="Measure each set by">${[['reps', 'Reps'], ['time', 'Time'], ['dist', 'Distance']].map(([m, l]) => `<button class="chip" type="button" data-wb="mode" data-k="${m}" aria-pressed="${m === k}">${l}</button>`).join('')}</div>
      <div class="wb-sets">${setRows(it)}</div><button class="chip" type="button" data-wb="addset">Add a set</button>${it.group ? '<p class="soft small" style="margin-top:8px">In a linked block, the rounds set how many times each exercise runs. One row is one round. Extra rows change the target round by round.</p>' : ''}
      <div class="wb-fields"><label><span>RPE target</span><input type="number" min="1" max="10" step="0.5" data-wbf="rpe" value="${esc(it.rpe)}"></label><label><span>Tempo</span><input data-wbf="tempo" maxlength="20" value="${esc(it.tempo)}" placeholder="3 1 1 0"></label>
        <label><span>Section</span><select data-wbf="sec"><option value="">No section</option>${w.sections.map(s => `<option value="${esc(s)}" ${s === it.section ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label class="wb-wide"><span>Note the client sees</span><input data-wbf="note" maxlength="160" value="${esc(it.note)}" placeholder="Own the bottom. Stop 2 short."></label></div></div>` : ''}</div>`;
}
function blockHTML(w, b, lab) {
  if (!b.gid) return itemHTML(w, b.items[0], '');
  const g = w.groups[b.gid] || { rounds: 3, rest: 60 }, kind = b.items.length > 2 ? 'Circuit' : 'Superset', L = (lab[b.items[0].id] || 'A1').charAt(0);
  return `<div class="wb-group" data-g="${b.gid}" data-drag="g:${b.gid}" data-drop="g:${b.gid}"><div class="wb-ghead"><span class="wb-grip" aria-hidden="true">≡</span><span class="disp">${kind} ${L}</span>
    <label><span>Rounds</span><input type="number" min="1" max="20" data-wbf="rounds" value="${esc(g.rounds)}" aria-label="${kind} ${L} rounds"></label><label><span>Rest between rounds, s</span><input type="number" min="0" step="5" data-wbf="grest" value="${esc(g.rest)}" aria-label="${kind} ${L} rest between rounds"></label>
    <div class="chips"><button class="chip" type="button" data-wb="gup" aria-label="Move ${kind} ${L} up">Up</button><button class="chip" type="button" data-wb="gdown" aria-label="Move ${kind} ${L} down">Down</button><button class="chip" type="button" data-wb="gdup">Duplicate</button><button class="chip" type="button" data-wb="unlink">Unlink</button><button class="chip" type="button" data-wb="gdel">Delete</button></div></div>
    ${b.items.map(it => itemHTML(w, it, lab[it.id])).join('')}</div>`;
}
function editor(w) {
  const bs = D.blocks(w), lab = D.labels(w), nSel = [...sel].filter(id => w.items.some(it => it.id === id && !it.group)).length, tpl = ed.kind === 'tpl', left = D.SECTIONS.filter(s => !w.sections.includes(s));
  const body = [null, ...w.sections].map(s => { const mine = bs.filter(b => b.section === s).map(b => blockHTML(w, b, lab)).join('');
    return s == null ? `<div class="wb-sec" data-drop="s:">${mine || (w.items.length ? '' : '<p class="empty">No exercises yet. Add the first one.</p>')}</div>`
      : `<div class="wb-sec wb-named" data-drop="s:${esc(s)}"><div class="wb-sechead"><h3>${esc(s)}</h3><button class="x-link" type="button" data-wb="rmsec" data-s="${esc(s)}">Remove section</button></div>${mine || '<p class="soft small">Drag an exercise here, or pick this section inside the exercise.</p>'}</div>`; }).join('');
  return `<section class="card wb-ed" id="wbEd"><p class="soft small">${tpl ? 'Template' : esc(w.n || 'Workout') + ' for ' + esc(first(W().coachClient.name))}</p>
    <div class="wb-edhead"><div class="field"><label for="wbName">Workout name</label><input id="wbName" data-wbf="name" maxlength="60" value="${esc(w.name)}" placeholder="Landmine Full Body A"></div><div class="field"><label for="wbMins">Estimated minutes</label><input id="wbMins" type="number" min="5" max="240" step="5" data-wbf="mins" value="${esc(w.mins)}"></div>
      <div class="field wb-wide"><label for="wbNote">Coach note</label><input id="wbNote" data-wbf="wnote" maxlength="300" value="${esc(w.note)}" placeholder="What this session is for"></div></div>
    <div class="wb-bar"><button class="btn" type="button" data-wb="addex">Add exercise</button><button class="btn ghost" type="button" data-wb="link" ${nSel < 2 ? 'disabled' : ''}>${nSel < 2 ? 'Link as superset or circuit' : nSel === 2 ? 'Link 2 as a superset' : 'Link ' + nSel + ' as a circuit'}</button>
      <form data-wbx="sec" class="wb-addsec"><select id="wbSec" aria-label="Section to add">${left.map(s => `<option>${s}</option>`).join('')}<option value="">Custom name</option></select><input id="wbSecName" maxlength="30" placeholder="Custom section" aria-label="Custom section name"><button class="btn ghost" type="submit">Add section</button></form></div>
    <p class="soft small" style="margin:8px 0 4px">Tick two or more exercises to link them. Drag by the handle, or use Up and Down. Tap an exercise to set its sets.</p>
    ${body}
    <div class="wb-foot"><button class="btn" type="button" data-wb="close">Save workout</button><button class="btn ghost" type="button" data-wb="saveastpl">Save as template</button><button class="btn ghost" type="button" data-wb="dupwk">Duplicate workout</button><span class="soft small">${tpl ? 'Editing a template never changes copies already given to clients.' : 'Changes save as you make them.'}</span></div></section>`;
}

/* a program with no assessment behind it, for a coach who wants to start from the intake alone */
function blankProgram(c) {
  return { name: 'Program for ' + W().first(c.name), start: W().today(), weeks: 8, phases: [{ n: 'Block 1', w: 'Weeks 1 to 8' }], phase: 0, week: 1, days: [],
    cardio: { z2: 120, hard: 1, hr: 'zone 2' }, corrective: [], flags: [], recovery: [{ n: 'Mobility', x: '10 minutes of hips and upper back daily' }], protein: null, published: false };
}
/* ---------- the client's program: a week of workouts ---------- */
function dayCard(d, i) {
  const ex = d.items.map(it => it.ex);
  return `<section class="card wb-day" data-d="${i}"><div><p class="soft small">${esc(d.n)} · ${ex.length} exercise${ex.length === 1 ? '' : 's'}${d.mins ? ' · ' + esc(d.mins) + ' min' : ''}</p><h3>${esc(d.name || d.t || 'Untitled workout')}</h3><p class="soft small">${esc(ex.slice(0, 6).join(', ')) || 'Empty'}${ex.length > 6 ? ' and ' + (ex.length - 6) + ' more' : ''}</p></div>
    <div class="chips"><button class="chip" type="button" data-wb="editday">Edit workout</button><button class="chip" type="button" data-wb="dupday">Duplicate</button><button class="chip" type="button" data-wb="tplday">Save as template</button><button class="chip" type="button" data-wb="rmday">Remove</button></div></section>`;
}
function programTool(c) {
  const p = c.program, f = esc(first(c.name)), L = D.store(), T = D.templates();
  if (!c.assess && !p) return `<div class="card"><h3>Program builder</h3><p class="soft" style="margin:8px 0 14px">Load a block from the suggested plan above and it lands here to edit, then publish it to ${f}. No assessment needed. Run one later and the numbers sharpen the plan.</p><div class="x-cta"><button class="btn ghost" type="button" data-wb="new" data-k="blank">Start blank</button></div></div>`;
  if (!p) return `<div class="card"><h3>Program builder</h3><p class="soft" style="margin:8px 0 14px">${f} has no program yet.</p><div class="x-cta"><button class="btn" type="button" data-wb="new" data-k="auto">Draft one from the assessment</button><button class="btn ghost" type="button" data-wb="new" data-k="blank">Start blank</button></div></div>`;
  const others = W().db.clients.filter(x => x.id !== c.id && x.program && x.program.days.length);
  return `<div class="card pb-top"><div class="pb-toprow"><div class="field" style="margin:0"><label for="pbName">Program name</label><input id="pbName" data-wbf="pname" maxlength="60" value="${esc(p.name)}"></div>
      <div><p class="soft small">${p.published ? 'Live for ' + f + '. Changes show right away.' : 'Draft. Only you can see it.'}</p>${p.published ? '<button class="btn ghost" type="button" id="unpub">Take back to draft</button>' : '<button class="btn" type="button" id="pub">Publish to ' + f + '</button>'}</div></div>
    <div class="pb-start"><div class="field" style="margin:0"><label for="pbFrom">Replace the whole week with</label><select id="pbFrom"><option value="auto">An auto draft from the assessment</option><option value="blank">A blank week</option>${L.templates.map(t => `<option value="tpl:${esc(t.id)}">Week: ${esc(t.name)}</option>`).join('')}${others.map(o => `<option value="client:${esc(o.id)}">A copy of ${esc(o.name)}'s week</option>`).join('')}</select></div><button class="btn ghost" type="button" data-wb="loadweek">Load it</button>
      <form data-wbx="week" class="pb-tpl"><div class="field" style="margin:0"><label for="pbTpl">Save this whole week to reuse</label><input id="pbTpl" required maxlength="50" placeholder="4 day strength"></div><button class="btn ghost" type="submit">Save week</button></form></div>
    ${L.templates.length ? `<p class="soft small" style="margin-top:12px">Saved weeks: ${L.templates.map(t => `${esc(t.name)} <button class="x-link" type="button" data-wb="rmweek" data-id="${esc(t.id)}">remove</button>`).join(' · ')}</p>` : ''}</div>
  ${p.days.map((d, i) => ed && ed.kind === 'day' && ed.cid === c.id && ed.i === i ? editor(d) : dayCard(d, i)).join('')}
  <div class="card wb-addwk"><div class="field" style="margin:0"><label for="wbAdd">Add a workout to ${f}'s week</label><select id="wbAdd"><option value="">A blank workout</option>${T.map(t => `<option value="${esc(t.id)}">Template: ${esc(t.name || 'Untitled')}</option>`).join('')}</select></div><button class="btn ghost" type="button" data-wb="addwk">Add workout</button></div>
  <p class="soft small" style="margin-top:14px">${f}'s session runs on these workouts: sets, weights, rest, supersets, sections and your notes. Where you leave a weight on Auto, the app suggests it from the last session.</p>`;
}

/* ---------- the template library ---------- */
function templatesTool(c) {
  const T = D.templates();
  return `<div class="card"><div class="head" style="margin-bottom:10px"><div><p class="soft small">${T.length} template${T.length === 1 ? '' : 's'} · ${D.isShared() ? 'saved in the portal' : 'saved in this browser'}</p><h2>Workout templates</h2></div></div>
    <form data-wbx="newwk" class="wb-new"><div class="field" style="margin:0"><label for="nwN">New workout</label><input id="nwN" required maxlength="60" placeholder="Landmine Full Body A"></div><div class="field" style="margin:0"><label for="nwM">Minutes, optional</label><input id="nwM" type="number" min="5" max="240" step="5"></div><div class="field wb-wide" style="margin:0"><label for="nwT">Coach note, optional</label><input id="nwT" maxlength="300"></div><button class="btn" type="submit">New workout</button></form>
    <div class="pb-lib">${T.map(t => `<div class="wb-trow" data-id="${esc(t.id)}"><div><strong>${esc(t.name || 'Untitled')}</strong><p class="soft small">${t.items.length} exercise${t.items.length === 1 ? '' : 's'}${t.mins ? ' · ' + esc(t.mins) + ' min' : ''}${Object.keys(t.groups || {}).length ? ' · ' + Object.keys(t.groups).length + ' linked block' + (Object.keys(t.groups).length === 1 ? '' : 's') : ''}${t.updated ? ' · updated ' + W().fd(t.updated) : ''}</p></div>
      <div class="chips"><button class="chip" type="button" data-wb="opentpl">${ed && ed.kind === 'tpl' && ed.id === t.id ? 'Editing' : 'Open'}</button><button class="chip" type="button" data-wb="duptpl">Duplicate</button>${c && c.program ? `<button class="chip" type="button" data-wb="assigntpl">Give to ${esc(first(c.name))}</button>` : ''}<button class="chip" type="button" data-wb="rmtpl">Delete</button></div></div>`).join('') || '<p class="empty">No templates yet. Name a workout above to build your first.</p>'}</div></div>
  ${ed && ed.kind === 'tpl' && cur() ? editor(cur()) : ''}`;
}

/* ---------- taps ---------- */
const toEditor = () => { const e = $id('wbEd'); if (e) e.scrollIntoView({ block: 'start' }); };
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBox(); });
document.addEventListener('click', e => {
  const demo = e.target.closest('[data-pb=demo]'); if (demo) return watch(D.byName(demo.dataset.x));
  const b = e.target.closest('[data-wb]'); if (!b) { if (e.target.classList && e.target.classList.contains('pb-box')) closeBox(); return; }
  if (!coach()) return;
  const k = b.dataset.wb, c = W().coachClient, R = () => W().render();
  if (k === 'closebox') return closeBox();
  if (k === 'favf') { const S = b.dataset.p === 'f' ? F : P; S.fav = !S.fav; if (S === F) return R(); const s = $id('wbSheet'); if (s) s.innerHTML = pickBody(); return; }
  if (k === 'pickadd') return choose(D.exercise(b.dataset.id));
  if (k === 'newex') return openForm(null);
  if (k === 'forgetkey') { D.setKey(''); return R(); }
  const lrow = b.closest('.wb-lrow');
  if (lrow) {
    const id = lrow.dataset.id, x = D.exercise(id);
    if (k === 'watch') return watch(x);
    if (k === 'star') { D.toggleFav(id); return R(); }
    if (k === 'editex') return openForm(id);
    if (k === 'delex') { if (!arm('x' + id, b, 'Tap again to delete')) return; D.deleteExercise(id); R(); return W().toast('Exercise deleted'); }
  }
  /* templates */
  const trow = b.closest('.wb-trow');
  if (trow) {
    const t = D.templates().find(x => x.id === trow.dataset.id); if (!t) return;
    if (k === 'opentpl') { openEd({ kind: 'tpl', id: t.id }); R(); return toEditor(); }
    if (k === 'duptpl') { const cp = D.cloneWorkout(t); cp.name = (t.name || 'Workout') + ' copy'; cp.t = cp.name; cp.updated = W().today(); D.templates().unshift(cp); D.persist(); return R(); }
    if (k === 'assigntpl' && c && c.program) { const cp = D.cloneWorkout(t); delete cp.updated; c.program.days.push(cp); renumber(c.program); D.saveLocal(); R(); return W().toast(`Added to ${first(c.name)}'s week as ${cp.n}`); }
    if (k === 'rmtpl') { if (!arm('t' + t.id, b, 'Tap again to delete')) return; if (ed && ed.kind === 'tpl' && ed.id === t.id) ed = null; D.deleteTemplate(t.id); return R(); }
  }
  /* the client's week */
  if (k === 'new' && c) { const p = W().buildProgram(c) || (b.dataset.k === 'blank' ? blankProgram(c) : null); if (!p) return; p.published = false; if (b.dataset.k === 'blank') p.days = [D.newWorkout('', '', '')]; renumber(p); c.program = p; D.saveLocal(); return R(); }
  const p = c && c.program;
  if (k === 'rmweek') { const L = D.store(); L.templates = L.templates.filter(t => t.id !== b.dataset.id); D.persist(); return R(); }
  if (k === 'loadweek' && p) {
    const v = $id('pbFrom').value; if (p.days.some(d => d.items.length) && !arm('load', b, 'Tap again to replace this week')) return;
    const src = v === 'auto' ? (W().buildProgram(c) || {}).days : v === 'blank' ? [D.newWorkout('', '', '')] : v.startsWith('tpl:') ? (D.store().templates.find(x => x.id === v.slice(4)) || {}).days : ((W().db.clients.find(x => x.id === v.slice(7)) || {}).program || {}).days;
    if (!src) return; p.days = src.map(d => D.cloneWorkout(D.upgrade(JSON.parse(JSON.stringify(d))))); renumber(p); delete c.dayIx; ed = null; D.saveLocal(); R(); return W().toast('Week loaded');
  }
  if (k === 'addwk' && p) { const t = D.templates().find(x => x.id === $id('wbAdd').value), w = t ? D.cloneWorkout(t) : D.newWorkout('', '', ''); delete w.updated; p.days.push(w); renumber(p); openEd({ kind: 'day', i: p.days.length - 1 }); D.saveLocal(); R(); return toEditor(); }
  const dayEl = b.closest('.wb-day');
  if (dayEl && p) {
    const i = +dayEl.dataset.d, d = p.days[i];
    if (k === 'editday') { openEd({ kind: 'day', i }); D.saveLocal(); R(); return toEditor(); }
    if (k === 'dupday') { p.days.splice(i + 1, 0, D.cloneWorkout(D.upgrade(d))); renumber(p); if (ed && ed.kind === 'day' && ed.i > i) ed.i++; D.saveLocal(); return R(); }
    if (k === 'tplday') { D.saveAsTemplate(d); D.saveLocal(); R(); return W().toast('Saved to your workout templates'); }
    if (k === 'rmday') { if (p.days.length < 2) return W().toast('A program needs at least one workout'); if (d.items.length && !arm('d' + i, b, 'Tap again to remove')) return; p.days.splice(i, 1); renumber(p); delete c.dayIx; if (ed && ed.kind === 'day') ed = ed.i === i ? null : { kind: 'day', cid: ed.cid, i: ed.i > i ? ed.i - 1 : ed.i }; D.saveLocal(); return R(); }
  }
  /* inside the editor */
  const w = cur(); if (!w) return;
  if (k === 'close') { commit(w); const tpl = ed.kind === 'tpl'; ed = null; R(); return W().toast(tpl ? 'Template saved' : 'Workout saved'); }
  if (k === 'addex') return openPick('add');
  if (k === 'link') { const g = D.link(w, [...sel]); sel = new Set(); if (g) { commit(w); R(); W().toast('Linked. Set the rounds on the block.'); } return; }
  if (k === 'rmsec') { D.removeSection(w, b.dataset.s); commit(w); return R(); }
  if (k === 'saveastpl') { D.saveAsTemplate(w); R(); return W().toast('Saved to your workout templates'); }
  if (k === 'dupwk') {
    const cp = D.cloneWorkout(w); cp.name = (w.name || 'Workout') + ' copy'; cp.t = cp.name;
    if (ed.kind === 'tpl') { cp.updated = W().today(); D.templates().unshift(cp); D.persist(); openEd({ kind: 'tpl', id: cp.id }); } else { delete cp.updated; p.days.splice(ed.i + 1, 0, cp); renumber(p); openEd({ kind: 'day', i: ed.i + 1 }); D.saveLocal(); }
    R(); toEditor(); return W().toast('Duplicated');
  }
  const gEl = b.closest('.wb-group'), iEl = b.closest('.wb-item'), it = iEl ? w.items.find(x => x.id === iEl.dataset.id) : null;
  if (gEl && !iEl) {
    const g = gEl.dataset.g;
    if (k === 'gup' || k === 'gdown') D.step(w, 'g:' + g, k === 'gup' ? -1 : 1);
    if (k === 'gdup') D.dupBlock(w, g);
    if (k === 'unlink') D.unlink(w, g);
    if (k === 'gdel') { if (!arm('g' + g, b, 'Tap again to delete')) return; D.removeItems(w, x => x.group === g); }
    commit(w); return R();
  }
  if (!it) return;
  if (k === 'sel') { if (b.checked) sel.add(it.id); else sel.delete(it.id); return R(); }
  if (k === 'toggle') { openItem = openItem === it.id ? '' : it.id; return R(); }
  if (k === 'swap') return openPick('swap', it.id);
  if (k === 'up' || k === 'down') {
    if (it.group) { const mem = w.items.filter(x => x.group === it.group), o = mem[mem.indexOf(it) + (k === 'up' ? -1 : 1)]; if (o) { const a = w.items.indexOf(it), z = w.items.indexOf(o); w.items[a] = o; w.items[z] = it; } }
    else D.step(w, 'i:' + it.id, k === 'up' ? -1 : 1);
  }
  if (k === 'dup') D.dupItem(w, it.id);
  if (k === 'rm') { D.removeItems(w, x => x === it); sel.delete(it.id); }
  if (k === 'mode') it.sets.forEach(s => { s.kind = b.dataset.k; s.v = b.dataset.k === 'reps' ? '10' : b.dataset.k === 'time' ? '30' : '100'; });
  if (k === 'addset') it.sets.push({ ...it.sets[it.sets.length - 1] });
  if (k === 'rmset' && it.sets.length > 1) it.sets.splice(+b.closest('.wb-set').dataset.j, 1);
  commit(w); R();
});
const repaint = S => { if (S === F) { const l = $id('wbLib'); if (l) l.innerHTML = libRows(); } else { const l = $id('wbPick'); if (l) l.innerHTML = pickRows(); } };
document.addEventListener('input', e => {
  const el = e.target, m = /^([fp])Q$/.exec(el.id || ''); if (m) { const S = m[1] === 'f' ? F : P; S.q = el.value; return repaint(S); }
  const f = el.dataset && el.dataset.wbf; if (!f || !coach()) return;
  if (f === 'pname') { const c = W().coachClient; if (c && c.program) c.program.name = el.value; return; }
  const w = cur(); if (!w) return;
  if (f === 'name') { w.name = el.value; w.t = el.value; return; } if (f === 'mins') { w.mins = el.value === '' ? '' : +el.value; return; } if (f === 'wnote') { w.note = el.value; return; }
  const gEl = el.closest('.wb-group'), iEl = el.closest('.wb-item'), it = iEl ? w.items.find(x => x.id === iEl.dataset.id) : null;
  if (gEl && !iEl) { const g = w.groups[gEl.dataset.g]; if (g) g[f === 'rounds' ? 'rounds' : 'rest'] = Math.max(f === 'rounds' ? 1 : 0, +el.value || 0); return; }
  if (!it) return;
  if (f === 'rpe') it.rpe = el.value === '' ? '' : +el.value; else if (f === 'tempo') it.tempo = el.value; else if (f === 'note') it.note = el.value;
  else if (f === 'v' || f === 'w' || f === 'rest') { const s = it.sets[+el.closest('.wb-set').dataset.j]; s[f] = f === 'v' ? el.value : el.value === '' ? '' : +el.value; }
  it.rx = D.rxOf(it); const sm = iEl.querySelector('.wb-title small'); if (sm) sm.textContent = summary(it);
});
document.addEventListener('change', e => {
  const el = e.target, m = /^([fp])([MGP])$/.exec(el.id || '');
  if (m) { const S = m[1] === 'f' ? F : P; S[{ M: 'muscle', G: 'gear', P: 'pattern' }[m[2]]] = el.value; return repaint(S); }
  if (!coach()) return;
  if (el.id === 'wbBulk' && el.files.length) return uploadMany([...el.files]);
  if (el.dataset && el.dataset.wbup && el.files[0]) return uploadMany([el.files[0]], el.closest('.wb-lrow').dataset.id);
  const f = el.dataset && el.dataset.wbf; if (!f) return;
  if (f === 'pname') return D.saveLocal();
  const w = cur(); if (!w) return;
  if (f === 'sec') { const iEl = el.closest('.wb-item'), it = w.items.find(x => x.id === iEl.dataset.id); if (!it) return; w.items.forEach(x => { if (x === it || (it.group && x.group === it.group)) x.section = el.value || null; }); commit(w); return W().render(); }
  if (ed.kind === 'tpl') { D.touchTemplate(w); D.persist(); } else D.saveLocal();
});
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-wbx]'); if (!f) return;
  e.preventDefault(); if (!f.reportValidity() || !coach()) return;
  const k = f.dataset.wbx, c = W().coachClient, w = cur();
  if (k === 'key') { const good = await D.setKey($id('wbKey').value.trim()); lmsg = good ? 'Uploads are on for this device.' : ''; W().render(); return W().toast(good ? 'Uploads on' : 'That key did not work'); }
  if (k === 'newwk') { const t = D.newWorkout($id('nwN').value.trim(), $id('nwT').value.trim(), +$id('nwM').value || ''); t.updated = W().today(); D.templates().unshift(t); D.persist(); openEd({ kind: 'tpl', id: t.id }); W().render(); toEditor(); return openPick('add'); }
  if (k === 'week' && c && c.program) { const L = D.store(), name = $id('pbTpl').value.trim(); L.templates = L.templates.filter(t => t.name !== name).concat({ id: D.uid('t'), name, days: JSON.parse(JSON.stringify(c.program.days)) }); D.persist(); W().render(); return W().toast('Week saved'); }
  if (k === 'sec' && w) { const name = D.addSection(w, $id('wbSec').value || $id('wbSecName').value); if (!name) return W().toast('Name the section first'); commit(w); return W().render(); }
  if (k === 'quick' && w) { const name = $id('wbQuick').value.trim(), id = D.saveExercise({ name, muscle: P.muscle !== 'All' ? P.muscle : 'P', equipment: P.gear !== 'Any' ? P.gear : 'ot', pattern: P.pattern !== 'Any' ? P.pattern : 'power' }); if (!id) return W().toast('That one is already in the library. Search for it.'); choose(D.exercise(id)); const s = $id('wbSheet'); if (s && pick) s.innerHTML = pickBody(); return; }
  if (k === 'ex') {
    const msg = $id('xMsg'), btn = f.querySelector('button[type=submit]'), link = $id('xL').value.trim(), vf = $id('xV') && $id('xV').files[0], tf = $id('xT').files[0];
    if (link && !/^https:\/\//i.test(link)) { msg.textContent = 'Use a full link that starts with https://'; return; }
    const id = D.saveExercise({ name: $id('xN').value, muscle: $id('xM').value, equipment: $id('xG').value, pattern: $id('xP').value, difficulty: $id('xD').value, secondary: [...f.querySelectorAll('input[name=xS]:checked')].map(i => i.value), cues: $id('xC').value, mistakes: $id('xX').value }, f.dataset.id || undefined);
    if (!id) { msg.textContent = 'Another exercise already has that name.'; return; }
    btn.disabled = true; let err = '';
    if ($id('xRm') && $id('xRm').checked && !vf && !link) D.clearVideo(id);
    if (vf) { msg.textContent = 'Uploading the clip. Keep this open.'; err = await D.uploadVideo(id, vf); } else if (link && link !== (D.exercise(id) || {}).videoUrl) D.setLink(id, link);
    if (!err && tf) { msg.textContent = 'Saving the thumbnail.'; err = await D.uploadThumb(id, tf, X.shrink); }
    if (err) { msg.textContent = 'The exercise is saved. ' + err; btn.disabled = false; return W().render(); }
    closeBox(); W().render(); W().toast('Exercise saved');
  }
});

/* ---------- drag to reorder: a block only becomes draggable while its handle is held, so typing in a field never starts a drag ---------- */
document.addEventListener('mousedown', e => { const g = e.target.closest ? e.target.closest('.wb-grip') : null; document.querySelectorAll('[data-drag][draggable]').forEach(x => x.removeAttribute('draggable')); if (g) g.closest('[data-drag]').setAttribute('draggable', 'true'); });
const mark = el => { document.querySelectorAll('.wb-over').forEach(x => x.classList.remove('wb-over')); if (el) el.classList.add('wb-over'); };
document.addEventListener('dragstart', e => { const el = e.target.closest ? e.target.closest('[data-drag]') : null; if (!el || !cur()) return; drag = el.dataset.drag; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag); } catch (x) {} el.classList.add('wb-dragging'); });
document.addEventListener('dragover', e => { if (!drag) return; const t = e.target.closest('[data-drop]'); if (!t) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; mark(t); });
document.addEventListener('drop', e => { if (!drag) return; const t = e.target.closest('[data-drop]'), w = cur(), src = drag; drag = ''; mark(null); if (!t || !w) return; e.preventDefault(); if (D.move(w, src, t.dataset.drop)) { commit(w); W().render(); } });
document.addEventListener('dragend', () => { drag = ''; mark(null); document.querySelectorAll('.wb-dragging').forEach(x => x.classList.remove('wb-dragging')); });

/* ---------- register ---------- */
X.toolViews.program = programTool;
X.toolViews.tpl = c => templatesTool(c);
X.toolViews.exlib = () => library();
const prevAfter = X.after;
X.after = (tab, c) => { prevAfter(tab, c); if (tab !== 'coach') closeBox(); };
D.onChange(() => { if (document.querySelector('.wb-lib, .wb-ed, .wb-day, .wb-trow, .tr-session')) W().render(); });
const lookup = name => D.byName(name);
window.WLB = { video(name) { const x = lookup(name); return x && x.videoUrl ? (isFile(x.videoUrl) ? { src: x.videoUrl } : { link: x.videoUrl }) : { src: SOON, soon: true }; }, cues(name) { const x = lookup(name); return x ? x.cues : ''; } };
})();
