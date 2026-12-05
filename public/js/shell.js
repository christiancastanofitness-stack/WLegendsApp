/* W Legends client portal: the Instagram style shell. On for every client.
   ?shell=off on the address brings the old layout back for this browser, ?shell=ig returns to this one. The coach view is untouched.
   It only adds a home feed, a five tab bar at the bottom and thin Workouts, Search, Messages and Profile screens. Every
   existing screen (Train and its session player, Nutrition, Progress, Events, Coaches, the builder) is still the one that
   opens; nothing here changes how they work or how anything is stored. Loads after js/builder.js. */
(() => {
'use strict';
const W = () => window.WL, X = () => window.WLX, D = () => window.WLD, T = () => window.WLT;
const esc = v => W().esc(v), $id = id => document.getElementById(id), KEY = 'wl-shell';
try { const q = new URLSearchParams(location.search).get('shell'); if (q === 'off') localStorage.setItem(KEY, 'off'); if (q === 'ig') localStorage.removeItem(KEY); } catch (e) {}
const on = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } };
const TABS = [['home', 'Home'], ['workouts', 'Workouts'], ['search', 'Search'], ['messages', 'Messages'], ['profile', 'Profile']];
const ICON = {
  home: '<path d="M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z"/>',
  workouts: '<rect x="3" y="3" width="18" height="18"/><path d="M3 8h18M8 3l3 5M14 3l3 5M10 11.5v6l5-3z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  messages: '<path d="M21 3L3 10l7 3 3 7zM10 13l5-5"/>',
  profile: '<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c1.2-4.4 4.4-6.5 8.5-6.5s7.3 2.1 8.5 6.5z"/>',
  save: '<path d="M6 3h12v18l-6-5-6 5z"/>', play: '<path d="M7 4l13 8-13 8z"/>', ask: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1.4-4.6A8.5 8.5 0 1 1 20.5 11.5z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
};
const svg = (k, fill, size = 26) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
/* which shell tab lights up for each screen of the app */
const HOMEOF = { home: 'home', workouts: 'workouts', train: 'workouts', search: 'search', library: 'search', messages: 'messages', coaches: 'messages' };
function paintTabs(list, tab) {
  if (list !== TABS) return;
  const cur = HOMEOF[tab] || 'profile';
  $id('tabs').innerHTML = TABS.map(([k, n]) => `<button class="tab" role="tab" data-k="${k}" aria-label="${n}" aria-selected="${k === cur}">${svg(k, k === cur && k !== 'search' && k !== 'workouts')}</button>`).join('');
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
let seed = new Date().getDate(), shown = 8;
function feedList(c) {
  const all = D().exercises().filter(x => x.videoUrl && x.videoUrl.startsWith('/')), s = saved(c);
  let h = seed; const rnd = () => (h = (h * 9301 + 49297) % 233280) / 233280;
  const mix = all.map(x => [rnd() - (rxIn(c, x.name) ? .35 : 0), x]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
  return onlySaved ? mix.filter(x => s[x.id]) : mix;
}
let onlySaved = false, openId = null, q = '', fg = 'muscle', filt = { muscle: '', equipment: '', pattern: '' };

/* ---------- pieces ---------- */
const vid = (x, cls = '') => `<video class="${cls}" data-v data-src="${esc(x.videoUrl)}" ${x.thumbUrl ? `poster="${esc(x.thumbUrl)}"` : ''} muted loop playsinline preload="none"></video>`;
const saveBtn = (c, id, name) => { const s = !!saved(c)[id]; return `<button class="ig-ic" type="button" data-ig="save" data-id="${esc(id)}" aria-pressed="${s}" aria-label="${s ? 'Remove' : 'Save'} ${esc(name)}">${svg('save', s)}</button>`; };
function post(c, x) {
  return `<article class="ig-post" data-id="${esc(x.id)}">
    <button class="ig-media" type="button" data-ig="tap" data-id="${esc(x.id)}" aria-label="Open ${esc(x.name)}">${vid(x)}
      <span class="ig-cap"><span class="disp">${esc(x.name)}</span><span class="ig-rx">${esc(rxOf(c, x))}</span></span></button>
    <div class="ig-row"><button class="ig-ic" type="button" data-ig="open" data-id="${esc(x.id)}" aria-label="Open ${esc(x.name)}">${svg('play')}</button><button class="ig-ic" type="button" data-ig="ask" data-id="${esc(x.id)}" aria-label="Ask your coach about ${esc(x.name)}">${svg('ask')}</button><span class="ig-tag">${esc(tagOf(x))}</span>${saveBtn(c, x.id, x.name)}</div>
    <p class="ig-text"><strong>${esc(W().first(c.trainer || W().COACH.name))}</strong> ${esc(capOf(x))}</p></article>`;
}
function todayCard(c) {
  const p = prog(c);
  if (!p) return `<article class="ig-post ig-today"><div class="ig-none"><p class="soft small">Today</p><h2>Your program is on the way</h2><p>${c.intake && c.intake.pendingReview ? 'Your coach is reviewing your answers first.' : 'Your coach is building your program.'} Explore the exercise feed while you wait.</p></div></article>`;
  const i = todayIx(c), day = p.days[i], first = (day.items || []).map(it => D().byName(it.ex)).find(x => x && x.videoUrl);
  return `<article class="ig-post ig-today">
    <button class="ig-media" type="button" data-ig="start" data-i="${i}" aria-label="Start ${esc(day.t)}">${first ? vid(first) : ''}
      <span class="ig-pill">Today</span><span class="ig-cap"><span class="disp">${esc(day.t)}</span><span class="ig-rx">${(day.items || []).length} exercises · ${esc(day.n || '')}</span></span></button>
    <ol class="ig-list">${(day.items || []).map(it => `<li><span>${esc(it.ex)}</span><span class="soft">${esc(it.rx || '')}</span></li>`).join('')}</ol>
    <div class="ig-pad"><button class="btn" type="button" data-ig="start" data-i="${i}" style="width:100%">Start workout</button></div></article>`;
}
function homeView(c) {
  const list = feedList(c), n = Object.keys(saved(c)).length;
  return `<div class="ig-feed" id="igFeed"><div class="ig-pull" id="igPull" aria-hidden="true">Pull to refresh</div>
    <div class="ig-top"><h1 class="disp">${onlySaved ? 'Saved' : 'For you'}</h1><button class="chip" type="button" data-ig="saved" aria-pressed="${onlySaved}">Saved ${n}</button></div>
    ${onlySaved ? '' : todayCard(c)}
    ${list.slice(0, shown).map(x => post(c, x)).join('') || `<p class="empty ig-pad">${onlySaved ? 'Nothing saved yet. Tap the bookmark or double tap any exercise.' : 'Exercise videos show here as your coach adds them.'}</p>`}
    ${list.length > shown ? '<div id="igMore" class="ig-more soft small">Loading more</div>' : list.length ? '<p class="ig-more soft small">You are all caught up.</p>' : ''}</div>${sheet(c)}`;
}
function sheet(c) {
  const x = openId && D().exercise(openId); if (!x) return '';
  return `<div class="ig-sheet" role="dialog" aria-modal="true" aria-label="${esc(x.name)}"><div class="ig-sheet-in">
    <div class="ig-media ig-big">${x.videoUrl ? vid(x, 'ig-now') : ''}<button class="ig-ic ig-close" type="button" data-ig="close" aria-label="Close">${svg('x')}</button></div>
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
  const links = [['train', 'Your plan', p ? `${p.name} · week ${p.week} of ${p.weeks}` : 'Your coach is building it'], ['progress', 'Progress', 'Body, strength and training log'], ['nutrition', 'Food log', 'Targets, meals and recipes'], ['coaches', 'Coaches', 'Your coach and booking'], ...((X().tabs || []).filter(t => t[0] === 'events').map(t => [t[0], t[1], 'W Legends events']))];
  return `<div class="ig-prof"><div class="ig-pad ig-who"><span class="ig-av disp">${esc((c.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join(''))}</span><div><h1 style="font-size:30px">${esc(c.name)}</h1><p class="soft small">Coached by ${esc(c.trainer || W().COACH.name)} · since ${W().fd(c.since)}</p></div></div>
    <div class="ig-stats"><div><strong class="disp">${(c.workouts || []).length}</strong><span>workouts</span></div><div><strong class="disp">${p ? p.week + ' / ' + p.weeks : '0'}</strong><span>week</span></div><div><strong class="disp">${n}</strong><span>saved</span></div></div>
    <div class="list ig-pad">${links.map(([k, t, d]) => `<button class="ig-line" type="button" data-ig="go" data-k="${k}"><strong>${esc(t)}</strong><span class="soft small">${esc(d)}</span></button>`).join('')}</div>
    <h3 class="ig-pad" style="margin-top:8px">Saved exercises</h3>
    <div class="ig-grid">${list.map(x => `<button type="button" data-ig="open" data-id="${esc(x.id)}" aria-label="Open ${esc(x.name)}">${x.thumbUrl ? `<img src="${esc(x.thumbUrl)}" alt="" loading="lazy">` : ''}<span>${esc(x.name)}</span></button>`).join('')}</div>${list.length ? '' : '<p class="empty ig-pad">Save exercises from the feed and they collect here.</p>'}</div>${sheet(c)}`;
}

/* ---------- behavior ---------- */
let io = null, moreIO = null;
function wire(tab, c) {
  if (io) io.disconnect(); if (moreIO) moreIO.disconnect();
  const view = $id('view'); if (!view) return;
  document.body.classList.toggle('ig-full', on() && !!c && tab === 'workouts' && !!prog(c));
  const vids = view.querySelectorAll('video[data-v]'); if (!vids.length) return;
  /* clips load and play only while on screen */
  io = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting && !(openId && !v.classList.contains('ig-now'))) { if (!v.src) v.src = v.dataset.src; v.muted = true; v.play().catch(() => {}); } else v.pause(); }), { threshold: .55 });
  vids.forEach(v => io.observe(v));
  const more = $id('igMore'); if (more) { moreIO = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { shown += 8; const y = scrollY; W().render(); scrollTo(0, y); } }, { rootMargin: '600px' }); moreIO.observe(more); }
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
  if (k === 'open') { openId = id; return rerender(); }
  if (k === 'close') { openId = null; return rerender(); }
  if (k === 'save') { toggleSave(c, id); return rerender(); }
  if (k === 'saved') { onlySaved = !onlySaved; shown = 8; W().render(); return scrollTo(0, 0); }
  if (k === 'ask') { const x = D().exercise(id); openId = null; draft = x ? `About ${x.name}: ` : ''; W().go('messages'); const i = $id('igMsg'); if (i) { i.focus(); i.setSelectionRange(draft.length, draft.length); } return; }
  if (k === 'start') { openId = null; W().go('overview'); const s = document.querySelector(`[data-tr="pick"][data-i="${b.dataset.i}"]`); if (s && s.getAttribute('aria-pressed') !== 'true') s.click(); return; }
  if (k === 'go') { openId = null; return W().go(b.dataset.k); }
  if (k === 'fg') { fg = b.dataset.k; return rerender(); }
  if (k === 'f') { filt[fg] = filt[fg] === b.dataset.k ? '' : b.dataset.k; return rerender(); }
});
document.addEventListener('input', e => { if (!on()) return; if (e.target.id === 'igQ') { q = e.target.value; const pos = e.target.selectionStart; W().render(); const i = $id('igQ'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } if (e.target.id === 'igMsg') draft = e.target.value; });
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-ig-form]'); if (!f || !on()) return; e.preventDefault();
  const c = W().current, t = draft.trim(); if (!c || !t) return; X().ensure(c); c.msgs.push({ d: W().today(), x: t }); draft = ''; W().save(); W().render(); W().toast('Sent to your coach');
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openId && on()) { openId = null; rerender(); } });
/* pull to refresh on the feed */
let py = null, pulled = 0;
addEventListener('touchstart', e => { py = on() && $id('igFeed') && scrollY <= 0 && !openId ? e.touches[0].clientY : null; pulled = 0; }, { passive: true });
addEventListener('touchmove', e => { if (py == null) return; pulled = Math.max(0, e.touches[0].clientY - py); const p = $id('igPull'); if (p) { p.style.height = Math.min(64, pulled / 2) + 'px'; p.textContent = pulled > 120 ? 'Release to refresh' : 'Pull to refresh'; } }, { passive: true });
addEventListener('touchend', () => { if (py == null) return; py = null; const p = $id('igPull'); if (p) p.style.height = '0'; if (pulled > 120) { seed = (seed * 7 + 13) % 9973; shown = 8; W().render(); W().toast('Feed refreshed'); } });

/* ---------- Bam Bam's welcome: every time a client comes in, he says the day and the workout, then leaves ----------
   One way and short. No microphone. The words are built here from the client's own program, sent to the avatar to say,
   and shown as text too, so the briefing still lands if the call cannot start. The call is cut at 60 seconds at most. */
const DAILY = 'https://unpkg.com/@daily-co/daily-js@0.85.0', ORD = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/* "4 x 6 to 8" as a coach says it: "4 sets of 6 to 8" */
function sayRx(rx) {
  const m = /^\s*(\d+)\s*[x×]\s*(.+?)\s*$/i.exec(rx || ''); if (!m) return rx || '';
  const what = m[2].replace(/\bmin\b/, 'minutes').replace(/(\d)\s*s\b/, '$1 seconds').replace(/(\d)\s*m\b/, '$1 meters');
  return `${m[1]} ${m[1] === '1' ? 'set' : 'sets'} of ${what}`;
}
function briefing(c) {
  const d = new Date(), first = W().first(c.name), date = `Today is ${DAYS[d.getDay()]} the ${ORD(d.getDate())}.`, p = prog(c);
  if (!p) return { title: 'Your program is on the way', lines: [`Hey ${first}. ${date}`, 'Your coach is building your program right now.', 'Until it lands, scroll the feed and save the exercises you want to learn.', 'Go explore.'] };
  const i = todayIx(c), day = p.days[i], items = (day.items || []).slice(0, 6), doneToday = (c.workouts || []).some(w => w.d === W().today());
  if (doneToday) return { title: 'Recovery today', lines: [`Hey ${first}. ${date}`, 'You already trained today, so the rest of the day is recovery. Eat, hydrate and sleep.', `Next up is ${day.t}, starting with ${items[0] ? items[0].ex : 'your first lift'}.`, 'That is your program. Go recover.'] };
  const list = items.map((it, k) => `${k === 0 ? 'First' : k === items.length - 1 && items.length > 1 ? 'Last' : 'Then'}, ${it.ex}${it.rx ? ', ' + sayRx(it.rx) : ''}.`);
  return { title: day.t, lines: [`Hey ${first}. ${date}`, `Today we have ${day.t}.`, ...list, 'That is part of your program. Go crush it.'] };
}
let wCall = null, wT = 0, wEnd = 0;
const loadDaily = () => window.Daily || window.DailyIframe ? Promise.resolve(window.Daily || window.DailyIframe) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = DAILY; s.crossOrigin = 'anonymous'; s.onload = () => res(window.Daily || window.DailyIframe); s.onerror = () => rej(new Error('daily')); document.head.appendChild(s); });
function endWelcome() {
  clearTimeout(wT); clearTimeout(wEnd); const c = wCall; wCall = null;
  if (c) { try { c.sendAppMessage({ event: 'force-end' }, '*'); } catch (e) {} setTimeout(() => { try { c.leave().finally(() => c.destroy()); } catch (e) { try { c.destroy(); } catch (e2) {} } }, 300); }
  const box = $id('igWelcome'); if (box) box.remove(); document.body.classList.remove('ig-lock');
}
async function welcome(c) {
  endWelcome(); if (!c) return;
  const b = briefing(c), script = b.lines.join(' '), secs = Math.min(52, Math.max(12, Math.round(script.split(/\s+/).length / 2.3) + 5));
  document.body.insertAdjacentHTML('beforeend', `<div class="ig-wel" id="igWelcome" role="dialog" aria-modal="true" aria-label="Bam Bam's briefing"><div class="ig-wel-in">
    <div class="ig-wel-v"><img src="media/bambam-wave.webp" alt="Bam Bam"><video id="igWelV" playsinline autoplay hidden></video><audio id="igWelA" autoplay></audio>
      <div class="ig-wel-top"><span class="ig-pill" id="igWelState" style="position:static">Bam Bam is on his way</span><button class="chip" type="button" id="igWelMute" aria-pressed="false">Mute</button></div></div>
    <div class="ig-wel-t"><p class="soft small">${DAYS[new Date().getDay()]}, ${MONTHS[new Date().getMonth()]} ${new Date().getDate()}</p><h2>${esc(b.title)}</h2>${b.lines.slice(1).map(l => `<p>${esc(l)}</p>`).join('')}
      <button class="btn" type="button" id="igWelGo" style="width:100%;margin-top:14px">Let's go</button><button class="chip" type="button" id="igWelSound" hidden style="width:100%;margin-top:8px">Tap for sound</button></div></div></div>`);
  document.body.classList.add('ig-lock');
  const A = $id('igWelA'), V = $id('igWelV'), st = t => { const e = $id('igWelState'); if (e) e.textContent = t; };
  $id('igWelGo').addEventListener('click', endWelcome);
  $id('igWelMute').addEventListener('click', e => { A.muted = !A.muted; e.currentTarget.setAttribute('aria-pressed', A.muted); e.currentTarget.textContent = A.muted ? 'Unmute' : 'Mute'; });
  $id('igWelSound').addEventListener('click', e => { A.play().catch(() => {}); e.currentTarget.hidden = true; });
  wEnd = setTimeout(endWelcome, 75e3); /* never left open, whatever the call does */
  try {
    const h = await fetch('/api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!h || !h.bambam || !$id('igWelcome')) throw 0;
    const [Daily, r] = await Promise.all([loadDaily(), fetch('/api/bambam/room?for=welcome', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })]);
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.room_url || !Daily || !$id('igWelcome')) throw 0;
    const call = wCall = Daily.createCallObject({ audioSource: false, videoSource: false }); let spoke = false;
    const speak = () => { if (spoke || wCall !== call) return; spoke = true; st('Live');
      call.sendAppMessage({ event: 'chat-msg', name: W().first(c.name), message: `DAILY BRIEFING. This is not an intake and you ask no questions. Say the following script out loud, word for word, with energy, then say nothing more and do not wait for a reply. Script: ${script}` }, '*');
      clearTimeout(wT); wT = setTimeout(endWelcome, (secs + 6) * 1000); };
    call.on('track-started', e => { if (!e || !e.participant || e.participant.local || !e.track) return;
        if (e.track.kind === 'video') { V.srcObject = new MediaStream([e.track]); V.hidden = false; V.play().catch(() => {}); }
        if (e.track.kind === 'audio') { A.srcObject = new MediaStream([e.track]); A.play().catch(() => { const s = $id('igWelSound'); if (s) s.hidden = false; }); } })
      .on('app-message', e => { const d = e && e.data; if (d && (d.type === 'bot_ready' || d.event === 'bot_ready')) speak(); })
      .on('participant-left', e => { if (e && e.participant && !e.participant.local && wCall === call) endWelcome(); })
      .on('error', () => { if (wCall === call) { wCall = null; st('Your briefing'); } });
    await call.join(j.token ? { url: j.room_url, token: j.token } : { url: j.room_url });
    setTimeout(speak, 9000); /* in case the ready signal is missed */
  } catch (e) { st('Your briefing'); }
}

window.WLS = { welcome, briefing, on, TABS, paintTabs, wire, views: { home: homeView, workouts: workoutsView, search: searchView, messages: messagesView, profile: profileView } };
})();
