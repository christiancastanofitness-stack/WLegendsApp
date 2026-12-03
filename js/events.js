/* W Legends client portal: Exclusive events.
   Members sign up for first access, request spots at upcoming events and browse past events and photos.
   Coaches add events, photos and video links from the coach view. Loads after js/extras.js. */
(() => {
'use strict';
const X = window.WLX; if (!X) return;
const W = () => window.WL;
const esc = v => W().esc(v);

const INTERESTS = ['Level Up workouts', 'Run club', 'Recovery days', 'Summits and panels'];
const SEED_EVENTS = [
  { id: 'e-launch', t: 'W Legends Elevate launch', when: 'January 2027', place: '11th floor, W Hollywood', up: 1,
    x: 'The full launch of the Elevate studio. Members on the list hear the date first and get in before anyone else.' },
  { id: 'e-next', t: 'The next Level Up', when: 'Date announced soon', place: 'W Hollywood', up: 1,
    x: 'The signature W Legends experience. Train hard, recover, then stay for the community.' },
  { id: 'e-summit', t: 'W Legends Wellness Summit', d: '2026-10-25', place: 'W Hollywood', img: 'media/studio-lights.jpg',
    x: 'A full day across the hotel with Technogym and W Hollywood: panels, live training and the opening of the Elevate studio on the 11th floor.' },
  { id: 'e-run', t: 'Run for Colombia', sub: 'HQ|LA x W Legends', when: 'August 2026', k: '2026-08-15', place: 'Los Angeles',
    x: 'A community run with HQ|LA.' },
  { id: 'e-year', t: 'One Year Anniversary', d: '2026-06-20', place: 'W Hollywood rooftop',
    x: 'A year of Level Up. A HYROX inspired partner workout on the rooftop, then recovery, in partnership with AIM for Youth Mental Health.' },
  { id: 'e-scottsdale', t: 'Level Up with W Legends', d: '2026-05-07', place: 'W Scottsdale',
    x: 'W Legends on the road. Mix and mingle, a one hour session with Christian and Matt, then recover and refuel together.' },
  { id: 'e-levelup', t: 'Level Up', when: 'Monthly since 2025', k: '2025-01-01', place: 'W Hollywood', img: 'media/ev-levelup-matt.jpg',
    x: 'Where it started. Sixty minutes in four 15 minute blocks of agility, strength and power, then recovery and community. Every one has sold out.' }
];
const PHOTOS = [
  { src: 'media/ev-levelup-floor.jpg', alt: 'A full room of Level Up guests on their mats under the W Legends banner', tall: 1 },
  { src: 'media/ev-fuel-bar.jpg', alt: 'Guests at the fuel bar after a Level Up session', wide: 1 },
  { src: 'media/ev-matt-highfive.jpg', alt: 'Matt Tralli high fiving a guest mid session', tall: 1 },
  { src: 'media/ev-class.jpg', alt: 'Guests moving through a Level Up block', tall: 1 },
  { src: 'media/ev-levelup-matt.jpg', alt: 'Matt Tralli leading a packed Level Up session', wide: 1 },
  { src: 'media/ev-fuel-christian.jpg', alt: 'Christian Castano at the partner table', tall: 1 },
  { src: 'media/ev-tasting.jpg', alt: 'A guest trying a recovery drink at the fuel bar', tall: 1 },
  { src: 'media/ev-partners.jpg', alt: 'Guests at a partner table on the rooftop', tall: 1 }
];
/* Films shot at the events. The hero film loops silently behind the heading, the reels play silently when they scroll into view,
   and a click opens any of them with sound. */
const FILM = { src: 'media/ev-film-levelup6.mp4', poster: 'media/ev-film-levelup6.jpg', t: 'Level Up VI', cap: 'Level Up VI at W Hollywood' };
const REELS = [
  { id: 'sweat', src: 'media/ev-reel-sweat.mp4', poster: 'media/ev-reel-sweat.jpg', t: 'Sweat', cap: 'Sweat: the Level Up workout',
    x: 'Sixty minutes on the mat with Christian and Matt. Four 15 minute blocks of agility, strength and power, on Technogym equipment.' },
  { id: 'recover', src: 'media/ev-reel-recover.mp4', poster: 'media/ev-reel-recover.jpg', t: 'Recover', cap: 'Recover: after the workout',
    x: 'The work earns the recovery. Ice baths, breathwork, yoga and sound baths, then the rooftop pool.' },
  { id: 'connect', src: 'media/ev-reel-connect.mp4', poster: 'media/ev-reel-connect.jpg', t: 'Connect', cap: 'Connect: the Wellness Village',
    x: 'The Wellness Village. Partners, fuel, gift bags and a room full of people who showed up to get better.' }
];
const CALM = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || !!(navigator.connection && navigator.connection.saveData);

/* ---------- data ---------- */
function ensure() {
  const db = W().db;
  if (!Array.isArray(db.events)) db.events = SEED_EVENTS.map(e => ({ ...e }));
  if (!Array.isArray(db.gallery)) db.gallery = [];
  return db;
}
const member = c => { if (c && (!c.ev || typeof c.ev !== 'object')) c.ev = c.id === 'jordan' ? { on: 1, since: '2026-11-20', interests: ['Level Up workouts', 'Run club'], spots: ['e-next'] } : { on: 0, interests: [], spots: [] }; return c && c.ev; };
const whenOf = e => e.d ? W().fdy(e.d) : e.when || 'Date announced soon';
const dateBlock = e => e.d ? `<div class="ev-date"><span class="disp">${W().MON[W().pd(e.d).getMonth()]} ${W().pd(e.d).getDate()}</span><small>${W().pd(e.d).getFullYear()}</small></div>` : `<div class="ev-date"><span class="disp ev-soon">${esc(e.when || 'Soon')}</span></div>`;
const link = u => /^https?:\/\//i.test(u || '') ? u : '';

/* ---------- client view ---------- */
function signupCard(c) {
  const m = member(c);
  if (m.on) return `<div class="card ev-join on"><div><p class="soft small">You're on the list</p><h2 style="margin:6px 0 8px">First access is yours</h2><p class="soft">You hear about every W Legends event before it goes public. Pick what you want to hear about.</p></div>
    <div><div class="chips" role="group" aria-label="What you want to hear about">${INTERESTS.map(i => `<button class="chip" type="button" data-ev="interest" data-i="${esc(i)}" aria-pressed="${m.interests.includes(i)}">${esc(i)}</button>`).join('')}</div>
    <button class="x-link ev-leave" type="button" data-ev="leave">Leave the list</button></div></div>`;
  return `<div class="card ev-join"><div><p class="soft small">Members only</p><h2 style="margin:6px 0 8px">Get first access</h2><p class="soft">Sign up to hear about every W Legends event first and get in before tickets go public.</p></div>
    <div><p class="small" style="margin-bottom:8px">What do you want to hear about?</p><div class="chips" role="group" aria-label="What you want to hear about">${INTERESTS.map(i => `<button class="chip" type="button" data-ev="pick" data-i="${esc(i)}" aria-pressed="false">${esc(i)}</button>`).join('')}</div>
    <button class="btn" type="button" data-ev="join" style="margin-top:16px">Sign me up</button></div></div>`;
}
function upcomingCard(e, c) {
  const m = member(c), asked = m.spots.includes(e.id);
  return `<article class="card ev-up">${dateBlock(e)}<div class="ev-body"><p class="soft small">${esc(e.place || '')}</p><h3>${esc(e.t)}</h3><p class="soft">${esc(e.x || '')}</p>
    <div class="x-cta" style="margin-top:14px">${!m.on ? '<button class="btn ghost" type="button" data-ev="join">Sign up for first access</button>' : asked ? '<span class="flag">Spot requested</span><button class="x-link" type="button" data-ev="spot" data-id="' + esc(e.id) + '">Cancel</button>' : `<button class="btn" type="button" data-ev="spot" data-id="${esc(e.id)}">Request my spot</button>`}
    ${link(e.video) ? `<a class="btn ghost" href="${esc(e.video)}" target="_blank" rel="noopener">Watch</a>` : ''}</div></div></article>`;
}
function pastCard(e) {
  return `<article class="ev-past${e.img ? ' has-img' : ''}">${e.img ? `<figure><img src="${esc(e.img)}" alt="" loading="lazy"></figure>` : ''}<div class="ev-past-body"><p class="soft small">${esc(whenOf(e))} · ${esc(e.place || '')}</p><h3>${esc(e.t)}</h3>${e.sub ? `<p class="small">${esc(e.sub)}</p>` : ''}<p class="soft">${esc(e.x || '')}</p>${link(e.video) ? `<a class="x-link" href="${esc(e.video)}" target="_blank" rel="noopener">Watch the recap</a>` : e.id === 'e-levelup' ? '<button class="x-link" type="button" data-ev="film" data-k="film" style="align-self:flex-start">Watch the Level Up VI recap</button>' : ''}</div></article>`;
}
function gallery() {
  const g = W().db.gallery, items = [...g.map(p => ({ src: p.img, alt: p.cap || 'Event photo', video: p.video, cap: p.cap, tall: 1 })), ...PHOTOS];
  return `<div class="ev-grid">${items.map((p, i) => p.video && !p.src ? `<a class="ev-tile ev-vid" href="${esc(p.video)}" target="_blank" rel="noopener"><span class="x-play" aria-hidden="true"></span><span class="disp">${esc(p.cap || 'Watch the video')}</span></a>`
    : `<button class="ev-tile${p.tall ? ' tall' : ''}${p.wide ? ' wide' : ''}" type="button" data-ev="open" data-n="${i}" aria-label="Open photo: ${esc(p.alt)}"><img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy">${p.video ? '<span class="x-play" aria-hidden="true"></span>' : ''}</button>`).join('')}</div>`;
}
function reels() {
  return `<div class="ev-reels">${REELS.map(r => `<article class="ev-reel"><button type="button" class="ev-reelvid" data-ev="film" data-k="${r.id}" aria-label="Play ${r.t} with sound"><video data-auto muted loop playsinline preload="none" poster="${r.poster}" src="${r.src}" tabindex="-1" aria-hidden="true"></video><span class="disp">${r.t}</span><span class="x-play" aria-hidden="true"></span></button><p class="soft">${r.x}</p></article>`).join('')}</div>`;
}
function eventsView(c) {
  const db = ensure(), up = db.events.filter(e => e.up);
  const pastSorted = db.events.filter(e => !e.up).sort((a, b) => (b.d || b.k || '') < (a.d || a.k || '') ? -1 : 1);
  return `<div class="head"><div><p class="soft">Members only</p><h1>Exclusive events</h1></div><p class="soft" style="max-width:46ch">Sign up and gain access to exclusive W Legends events. Rooftop workouts, recovery, community and first access to everything new.</p></div>
  ${signupCard(c)}
  <div class="ev-stats x-row"><div><span class="disp">Sold out</span><p class="soft small">Every Level Up so far</p></div><div><span class="disp">60 minutes</span><p class="soft small">Four 15 minute blocks</p></div><div><span class="disp">Sweat. Recover. Connect.</span><p class="soft small">Every event, every time</p></div></div>
  <h2 class="x-h">This is Level Up</h2>${reels()}
  ${up.length ? `<h2 class="x-h">Coming up</h2><div class="grid g2">${up.map(e => upcomingCard(e, c)).join('')}</div>` : ''}
  <h2 class="x-h">From the floor</h2>${gallery()}
  <h2 class="x-h">Past events</h2><div class="ev-list">${pastSorted.map(pastCard).join('')}</div>`;
}

/* ---------- lightbox ---------- */
function openPhoto(n) {
  const g = W().db.gallery, all = [...g.map(p => ({ src: p.img, alt: p.cap || 'Event photo', video: p.video })), ...PHOTOS], p = all[n]; if (!p || !p.src) return;
  const box = document.createElement('div');
  box.className = 'ev-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', p.alt);
  box.innerHTML = `<img src="${esc(p.src)}" alt="${esc(p.alt)}"><div class="ev-box-bar"><span class="small">${esc(p.alt)}</span><span class="x-cta">${link(p.video) ? `<a class="btn ghost" href="${esc(p.video)}" target="_blank" rel="noopener">Watch</a>` : ''}<button class="btn" type="button" data-ev="close">Close</button></span></div>`;
  document.body.appendChild(box); box.querySelector('[data-ev=close]').focus();
}
const closeBox = () => { const b = document.querySelector('.ev-box'); if (!b) return; const v = b.querySelector('video'); if (v) v.pause(); b.remove(); };
function openFilm(k) {
  const m = k === 'film' ? FILM : REELS.find(r => r.id === k); if (!m) return; closeBox();
  const box = document.createElement('div');
  box.className = 'ev-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', m.cap);
  box.innerHTML = `<video src="${m.src}" poster="${m.poster}" controls playsinline></video><div class="ev-box-bar"><span class="small">${esc(m.cap)}</span><span class="x-cta"><button class="btn" type="button" data-ev="close">Close</button></span></div>`;
  document.body.appendChild(box); box.querySelector('[data-ev=close]').focus();
  const p = box.querySelector('video').play(); if (p) p.catch(() => {});
}

/* ---------- coach tool ---------- */
const shrink = file => new Promise((res, rej) => {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, 1200 / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', .72)); };
  img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That file isn\'t a photo the browser can open.')); };
  img.src = url;
});
function coachTool() {
  const db = ensure(), list = db.clients.filter(c => member(c).on);
  const f = (id, l, type = 'text', ex = '') => `<div class="field"><label for="${id}">${l}</label><input id="${id}" type="${type}" ${ex}></div>`;
  return `<div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))">
    <div class="card"><h3>On the list</h3><p class="soft small" style="margin:6px 0 12px">${list.length} member${list.length === 1 ? '' : 's'} signed up for first access.</p>
      ${list.length ? `<table class="stack"><thead><tr><th>Name</th><th>Interested in</th><th>Spots requested</th></tr></thead><tbody>${list.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.ev.interests.join(', ') || 'Everything')}</td><td>${esc(c.ev.spots.map(id => (db.events.find(e => e.id === id) || {}).t).filter(Boolean).join(', '))}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Nobody yet.</p>'}
      <h3 style="margin-top:26px">Events</h3><div class="list" style="margin-top:12px">${db.events.map(e => `<div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><span><strong>${esc(e.t)}</strong><br><span class="soft small">${e.up ? 'Upcoming' : 'Past'} · ${esc(whenOf(e))}</span></span><button class="chip" type="button" data-ev="del" data-id="${esc(e.id)}">Remove</button></div>`).join('')}</div></div>
    <div class="grid" style="align-content:start">
      <form class="card" data-evf="event"><h3 style="margin-bottom:14px">Add an event</h3>${f('evT', 'Title', 'text', 'required maxlength="80"')}
        <div class="row2">${f('evD', 'Date', 'date')}${f('evW', 'Or a label, like "Spring 2027"', 'text', 'maxlength="40"')}</div>${f('evP', 'Where', 'text', 'maxlength="80" placeholder="W Hollywood rooftop"')}
        <div class="field"><label for="evX">Details</label><textarea id="evX" maxlength="400"></textarea></div>${f('evV', 'Video or recap link', 'url', 'placeholder="https://"')}${f('evI', 'Cover photo', 'file', 'accept="image/*"')}
        <label class="opt" style="margin-bottom:14px"><input type="checkbox" id="evU" checked>Upcoming, members can request a spot</label><button class="btn" type="submit">Add event</button></form>
      <form class="card" data-evf="media"><h3 style="margin-bottom:14px">Add to the photo wall</h3>${f('gmF', 'Photos', 'file', 'accept="image/*" multiple')}${f('gmV', 'Or a video link', 'url', 'placeholder="https://"')}${f('gmC', 'Caption', 'text', 'maxlength="80"')}
        <p class="soft small" style="margin-bottom:14px">Photos are shrunk to web size. ${db.gallery.length} added so far.</p><button class="btn" type="submit">Add</button>
        ${db.gallery.length ? `<div class="list" style="margin-top:16px">${db.gallery.map((g, i) => `<div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><span class="small">${esc(g.cap || (g.img ? 'Photo' : 'Video link'))}</span><button class="chip" type="button" data-ev="ungallery" data-n="${i}">Remove</button></div>`).join('')}</div>` : ''}</form>
    </div></div>`;
}

/* ---------- events ---------- */
let picks = new Set();
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ev]');
  if (!b) { if (e.target.classList && e.target.classList.contains('ev-box')) closeBox(); return; }
  const k = b.dataset.ev, c = W().current;
  if (k === 'close') return closeBox();
  if (k === 'open') return openPhoto(+b.dataset.n);
  if (k === 'film') return openFilm(b.dataset.k);
  if (k === 'pick') { const i = b.dataset.i; picks.has(i) ? picks.delete(i) : picks.add(i); b.setAttribute('aria-pressed', String(picks.has(i))); return; }
  if (k === 'del' || k === 'ungallery') {
    const db = ensure();
    if (k === 'del') { db.events = db.events.filter(x => x.id !== b.dataset.id); db.clients.forEach(cl => { if (cl.ev) cl.ev.spots = cl.ev.spots.filter(id => id !== b.dataset.id); }); }
    else db.gallery.splice(+b.dataset.n, 1);
    W().save(); W().render(); return W().toast('Removed');
  }
  if (!c) return;
  const m = member(c);
  if (k === 'join') { m.on = 1; m.since = W().today(); if (picks.size) m.interests = [...picks]; picks = new Set(); W().save(); W().render(); return W().toast('You\'re on the list'); }
  if (k === 'leave') { m.on = 0; m.spots = []; W().save(); W().render(); return W().toast('You left the list'); }
  if (k === 'interest') { const i = b.dataset.i; m.interests = m.interests.includes(i) ? m.interests.filter(x => x !== i) : [...m.interests, i]; W().save(); return b.setAttribute('aria-pressed', String(m.interests.includes(i))); }
  if (k === 'spot') { const id = b.dataset.id, had = m.spots.includes(id); m.spots = had ? m.spots.filter(x => x !== id) : [...m.spots, id]; W().save(); W().render(); return W().toast(had ? 'Request cancelled' : 'Spot requested. Your coach will confirm.'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBox(); });
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-evf]'); if (!f) return;
  e.preventDefault(); if (!f.reportValidity()) return;
  const v = id => (f.querySelector('#' + id)?.value || '').trim(), db = ensure();
  try {
    if (f.dataset.evf === 'event') {
      const file = f.querySelector('#evI').files[0], vid = v('evV');
      if (vid && !link(vid)) return W().toast('Use a full link that starts with https://');
      const ev = { id: 'e' + Date.now(), k: W().today(), t: v('evT'), d: v('evD') || undefined, when: v('evW') || undefined, place: v('evP'), x: v('evX'), video: vid || undefined, up: f.querySelector('#evU').checked ? 1 : 0 };
      if (file) ev.img = await shrink(file);
      db.events.unshift(ev); W().save(); W().render(); return W().toast('Event added');
    }
    const files = [...f.querySelector('#gmF').files], vid = v('gmV'), cap = v('gmC');
    if (!files.length && !vid) return W().toast('Choose a photo or paste a video link');
    if (vid && !link(vid)) return W().toast('Use a full link that starts with https://');
    for (const file of files) db.gallery.unshift({ img: await shrink(file), cap, video: vid || undefined });
    if (!files.length) db.gallery.unshift({ video: vid, cap });
    W().save(); W().render(); W().toast('Added to the photo wall');
  } catch (err) { W().toast(err.message || 'That didn\'t work. Try a smaller photo.'); }
});

/* ---------- register ---------- */
X.tabs.push(['events', 'Exclusive events', 'Events']);
X.views.events = c => (ensure(), eventsView(c));
X.tools.push(['events', 'Events']);
X.toolViews.events = () => coachTool();
X.shrink = shrink;

/* the film behind the heading, and reels that play only while they are on screen */
let watcher = null;
const prevAfter = X.after;
X.after = (tab, c) => {
  prevAfter(tab, c);
  if (watcher) { watcher.disconnect(); watcher = null; }
  if (tab !== 'events') closeBox();
  if (tab !== 'events' || !c) return;
  const view = document.getElementById('view'), hero = view && view.querySelector('.x-hero');
  if (hero) {
    hero.classList.add('ev-filmhero');
    const img = hero.querySelector('img');
    if (img) img.insertAdjacentHTML('afterend', `<video data-auto muted loop playsinline preload="none" poster="${FILM.poster}" src="${FILM.src}" tabindex="-1" aria-hidden="true"></video>`);
    hero.insertAdjacentHTML('beforeend', '<div class="x-cta"><button class="btn" type="button" data-ev="film" data-k="film">Watch the film</button></div>');
  }
  if (CALM || !('IntersectionObserver' in window)) return;
  watcher = new IntersectionObserver(list => list.forEach(en => {
    const v = en.target;
    if (en.isIntersecting) { v.muted = true; const p = v.play(); if (p) p.catch(() => {}); } else v.pause();
  }), { threshold: .3 });
  view.querySelectorAll('video[data-auto]').forEach(v => watcher.observe(v));
};
})();
