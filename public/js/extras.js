/* W Legends client portal extras.
   Adds coaches and messages, the Progress page, the video library, Mindbody booking, check ins, habits, milestones and messages.
   Loads before the main script in index.html. The main script calls window.WLX and exposes the app as window.WL. */
(() => {
'use strict';

/* ---------- settings ---------- */
const CONFIG = {
  /* The W Legends client site on Mindbody (site 5757471). "book" is the front door where clients sign in or create an account,
     "packages" opens the online store. Anything left empty falls back to "book". Never put a staff sign in link here. */
  mindbody: {
    book: 'https://clients.mindbodyonline.com/classic/ws?studioid=5757471&stype=-9&sTG=2&sView=day&sLoc=0&sTrn=7',
    assessment: 'https://clients.mindbodyonline.com/classic/ws?studioid=5757471&stype=-9&sTG=2&sView=day&sLoc=0&sTrn=7',
    single: 'https://go.mindbodyonline.com/book/app/pricing/5757471/100003?source=buy_now_link&link_type=pricing&site_id=138458&inlineIdentity=true',
    pack10: 'https://go.mindbodyonline.com/book/app/pricing/5757471/100004?source=buy_now_link&link_type=pricing&site_id=138458&inlineIdentity=true',
    packages: 'https://clients.mindbodyonline.com/classic/ws?studioid=5757471&stype=41&sTG=2',
    widgetId: 'e27589383d1',
    christian: '',
    matt: ''
  },
  studio: {
    name: 'W Legends Elevate', where: '11th floor, W Hollywood', hotel: 'W Hollywood',
    address: '6250 Hollywood Blvd, Los Angeles, CA 90028',
    maps: 'https://www.google.com/maps/search/?api=1&query=W+Hollywood+6250+Hollywood+Blvd+Los+Angeles+CA+90028'
  },
  reassessWeeks: 12
};

const COACHES = [
  { id: 'christian', name: 'Christian Castano', role: 'Cofounder, W Legends', focus: 'Hypertrophy and functional strength', ig: 'christiancastano',
    img: 'media/coach-christian.jpg', alt: 'Christian Castano, arms crossed, on the Elevate floor',
    bio: ['Coming from the high end fitness scene, Christian specializes in hypertrophy and functional strength. He blends old school bodybuilding with modern wellness science to build physiques that are as functional as they are aesthetic.',
      'His method combines strength, conditioning and functional movement with consistency and accountability.'],
    facts: ['More than 10 years coaching', 'Formerly Dogpound and Tribeca Health & Fitness', 'Featured in HuffPost and Business Insider', 'Chicago Marathon finisher, 2026'] },
  { id: 'matt', name: 'Matt Tralli', role: 'Cofounder, W Legends', focus: 'Former D1 athlete, hybrid performance', ig: 'matttralli5',
    img: 'media/coach-matt.jpg', alt: 'Matt Tralli, hands on hips, on the Elevate floor',
    bio: ['A former Division I football player, Matt specializes in athletic performance and strength conditioning. His hybrid athlete approach bridges the gap between aesthetic goals and true athletic capability.'],
    facts: ['Division I football at Marist', 'Experience at Equinox and Dogpound', 'Two marathons in 21 days, fall 2026', '3:14 best at the New York City Marathon'] }
];

const CATS = ['At home strength', 'Mobility', 'Core', 'Conditioning', 'Recovery', 'Technique'];
const LEVELS = ['All levels', 'Beginner', 'Intermediate', 'Advanced'];
const COVERS = [['media/christian-row.jpg', 'Dumbbell row'], ['media/matt-squat.jpg', 'Barbell squat'], ['media/matt-rower.jpg', 'Rower'], ['media/matt-seated.jpg', 'Skillrun'],
  ['media/christian-floor.jpg', 'Studio floor'], ['media/studio-lights.jpg', 'Ceiling lights'], ['media/studio-plates.jpg', 'Plates'], ['media/hype-reel-poster.jpg', 'Treadmill']];

/* Placeholder slots so the library has a shape. Replace or remove them in the coach view. */
const LIBRARY = [
  { id: 'v1', t: 'No equipment strength', cat: 'At home strength', coach: 'Christian Castano', min: 25, level: 'All levels', img: 'media/christian-row.jpg', url: '' },
  { id: 'v2', t: 'Dumbbell only full body', cat: 'At home strength', coach: 'Matt Tralli', min: 30, level: 'Intermediate', img: 'media/matt-squat.jpg', url: '' },
  { id: 'v3', t: 'Daily hips and upper back', cat: 'Mobility', coach: 'Christian Castano', min: 10, level: 'All levels', img: 'media/christian-floor.jpg', url: '' },
  { id: 'v4', t: 'Core finisher', cat: 'Core', coach: 'Matt Tralli', min: 8, level: 'All levels', img: 'media/matt-seated.jpg', url: '' },
  { id: 'v5', t: 'Zone 2 run, coached', cat: 'Conditioning', coach: 'Matt Tralli', min: 40, level: 'All levels', img: 'media/hype-reel-poster.jpg', url: '' },
  { id: 'v6', t: 'Rowing technique', cat: 'Technique', coach: 'Matt Tralli', min: 6, level: 'Beginner', img: 'media/matt-rower.jpg', url: '' },
  { id: 'v7', t: 'Cooldown and breathwork', cat: 'Recovery', coach: 'Christian Castano', min: 12, level: 'All levels', img: 'media/studio-lights.jpg', url: '' }
];

/* Sample entries for the two demo clients. */
const SEEDS = {
  jordan: { checkins: [{ d: '2026-11-28', sleep: 3, energy: 4, sore: 3, x: 'Left hip a little tight.' }, { d: '2026-11-26', sleep: 4, energy: 4, sore: 2, x: '' }, { d: '2026-11-24', sleep: 4, energy: 5, sore: 2, x: '' }],
    msgs: [{ d: '2026-11-29', x: 'Can we move Friday to 7 AM this week?' }], assigned: ['v3', 'v1'] },
  maya: { checkins: [{ d: '2026-11-27', sleep: 4, energy: 4, sore: 3, x: '' }, { d: '2026-11-25', sleep: 5, energy: 4, sore: 2, x: 'Back feels great.' }],
    msgs: [], assigned: ['v7', 'v6'] }
};

/* ---------- helpers ---------- */
const W = () => window.WL;
const esc = v => W().esc(v);
const firstName = n => String(n || '').split(' ')[0];
const addDays = (s, n) => { const d = W().pd(s); d.setDate(d.getDate() + n); return W().iso(d); };
const bookUrl = k => { const u = CONFIG.mindbody[k] || CONFIG.mindbody.book || ''; return /^https:\/\//i.test(u) ? u : ''; };
const bookBtn = (k, label, cls = '') => `<a class="btn ${cls}" data-book="${k}" href="${esc(bookUrl(k) || '#')}" target="_blank" rel="noopener">${esc(label)}</a>`;
const coachOf = c => COACHES.find(k => k.name === c.trainer) || COACHES[0];
const lib = () => { const db = W().db; if (!Array.isArray(db.library)) db.library = LIBRARY.map(v => ({ ...v })); return db.library; };
const last7 = () => { const t = W().today(); return [...Array(7)].map((_, i) => addDays(t, i - 6)); };
const onTarget = (c, d) => (c.habits[d] || []).length >= 3;

function ensure(c) {
  if (!c) return c;
  const s = SEEDS[c.id];
  if (!Array.isArray(c.checkins)) c.checkins = s ? s.checkins.map(x => ({ ...x })) : [];
  if (!Array.isArray(c.msgs)) c.msgs = s ? s.msgs.map(x => ({ ...x })) : [];
  if (!Array.isArray(c.assigned)) c.assigned = s ? s.assigned.slice() : [];
  if (!c.habits || typeof c.habits !== 'object') {
    c.habits = {};
    if (s) [1, 2, 3, 5, 6].forEach(n => { c.habits[addDays(W().today(), -n)] = n === 5 ? ['protein', 'sleep'] : ['protein', 'sleep', 'mobility', 'move'].slice(0, n % 2 ? 4 : 3); });
  }
  return c;
}

const ready = e => { const s = (e.sleep + e.energy + (6 - e.sore)) / 3; return s >= 4 ? { call: 'Green light. Push today.', tag: 'Green light' } : s >= 3 ? { call: 'Train as planned.', tag: 'As planned' } : { call: 'Go lighter today.', tag: 'Go lighter' }; };
const habitList = c => [['protein', c.nutri && c.nutri.plan ? 'Protein, ' + c.nutri.plan.p + ' g' : c.program && c.program.protein ? 'Protein, ' + c.program.protein : 'Hit your protein'], ['sleep', '7 or more hours of sleep'], ['mobility', '10 minutes of mobility'], ['move', 'Zone 2 or a 20 minute walk']];

/* ---------- photo heading ---------- */
const BANNERS = {
  overview: ['media/studio-lights.jpg', '50% 42%'], train: ['media/studio-lights.jpg', '50% 42%'], program: ['media/matt-rower.jpg', '50% 58%'], body: ['media/matt-seated.jpg', '50% 38%'],
  progress: ['media/matt-squat.jpg', '50% 42%'], wearables: ['media/hype-reel-poster.jpg', '50% 42%'], library: ['media/studio-plates.jpg', '50% 55%'], events: ['media/ev-levelup-matt.jpg', '50% 40%']
};
function heroize(tab, view) {
  const b = BANNERS[tab], head = view.firstElementChild;
  if (!b || !head || !head.classList.contains('head')) return null;
  const s = document.createElement('section');
  s.className = 'x-hero' + (tab === 'overview' ? '' : ' x-slim');
  s.innerHTML = `<img src="${b[0]}" alt="" style="object-position:${b[1]}">`;
  head.replaceWith(s); s.appendChild(head);
  return s;
}

/* ---------- client views ---------- */
function coachesView(c) {
  return `<div class="head"><div><p class="soft">The team</p><h1>Meet the Legends</h1></div><p class="soft" style="max-width:46ch">Every program in this app is approved by your coach before it reaches you.</p></div>
  ${COACHES.map((k, i) => `<article class="x-coach${i % 2 ? ' x-flip' : ''}">
    <figure><img src="${k.img}" alt="${esc(k.alt)}"><figcaption><p class="small">${esc(k.role)}${c && c.trainer === k.name ? ' · Your coach' : ''}</p><h2>${esc(k.name)}</h2></figcaption></figure>
    <div class="x-body"><p class="disp x-focus">${esc(k.focus)}</p>${k.bio.map(p => `<p>${esc(p)}</p>`).join('')}
      <ul class="x-facts">${k.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      <div class="x-cta">${bookBtn(k.id, 'Book with ' + firstName(k.name))}<a class="btn ghost" href="https://www.instagram.com/${k.ig}" target="_blank" rel="noopener">@${k.ig}</a></div></div>
  </article>`).join('')}
  <section class="x-hero x-band"><img src="media/matt-squat.jpg" alt="" loading="lazy" style="object-position:50% 40%"><p class="disp">If it doesn't challenge you, it doesn't change you.</p></section>`;
}

const SECTIONS = [['body', 'Body'], ['strength', 'Strength'], ['training', 'Training log'], ['photos', 'Photos']];
/* watch data lives at the end of the Progress page, so the portal needs one tab fewer */
const wearSection = c => { const v = window.WLX && window.WLX.views.wearables; return v ? v(c) : ''; };
function progressView(c) {
  const V = W().views, h2 = html => html.replace('<h1>', '<h2>').replace('</h1>', '</h2>'), wear = wearSection(c);
  return `<div class="head"><div><p class="soft">Body, strength, training log, photos and your watch data</p><h1>Progress</h1></div><div class="chips" role="group" aria-label="Jump to a section">${[...SECTIONS, ...(wear ? [['wearables', 'Wearables']] : [])].map(([k, n]) => `<button class="chip" type="button" data-act="jump" data-to="pg-${k}">${n}</button>`).join('')}</div></div>
  ${SECTIONS.map(([k]) => `<section class="x-sec" id="pg-${k}">${h2(V[k](c))}</section>`).join('')}${wear ? `<section class="x-sec" id="pg-wearables">${h2(wear)}</section>` : ''}`;
}

let cat = 'All';
const vcard = v => {
  const live = /^https?:\/\//i.test(v.url || '');
  const inner = `<div class="x-thumb"><img src="${esc(v.img)}" alt="" loading="lazy">${live ? '<span class="x-play" aria-hidden="true"></span>' : '<span class="x-tag">Coming soon</span>'}</div><div class="x-meta"><p class="soft small">${esc(v.cat)}${v.min ? ' · ' + esc(v.min) + ' min' : ''}</p><h3>${esc(v.t)}</h3><p class="soft small">${esc([v.coach, v.level].filter(Boolean).join(' · '))}</p></div>`;
  return live ? `<a class="x-video" href="${esc(v.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="x-video">${inner}</div>`;
};
function libraryView(c) {
  ensure(c);
  const L = lib(), mine = c.assigned.map(id => L.find(v => v.id === id)).filter(Boolean), list = L.filter(v => cat === 'All' || v.cat === cat);
  return `<div class="head"><div><p class="soft">Train between sessions</p><h1>Video library</h1></div><p class="soft" style="max-width:46ch">At home workouts, mobility and technique from your coaches. New videos land here as they are filmed.</p></div>
  <div class="card x-film"><video controls playsinline muted preload="metadata" poster="media/hype-reel-poster.jpg" src="media/hype-reel.mp4" aria-label="Inside Elevate film"></video><div><p class="soft small">Featured film</p><h2 style="margin:8px 0 10px">Inside Elevate</h2><p class="soft" style="max-width:52ch">Thirty seconds on the 11th floor. This is where you train.</p></div></div>
  ${mine.length ? `<h2 class="x-h">From your coach</h2><div class="x-vgrid">${mine.map(vcard).join('')}</div>` : ''}
  <div class="head x-sub"><h2>All videos</h2><div class="chips">${['All', ...CATS].map(k => `<button class="chip" type="button" data-act="cat" data-c="${esc(k)}" aria-pressed="${k === cat}">${esc(k)}</button>`).join('')}</div></div>
  <div class="x-vgrid">${list.map(vcard).join('') || '<p class="empty">Nothing in this category yet.</p>'}</div>`;
}

/* ---------- overview cards ---------- */
let draft = {}, editing = false;
function checkinCard(c) {
  const done = c.checkins.find(x => x.d === W().today());
  if (done && !editing) return `<div class="card" id="xCheck"><p class="soft small">Today's check in</p><h3 style="margin:8px 0 6px">${ready(done).call}</h3><p class="soft small">Sleep ${done.sleep}, energy ${done.energy}, soreness ${done.sore}. Each out of 5.</p>${done.x ? `<p style="margin-top:8px">${esc(done.x)}</p>` : ''}<p class="soft small" style="margin-top:10px">Your coach sees this before your session.</p><button class="chip" type="button" data-act="recheck" style="margin-top:12px">Change it</button></div>`;
  const row = (key, label, lo, hi) => `<div class="x-scale"><span>${label}</span><div class="x-dots" role="group" aria-label="${label}. 1 is ${lo}, 5 is ${hi}.">${[1, 2, 3, 4, 5].map(v => `<button class="chip" type="button" data-act="rate" data-k="${key}" data-v="${v}" aria-pressed="${draft[key] === v}">${v}</button>`).join('')}</div></div>`;
  return `<div class="card" id="xCheck"><p class="soft small">Today's check in</p><h3 style="margin:8px 0 4px">How are you showing up?</h3><p class="soft small" style="margin-bottom:10px">1 is low, 5 is high. Your coach sees this before your session.</p>${row('sleep', 'Sleep', 'poor', 'great')}${row('energy', 'Energy', 'flat', 'fired up')}${row('sore', 'Soreness', 'none', 'very sore')}<div class="field" style="margin:12px 0"><label for="xNote">Anything your coach should know?</label><input id="xNote" maxlength="200" value="${esc(draft.x || '')}"></div><button class="btn" type="button" data-act="savecheck">Save check in</button></div>`;
}
function habitsCard(c) {
  const t = W().today(), mine = c.habits[t] || [], days = last7(), hit = days.filter(d => onTarget(c, d)).length;
  return `<div class="card" id="xHabits"><p class="soft small">Daily habits</p><h3 style="margin:8px 0 10px">${hit} of 7 days on target</h3><div class="x-week" aria-hidden="true">${days.map(d => `<i class="${onTarget(c, d) ? 'on' : ''}">${W().DAY[W().pd(d).getDay()][0]}</i>`).join('')}</div>${habitList(c).map(([k, l]) => `<label class="opt x-habit"><input type="checkbox" data-habit="${k}" ${mine.includes(k) ? 'checked' : ''}>${esc(l)}</label>`).join('')}<p class="soft small" style="margin-top:10px">Three or more in a day counts as on target.</p></div>`;
}
function milestonesCard(c) {
  const n = c.workouts.length, re = !!(c.assess && c.assess.base.d !== c.assess.last.d);
  const M = [['Intake complete', !!c.intake], ['First assessment', !!c.assess], ['Program live', !!(c.program && c.program.published)], ['First session logged', n >= 1], ['10 sessions logged', n >= 10, Math.min(n, 10) + ' of 10'], ['First PR', c.prs.some(p => p.now !== p.start)], ['Reassessment complete', re]];
  const got = M.filter(m => m[1]).length, next = M.find(m => !m[1]), due = c.assess ? addDays(c.assess.last.d, CONFIG.reassessWeeks * 7) : null;
  return `<div class="card" id="xMiles"><p class="soft small">Legend status</p><h3 style="margin:8px 0 10px">${got} of ${M.length} milestones</h3><ul class="x-miles x-marks">${M.map(m => `<li class="${m[1] ? 'on' : ''}"><span>${m[0]}</span><span class="soft small">${m[1] ? 'Done' : m[2] || (m === next ? 'Next' : '')}</span></li>`).join('')}</ul>${due ? `<p class="small" style="margin-top:12px">${due < W().today() ? 'Your reassessment is due.' : 'Reassessment due ' + W().fdy(due) + '.'} <a class="x-link" data-book="assessment" href="${esc(bookUrl('assessment') || '#')}" target="_blank" rel="noopener">Book it</a></p>` : ''}</div>`;
}
function coachCard(c) {
  const k = coachOf(c);
  return `<div class="card x-mini"><img src="${k.img}" alt="${esc(k.alt)}" loading="lazy"><div><p class="soft small">Your coach</p><h3 style="margin:6px 0 4px">${esc(k.name)}</h3><p class="soft small">${esc(k.focus)}</p><div class="x-cta" style="margin-top:12px"><button class="chip" type="button" data-act="go" data-k="coaches">Meet your coaches</button><button class="chip" type="button" data-act="go" data-k="coaches" data-to="xMsg">Message ${esc(firstName(k.name))}</button></div></div></div>`;
}
function homeworkCard(c) {
  const mine = c.assigned.map(id => lib().find(v => v.id === id)).filter(Boolean);
  return `<div class="card"><p class="soft small">${mine.length ? 'From your coach' : 'Video library'}</p><h3 style="margin:6px 0 10px">${mine.length ? 'Your homework' : 'Train between sessions'}</h3>${mine.length ? `<ul class="x-miles">${mine.map(v => `<li class="on"><span>${esc(v.t)}</span><span class="soft small">${esc(v.cat)}${v.min ? ' · ' + esc(v.min) + ' min' : ''}</span></li>`).join('')}</ul>` : '<p class="soft">At home workouts, mobility and technique from your coaches.</p>'}<button class="chip" type="button" data-act="go" data-k="library" style="margin-top:12px">Open the library</button></div>`;
}
const overviewExtras = c => c.assess
  ? `<div class="grid g3 x-row">${checkinCard(c)}${habitsCard(c)}${milestonesCard(c)}</div><div class="grid g2 x-row">${coachCard(c)}${homeworkCard(c)}</div>`
  : `<div class="grid g2 x-row">${coachCard(c)}${homeworkCard(c)}</div>`;

const bookingPanel = c => `<section class="card x-split"><figure><img src="media/matt-rower.jpg" alt="Matt Tralli on the rower at W Legends Elevate" loading="lazy"></figure><div class="x-body"><p class="soft small">One on One Personal Training</p><h2>Book and pay in one place</h2><p class="soft">Book 60 minute sessions directly with W Legends Trainer or buy a single session or 10 session package online. Packages expire 12 months from purchase.</p><div class="x-cta">${bookBtn('single', 'Single session · $150')}${bookBtn('pack10', '10 session package · $1,300', 'ghost')}${bookBtn('book', 'Open Mindbody', 'ghost')}</div></div></section><section class="card x-mb-card"><div class="head" style="margin-bottom:14px"><h3>Book with W Legends Trainer</h3><p class="soft small">Monday to Friday, 10 AM to 5 PM · 60 min</p></div><div class="x-mb-frame"><div class="mindbody-widget" data-widget-type="Appointments" data-widget-id="${esc(CONFIG.mindbody.widgetId)}"></div></div></section>`;

function mountMindbodyWidgets() {
  const nodes = document.querySelectorAll('.mindbody-widget:not([data-mb-mounted])');
  if (!nodes.length) return;
  nodes.forEach(n => n.setAttribute('data-mb-mounted', '1'));
  document.querySelectorAll('script[data-mb-embed]').forEach(s => s.remove());
  const s = document.createElement('script');
  s.async = true;
  s.setAttribute('data-mb-embed', '1');
  s.src = 'https://brandedweb.mindbodyonline.com/embed/widget.js';
  document.body.appendChild(s);
}

const msgList = (c, who) => W().byDate(c.msgs).map(m => `<div class="when"><div class="d">${W().fd(m.d)}<small>${esc(who)}</small></div><p>${esc(m.x)}</p></div>`).join('');
function thread(c) {
  const coach = firstName(c.trainer), items = [...c.notes.map(n => ({ d: n.d, x: n.x, who: coach })), ...c.msgs.map(m => ({ d: m.d, x: m.x, who: 'You' }))];
  return W().byDate(items).map(m => `<div class="when"><div class="d">${W().fd(m.d)}<small>${esc(m.who)}</small></div><p>${esc(m.x)}</p></div>`).join('');
}
const messageCard = c => `<section class="card x-row" id="xMsg"><div class="head" style="margin-bottom:14px"><h2>You and ${esc(firstName(c.trainer))}</h2><p class="soft small">Notes from your coach and your messages, newest first.</p></div>
  <form data-x="msg"><div class="field"><label for="xMsgText">Message ${esc(firstName(c.trainer))}: a question, a schedule change or how you are feeling</label><textarea id="xMsgText" required maxlength="600"></textarea></div><button class="btn" type="submit">Send to ${esc(firstName(c.trainer))}</button></form>
  ${c.notes.length || c.msgs.length ? `<div class="list" style="margin-top:22px">${thread(c)}</div>` : ''}</section>`;

/* ---------- coach tools ---------- */
function checkinsTool(c) {
  ensure(c);
  const f = esc(firstName(c.name)), rows = W().byDate(c.checkins).slice(0, 8), hit = last7().filter(d => onTarget(c, d)).length;
  return `<div class="grid g2"><div class="card"><h3>Readiness</h3><p class="soft small" style="margin:6px 0 12px">${f} rates sleep, energy and soreness out of 5 before a session. Habits on target ${hit} of the last 7 days.</p>${rows.length ? `<table class="stack"><thead><tr><th>Date</th><th class="n">Sleep</th><th class="n">Energy</th><th class="n">Soreness</th><th>Call</th><th>Note</th></tr></thead><tbody>${rows.map(e => `<tr><td>${W().fd(e.d)}</td><td class="n">${esc(e.sleep)}</td><td class="n">${esc(e.energy)}</td><td class="n">${esc(e.sore)}</td><td>${ready(e).tag}</td><td>${esc(e.x || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">No check ins yet.</p>'}</div>
  <div class="card"><h3>Messages from ${f}</h3>${c.msgs.length ? `<div class="list" style="margin-top:14px">${msgList(c, firstName(c.name))}</div>` : '<p class="empty" style="margin-top:8px">No messages yet.</p>'}<form data-x="reply" style="margin-top:18px"><div class="field"><label for="xReply">Reply as a coach note</label><textarea id="xReply" required maxlength="600"></textarea></div><button class="btn" type="submit">Post reply</button></form></div></div>`;
}
function libraryTool(c) {
  ensure(c);
  const L = lib(), f = esc(firstName(c.name)), opt = (v, l = v) => `<option value="${esc(v)}">${esc(l)}</option>`;
  return `<div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))"><form class="card" data-x="video" style="align-self:start"><h3 style="margin-bottom:14px">Add a video</h3>
    <div class="field"><label for="xvT">Title</label><input id="xvT" required maxlength="80"></div>
    <div class="row2"><div class="field"><label for="xvC">Category</label><select id="xvC">${CATS.map(k => opt(k)).join('')}</select></div><div class="field"><label for="xvW">Coach</label><select id="xvW">${COACHES.map(k => opt(k.name)).join('')}</select></div></div>
    <div class="row2"><div class="field"><label for="xvM">Length, minutes</label><input id="xvM" type="number" min="1" max="180"></div><div class="field"><label for="xvL">Level</label><select id="xvL">${LEVELS.map(k => opt(k)).join('')}</select></div></div>
    <div class="field"><label for="xvU">Video link</label><input id="xvU" type="url" inputmode="url" placeholder="https://"></div>
    <div class="field"><label for="xvI">Cover photo</label><select id="xvI">${COVERS.map(([v, l]) => opt(v, l)).join('')}</select></div>
    <p class="soft small" style="margin-bottom:14px">No link yet? Leave it empty and the video lists as coming soon.</p><button class="btn" type="submit">Add to library</button></form>
  <div class="card"><h3>Library</h3><p class="soft small" style="margin:6px 0 12px">${L.length} videos, ${L.filter(v => v.url).length} live. Assign any of them to ${f} as homework.</p>${L.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Homework</th></tr></thead><tbody>${L.map(v => { const on = c.assigned.includes(v.id); return `<tr><td>${esc(v.t)}</td><td>${esc(v.cat)}</td><td>${v.url ? 'Live' : 'Coming soon'}</td><td><div class="chips"><button class="chip" type="button" data-act="assign" data-id="${esc(v.id)}" aria-pressed="${on}">${on ? 'Assigned' : 'Assign'}</button><button class="chip" type="button" data-act="delvideo" data-id="${esc(v.id)}">Remove</button></div></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">The library is empty.</p>'}</div></div>`;
}

/* ---------- hook the main script calls after every render ---------- */
function after(tab, c) {
  const top = document.getElementById('bookTop'); if (top) top.hidden = tab === 'coach';
  if (!c) return;
  ensure(c);
  const view = document.getElementById('view'), hero = heroize(tab, view);
  if (tab === 'overview') {
    if (hero) hero.insertAdjacentHTML('beforeend', c.assess
      ? `<div class="x-cta">${bookBtn('book', 'Book session')}<button class="btn ghost" type="button" data-act="go" data-k="program">Open my program</button></div>`
      : `<div class="x-cta">${bookBtn('assessment', 'Book your assessment')}<button class="btn ghost" type="button" data-act="go" data-k="coaches">Meet your coaches</button></div>`);
    view.insertAdjacentHTML('beforeend', overviewExtras(c));
  }
  if (tab === 'sessions' && view.firstElementChild) view.firstElementChild.insertAdjacentHTML('afterend', bookingPanel(c));
  if (tab === 'coaches') { const band = view.querySelector('.x-band'); if (band) band.insertAdjacentHTML('beforebegin', messageCard(c)); }
  mountMindbodyWidgets();
}

/* ---------- events ---------- */
const swap = (id, html) => { const el = document.getElementById(id); if (el) el.outerHTML = html; };
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-book]');
  if (a) { const u = bookUrl(a.dataset.book); if (u) a.href = u; else { e.preventDefault(); W().toast('Booking opens here once the Mindbody link is added'); } return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'go') { W().go(b.dataset.k); if (b.dataset.to) { const t = document.getElementById(b.dataset.to); if (t) t.scrollIntoView(); } return; }
  if (act === 'jump') { const t = document.getElementById(b.dataset.to); if (t) t.scrollIntoView({ block: 'start' }); return; }
  if (act === 'cat') { cat = b.dataset.c; return W().render(); }
  if (act === 'scroll') { const s = document.getElementById('xShots'); if (s) s.scrollBy({ left: +b.dataset.dir * s.clientWidth * .8 }); return; }
  if (act === 'assign' || act === 'delvideo') {
    const c = ensure(W().coachClient), id = b.dataset.id; if (!c) return;
    if (act === 'assign') c.assigned = c.assigned.includes(id) ? c.assigned.filter(x => x !== id) : [...c.assigned, id];
    else { W().db.library = lib().filter(v => v.id !== id); W().db.clients.forEach(k => { if (Array.isArray(k.assigned)) k.assigned = k.assigned.filter(x => x !== id); }); W().toast('Video removed'); }
    W().save(); return W().render();
  }
  const c = ensure(W().current); if (!c) return;
  if (act === 'rate') { draft[b.dataset.k] = +b.dataset.v; b.parentElement.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === b))); return; }
  if (act === 'recheck') { const d = c.checkins.find(x => x.d === W().today()); draft = d ? { sleep: d.sleep, energy: d.energy, sore: d.sore, x: d.x } : {}; editing = true; return swap('xCheck', checkinCard(c)); }
  if (act === 'savecheck') {
    if (!draft.sleep || !draft.energy || !draft.sore) return W().toast('Rate all three first');
    const note = document.getElementById('xNote'), t = W().today();
    c.checkins = c.checkins.filter(x => x.d !== t).concat({ d: t, sleep: draft.sleep, energy: draft.energy, sore: draft.sore, x: note ? note.value.trim() : '' });
    draft = {}; editing = false; W().save(); swap('xCheck', checkinCard(c)); return W().toast('Check in saved');
  }
});
document.addEventListener('change', e => {
  const i = e.target.closest('input[data-habit]'); if (!i) return;
  const c = ensure(W().current); if (!c) return;
  const t = W().today(), set = new Set(c.habits[t] || []);
  if (i.checked) set.add(i.dataset.habit); else set.delete(i.dataset.habit);
  c.habits[t] = [...set]; W().save(); swap('xHabits', habitsCard(c));
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-x]'); if (!f) return;
  e.preventDefault(); if (!f.reportValidity()) return;
  const val = id => { const el = f.querySelector('#' + id); return el ? el.value.trim() : ''; }, k = f.dataset.x, t = W().today();
  if (k === 'msg') { const c = ensure(W().current); if (!c) return; c.msgs.push({ d: t, x: val('xMsgText') }); W().save(); W().render(); return W().toast('Posted for your coach'); }
  if (k === 'reply') { const c = ensure(W().coachClient); if (!c) return; c.notes.push({ d: t, x: val('xReply') }); W().save(); W().render(); return W().toast('Reply posted as a coach note'); }
  if (k === 'video') {
    const url = val('xvU'); if (url && !/^https?:\/\//i.test(url)) return W().toast('Use a full link that starts with https://');
    lib().push({ id: 'v' + Date.now(), t: val('xvT'), cat: val('xvC'), coach: val('xvW'), min: val('xvM') ? +val('xvM') : null, level: val('xvL'), img: val('xvI'), url });
    W().save(); W().render(); return W().toast('Video added');
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const s = e.target.closest && e.target.closest('#xShots'); if (!s) return;
  e.preventDefault(); s.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * s.clientWidth * .8 });
});
document.addEventListener('DOMContentLoaded', () => { document.querySelectorAll('a[data-book]').forEach(a => { const u = bookUrl(a.dataset.book); if (u) a.href = u; }); mountMindbodyWidgets(); });

window.WLX = {
  CONFIG,
  tabs: [['coaches', 'Coaches']],
  views: { library: libraryView, coaches: coachesView, progress: progressView },
  tools: [['checkins', 'Check ins and messages'], ['library', 'Video library']],
  toolViews: { checkins: checkinsTool, library: libraryTool },
  banners: BANNERS,
  cards: { checkin: checkinCard, habits: habitsCard, miles: milestonesCard, coach: coachCard, homework: homeworkCard, booking: bookingPanel },
  ready, ensure, bookBtn, coachOf,
  after
};
})();
