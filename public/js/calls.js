/* W Legends client portal: video calls with the AI version of each coach.
   LemonSlice renders and voices the coach in a Daily room, the same way Bam Bam runs the intake (js/bambam.js).
   The coach sets each avatar's agent ID under More, Coach video calls. The LemonSlice key stays on the server.
   Loads after js/shell.js. */
(() => {
'use strict';
const W = () => window.WL, X = () => window.WLX, $id = id => document.getElementById(id), esc = v => W().esc(v);
const DAILY = 'https://unpkg.com/@daily-co/daily-js@0.85.0', MAX = 15;
const api = (p, o = {}) => fetch('/api/' + p, { cache: 'no-store', credentials: 'same-origin', ...o, headers: { 'content-type': 'application/json', ...(o.headers || {}) } });
const LIST = [{ id: 'christian', name: 'Christian Castano', img: 'media/coach-christian.jpg', focus: 'Hypertrophy and functional strength' }, { id: 'matt', name: 'Matt Tralli', img: 'media/coach-matt.jpg', focus: 'Hybrid performance' }, { id: 'bambam', name: 'Bam Bam', img: 'media/bambam-wave.webp', focus: 'The W Legends AI coach, any time', ai: true }];
const first = n => String(n || '').split(/\s+/)[0];
/** The coaches a client can call, their own coach first. */
function coaches(c) {
  const cfg = (W().db.calls || {}), mine = c && c.trainer ? first(c.trainer).toLowerCase() : 'christian';
  return LIST.map(k => ({ ...k, first: k.ai ? k.name : first(k.name), ready: !!(cfg[k.id] && cfg[k.id].agent), mine: k.id === mine })).sort((a, b) => (b.mine - a.mine) || (!!a.ai - !!b.ai));
}
let call = null, endT = 0, who = null, micOn = true;
function loadDaily() {
  if (window.Daily || window.DailyIframe) return Promise.resolve(window.Daily || window.DailyIframe);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = DAILY; s.crossOrigin = 'anonymous'; s.onload = () => res(window.Daily || window.DailyIframe); s.onerror = () => rej(new Error('The video call could not load. Check your connection and try again.')); document.head.appendChild(s); });
}
function box() {
  let b = $id('wlCall'); if (b) return b;
  b = document.createElement('div'); b.id = 'wlCall'; b.className = 'wl-call'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', 'Video call');
  document.body.appendChild(b); return b;
}
function paint(state, msg) {
  const b = box(), k = who;
  b.innerHTML = `<div class="wl-call-in"><div class="wl-call-v"><img class="wl-call-ph" src="${esc(k.img)}" alt=""><video id="wlCallV" playsinline autoplay muted></video><audio id="wlCallA" autoplay></audio>
    <div class="wl-call-top"><strong class="disp">${esc(k.name)}</strong><span id="wlCallS">${esc(msg || '')}</span></div></div>
    <div class="wl-call-b">${state === 'live' ? `<button class="btn ghost" type="button" data-wc="mic" aria-pressed="${!micOn}">${micOn ? 'Mute' : 'Unmute'}</button>` : ''}<button class="btn" type="button" data-wc="end">${state === 'ended' ? 'Close' : 'End call'}</button></div></div>`;
  document.body.classList.add('wl-calling');
}
const status = t => { const s = $id('wlCallS'); if (s) s.textContent = t; };
async function start(id) {
  const c = W().current; if (!c || call) return;
  who = LIST.find(k => k.id === id); if (!who) return; micOn = true; paint('joining', 'Connecting');
  try {
    const [Daily, r] = await Promise.all([loadDaily(), api('call/room', { method: 'POST', body: JSON.stringify({ coach: id }) })]);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.room_url) throw new Error(j.error || 'Could not start the call. Try again.');
    call = Daily.createCallObject({ audioSource: true, videoSource: false });
    call.on('track-started', e => {
      if (!e || !e.participant || e.participant.local || !e.track) return;
      if (e.track.kind === 'video') { const v = $id('wlCallV'); if (v) { v.srcObject = new MediaStream([e.track]); v.play().catch(() => {}); v.classList.add('on'); } }
      if (e.track.kind === 'audio') { const a = $id('wlCallA'); if (a) { a.srcObject = new MediaStream([e.track]); a.play().catch(() => status('Tap the screen to hear ' + who.name.split(' ')[0])); } }
    }).on('app-message', e => { const d = e && e.data; if (!d || typeof d !== 'object') return;
      if (d.type === 'bot_ready') { paint('live', 'Live'); send(intro(c)); }
      else if (d.type === 'idle_timeout') ended('The call ended after a quiet stretch.');
      else if ((d.type === 'daily_error' || d.type === 'video_generation_error') && d.fatal !== false) ended('Something went wrong on the call. Try again.');
    }).on('participant-left', e => { if (e && e.participant && !e.participant.local) ended(who.name.split(' ')[0] + ' left the call.'); })
      .on('camera-error', () => status('Your microphone is blocked. Allow it for this site and call again.'))
      .on('error', () => ended('The call dropped.'));
    await call.join(j.token ? { url: j.room_url, token: j.token } : { url: j.room_url });
    status('Joining'); clearTimeout(endT); endT = setTimeout(() => ended('That is the ' + MAX + ' minute limit. Call again anytime.'), MAX * 60e3);
  } catch (e) { teardown(); paint('ended', e.message || 'Could not start the call.'); }
}
/** What the coach avatar hears first, so it knows who is calling and what they are on today. */
function intro(c) {
  const p = c.program && c.program.published ? c.program : null, n = window.WLNX ? window.WLNX.nutri(c) : null;
  const bits = [`Hi ${who.ai ? who.name : who.name.split(' ')[0]}, it's ${first(c.name)}.`];
  if (p) bits.push(`I'm on ${p.name}.`);
  const last = (c.workouts || []).slice().sort((a, b) => a.d < b.d ? 1 : -1)[0]; if (last) bits.push(`My last session was ${last.t}.`);
  if (n && n.plan) bits.push(`My targets are ${Math.round(n.plan.kcal)} calories and ${Math.round(n.plan.p)} grams of protein.`);
  if (c.intake && c.intake.injuries && c.intake.injuries.length) bits.push(`Heads up, I have ${c.intake.injuries.join(' and ').toLowerCase()} history.`);
  return bits.join(' ');
}
function send(text) { if (!call) return; try { call.sendAppMessage({ event: 'chat-msg', message: text, name: first(W().current && W().current.name) || 'Client' }, '*'); } catch (e) {} }
function teardown() {
  clearTimeout(endT); if (!call) return; const c = call; call = null;
  try { c.sendAppMessage({ event: 'force-end' }, '*'); } catch (e) {}
  setTimeout(() => { try { c.leave().finally(() => c.destroy()); } catch (e) { try { c.destroy(); } catch (e2) {} } }, 300);
}
function ended(msg) { if (!call) return; teardown(); paint('ended', msg); }
function close() { teardown(); const b = $id('wlCall'); if (b) b.remove(); document.body.classList.remove('wl-calling'); }
document.addEventListener('click', e => {
  const s = e.target.closest('[data-call]'); if (s) { e.preventDefault(); return start(s.dataset.call); }
  const b = e.target.closest('[data-wc]'); if (!b) return;
  if (b.dataset.wc === 'end') return close();
  if (b.dataset.wc === 'mic' && call) { micOn = !micOn; call.setLocalAudio(micOn); b.textContent = micOn ? 'Mute' : 'Unmute'; b.setAttribute('aria-pressed', String(!micOn)); }
  const a = $id('wlCallA'); if (a && a.paused && a.srcObject) a.play().catch(() => {});
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $id('wlCall')) close(); });
addEventListener('pagehide', teardown);

/* ---------- the coach's settings: which LemonSlice agent is each coach ---------- */
function settingsTool() {
  const cfg = W().db.calls || {};
  return `<form class="card" data-wcf style="max-width:620px"><h3>Coach video calls</h3><p class="soft small" style="margin:6px 0 16px">Clients tap the phone on their bottom bar and pick a coach. Paste each coach's LemonSlice agent ID here. It starts with agent_ and it's in the address bar when you open that avatar on lemonslice.com. Leave one empty to switch that call off. Bam Bam's intake avatar only asks the sign up questions, so give him his own separate avatar for calls.</p>
    ${LIST.map(k => `<div class="field"><label for="wc_${k.id}">${esc(k.name)}, agent ID</label><input id="wc_${k.id}" value="${esc((cfg[k.id] || {}).agent || '')}" placeholder="agent_..." pattern="agent_[A-Za-z0-9]+" autocomplete="off" spellcheck="false"></div>`).join('')}
    <button class="btn" type="submit">Save</button></form>`;
}
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-wcf]'); if (!f) return; e.preventDefault(); if (!f.reportValidity()) return;
  const db = W().db; db.calls = db.calls || {};
  LIST.forEach(k => { const v = f.querySelector('#wc_' + k.id).value.trim(); if (v) db.calls[k.id] = { agent: v }; else delete db.calls[k.id]; });
  W().save(); W().render(); W().toast('Saved. Clients can call now.');
});
X().tools.push(['calls', 'Coach video calls']);
X().toolViews.calls = () => settingsTool();
window.WLCALL = { coaches, start, MAX };
})();
