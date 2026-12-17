/* W Legends client portal: the Instagram style shell. On for every client.
   ?shell=off on the address brings the old layout back for this browser, ?shell=ig returns to this one. The coach view is untouched.
   It only adds a home feed, a tab bar at the bottom and thin Workouts, Search, Messages and Profile screens. The camera on
   the bar is Live Form Check (js/formcheck.js); Messages opens from the corner of the home card and from Profile. Every
   existing screen (Train and its session player, Nutrition, Progress, Events, Coaches, the builder) is still the one that
   opens; nothing here changes how they work or how anything is stored. Loads after js/builder.js. */
(() => {
'use strict';
const W = () => window.WL, X = () => window.WLX, D = () => window.WLD, T = () => window.WLT;
const esc = v => W().esc(v), $id = id => document.getElementById(id), KEY = 'wl-shell';
try { const q = new URLSearchParams(location.search).get('shell'); if (q === 'off') localStorage.setItem(KEY, 'off'); if (q === 'ig') localStorage.removeItem(KEY); } catch (e) {}
const on = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } };
const TABS = [['home', 'Home'], ['call', 'Call your coach'], ['workouts', 'Workouts'], ['search', 'Search'], ['camera', 'Live form check'], ['profile', 'Profile']];
const ICON = {
  home: '<path d="M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  call: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  workouts: '<rect x="3" y="3" width="18" height="18"/><path d="M3 8h18M8 3l3 5M14 3l3 5M10 11.5v6l5-3z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  messages: '<path d="M21 3L3 10l7 3 3 7zM10 13l5-5"/>',
  camera: '<path d="M3 8h4l1.6-2.5h6.8L17 8h4v11.5H3z"/><circle cx="12" cy="13.4" r="3.6"/>',
  profile: '<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c1.2-4.4 4.4-6.5 8.5-6.5s7.3 2.1 8.5 6.5z"/>',
  save: '<path d="M6 3h12v18l-6-5-6 5z"/>', play: '<path d="M7 4l13 8-13 8z"/>', ask: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1.4-4.6A8.5 8.5 0 1 1 20.5 11.5z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', check: '<path d="M4 12l5 5L20 6"/>'
};
const svg = (k, fill, size = 26) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
/* which shell tab lights up for each screen of the app */
const HOMEOF = { home: 'home', call: 'call', workouts: 'workouts', train: 'workouts', search: 'search', library: 'search', camera: 'camera', messages: 'home' };
function paintTabs(list, tab) {
  if (list !== TABS) return;
  const cur = HOMEOF[tab] || 'profile';
  $id('tabs').innerHTML = TABS.map(([k, n]) => `<button class="tab" role="tab" data-k="${k}" aria-label="${n}" aria-selected="${k === cur}">${svg(k, k === cur && k !== 'search' && k !== 'workouts' && k !== 'camera')}</button>`).join('');
}

/* ---------- data, read only from what the app already has ---------- */
const saved = c => (c.saved && typeof c.saved === 'object' && !Array.isArray(c.saved)) ? c.saved : (c.saved = {});
const prog = c => c.program && c.program.published && Array.isArray(c.program.days) && c.program.days.length ? c.program : null;
function todayIx(c) { const p = prog(c); if (!p) return -1; if (c.dayIx != null) return c.dayIx % p.days.length; const last = c.workouts && c.workouts.length ? W().byDate(c.workouts)[0] : null, i = last ? p.days.findIndex(d => d.t === last.t) : -1; return i < 0 ? 0 : (i + 1) % p.days.length; }
const rxIn = (c, name) => { const p = prog(c); if (!p) return ''; for (const d of p.days) for (const it of d.items || []) if (D().key(it.ex) === D().key(name)) return it.rx || ''; return ''; };
/* a starting prescription and a one line cue per movement pattern, used only when the coach has written none */
const RX = { squat: '3 x 8', hinge: '3 x 8', push: '3 x 10', pull: '3 x 10', lunge: '3 x 10 each side', carry: '4 x 30 m', rotation: '3 x 12 each side', cardio: '6 x 1 min', core: '3 x 12', power: '4 x 5', mobility: '2 x 45 s' };
const CUE = { squat: 'Brace, sit between your heels and stand up tall.', hinge: 'Push the hips back, keep a flat back and squeeze at the top.', push: 'Ribs down, press through a full range and control the way back.', pull: 'Lead with the elbows and pause where the muscle works hardest.', lunge: 'Long step, front foot flat, drive up through the whole foot.', carry: 'Stand tall, grip hard and walk like nothing is in your hands.', rotation: 'Turn from the hips and ribs, not the lower back.', cardio: 'Pick a pace you can repeat and hold it to the last rep.', core: 'Slow and tight. If your back takes over, the set is done.', power: 'Every rep fast and crisp. Stop when the speed drops.', mobility: 'Breathe out, ease into the range and never force it.' };
const rxOf = (c, x) => rxIn(c, x.name) || RX[x.pattern] || '3 x 10';
const capOf = x => { const t = (x.cues || '').trim(); if (t) { const s = t.split(/(?<=[.?])\s+|\n+/).filter(Boolean).slice(0, 2).join(' '); return s.length > 180 ? s.slice(0, 177) + '...' : s; } return CUE[x.pattern] || ''; };
const tagOf = x => [D().MUSCLES[x.muscle], D().GEAR[x.equipment]].filter(Boolean).join(' · ');
let openId = null, q = '', fg = 'muscle', filt = { muscle: '', equipment: '', pattern: '' };

/* ---------- pieces ---------- */
/* an exercise without its own demo plays the video coming soon clip */
const SOON = { videoUrl: 'media/video-coming-soon.mp4', thumbUrl: 'media/video-coming-soon.jpg' };
const showV = (x, name) => x && x.videoUrl ? x : { ...(x || { id: '', name: name || '' }), ...SOON, soon: true };
const vid = (x, cls = '') => `<video class="${cls}" data-v data-src="${esc(x.videoUrl)}" ${x.thumbUrl ? `poster="${esc(x.thumbUrl)}"` : ''} muted loop playsinline preload="none"></video>`;
const saveBtn = (c, id, name) => { const s = !!saved(c)[id]; return `<button class="ig-ic" type="button" data-ig="save" data-id="${esc(id)}" aria-pressed="${s}" aria-label="${s ? 'Remove' : 'Save'} ${esc(name)}">${svg('save', s)}</button>`; };
function sheet(c) {
  const x = openId && D().exercise(openId); if (!x) return '';
  return `<div class="ig-sheet" role="dialog" aria-modal="true" aria-label="${esc(x.name)}"><div class="ig-sheet-in">
    <div class="ig-media ig-big">${vid(showV(x), 'ig-now')}<button class="ig-ic ig-close" type="button" data-ig="close" aria-label="Close">${svg('x')}</button></div>
    <div class="ig-pad"><p class="soft small">${esc(tagOf(x))}${x.pattern ? ' · ' + esc(D().PATTERNS[x.pattern] || '') : ''}</p><h2 style="margin:6px 0 4px">${esc(x.name)}</h2><p><strong>${esc(rxOf(c, x))}</strong>${rxIn(c, x.name) ? ' · in your program' : ''}</p>
      ${x.cues || CUE[x.pattern] ? `<h3 style="margin-top:18px">Coaching cues</h3><p style="white-space:pre-line">${esc(x.cues || CUE[x.pattern])}</p>` : ''}${x.mistakes ? `<h3 style="margin-top:18px">Common mistakes</h3><p style="white-space:pre-line">${esc(x.mistakes)}</p>` : ''}
      <div class="x-cta" style="margin-top:20px"><button class="btn" type="button" data-ig="save" data-id="${esc(x.id)}" aria-pressed="${!!saved(c)[x.id]}">${saved(c)[x.id] ? 'Saved' : 'Save'}</button><button class="btn ghost" type="button" data-ig="ask" data-id="${esc(x.id)}">Ask your coach</button></div></div></div></div>`;
}
function workoutsView(c) {
  const p = prog(c); if (!p) return `<div class="ig-pad" style="padding-top:40px"><h1>Workouts</h1><p class="soft" style="margin-top:10px">Your coach is building your program. Your workouts show here as full screen previews once it is approved.</p></div>`;
  const t = todayIx(c);
  return `<div class="ig-reels" id="igReels">${p.days.map((d, i) => { const x = (d.items || []).map(it => D().byName(it.ex)).find(v => v && v.videoUrl); return `<section class="ig-reel">${x ? vid(x) : ''}
    <span class="ig-count">${i + 1} / ${p.days.length}</span>${i === t ? '<span class="ig-pill">Today</span>' : ''}
    <div class="ig-cap"><span class="disp">${esc(d.t)}</span><span class="ig-rx">${(d.items || []).length} exercises · ${esc(d.n || '')}</span><span class="ig-names">${(d.items || []).map(it => esc(it.ex)).join(' · ')}</span>
      <button class="btn" type="button" data-ig="start" data-i="${i}" style="width:100%;margin-top:12px">Start workout</button></div></section>`; }).join('')}</div>`;
}
function searchView(c) {
  const G = { muscle: ['Muscle', D().MUSCLES], equipment: ['Equipment', D().GEAR], pattern: ['Movement', D().PATTERNS] }, s = q.trim().toLowerCase();
  const res = D().exercises().filter(x => (!s || x.name.toLowerCase().includes(s)) && (!filt.muscle || x.muscle === filt.muscle) && (!filt.equipment || x.equipment === filt.equipment) && (!filt.pattern || x.pattern === filt.pattern));
  const withV = res.filter(x => x.thumbUrl || x.videoUrl), rest = res.filter(x => !(x.thumbUrl || x.videoUrl));
  return `<div class="ig-search"><div class="ig-pad"><label class="sr" for="igQ">Search exercises</label><input id="igQ" type="search" placeholder="Search the exercise library" value="${esc(q)}" autocomplete="off"></div>
    <div class="ig-fg" role="tablist">${Object.keys(G).map(k => `<button type="button" role="tab" data-ig="fg" data-k="${k}" aria-selected="${fg === k}"><span>${G[k][0]}</span><small>${esc(filt[k] ? G[k][1][filt[k]] : 'All')}</small></button>`).join('')}</div>
    <div class="ig-chips">${[['', 'All'], ...Object.entries(G[fg][1])].map(([k, l]) => `<button class="chip" type="button" data-ig="f" data-k="${esc(k)}" aria-pressed="${filt[fg] === k}">${esc(l)}</button>`).join('')}</div>
    <p class="soft small ig-pad" id="igCount">${res.length} exercise${res.length === 1 ? '' : 's'}</p>
    <div class="ig-grid">${withV.slice(0, 90).map(x => `<button type="button" data-ig="open" data-id="${esc(x.id)}" aria-label="Open ${esc(x.name)}">${x.thumbUrl ? `<img src="${esc(x.thumbUrl)}" alt="" loading="lazy">` : ''}<span>${esc(x.name)}</span></button>`).join('')}</div>
    ${rest.length ? `<div class="list ig-pad">${rest.slice(0, 120).map(x => `<button class="ig-line" type="button" data-ig="open" data-id="${esc(x.id)}"><strong>${esc(x.name)}</strong><span class="soft small">${esc(tagOf(x))}</span></button>`).join('')}</div>` : ''}
    ${res.length ? '' : '<p class="empty ig-pad">No exercises match. Try another word or clear a filter.</p>'}</div>${sheet(c)}`;
}
function messagesView(c) {
  X().ensure(c); const coach = W().first(c.trainer || W().COACH.name);
  const items = [...(c.notes || []).map(n => ({ d: n.d, x: n.x, me: false })), ...(c.msgs || []).map(m => ({ d: m.d, x: m.x, me: true }))].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  return `<div class="ig-chat"><div class="ig-chat-h"><strong>Coach ${esc(coach)}</strong><span class="soft small">Replies show here and in your notes</span></div>
    <div class="ig-thread" id="igThread">${items.map(m => `<div class="ig-msg${m.me ? ' me' : ''}"><p>${esc(m.x)}</p><small>${W().fd(m.d)}</small></div>`).join('') || '<p class="empty">No messages yet. Ask a question or tell your coach how training is going.</p>'}</div>
    <form class="ig-send" data-ig-form="msg"><label class="sr" for="igMsg">Message your coach</label><input id="igMsg" type="text" maxlength="600" placeholder="Message ${esc(coach)}" value="${esc(draft)}" autocomplete="off"><button class="btn" type="submit">Send</button></form></div>`;
}
let draft = '';
function profileView(c) {
  const p = prog(c), n = Object.keys(saved(c)).length, s = saved(c), list = D().exercises().filter(x => s[x.id]);
  const links = [['train', 'Your plan', p ? `${p.name} · week ${p.week} of ${p.weeks}` : 'Your coach is building it'], ['messages', 'Messages', `Talk to Coach ${W().first(c.trainer || W().COACH.name)}`], ['progress', 'Progress', 'Body, strength and training log'], ['nutrition', 'Food log', 'Targets, meals and recipes'], ['coaches', 'Coaches', 'Your coach and booking'], ...((X().tabs || []).filter(t => t[0] === 'events').map(t => [t[0], t[1], 'W Legends events']))];
  return `<div class="ig-prof"><div class="ig-pad ig-who"><button class="ig-av disp" type="button" data-ig="avatar" aria-label="${c.avatar ? 'Change' : 'Add'} your profile photo" style="padding:0;overflow:hidden;cursor:pointer;color:#fff;background:#141414">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">` : esc((c.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join(''))}</button><div><h1 style="font-size:30px">${esc(c.name)}</h1><p class="soft small">Coached by ${esc(c.trainer || W().COACH.name)} · since ${W().fd(c.since)}</p>${c.avatar ? '' : '<p class="small" style="margin-top:4px">Tap the square to add your photo. Your coach sees it.</p>'}</div></div>
    <div class="ig-stats"><div><strong class="disp">${(c.workouts || []).length}</strong><span>workouts</span></div><div><strong class="disp">${p ? p.week + ' / ' + p.weeks : '0'}</strong><span>week</span></div><div><strong class="disp">${n}</strong><span>saved</span></div></div>
    <div class="list ig-pad">${links.map(([k, t, d]) => `<button class="ig-line" type="button" data-ig="go" data-k="${k}"><strong>${esc(t)}</strong><span class="soft small">${esc(d)}</span></button>`).join('')}</div>
    <h3 class="ig-pad" style="margin-top:8px">Saved exercises</h3>
    <div class="ig-grid">${list.map(x => `<button type="button" data-ig="open" data-id="${esc(x.id)}" aria-label="Open ${esc(x.name)}">${x.thumbUrl ? `<img src="${esc(x.thumbUrl)}" alt="" loading="lazy">` : ''}<span>${esc(x.name)}</span></button>`).join('')}</div>${list.length ? '' : '<p class="empty ig-pad">Save exercises from the feed and they collect here.</p>'}</div>${sheet(c)}`;
}

/* ---------- behavior ---------- */
let io = null, moreIO = null;
function wire(tab, c) {
  if (io) io.disconnect(); if (moreIO) moreIO.disconnect();
  const view = $id('view'); if (!view) return; subBar();
  document.body.classList.toggle('ig-full', on() && !!c && tab === 'workouts' && !!prog(c));
  document.body.classList.toggle('ig-lock', on() && !!pane && tab === 'home');
  if (tab !== 'home' && pane) { pane = null; recipe = null; }
  const vids = view.querySelectorAll('video[data-v]'); if (!vids.length) return;
  /* clips load and play only while on screen */
  io = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting && (openId ? v.classList.contains('ig-now') : !pane || v.closest('#igPane'))) { if (!v.src) v.src = v.dataset.src; v.muted = true; v.play().catch(() => {}); } else v.pause(); }), { threshold: .55 });
  vids.forEach(v => io.observe(v));
  const th = $id('igThread'); if (th) th.scrollTop = th.scrollHeight;
}
const rerender = () => { const y = scrollY; W().render(); scrollTo(0, y); };
function toggleSave(c, id, force) { const s = saved(c); if (s[id] && !force) delete s[id]; else s[id] = 1; W().save(); }
let lastTap = null, tapT = 0;
document.addEventListener('click', e => {
  if (!on()) return; const b = e.target.closest('[data-ig]'), c = W() && W().current; if (!b || !c) return; const k = b.dataset.ig, id = b.dataset.id;
  if (k === 'tap') { /* one tap opens, a double tap saves */
    const now = Date.now();
    if (lastTap && lastTap.id === id && now - lastTap.t < 300) { clearTimeout(tapT); lastTap = null; toggleSave(c, id, true); const m = b; rerender(); const again = document.querySelector(`.ig-post[data-id="${CSS.escape(id)}"] .ig-media`); if (again) { again.insertAdjacentHTML('beforeend', `<span class="ig-pop">${svg('save', true, 96)}</span>`); setTimeout(() => { const p = again.querySelector('.ig-pop'); if (p) p.remove(); }, 800); } return; }
    lastTap = { id, t: now }; clearTimeout(tapT); tapT = setTimeout(() => { lastTap = null; openId = id; rerender(); }, 300); return;
  }
  if (k === 'panel') return openPane(b.dataset.k);
  if (k === 'back') return history.state && history.state.igPane ? history.back() : closePane();
  if (k === 'recipe') { recipe = id; return rerender(); }
  if (k === 'unrecipe') { recipe = null; return rerender(); }
  if (k === 'mob') { const t = W().today(); if (!c.mob || c.mob.d !== t) c.mob = { d: t, done: [] }; const n = b.dataset.n, i = c.mob.done.indexOf(n); if (i < 0) c.mob.done.push(n); else c.mob.done.splice(i, 1); W().save(); return rerender(); }
  if (k === 'open') { openId = id; return rerender(); }
  if (k === 'close') { openId = null; return rerender(); }
  if (k === 'save') { toggleSave(c, id); return rerender(); }
  if (k === 'ask') { const x = D().exercise(id); openId = null; pane = null; draft = x ? `About ${x.name}: ` : ''; W().go('messages'); const i = $id('igMsg'); if (i) { i.focus(); i.setSelectionRange(draft.length, draft.length); } return; }
  if (k === 'start') { openId = null; pane = null; W().go('overview'); const s = document.querySelector(`[data-tr="pick"][data-i="${b.dataset.i}"]`); if (s && s.getAttribute('aria-pressed') !== 'true') s.click(); return; }
  if (k === 'day') { selDay = +b.dataset.w; return rerender(); }
  if (k === 'det') { dEdit = true; wEdit = hEdit = false; rerender(); return; }
  if (k === 'detx') { dEdit = false; rerender(); return; }
  if (k === 'review') { if (!reviewBusy) downloadReview(c, b.dataset.week); return; }
  if (k === 'tx') { txEdit = true; rerender(); const i = $id('igTx'); if (i) i.focus(); return; }
  if (k === 'txoff') { c.textReview = false; txEdit = false; W().save(); rerender(); W().toast('Texts stopped'); return; }
  if (k === 'ht') { hEdit = true; rerender(); const i = $id('igH'); if (i) { i.focus(); i.select(); i.addEventListener('blur', () => { if (hEdit) saveHeight(c, i.value); }); i.addEventListener('keydown', ev => { if (ev.key === 'Escape') { hEdit = false; rerender(); } }); } return; }
  if (k === 'wt') { wEdit = true; rerender(); const i = $id('igW'); if (i) { i.focus(); i.select(); i.addEventListener('blur', () => { if (wEdit) saveWeight(c, i.value); }); i.addEventListener('keydown', ev => { if (ev.key === 'Escape') { wEdit = false; rerender(); } }); } return; }
  if (k === 'avatar') { if (!W().previewing && W().pickAvatar) W().pickAvatar(c); return; }
  if (k === 'go') return drill(b.dataset.k, b.dataset.sec);
  if (k === 'subback') return goBack();
  if (k === 'fg') { fg = b.dataset.k; return rerender(); }
  if (k === 'f') { filt[fg] = filt[fg] === b.dataset.k ? '' : b.dataset.k; return rerender(); }
});
document.addEventListener('input', e => { if (!on()) return; if (e.target.id === 'igQ') { q = e.target.value; const pos = e.target.selectionStart; W().render(); const i = $id('igQ'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } if (e.target.id === 'igMsg') draft = e.target.value; });
document.addEventListener('submit', e => {
  if (e.target.closest('[data-ig-det]')) {
    e.preventDefault(); const c = W().current, f = e.target.closest('[data-ig-det]'); if (!c || !f.reportValidity()) return;
    const v = id => ($id(id) || {}).value || '', sex = (f.querySelector('input[name=igDS]:checked') || {}).value;
    const q = c.intake = c.intake || {}; q.height = v('igDH').trim().slice(0, 20); q.age = Math.round(+v('igDA')) || q.age; if (sex) q.sex = sex;
    dEdit = false; if (+v('igDW')) saveWeight(c, v('igDW')); else { W().save(); rerender(); }
    W().toast('Saved. Your metabolic rate is on your card.'); return;
  }
  if (e.target.closest('[data-ig-tx]')) {
    e.preventDefault(); const c = W().current, i = $id('igTx'), ok = $id('igTxOk'), d = String(i && i.value || '').replace(/\D/g, '');
    if (!c || !i) return; if (d.length < 10 || d.length > 15) { W().toast('Enter a full mobile number'); i.focus(); return; }
    if (!ok || !ok.checked) { W().toast('Tick the box to get the texts'); return; }
    c.phone = i.value.trim().slice(0, 20); c.textReview = true; txEdit = false; W().save(); rerender(); W().toast('You will get it every Sunday'); return;
  }
  if (e.target.closest('[data-ig-ht]')) { e.preventDefault(); const c = W().current, i = $id('igH'); if (c && i && hEdit) saveHeight(c, i.value); return; }
  if (e.target.closest('[data-ig-wt]')) { e.preventDefault(); const c = W().current, i = $id('igW'); if (c && i && wEdit) saveWeight(c, i.value); return; }
  const f = e.target.closest('[data-ig-form]'); if (!f || !on()) return; e.preventDefault();
  const c = W().current, t = draft.trim(); if (!c || !t) return; X().ensure(c); c.msgs.push({ d: W().today(), x: t }); draft = ''; W().save(); W().render(); W().toast('Sent to your coach');
});
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !on()) return; if (openId) { openId = null; rerender(); } else if (recipe) { recipe = null; rerender(); } else if (pane) closePane(); });
/* opening a screen adds a history entry, so the phone's back gesture closes it like on Instagram */
function openPane(k) { pane = k; recipe = null; openId = null; try { history.pushState({ igPane: k }, ''); } catch (e) {} W().render(); const p = $id('igPane'); if (p) p.scrollTop = 0; }
function closePane() { if (!pane) return; const box = $id('igPane'); pane = null; recipe = null; if (box) { box.classList.add('out'); setTimeout(() => W().render(), 220); } else W().render(); }
/* going deeper, Instagram style: every screen opened from a card or a link remembers where it came from.
   The arrow at the top left, a swipe to the right or the phone's own back all return there. */
const stack = [];
const isMain = k => TABS.some(t => t[0] === k);
function drill(k, sec) {
  stack.push({ tab: W().tab, pane, recipe: null }); try { history.pushState({ igSub: k }, ''); } catch (e) {}
  openId = null; pane = null; recipe = null; if (sec && k === 'nutrition' && window.WLNX) window.WLNX.open(sec);
  W().go(k);
}
function restore(b) { W().go(b.tab); if (b.pane) { pane = b.pane; W().render(); } }
function goBack() {
  if (history.state && (history.state.igSub || history.state.igPane)) return history.back();
  if (pane) return closePane(); if (stack.length) return restore(stack.pop()); W().go('home');
}
addEventListener('popstate', () => { if (!on()) return; if (pane) return closePane(); if (stack.length) restore(stack.pop()); });
document.addEventListener('click', e => { if (e.target.closest('#tabs .tab')) stack.length = 0; }, true);
const SUBNAMES = { messages: 'Messages', nutrition: 'Nutrition', progress: 'Progress', body: 'Body', strength: 'Strength', training: 'Training log', photos: 'Photos', overview: 'Overview', program: 'Program', events: 'Events', wearables: 'Wearables', checkins: 'Check ins', week: 'This week' };
/** The back bar on a screen you went into. */
function subBar() {
  const v = $id('view'), k = W().tab; if (!v || !on() || isMain(k) || v.querySelector('.ig-subbar')) return;
  /* the coach view has its own back buttons, so no extra bar there */
  if (k === 'coach' || document.body.classList.contains('cx')) return;
  const h = v.querySelector('h1'), name = SUBNAMES[k] || (h ? h.textContent.trim() : '');
  v.insertAdjacentHTML('afterbegin', `<div class="ig-subbar"><button class="ig-ic" type="button" data-ig="subback" aria-label="Back">${svg('back', false, 24)}</button><strong>${esc(name)}</strong><span style="width:44px"></span></div>`);
}
/* swipe a home card to the left to open it; swipe a screen to the right to go back */
let sx = null, sy = 0, sk = null, inPane = false, inSub = false;
/* swipes starting on things that scroll sideways or take input stay theirs */
const ownSwipe = el => el.closest('input, textarea, select, .ig-week, .ig-reels, .ig-sheet, [data-noswipe], .tr-session') || [...function* () { for (let n = el; n && n !== document.body; n = n.parentElement) yield n; }()].some(n => n.scrollWidth > n.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowX));
addEventListener('touchstart', e => { if (!on()) return; const t = e.touches[0], card = e.target.closest('[data-swipe]'); inPane = !!e.target.closest('#igPane'); inSub = !inPane && !pane && !openId && !isMain(W().tab) && !!e.target.closest('#view');
  sk = card ? card.dataset.swipe : null; sx = (sk || inPane || inSub) && !ownSwipe(e.target) ? t.clientX : null; sy = t.clientY; }, { passive: true });
addEventListener('touchend', e => { if (sx == null) return; const t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy); sx = null; if (dy > 60) return;
  if (inPane && dx > 90) { history.state && history.state.igPane ? history.back() : closePane(); }
  else if (inPane && dx < -90 && pane === 'nutrition') drill('nutrition', 'log');
  else if (inSub && dx > 90) goBack();
  else if (!inPane && sk && dx < -70) openPane(sk); }, { passive: true });
/* pull to refresh on the feed */
let py = null, pulled = 0;
addEventListener('touchstart', e => { py = on() && $id('igFeed') && scrollY <= 0 && !openId && !pane ? e.touches[0].clientY : null; pulled = 0; }, { passive: true });
addEventListener('touchmove', e => { if (py == null) return; pulled = Math.max(0, e.touches[0].clientY - py); const p = $id('igPull'); if (p) { p.style.height = Math.min(64, pulled / 2) + 'px'; p.textContent = pulled > 120 ? 'Release to refresh' : 'Pull to refresh'; } }, { passive: true });
addEventListener('touchend', () => { if (py == null) return; py = null; const p = $id('igPull'); if (p) p.style.height = '0'; if (pulled > 120) { W().render(); W().toast('Up to date'); } });

/* ---------- the greeting at the top of the feed: the day, the client's name and what today holds ---------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function briefing(c) {
  const p = prog(c); if (!p) return 'Your coach is building your program. Your nutrition is ready below.';
  const day = p.days[todayIx(c)];
  if ((c.workouts || []).some(w => w.d === W().today())) return `You trained today. Recover hard. Next up is ${day.t}.`;
  return `Today we have ${day.t}. Go crush it.`;
}
function greeting(c) {
  const d = new Date();
  return `<header class="ig-hello"><p class="ig-hello-d">${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}</p><h1>${c.since === W().today() && !(c.workouts || []).length ? 'Welcome' : 'Welcome back'}, ${esc(W().first(c.name))}</h1><p class="ig-hello-l">${esc(briefing(c))}</p></header>`;
}

/* ---------- photos: free to use under the Pexels license, served from Pexels. Each recipe has its own dish. ---------- */
const PX = (id, w = 900) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;
const DISH = { b1: 2147647, b2: 7937462, b3: 128865, b4: 5639282, b5: 7144964, b6: 29333173, b7: 35926363, b8: 25906336, b9: 15048297, b10: 37120572, l1: 9258726, l2: 9295698, l3: 14968264, l4: 9026808, l5: 34366570, l6: 34870514, l7: 35763746, l8: 38163945, l9: 15615007, l10: 5112594, l11: 3872385, d1: 41143489, d2: 40176447, d3: 36683015, d4: 29145757, d5: 19748960, d6: 31867670, d7: 10527603, d8: 7111387, d9: 32371273, d10: 18015004, d11: 38895472, d12: 8286759, s1: 6823301, s2: 6823339, s3: 35372727, s4: 34227782, s5: 32065590, s6: 12955793, s7: 39831724, s8: 16797804, s9: 28460870, k1: 16513595, k2: 39477468, k3: 36702734, k4: 11896074, k5: 12408949 };
/* a coach's own recipe gets the photo of its meal type */
const CATPIC = { Breakfast: 128865, Lunch: 9258726, Dinner: 41143489, Snack: 6823339, Shake: 16513595 };
const NUTRI_COVER = 4929677, MOB_COVER = 4164767;
const dishPic = r => PX(DISH[r.id] || CATPIC[r.cat] || NUTRI_COVER, 700);

/* ---------- home: the client's photo with their weight and program, the week, then the day's workout and nutrition ---------- */
const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const PAT = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const wdNow = () => (new Date().getDay() + 6) % 7;
let askedDet = false, lastDay = null, selDay = null, wEdit = false, hEdit = false, dEdit = false;
/** Which program day falls on each weekday. Days named for a weekday keep it, otherwise the usual spread for that many days. */
function weekPlan(p) {
  const out = Array(7).fill(-1), named = p.days.map(d => WD.findIndex(w => new RegExp('\\b' + w.slice(0, 3), 'i').test((d.n || '') + ' ' + (d.day || ''))));
  if (named.length <= 7 && named.every(i => i >= 0)) { named.forEach((w, i) => { if (out[w] < 0) out[w] = i; }); return out; }
  (PAT[Math.min(7, p.days.length)] || PAT[7]).forEach((w, i) => { out[w] = i; }); return out;
}
const selW = () => selDay == null ? wdNow() : selDay;
/** The date of a weekday in this week, as yyyy-mm-dd. */
function dateOfW(i) { const d = new Date(); d.setDate(d.getDate() - wdNow() + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
/** Trained on that date: a session logged in the app, or a day the coach logged into the program. */
const trainedOn = (c, iso, day) => (c.workouts || []).some(w => w && w.d === iso) || !!(day && day.done && iso <= W().today());
/** A short name for the calendar: the first part of the workout's title. */
const shortT = t => { const s = String(t || '').split(/\s*[+&,/·]\s*|\s+x\s+/i)[0].trim(); return s.length > 9 ? s.slice(0, 8).trim() + '.' : s; };
/* a new day since the screen last drew: start again on today, in the program week that holds it */
setInterval(() => { if (lastDay && lastDay !== W().today() && W().current) W().render(); }, 60000);
function selIx(c) { const p = prog(c); return p ? weekPlan(p)[selW()] : -1; }
function todayDay(c) { const p = prog(c), i = selIx(c); return p && i >= 0 ? p.days[i] : null; }
function mediaOf(day) { const x = day && (day.items || []).map(it => D().byName(it.ex)).find(v => v && v.videoUrl); return x || null; }
function meals(c) {
  const N = window.WLNX; if (!N) return null; const n = N.nutri(c);
  if (n.review) return { review: true }; if (!n.plan) return { none: true };
  const list = N.dayOptions(c); if (!list.length) return { none: true };
  const iso = dateOfW(selW()), at = new Date(iso + 'T12:00:00'), doy = Math.floor((at - new Date(at.getFullYear(), 0, 0)) / 864e5), o = list[doy % list.length], slots = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Shake'];
  const t = N.targetFor ? N.targetFor(n, iso) : n.plan;
  return { plan: t, sv: o.sv, items: o.set.map((it, i) => it && { slot: slots[i], r: it.r, m: it.m, sv: o.sv }).filter(Boolean) };
}
/** The client's latest weight, from their weigh ins and their coach's check ins. */
function weightOf(c) {
  const N = window.WLNX, n = N ? N.nutri(c) : null;
  const all = [...((n && n.weights) || []), ...(c.metrics || [])].filter(m => m && m.w).sort((a, b) => a.d < b.d ? 1 : -1);
  return all.length ? Math.round(all[0].w * 10) / 10 : null;
}
/** Height as the client typed it at intake (5 ft 10, 5'10", 70 in, 178 cm), shown as feet and inches. */
function heightOf(c) {
  const t = String((c.intake || {}).height || '').toLowerCase().trim(); if (!t) return ''; let m, inch = 0;
  if ((m = /(\d)\s*(?:ft|feet|foot|'|’)\s*(\d{1,2})?/.exec(t))) inch = +m[1] * 12 + (+m[2] || 0);
  else if ((m = /(\d{3})\s*(?:cm)?/.exec(t)) && +m[1] >= 120 && +m[1] <= 230) inch = Math.round(+m[1] / 2.54);
  else if ((m = /(\d{2})\s*(?:in|inches|")?$/.exec(t)) && +m[1] >= 48 && +m[1] <= 90) inch = +m[1];
  return inch ? Math.floor(inch / 12) + ' ft ' + inch % 12 : t.slice(0, 12);
}
function saveHeight(c, v) {
  hEdit = false; const t = String(v || '').trim().slice(0, 20);
  if (t) { (c.intake = c.intake || {}).height = t; W().save(); W().toast('Height saved'); }
  rerender();
}
/** Age from the intake: the age they gave, or worked out from a birthday. */
function ageOf(c) { const q = c.intake || {}; if (+q.age) return +q.age; const b = q.birthday || q.dob || c.birthday; if (!b || !Date.parse(b)) return 0; const t = new Date(W().today()), d = new Date(b); let a = t.getFullYear() - d.getFullYear(); if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) a--; return a > 0 && a < 110 ? a : 0; }
/** Basal metabolic rate: the one the nutrition plan worked out, otherwise Mifflin St Jeor from weight, height, age and sex. */
function bmrOf(c, w) {
  if (+c.bmr) return Math.round(+c.bmr); /* a BMR the coach typed in wins */
  const N = window.WLNX, n = N && c.nutri ? N.nutri(c) : null, planned = n && n.plan && +n.plan.bmr ? Math.round(n.plan.bmr) : 0;
  const ht = heightOf(c), m = /^(\d+) ft (\d+)$/.exec(ht), age = ageOf(c), sex = String((c.intake || {}).sex || '').toLowerCase();
  /* the client's own current numbers come first, so the card moves when their weight does */
  if (!w || !m || !age || !/^[fm]/.test(sex)) return planned; const kg = w / 2.20462, cm = (+m[1] * 12 + +m[2]) * 2.54;
  return Math.round(10 * kg + 6.25 * cm - 5 * age + (sex[0] === 'f' ? -161 : 5));
}
/** The goal the client picked at intake, and what they said success looks like. */
function goalOf(c) {
  const q = c.intake || {}, g = (W().GOALS || []).find(v => v[0] === q.goal);
  return { goal: g ? g[1] : '', why: String(q.success || '').trim() };
}
function saveWeight(c, v) {
  const N = window.WLNX, w = Math.round(parseFloat(v) * 10) / 10; wEdit = false;
  if (!(w > 60 && w < 700) || !N) return rerender();
  const n = N.nutri(c), t = W().today(); n.weights = (n.weights || []).filter(x => x.d !== t); n.weights.push({ d: t, w });
  W().save(); rerender(); W().toast('Weight saved. Your coach sees it too.');
}
/** The intention behind the day: the coach's note for the day, or a line built from its main lifts. */
function intentOf(day) {
  const note = String(day.note || '').trim(); if (note) return note.length > 160 ? note.slice(0, 157).replace(/\s+\S*$/, '') + '...' : note;
  const names = (day.items || []).map(it => it.ex).filter(Boolean); if (!names.length) return '';
  const lead = names.slice(0, 2).join(' and '), rest = names.length - 2;
  return `Built around ${lead}${rest > 0 ? `, with ${rest} more ${rest === 1 ? 'move' : 'moves'} to finish the work` : ''}. Move with intent and own every rep.`;
}
/** Which Form Check exercise the day's workout points at, so Check my form opens on it: the first squat, lunge, hinge or push up in the day, by name. */
function fcPick(day) {
  for (const it of (day && day.items) || []) {
    const n = String(it.ex || '').toLowerCase();
    if (/push[\s-]?up/.test(n)) return 'pushup'; if (/lunge/.test(n)) return 'lunge';
    if (/squat/.test(n) && !/split|pistol|jump|sissy/.test(n)) return 'squat';
    if (/romanian|\brdl\b|hip hinge|good morning|deadlift/.test(n)) return 'hinge';
  }
  return '';
}
function homeView(c) {
  if (lastDay !== W().today()) { if (lastDay) selDay = null; lastDay = W().today(); if (window.WLroll && c.program) window.WLroll(c.program); }
  const p = prog(c), wk = p ? Math.max(1, p.week || 1) : 0;
  const day = todayDay(c), x = mediaOf(day), M = meals(c), sw = selW(), now = new Date(), w = weightOf(c), h = now.getHours();
  const ini = esc((c.name || '?').split(/\s+/).map(v => v[0]).slice(0, 2).join(''));
  const ht = heightOf(c), G = goalOf(c), age = ageOf(c), bmr = bmrOf(c, w);
  if ((!bmr || !ht || !age || !/^[fm]/i.test(String((c.intake || {}).sex || ''))) && !askedDet && !W().previewing) { askedDet = true; dEdit = true; }
  const htTxt = ht ? (/ ft /.test(ht) ? ht.replace(' ft ', "'") + '"' : ht) : '';
  const stat = (k, label, val, unit) => `<button class="ig-tc-stat" type="button" data-ig="${k}" aria-label="${label}${val ? ', ' + val + (unit ? ' ' + unit : '') : ''}. Tap to ${val ? 'change' : 'add'}"><small>${label}</small><b class="disp">${val ? esc(val) : 'Add'}</b>${val && unit ? `<i>${unit}</i>` : ''}</button>`;
  const fixed = (label, val, unit) => `<div class="ig-tc-stat"><small>${label}</small><b class="disp">${val ? esc(val) : '?'}</b>${val && unit ? `<i>${unit}</i>` : ''}</div>`;
  const q = c.intake || {}, sx = String(q.sex || '').toLowerCase();
  const details = `<form class="ig-tc-edit ig-tc-det" data-ig-det><p>Your metabolic rate needs all four.</p>
      <label for="igDW">Weight, lb</label><input id="igDW" type="number" inputmode="decimal" step="0.1" min="60" max="700" value="${w || ''}" required>
      <label for="igDH">Height</label><input id="igDH" type="text" maxlength="20" placeholder="Like 5 ft 10" value="${esc(q.height || '')}" required>
      <label for="igDA">Age</label><input id="igDA" type="number" inputmode="numeric" min="13" max="100" value="${age || ''}" required>
      <fieldset><legend>Sex</legend><label><input type="radio" name="igDS" value="Female" ${sx.startsWith('f') ? 'checked' : ''} required> Female</label><label><input type="radio" name="igDS" value="Male" ${sx.startsWith('m') ? 'checked' : ''}> Male</label></fieldset>
      <div class="ig-tx-row"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-ig="detx">Cancel</button></div></form>`;
  const editing = dEdit ? details : wEdit ? `<form class="ig-tc-edit" data-ig-wt><label for="igW">New weight in lb, then Enter</label><input id="igW" type="number" inputmode="decimal" step="0.1" min="60" max="700" value="${w || ''}" autocomplete="off"></form>`
    : hEdit ? `<form class="ig-tc-edit" data-ig-ht><label for="igH">Your height, then Enter</label><input id="igH" type="text" maxlength="20" placeholder="Like 5 ft 10" value="${esc((c.intake || {}).height || '')}" autocomplete="off"></form>` : '';
  const hero = `<section class="ig-me ig-tc${dEdit ? ' is-editing' : ''}">${c.avatar ? `<img class="ig-me-img" src="${esc(c.avatar)}" alt="">` : `<button class="ig-me-ini" type="button" data-ig="avatar"><span class="disp">${ini}</span><small>Add your photo</small></button>`}
    <div class="ig-tc-frame" aria-hidden="true"></div>
    <header class="ig-tc-top"><button class="ig-dm" type="button" data-ig="go" data-k="messages" aria-label="Messages with your coach">${svg('messages', false, 22)}</button><h1 class="disp">${esc(c.name)}</h1>
      <div class="ig-tc-stats">${stat('wt', 'Weight', w ? String(w) : '', 'lb')}${stat('ht', 'Height', htTxt, '')}${stat('det', 'Age', age ? String(age) : '', '')}${stat('det', 'BMR', bmr ? fmtN(bmr) : '', 'cal')}</div>${editing}</header>
    <footer class="ig-tc-foot"><small>Goal</small><strong class="disp">${esc(G.goal || 'Set with your coach')}</strong>${G.why ? `<p>${esc(G.why)}</p>` : ''}
      <p class="ig-tc-prog"><span>${p ? esc(p.name) : 'Program on the way'}</span><span>${p ? 'Week ' + wk + ((+p.weeks || 0) > wk ? ' of ' + p.weeks : '') : 'Your coach is building it'}</span></p></footer></section>`;
  const plan = p ? weekPlan(p) : Array(7).fill(-1), mon = new Date(now); mon.setDate(now.getDate() - wdNow());
  const strip = `<nav class="ig-week" aria-label="This week">${WD.map((n, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); const today = i === wdNow(), rest = plan[i] < 0, dd = p && !rest ? p.days[plan[i]] : null, did = dd && trainedOn(c, dateOfW(i), dd);
    return `<button type="button" data-ig="day" data-w="${i}" aria-pressed="${i === sw}" class="${today ? 'today' : ''}${did ? ' done' : ''}" aria-label="${n} ${d.getDate()}${p ? (rest ? ', rest day' : ', ' + esc(dd.t) + (did ? ', done' : '')) : ''}"><small>${n.slice(0, 3).toUpperCase()}</small><b class="disp">${d.getDate()}</b><em>${dd ? esc(shortT(dd.t)) : p ? 'Rest' : ''}</em><i>${did ? 'Done' : today ? 'Today' : ''}</i></button>`; }).join('')}</nav>`;
  const pill = sw === wdNow() ? "Today's workout" : WD[sw] + "'s workout";
  const heading = p ? `<div class="ig-titlebar"><h2 class="ig-title disp"><span>${pill.split(' ')[0]}</span> <span>workout</span></h2><button class="ig-fc" type="button" data-fc-open="check" data-fc-pick="${fcPick(day)}">${svg('camera', false, 18)}<span>Check my form</span></button></div>` : '';
  const thumbs = M && M.items ? `<span class="ig-thumbs">${M.items.slice(0, 4).map(it => `<img src="${PX(DISH[it.r.id] || CATPIC[it.r.cat], 200)}" alt="">`).join('')}</span>` : '';
  const card = (k, media, pill, title, sub, extra = '') => `<article class="ig-post ig-card" data-swipe="${k}">
    <button class="ig-media ig-bw" type="button" data-ig="panel" data-k="${k}" aria-label="Open ${esc(title)}">${media}${pill ? `<span class="ig-pill">${pill}</span>` : ''}
      <span class="ig-cap"><span class="disp">${esc(title)}</span><span class="ig-rx">${esc(sub)}</span>${extra}</span><span class="ig-swipe" aria-hidden="true">Swipe ${svg('next', false, 18)}</span></button></article>`;
  const work = !p ? `<article class="ig-post ig-rest"><span class="ig-pill">Your program</span><h2 class="disp">On the way</h2><p>Your coach is building it. Explore the exercise library in Search while you wait.</p></article>`
    : !day ? `<article class="ig-post ig-rest"><h2 class="disp">Rest day</h2><p>Walk, stretch, sleep well and hit your protein.</p></article>`
    : `<article class="ig-post ig-card" data-swipe="workout">
      <button class="ig-media" type="button" data-ig="panel" data-k="workout" aria-label="Open ${esc(pill)}: ${esc(day.t)}">
        <video class="ig-cover" src="media/bambam-deadlift.mp4" poster="media/bambam-deadlift.jpg" autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video>
        ${trainedOn(c, dateOfW(sw), day) ? '<span class="ig-pill">Done</span>' : ''}<span class="ig-swipe" aria-hidden="true">Videos ${svg('next', false, 18)}</span>
        <span class="ig-cap ig-wo"><span class="disp">${esc(day.t)}</span><span class="ig-why">${esc(intentOf(day))}</span>
          <span class="ig-rx">${(day.items || []).length} exercises${day.done ? ' · logged with your coach' : ''}</span></span></button></article>`;
  return `<div class="ig-feed" id="igFeed">${hero}${strip}${heading}${work}
    ${M && M.plan ? `<article class="ig-post ig-card" data-swipe="nutrition">
      <button class="ig-media ig-bw" type="button" data-ig="panel" data-k="nutrition" aria-label="Open ${selW() === wdNow() ? "today's" : WD[selW()] + "'s"} meals: ${fmtN(M.plan.kcal)} calories, ${Math.round(M.plan.p)} g protein, ${Math.round(M.plan.f)} g fat, ${Math.round(M.plan.c)} g carbs">
        <video class="ig-cover" src="media/bambam-kitchen.mp4" poster="media/bambam-kitchen.jpg" autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video>
        <span class="ig-pill">Nutrition</span><span class="ig-swipe" aria-hidden="true">Meals ${svg('next', false, 18)}</span>
        <span class="ig-cap ig-macro"><small>Target calories</small><span class="disp ig-kcal">${fmtN(M.plan.kcal)}</span>
          <small>Macros</small><span class="ig-mac">${[['Protein', M.plan.p], ['Fats', M.plan.f], ['Carbs', M.plan.c]].map(([n, g]) => `<span><b class="disp">${Math.round(g)}<i>g</i></b><em>${n}</em></span>`).join('')}</span></span></button></article>`
    : card('nutrition', `<video class="ig-cover" src="media/bambam-kitchen.mp4" poster="media/bambam-kitchen.jpg" autoplay muted loop playsinline preload="metadata" aria-hidden="true"></video>`, 'Nutrition', (selW() === wdNow() ? 'Today\'s' : WD[selW()] + '\'s') + ' meals', M && M.plan ? `${fmtN(M.plan.kcal)} calories · ${Math.round(M.plan.p)} g protein` : M && M.review ? 'Your coach sets your numbers with you' : 'Set up your plan', thumbs)}
    ${reviewCard(c)}
    <p class="ig-more soft small">If it doesn't challenge you, it doesn't change you.</p></div>${panel(c)}${sheet(c)}`;
}
/* ---------- week in review: a PDF of the week's training, to download here or get by text every Sunday ---------- */
const isoD = d => d.toISOString().slice(0, 10);
/** The week the review covers: this week on Sunday, otherwise the week just finished. */
function reviewWeek() { const t = new Date(W().today() + 'T12:00:00Z'), dow = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - dow - (dow === 6 ? 0 : 7)); return isoD(t); }
let txEdit = false, reviewBusy = false;
const prettyPhone = v => { const d = String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(v || ''); };
function reviewCard(c) {
  if (!prog(c) && !(c.workouts || []).length) return '';
  const wk = reviewWeek(), a = new Date(wk + 'T12:00:00Z'), b = new Date(a); b.setUTCDate(a.getUTCDate() + 6);
  const md = d => MONTHS[d.getUTCMonth()].slice(0, 3) + ' ' + d.getUTCDate(), on = c.textReview && c.phone;
  const form = `<form class="ig-tx" data-ig-tx><label for="igTx">Mobile number</label><input id="igTx" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="(323) 555 0100" value="${esc(c.phone || '')}" required>
      <label class="ig-tx-ok"><input type="checkbox" id="igTxOk" required ${c.textReview ? 'checked' : ''}><span>Text me my week in review every Sunday. One text a week. Message and data rates may apply. Reply STOP to stop.</span></label>
      <div class="ig-tx-row"><button class="btn" type="submit">Save</button>${on ? '<button class="btn ghost" type="button" data-ig="txoff">Stop texts</button>' : ''}</div></form>`;
  return `<section class="ig-review" aria-labelledby="igRevT"><h2 class="ig-title disp" id="igRevT">Week in review</h2>
    <div class="ig-pad"><p class="soft">${md(a)} to ${md(b)}. Every workout, set and weight from the week, as a PDF.</p>
    <button class="btn ig-review-dl" type="button" data-ig="review" data-week="${wk}"${reviewBusy ? ' disabled' : ''}>${reviewBusy ? 'Making your PDF' : 'Download PDF'}</button>
    ${txEdit ? form : on ? `<p class="ig-tx-on small">Texted to ${esc(prettyPhone(c.phone))} every Sunday evening. <button type="button" class="ig-link" data-ig="tx">Change</button></p>`
      : `<p class="small"><button type="button" class="ig-link" data-ig="tx">Get it by text every Sunday</button></p>`}</div></section>`;
}
async function downloadReview(c, week) {
  reviewBusy = true; rerender();
  try {
    const [R, f] = await Promise.all([import('./week-review.mjs'), fetch('fonts/anton-review.ttf').then(r => r.arrayBuffer())]);
    const s = R.buildWeekReview(c, week, W().today()), url = URL.createObjectURL(new Blob([R.renderWeekReview(s, new Uint8Array(f))], { type: 'application/pdf' }));
    const a = document.createElement('a'); a.href = url; a.download = `W Legends week in review ${s.from}.pdf`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { W().toast('Could not make the PDF. Try again.'); }
  reviewBusy = false; rerender();
}

/* ---------- calling your coach: the LemonSlice video version of each coach (js/calls.js runs the call) ---------- */
function callView(c) {
  const C = window.WLCALL, list = C ? C.coaches(c) : [];
  return `<div class="ig-call"><header class="ig-pad ig-call-h"><h1>Call your coach</h1><p class="soft">Live video with the AI version of Christian, Matt or Bam Bam. Ask about today's workout, your food, your form, anything.</p></header>
    ${list.map(k => `<article class="ig-post"><div class="ig-media"><img class="ig-cover" src="${esc(k.img)}" alt="${esc(k.name)}">${k.mine ? '<span class="ig-pill">Your coach</span>' : ''}
      <span class="ig-cap"><span class="disp">${esc(k.name)}</span><span class="ig-rx">${esc(k.focus || '')}</span></span></div>
      <div class="ig-pad" style="padding-top:12px">${k.ready ? `<button class="btn" type="button" data-call="${esc(k.id)}" style="width:100%">Call ${esc(k.first)}</button>` : `<p class="soft small">${esc(k.first)}'s video calls aren't switched on yet.</p>`}</div></article>`).join('')}
    <p class="ig-more soft small">Calls run up to ${C ? C.MAX : 15} minutes. Your real coach still reads your messages.</p></div>`;
}
const fmtN = n => Math.round(n).toLocaleString('en-US');

/* ---------- the three screens slide in over the feed, like opening a post on Instagram ---------- */
let pane = null;
function panel(c) {
  if (!pane) return '';
  if (pane !== 'workout' && pane !== 'nutrition') pane = 'workout';
  const body = pane === 'workout' ? workoutPane(c) : nutritionPane(c);
  return `<div class="ig-pane" id="igPane" role="dialog" aria-modal="true" aria-label="${esc(pane)}"><div class="ig-pane-h"><button class="ig-ic" type="button" data-ig="back" aria-label="Back">${svg('back')}</button><strong>${pane === 'nutrition' ? 'Nutrition' : selW() === wdNow() ? "Today's workout" : WD[selW()] + "'s workout"}</strong><span style="width:46px"></span></div><div class="ig-pane-b">${body}</div></div>`;
}
/** "4 sets x 8 reps" for one exercise: what to do, or what was done on a logged day. */
function setsReps(c, it) {
  const s = it.sets || [], unit = v => v.kind === 'time' ? (+v.v >= 60 && +v.v % 60 === 0 ? +v.v / 60 + ' min' : v.v + ' s') : v.kind === 'dist' ? (+v.v >= 1000 && +v.v % 1000 === 0 ? +v.v / 1000 + ' km' : v.v + ' m') : v.v + (/^[\d\s.]+(to\s*[\d.]+)?$/i.test(String(v.v)) ? ' reps' : '');
  if (!s.length) { const m = /^(\d+)\s*x\s*(.+)$/i.exec(it.rx || rxOf(c, { name: it.ex, pattern: (D().byName(it.ex) || {}).pattern }) || ''); return m ? `${m[1]} sets x ${m[2]}${/^[\d\s.]+(to\s*[\d.]+)?$/i.test(m[2]) ? ' reps' : ''}` : (it.rx || ''); }
  const n = s.length + (s.length === 1 ? ' set' : ' sets'), has = s.filter(v => String(v.v || '').trim()), same = has.length && has.every(v => v.v === has[0].v && v.kind === has[0].kind);
  /* a logged set can come without reps (a pyramid sent as weights only): then the sets stand alone and the weights follow */
  const base = !has.length ? n : same ? `${n} x ${unit(has[0])}` : `${n} x ${has.map(v => v.v).join(', ')}${has[0].kind === 'reps' ? ' reps' : has[0].kind === 'time' ? ' s' : ' m'}`;
  const ws = s.map(v => +v.w || 0);
  return ws.some(Boolean) && s.some(v => v.done) ? `${base} · ${ws.every(w => w === ws[0]) ? ws[0] : ws.map(w => w || 'BW').join(', ')} lb` : base;
}
function workoutPane(c) {
  const day = todayDay(c), i = selIx(c);
  if (!day) return `<div class="ig-pad ig-empty"><h2>Your program is on the way</h2><p>Your coach is building it. Explore the exercise library in Search while you wait.</p></div>`;
  const done = day.done, did = it => setsReps(c, it), trained = trainedOn(c, dateOfW(selW()), day);
  return `<div class="ig-pad ig-hero"><p class="soft small">${done ? 'Done · logged with ' + esc(W().first(done.by || 'your coach')) : esc(day.n || '')} · ${(day.items || []).length} exercises</p><h1>${esc(day.t)}</h1>${day.note ? `<p style="margin-top:8px">${esc(day.note)}</p>` : ''}
      <ol class="ig-plan" aria-label="Sets and reps for each exercise">${(day.items || []).map((it, k) => `<li><span class="disp">${k + 1}</span><strong>${esc(it.ex)}</strong><em>${esc(setsReps(c, it))}</em></li>`).join('')}</ol></div>
    ${(day.items || []).map((it, k) => { const x = D().byName(it.ex), s0 = (it.sets || [])[0] || {}, rest = +s0.rest, rx = done ? did(it) : [it.rx, s0.w ? s0.w + ' lb' : '', rest ? 'rest ' + (rest >= 60 ? Math.floor(rest / 60) + ':' + String(rest % 60).padStart(2, '0') : rest + ' s') : ''].filter(Boolean).join(' · '); return `<article class="ig-post">
      ${x ? `<button class="ig-media" type="button" data-ig="open" data-id="${esc(x.id)}" aria-label="Open ${esc(it.ex)}">${vid(showV(x))}<span class="ig-num">${k + 1}</span><span class="ig-cap"><span class="disp">${esc(it.ex)}</span><span class="ig-rx">${esc(rx)}</span></span></button>`
        : `<div class="ig-media" style="cursor:default">${vid(showV(null, it.ex))}<span class="ig-num">${k + 1}</span><span class="ig-cap"><span class="disp">${esc(it.ex)}</span><span class="ig-rx">${esc(rx)}</span></span></div>`}
      ${it.note ? `<p class="ig-text"><strong>Coach:</strong> ${esc(it.note)}</p>` : ''}${x ? `<p class="ig-text">${esc(capOf(x))}</p>` : ''}</article>`; }).join('')}
    ${done || trained || selW() < wdNow() ? '' : `<div class="ig-stick"><button class="btn" type="button" data-ig="start" data-i="${i}">Start workout</button></div>`}`;
}
let recipe = null;
function nutritionPane(c) {
  const M = meals(c);
  if (!M || M.none) return `<div class="ig-pad ig-empty"><h2>Set up your nutrition</h2><p>A few answers about you and the app builds your calories, protein and a full day of meals.</p><button class="btn" type="button" data-ig="go" data-k="nutrition" style="margin-top:14px">Set up my plan</button></div>`;
  if (M.review) return `<div class="ig-pad ig-empty"><h2>Your coach sets this with you</h2><p>Something in your health answers means your numbers come from your coach, not the app. Log your food in the meantime.</p><button class="btn" type="button" data-ig="go" data-k="nutrition" style="margin-top:14px">Open my food log</button></div>`;
  const P = M.plan, mac = [['Protein', P.p], ['Carbs', P.c], ['Fat', P.f]];
  return `<div class="ig-pad ig-hero"><p class="soft small">${P.train === false ? 'Rest day targets' : P.train ? 'Training day targets' : 'Daily targets'}</p><h1>${fmtN(P.kcal)} calories</h1>
      <div class="ig-macros">${mac.map(([l, g]) => `<div><strong class="disp">${Math.round(g || 0)} g</strong><span>${l}</span></div>`).join('')}</div></div>
    <h2 class="ig-pad ig-sub">${selW() === wdNow() ? "Today's" : WD[selW()] + "'s"} meals</h2>
    ${M.items.map(it => `<article class="ig-post"><button class="ig-media ig-sq" type="button" data-ig="recipe" data-id="${esc(it.r.id)}" aria-label="Open the ${esc(it.r.t)} recipe"><img class="ig-cover" src="${dishPic(it.r)}" alt="${esc(it.r.t)}" loading="lazy"><span class="ig-pill">${esc(it.slot)}</span>
      <span class="ig-cap"><span class="disp">${esc(it.r.t)}</span><span class="ig-rx">${fmtN(it.m.k * it.sv)} cal · ${Math.round(it.m.p * it.sv)} g protein · ${it.r.min} min</span></span></button></article>`).join('')}
    ${M.sv !== 1 ? `<p class="ig-pad soft small">Make each meal ${M.sv} of a serving to land on your numbers.</p>` : ''}
    <div class="ig-stick"><button class="btn" type="button" data-ig="go" data-k="nutrition" data-sec="log">Log what I ate</button></div>${recipeSheet(c, M)}`;
}
function recipeSheet(c, M) {
  const it = recipe && M.items.find(x => x.r.id === recipe); if (!it) return '';
  const F = Object.fromEntries((window.WLNX.FOODS || []).map(f => [f.id, f.n])), r = it.r, sv = it.sv;
  return `<div class="ig-sheet" role="dialog" aria-modal="true" aria-label="${esc(r.t)}"><div class="ig-sheet-in"><div class="ig-media ig-sq ig-big"><img class="ig-cover" src="${dishPic(r)}" alt="${esc(r.t)}"><button class="ig-ic ig-close" type="button" data-ig="unrecipe" aria-label="Close">${svg('x')}</button></div>
    <div class="ig-pad"><p class="soft small">${esc(it.slot)} · ${r.min} min</p><h2 style="margin:6px 0 8px">${esc(r.t)}</h2><p><strong>${fmtN(it.m.k * sv)} calories</strong> · Protein ${Math.round(it.m.p * sv)} g · Carbs ${Math.round(it.m.c * sv)} g · Fat ${Math.round(it.m.f * sv)} g</p>
      <h3 style="margin-top:18px">Ingredients</h3><ul class="ig-ing">${(r.ing || []).map(([f, g]) => `<li><span>${esc(F[f] || f)}</span><span class="soft">${Math.round(g * sv)} g</span></li>`).join('')}</ul>
      ${(r.steps || []).length ? `<h3 style="margin-top:18px">Steps</h3><ol class="ig-steps">${r.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      <div class="x-cta" style="margin-top:20px"><button class="btn" type="button" data-ig="go" data-k="nutrition" data-sec="log">Log it in my food log</button></div></div></div></div>`;
}
/* mobility for the day: what the workout loads, plus the client's own corrective drills from their screen */
const MOB = {
  "World's greatest stretch": ['5 each side', 'Long lunge, elbow to the instep, then rotate and reach to the ceiling.', 'm_hips'],
  '90 90 hip switch': ['8 each side', 'Sit tall, rotate both knees side to side without using your hands.', 'm_hips'],
  'Couch stretch': ['45 s each side', 'Back knee against the wall, squeeze the glute and stay tall.', 'm_lunge'],
  'Half kneeling ankle and hip mobility': ['8 each side', 'Drive the front knee past the toes while the heel stays down.', 'm_lunge'],
  'Hamstring stretch': ['45 s each side', 'Hinge from the hips with a long back. Feel it in the back of the leg, not the low back.', 'm_hams'],
  'Deep squat hold': ['2 x 45 s', 'Heels down, chest up, elbows pushing the knees out.', 'm_squat'],
  'Cat cow': ['10 slow reps', 'Move one segment of the spine at a time. Breathe with each rep.', 'm_tspine'],
  'Open book': ['8 each side', 'Knees stacked on the floor, open the top arm and follow it with your eyes.', 'm_tspine'],
  'Thread the needle': ['8 each side', 'Reach under and through, then open up to the ceiling.', 'm_tspine'],
  'Wall slide': ['2 x 10', 'Back, head and arms on the wall. Slide up without the ribs flaring.', 'm_shoulder'],
  'Lat stretch': ['45 s each side', 'Hold a rack, sit the hips back and let the side of the body open.', 'm_shoulder'],
  'Pec stretch': ['45 s each side', 'Forearm on the doorframe, step through gently.', 'm_shoulder'],
  'Inchworm': ['6 reps', 'Walk the hands out to a plank, then walk the feet in with straight legs.', 'm_dog'],
  'Thoracic rotation': ['8 each side', 'On all fours, hand behind the head, rotate the elbow up to the ceiling.', 'm_tspine'],
  'Hip flexor stretch': ['45 s each side', 'Half kneeling, tuck the pelvis and squeeze the back glute.', 'm_lunge'],
  'Downward dog': ['5 slow breaths', 'Push the floor away and send the hips up and back.', 'm_dog'],
  "Child's pose": ['5 slow breaths', 'Sit the hips to the heels and reach long through the arms.', 'm_child'],
  'Box breathing': ['2 min', 'In for 4, hold for 4, out for 4, hold for 4.', 'm_breath'],
  'Foam roll quads': ['60 s each side', 'Slow passes, pause on the tight spots.', 'm_foam']
};
const MOBPIC = { m_hips: 209969, m_tspine: 16131359, m_hams: 4804303, m_shoulder: 4720288, m_foam: 20890283, m_breath: 14253835, m_squat: 14061687, m_dog: 8436603, m_child: 10223016, m_lunge: 8401912 };
const ROUTINE = {
  lower: ["World's greatest stretch", '90 90 hip switch', 'Couch stretch', 'Half kneeling ankle and hip mobility', 'Hamstring stretch', 'Deep squat hold'],
  upper: ['Cat cow', 'Open book', 'Thread the needle', 'Wall slide', 'Lat stretch', 'Pec stretch'],
  full: ['Inchworm', "World's greatest stretch", 'Thoracic rotation', 'Hip flexor stretch', 'Downward dog', "Child's pose", 'Box breathing']
};
function mobility(c) {
  const day = todayDay(c), pats = day ? (day.items || []).map(it => (D().byName(it.ex) || {}).pattern) : [];
  const lo = pats.filter(p => ['squat', 'hinge', 'lunge'].includes(p)).length, up = pats.filter(p => ['push', 'pull'].includes(p)).length;
  const focus = !day || (c.workouts || []).some(w => w.d === W().today()) ? 'full' : lo > up ? 'lower' : up > lo ? 'upper' : 'full';
  const own = (prog(c) && prog(c).corrective || []).filter(x => typeof x === 'string').map(x => { const [n, dose] = x.split(/,\s*/); return { n, dose: dose || '', cue: 'From your movement screen. Your coach picked this for you.', own: true }; });
  const list = [...own, ...ROUTINE[focus].map(n => ({ n, dose: MOB[n][0], cue: MOB[n][1], pic: MOB[n][2] }))].slice(0, 8);
  return { focus, list, min: Math.max(8, list.length * 2), title: { lower: 'Hips and ankles', upper: 'Upper back and shoulders', full: 'Full body flow' }[focus] };
}
function mobilityPane(c) {
  const m = mobility(c), done = (c.mob && c.mob.d === W().today()) ? c.mob.done || [] : [];
  return `<div class="ig-pad ig-hero"><p class="soft small">${m.focus === 'full' ? 'For today' : 'Built around today\'s workout'} · about ${m.min} min</p><h1>${esc(m.title)}</h1><p class="soft">${done.length} of ${m.list.length} done</p></div>
    ${m.list.map((d, k) => { const x = D().byName(d.n), on = done.includes(d.n); return `<article class="ig-post">
      <div class="ig-media ig-sq" style="cursor:default">${x && x.videoUrl ? vid(x) : `<img class="ig-cover" src="${PX(MOBPIC[d.pic] || MOB_COVER, 700)}" alt="" loading="lazy">`}<span class="ig-num">${k + 1}</span><span class="ig-cap"><span class="disp">${esc(d.n)}</span><span class="ig-rx">${esc(d.dose)}</span></span></div>
      <div class="ig-row"><p class="ig-text" style="flex:1;padding-right:6px">${esc((x && x.cues) || d.cue)}</p><button class="ig-ic ig-check" type="button" data-ig="mob" data-n="${esc(d.n)}" aria-pressed="${on}" aria-label="${esc(d.n)} ${on ? 'done' : 'not done'}">${svg('check', false)}</button></div></article>`; }).join('')}
    <p class="ig-pad soft small" style="padding-bottom:30px">Move slowly and breathe. Ease off anything that pinches.</p>`;
}

/** The numbers on the client's top card, shared with the coach's client feed so both cards read the same. */
function cardFacts(c) {
  const w = weightOf(c), ht = heightOf(c), G = goalOf(c);
  return { w, ht: ht ? (/ ft /.test(ht) ? ht.replace(' ft ', "'") + '"' : ht) : '', age: ageOf(c), bmr: bmrOf(c, w), goal: G.goal, why: G.why };
}
window.WLS = { cardFacts, briefing, on, TABS, paintTabs, wire, views: { home: homeView, call: callView, workouts: workoutsView, search: searchView, camera: c => window.WLFC ? window.WLFC.liveView(c) : '', messages: messagesView, profile: profileView } };
})();
