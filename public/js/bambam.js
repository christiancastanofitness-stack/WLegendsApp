/* W Legends client portal: the live consultation with Bam Bam.
   After a new client gives their basics, they pick a live consultation or the form. Live, Bam Bam is a LemonSlice avatar
   in a Daily video room: he talks, listens and asks the intake questions. Claude reads the conversation on the server and
   fills in the answers on screen as they go. When the call ends with every required answer logged, the client goes
   straight to the last step (password and consent) with a summary of what Bam Bam logged. Anything he missed opens
   only the form step that holds it. Server only. Loads after js/plan.js. */
(() => {
'use strict';
const W = () => window.WL, $id = id => document.getElementById(id), esc = v => W().esc(v), first = n => W().first(n);
const api = (p, o = {}) => fetch('/api/' + p, { cache: 'no-store', credentials: 'same-origin', ...o, headers: { 'content-type': 'application/json', ...(o.headers || {}) } });
const DAILY = 'https://unpkg.com/@daily-co/daily-js@0.85.0';
const MAX_MINUTES = 15;

/* ---------- the fields Bam Bam fills, in the order the form shows them ---------- */
const SECS = ['Goals', 'Health screen', 'Lifestyle', 'Training'];
const F = [
  ['goal', 0, 'Main goal'], ['success', 0, 'A win in 12 weeks'], ['event', 0, 'Event'], ['why', 0, 'Why now'],
  ['pq0', 1, 'Heart condition or blood pressure'], ['pq1', 1, 'Chest pain'], ['pq2', 1, 'Dizziness or fainting'], ['pq3', 1, 'Other chronic condition'], ['pq4', 1, 'Prescribed medication'], ['pq5', 1, 'Supervised activity only'],
  ['injuries', 1, 'Pain or injuries'], ['meds', 1, 'Medications or supplements'], ['nhealth', 1, 'Nutrition health screen'],
  ['sleep', 2, 'Sleep'], ['stress', 2, 'Stress'], ['work', 2, 'Work day'], ['food', 2, 'Eating'], ['alcohol', 2, 'Drinks a week'], ['water', 2, 'Water a day'],
  ['diet', 2, 'Eating style'], ['allergies', 2, 'Food allergies'], ['dislikes', 2, 'Foods you won\'t eat'],
  ['exp', 3, 'Training experience'], ['days', 3, 'Days a week'], ['times', 3, 'Best time to train'], ['likes', 3, 'Loves and hates']
];

/* answers the client must give before the profile can be made; the rest are optional and default to empty */
const NEED = ['goal', 'success', 'pq0', 'pq1', 'pq2', 'pq3', 'pq4', 'pq5', 'injuries', 'nhealth', 'sleep', 'stress', 'work', 'food', 'diet', 'exp', 'days', 'times'];
const OPTIONAL = ['event', 'why', 'meds', 'alcohol', 'water', 'likes', 'injNote', 'dislikes'];
const STEP = [1, 2, 3, 4]; // section index to intake step
const missing = () => F.filter(f => NEED.includes(f[0]) && !got[f[0]]);
/* the question for each answer, word for word as in Bam Bam's prompt, used to pull him back when a call drifts */
const PARQ_Q = 'Quick health check. Do any of these apply to you: a heart condition or high blood pressure, chest pain, dizziness or blacking out in the last year, another chronic condition like diabetes, prescription meds for a chronic condition, or a doctor saying only supervised exercise? Tell me which, or none.';
const ASK = { goal: 'What is the main goal: stronger, more muscle, losing body fat, hybrid like HYROX, or feeling better and moving well?', success: 'Twelve weeks from now, what does a win look like?',
  pq0: PARQ_Q, pq1: PARQ_Q, pq2: PARQ_Q, pq3: PARQ_Q, pq4: PARQ_Q, pq5: PARQ_Q, injuries: 'Any pain or injuries right now or in the past, and any medications your coach should know about?',
  nhealth: 'For your nutrition plan, do any of these apply: pregnant or breastfeeding, diabetes, kidney disease, a history of an eating disorder, a GLP-1 like Ozempic, or a medical diet? Which, or none.',
  sleep: 'How many hours do you sleep, and how stressed are you most weeks on a scale of one to ten?', stress: 'How stressed are you most weeks, one to ten?',
  work: 'Is your work day mostly sitting, on your feet, or a mix? And do you mostly cook, eat out, or a mix?', food: 'Do you mostly cook, eat out, or a mix?',
  diet: 'Do you eat everything, or are you pescatarian, vegetarian or vegan? Any allergies or foods you will not eat?', exp: 'How long have you been training: new, one to three years, or more than three?',
  days: 'How many days a week can you commit to, and do you train early morning, midday or evening?', times: 'Early morning, midday or evening?' };
let stall = 0, nudgedAt = 0;
/* two answers in a row that fill nothing in means the call has drifted: tell Bam Bam the exact next question */
function steer() {
  const m = missing()[0]; if (!call || !m) { stall = 0; return; }
  if (++stall < 2 || Date.now() - nudgedAt < 20e3) return;
  stall = 0; nudgedAt = Date.now();
  send(`[APP] You drifted from the intake. Do not answer or discuss anything else. Say "Let's keep moving." and then ask exactly: ${ASK[m[0]] || m[2]}`, true);
}

/* ---------- styles, kept with the feature ---------- */
const css = `
#intakeWrap.bb-on .x-intake{display:block}#intakeWrap.bb-on .x-intake-photo{display:none}#intakeWrap.bb-on #intake{max-width:1200px}
.bb-pick{display:grid;gap:22px}
.bb-hero{display:grid;grid-template-columns:120px minmax(0,1fr);gap:18px;align-items:end}
.bb-hero img{width:120px;height:auto;display:block}
.bb-bubble{position:relative;background:#fff;color:#080808;border-radius:30px;padding:20px 24px;font-family:Anton,Impact,sans-serif;font-style:italic;text-transform:uppercase;font-size:clamp(20px,2.2vw,28px);line-height:1.12;letter-spacing:.015em;text-wrap:balance}
.bb-bubble small{display:block;font-size:.62em;color:#5a5a5a;margin-bottom:6px;letter-spacing:.03em}
.bb-modes{display:grid;gap:12px}
.bb-mode{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 16px;align-items:center;text-align:left;padding:22px 24px;border:1.5px solid #4a4a4a;border-radius:26px;background:transparent;color:var(--ink);cursor:pointer;font:inherit}
.bb-mode:hover{border-color:#fff;background:#141414}
.bb-mode.main{background:#fff;color:#080808;border-color:#fff}.bb-mode.main:hover{background:#ececec}
.bb-mode svg{grid-row:span 2;width:40px;height:40px}
.bb-mode b{font-family:Anton,Impact,sans-serif;font-style:italic;font-weight:400;text-transform:uppercase;font-size:clamp(21px,2.3vw,27px);line-height:1.05}
.bb-mode span{font-size:14px;opacity:.75}
.bb-live-tag{display:inline-flex;align-items:center;gap:6px;margin-left:8px;padding:2px 10px;border-radius:999px;background:#080808;color:#fff;font:700 11px/1.6 Inter,sans-serif;letter-spacing:.14em;vertical-align:middle;font-style:normal}
.bb-live-tag::before,.bb-dot{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;animation:bbBlink 1.2s infinite}
@keyframes bbBlink{50%{opacity:.25}}
.bb-sum{border:1.5px solid #4a4a4a;border-radius:26px;padding:20px 22px;margin:4px 0 26px}
.bb-sum h3{margin:0 0 4px}.bb-sum .bb-r{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:12px;padding:7px 0;border-top:1px solid #262626;font-size:14px}
.bb-sum .bb-r span:first-child{opacity:.65}.bb-sum details{margin-top:10px}.bb-sum summary{cursor:pointer;font-weight:700}
.bb-fix{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.bb-fix button{padding:8px 14px;border-radius:999px;border:1.5px solid #4a4a4a;background:transparent;color:var(--ink);font:inherit;font-size:14px;cursor:pointer}.bb-fix button:hover{border-color:#fff}
.bb-miss{border-left:3px solid #fff;padding:10px 16px;margin:0 0 20px;font-size:15px}
.bb-room{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(20px,3.5vw,48px);align-items:start}
.bb-stage{position:sticky;top:12px}
.bb-screen{position:relative;aspect-ratio:2/3;max-height:74vh;margin:0 auto;border-radius:30px;overflow:hidden;background:#080808 url(media/bambam-stage.webp) 40% 60%/cover no-repeat;box-shadow:inset 0 0 0 1px #2a2a2a}
.bb-screen video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .5s}
.bb-screen video.on{opacity:1}
.bb-wait{position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:14px;text-align:center;padding:24px;background:rgba(8,8,8,.45)}
.bb-wait img{width:52%;max-width:240px;animation:bbBob 2.4s ease-in-out infinite}
@keyframes bbBob{50%{transform:translateY(-4%)}}
.bb-wait p{font-family:Anton,Impact,sans-serif;font-style:italic;text-transform:uppercase;font-size:22px}
.bb-pill{display:flex;justify-content:center;align-items:center;gap:10px;margin:12px auto 0;width:fit-content;min-height:38px;padding:0 18px;border:1px solid #3a3a3a;border-radius:999px;font-family:Anton,Impact,sans-serif;font-style:italic;font-size:17px;letter-spacing:.06em;text-transform:uppercase}
.bb-ctrls{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin-top:12px}
.bb-ctrls .btn{border-radius:999px}
.bb-you{margin:12px 0 0 auto;width:fit-content;max-width:90%;padding:12px 18px;border:1.5px solid #4a4a4a;border-radius:24px 24px 8px 24px;font-size:16px}
.bb-you b{display:block;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--soft);margin-bottom:2px}
.bb-type{display:flex;gap:8px;margin-top:14px}
.bb-type input{flex:1;min-height:48px;padding:0 18px;border-radius:999px}
.bb-type .btn{border-radius:999px}
.bb-note{margin-top:12px;padding:12px 16px;border:1px solid #3a3a3a;border-radius:16px;font-size:14px;color:var(--soft)}
.bb-log{margin-top:22px;border-top:2px solid #fff}
.bb-log summary{display:flex;justify-content:space-between;align-items:center;min-height:50px;cursor:pointer;list-style:none;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase}
.bb-log summary::-webkit-details-marker{display:none}
.bb-log summary span{color:var(--soft);font-weight:500}
.bb-prog{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:4px 0 8px}
.bb-prog div{font-size:11px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:#6d6d6d}.bb-prog div.on{color:#fff}
.bb-prog i{display:block;height:4px;background:#262626;border-radius:2px;margin-bottom:6px;overflow:hidden}.bb-prog i b{display:block;height:100%;background:#fff;transition:width .4s}
.bb-r{display:grid;grid-template-columns:minmax(0,150px) minmax(0,1fr);gap:4px 14px;padding:10px 0;border-top:1px solid var(--line);font-size:15px}
.bb-r span:first-child{font-size:13px;color:var(--soft)}
.bb-r.new{animation:bbIn .5s ease-out}@keyframes bbIn{from{opacity:0;transform:translateY(6px)}}
.bb-chat{display:grid;gap:8px;max-height:260px;overflow-y:auto;padding:6px 2px}
.bb-chat p{max-width:88%;padding:8px 14px;border-radius:18px;font-size:14px;line-height:1.45}
.bb-chat .b{background:#1c1c1c;justify-self:start;border-bottom-left-radius:6px}.bb-chat .y{border:1px solid #3a3a3a;justify-self:end;border-bottom-right-radius:6px}
@media(max-width:860px){.bb-room{grid-template-columns:1fr}.bb-stage{position:static}.bb-screen{max-height:52vh}.bb-r{grid-template-columns:1fr}.bb-hero{grid-template-columns:84px minmax(0,1fr)}.bb-hero img{width:84px}}
@media(prefers-reduced-motion:reduce){.bb-wait img,.bb-live-tag::before,.bb-dot,.bb-r.new{animation:none}}`;
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));

/* ---------- state ---------- */
let call = null, session = null, chat = [], got = {}, fresh = '', state = 'idle', micOn = true, reading = false, again = false, readT = 0, endT = 0, autoT = 0, fail = '';
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const PILL = { joining: 'Bam Bam is on his way', speaking: 'Bam Bam is talking', listening: 'Listening', idle: 'Bam Bam', ended: 'Call ended' };

/* ---------- step one: live or the form ---------- */
let enabled = false, finishing = false;
fetch('/api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(h => { enabled = !!(h && h.bambam); }).catch(() => {});
function chooser() {
  if (!W().onServer() || !enabled) return false;
  const iq = W().iq, f = first(iq.name);
  $id('intake').innerHTML = `<div class="bb-pick">
    <div class="bb-hero"><img src="media/bambam-wave.webp" alt="Bam Bam waving"><p class="bb-bubble"><small>Bam Bam</small>Nice to meet you, ${esc(f)}. Want to talk it through with me live, or fill it out on your own?</p></div>
    <div class="bb-modes">
      <button class="bb-mode main" type="button" id="bbLive">${MIC}<b>Start your live consultation with Bam Bam<span class="bb-live-tag">Live</span></b><span>A real video conversation. He asks, you talk, and you go straight into the app. Nothing to type. About 3 minutes.</span></button>
      <button class="bb-mode" type="button" id="bbForm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg><b>Fill it out on your own</b><span>The same questions as a quick form. Type at your own pace.</span></button>
    </div>
    <p class="small soft">Your coach can see everything Bam Bam logged. The live consultation uses your microphone.</p></div>`;
  $id('bbLive').addEventListener('click', start);
  $id('bbForm').addEventListener('click', () => { W().iq.mode = 'form'; W().intakeStep(1); });
  return true;
}

/* ---------- the live room ---------- */
function shell() {
  $id('intakeWrap').classList.add('bb-on');
  $id('intake').innerHTML = `<div class="bb-room">
    <div class="bb-stage">
      <div class="bb-screen"><video id="bbVideo" playsinline autoplay muted aria-label="Bam Bam, live"></video><audio id="bbAudio" autoplay></audio>
        <div class="bb-wait" id="bbWait"><img src="media/bambam-wave.webp" alt=""><p>Bam Bam is on his way</p></div></div>
      <p class="bb-pill" aria-live="polite"><span class="bb-dot" aria-hidden="true"></span><span id="bbPill">Bam Bam is on his way</span></p>
      <div class="bb-ctrls"><button class="btn ghost" type="button" id="bbMic" aria-pressed="false">Mute my mic</button><button class="btn" type="button" id="bbDone">I'm done</button></div>
    </div>
    <div>
      <p class="bb-bubble" id="bbSays"><small>Bam Bam</small>Hang tight, I'm joining the call.</p>
      <div class="bb-you" id="bbYou" hidden><b>You</b><span></span></div>
      <form class="bb-type" id="bbType"><input aria-label="Type a message to Bam Bam" placeholder="Or type to Bam Bam" autocomplete="off"><button class="btn" type="submit">Send</button></form>
      <p class="bb-note" id="bbNote" hidden></p>
      <details class="bb-log" open><summary>Your answers <span id="bbCount"></span></summary><div class="bb-prog" id="bbProg"></div><div id="bbRows"></div></details>
      <details class="bb-log"><summary>Conversation <span id="bbChatN"></span></summary><div class="bb-chat" id="bbChat"></div></details>
    </div></div>`;
  $id('cancelIntake').textContent = 'Leave';
  $id('bbMic').addEventListener('click', toggleMic);
  $id('bbDone').addEventListener('click', () => finish(true));
  $id('bbType').addEventListener('submit', e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); if (!v) return; i.value = ''; say(v); });
  paintLog(); paintChat();
}
function setState(s) { state = s; const p = $id('bbPill'); if (p) p.textContent = PILL[s] || 'Bam Bam'; }
function note(t) { const n = $id('bbNote'); if (n) { n.textContent = t; n.hidden = !t; } }
function loadDaily() {
  if (window.Daily || window.DailyIframe) return Promise.resolve(window.Daily || window.DailyIframe);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = DAILY; s.crossOrigin = 'anonymous'; s.onload = () => res(window.Daily || window.DailyIframe); s.onerror = () => rej(new Error('The video call could not load. Check your connection and try again.')); document.head.appendChild(s); });
}
async function start() {
  const btn = $id('bbLive'); if (btn) btn.disabled = true;
  chat = []; got = {}; fail = ''; micOn = true; stall = 0; nudgedAt = 0; shell(); setState('joining');
  try {
    const [Daily, r] = await Promise.all([loadDaily(), api('bambam/room', { method: 'POST', body: '{}' })]);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.room_url) throw new Error(j.error || 'Could not start the consultation. Try again.');
    if (!Daily) throw new Error('The video call could not load. Check your connection and try again.');
    session = j.session_id;
    call = Daily.createCallObject({ audioSource: true, videoSource: false });
    call.on('track-started', onTrack).on('app-message', onMessage).on('active-speaker-change', onSpeaker)
      .on('participant-left', e => { if (e && e.participant && !e.participant.local) ended('Bam Bam left the call.'); })
      .on('camera-error', () => { note('Your microphone is blocked. Allow it for this site and start again, or type to Bam Bam below.'); })
      .on('error', () => ended('The call dropped. Your answers so far are saved below.'));
    await call.join(j.token ? { url: j.room_url, token: j.token } : { url: j.room_url });
    clearTimeout(endT); endT = setTimeout(() => finish(true, 'That was a long one. Fill in what Bam Bam didn\'t get to.'), MAX_MINUTES * 60e3);
  } catch (e) {
    teardown(); setState('ended'); const m = $id('bbMic'); if (m) m.hidden = true;
    $id('bbSays').innerHTML = '<small>Bam Bam</small>' + esc(e.message || 'Could not start the consultation.');
    $id('bbWait').querySelector('p').textContent = 'Not this time';
    note('You can fill it out on your own instead.');
    const d = $id('bbDone'), n = d.cloneNode(false); n.textContent = 'Fill it out on my own'; d.replaceWith(n);
    n.addEventListener('click', () => { W().iq.mode = 'form'; W().intakeStep(1); });
  }
}
function onTrack(e) {
  if (!e || !e.participant || e.participant.local || !e.track) return;
  if (e.track.kind === 'video') { const v = $id('bbVideo'); if (v) { v.srcObject = new MediaStream([e.track]); v.play().catch(() => {}); v.classList.add('on'); const w = $id('bbWait'); if (w) w.hidden = true; } }
  if (e.track.kind === 'audio') { const a = $id('bbAudio'); if (a) { a.srcObject = new MediaStream([e.track]); a.play().catch(() => note('Tap anywhere on the page to hear Bam Bam.')); } }
}
function onSpeaker(e) {
  if (!call || !e || !e.activeSpeaker) return; const local = call.participants().local, me = local && e.activeSpeaker.peerId === local.session_id;
  setState(me ? 'listening' : 'speaking'); if (me) clearTimeout(autoT);
}
/* once every required answer is in and Bam Bam wraps up, end the call by itself */
const WRAP = /all set|that'?s (everything|all i need)|we'?re (done|good)|you'?re (done|all set)|see you|tap .*(done|check)/i;
function maybeWrap(text) {
  clearTimeout(autoT); if (!call || missing().length) return;
  const all = F.every(f => got[f[0]]);
  if (all || WRAP.test(text)) autoT = setTimeout(() => { if (call && !missing().length) finish(true); }, all && !WRAP.test(text) ? 9000 : 6000);
}
function onMessage(e) {
  const d = e && e.data; if (!d || typeof d !== 'object') return;
  if (d.type === 'bot_ready') {
    setState('speaking'); const iq = W().iq;
    send(`Hi Bam Bam, I'm ${first(iq.name)}. I'm ready to start my W Legends intake.`, true);
  } else if (d.type === 'agent_transcription' && d.transcription) {
    add('bam', String(d.transcription)); const s = $id('bbSays'); if (s) s.innerHTML = '<small>Bam Bam</small>' + esc(d.transcription);
    if (reading || readT) { const t = String(d.transcription); setTimeout(() => maybeWrap(t), 2500); } else maybeWrap(String(d.transcription));
  } else if (d.type === 'user_transcription' && d.transcription) {
    if (/^\s*(\[APP\]|Hi Bam Bam, I'm)/.test(d.transcription)) return; /* the app's own messages, not the client */
    clearTimeout(autoT); add('you', String(d.transcription)); const y = $id('bbYou'); if (y) { y.hidden = false; y.querySelector('span').textContent = d.transcription; }
    scheduleRead();
  } else if (d.type === 'idle_timeout') ended('Bam Bam timed out after a quiet stretch. Your answers so far are saved below.');
  else if (d.type === 'daily_error' || d.type === 'video_generation_error') { if (d.fatal !== false) ended('Something went wrong on Bam Bam\'s side. Your answers so far are saved below.'); }
}
function send(text, hidden) { if (!call) return; try { call.sendAppMessage({ event: 'chat-msg', message: text, name: first(W().iq.name) || 'Client' }, '*'); } catch (e) {} if (!hidden) { add('you', text); scheduleRead(); } }
const say = t => send(t, false);
function toggleMic() { if (!call) return; micOn = !micOn; call.setLocalAudio(micOn); const b = $id('bbMic'); b.textContent = micOn ? 'Mute my mic' : 'Unmute my mic'; b.setAttribute('aria-pressed', String(!micOn)); }
function add(who, text) { chat.push({ who, text: text.slice(0, 1000) }); if (chat.length > 200) chat = chat.slice(-200); paintChat(); }
function paintChat() { const c = $id('bbChat'); if (!c) return; c.innerHTML = chat.map(m => `<p class="${m.who === 'bam' ? 'b' : 'y'}">${esc(m.text)}</p>`).join(''); c.scrollTop = c.scrollHeight; const n = $id('bbChatN'); if (n) n.textContent = chat.length + (chat.length === 1 ? ' message' : ' messages'); }

/* ---------- Claude reads the conversation into answers ---------- */
function scheduleRead() { clearTimeout(readT); readT = setTimeout(() => { readT = 0; read(); }, 1200); }
async function read() {
  if (reading) { again = true; return; }
  reading = true;
  try {
    const r = await api('bambam/extract', { method: 'POST', body: JSON.stringify({ transcript: chat, name: first(W().iq.name) }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.answers) { merge(j.answers); if (fresh) stall = 0; else steer(); }
  } catch (e) {}
  reading = false; if (again) { again = false; read(); }
}
function merge(a) {
  const iq = W().iq; fresh = '';
  for (const [k, v] of Object.entries(a)) {
    if (k === 'parq') { iq.parq = iq.parq || [0, 0, 0, 0, 0, 0]; for (const [i, x] of Object.entries(v)) { iq.parq[+i] = x ? 1 : 0; if (!got['pq' + i]) fresh = 'pq' + i; got['pq' + i] = 1; } continue; }
    if (k === 'injNote') { iq.injNote = v; continue; }
    if (k === 'injuries' || k === 'allergies' || k === 'nhealth') { iq[k] = v; if (k === 'nhealth') iq.nscreen = 1; if (!got[k]) fresh = k; got[k] = 1; continue; }
    if (iq[k] !== v || !got[k]) { if (!got[k]) fresh = k; iq[k] = v; got[k] = 1; }
  }
  paintLog();
}
function shown(k) {
  const iq = W().iq;
  if (k.startsWith('pq')) return (iq.parq || [])[+k.slice(2)] ? 'Yes' : 'No';
  if (k === 'goal') return ((W().GOALS || []).find(g => g[0] === iq.goal) || [])[1] || iq.goal;
  if (k === 'injuries') return [(iq.injuries || []).join(', '), iq.injNote].filter(Boolean).join('. ') || 'None';
  const NQ = (window.WLX && window.WLX.NQ) || { ALLERGENS: [], HEALTH: [] }, label = (list, x) => (list.find(a => a[0] === x) || [, x])[1];
  if (k === 'allergies') return (iq.allergies || []).map(x => label(NQ.ALLERGENS, x)).join(', ') || 'None';
  if (k === 'nhealth') return (iq.nhealth || []).map(x => label(NQ.HEALTH, x)).join(', ') || 'None of these';
  if (k === 'diet') return { none: 'No restrictions', pescatarian: 'Pescatarian', vegetarian: 'Vegetarian', vegan: 'Vegan' }[iq.diet] || iq.diet;
  const units = { sleep: ' hours a night', stress: ' out of 10', alcohol: ' a week', water: ' glasses', days: ' days' };
  return iq[k] === '' ? 'None' : String(iq[k]) + (units[k] || '');
}
function paintLog() {
  const rows = $id('bbRows'); if (!rows) return;
  let h = '', sec = -1;
  for (const [k, s, label] of F) { if (!got[k]) continue; if (s !== sec) { sec = s; h += `<p class="small soft" style="margin:14px 0 4px;font-weight:700;letter-spacing:.16em;text-transform:uppercase">${SECS[s]}</p>`; } h += `<div class="bb-r${k === fresh ? ' new' : ''}"><span>${esc(label)}</span><span>${esc(shown(k))}</span></div>`; }
  rows.innerHTML = h || '<p class="small soft" style="padding:10px 0">Your answers show up here as Bam Bam logs them.</p>';
  const n = F.filter(f => got[f[0]]).length; $id('bbCount').textContent = n + ' of ' + F.length + ' logged';
  $id('bbProg').innerHTML = SECS.map((s, i) => { const fs = F.filter(f => f[1] === i), d = fs.filter(f => got[f[0]]).length; return `<div class="${d ? 'on' : ''}"><i><b style="width:${d / fs.length * 100}%"></b></i>${s}</div>`; }).join('');
  const b = $id('bbDone'); if (b && !b.disabled) b.textContent = missing().length ? 'I\'m done' : 'All set, finish';
}

/* ---------- ending ---------- */
function teardown() {
  clearTimeout(endT); clearTimeout(readT); clearTimeout(autoT); readT = 0;
  if (!call) return; const c = call; call = null;
  try { c.sendAppMessage({ event: 'force-end' }, '*'); } catch (e) {}
  setTimeout(() => { try { c.leave().finally(() => c.destroy()); } catch (e) { try { c.destroy(); } catch (e2) {} } }, 300);
}
function ended(msg) { if (!call) return; teardown(); setState('ended'); note(msg + ' Tap "I\'m done" to finish. You only fill in what he didn\'t get to.'); }
async function finish(read1, msg) {
  if (finishing) return; finishing = true;
  if (call) { teardown(); }
  const b = $id('bbDone'); if (b) { b.disabled = true; b.textContent = 'Saving your answers'; }
  if (read1 && chat.some(m => m.who === 'you')) { while (reading) await new Promise(r => setTimeout(r, 200)); await read(); }
  finishing = false;
  const iq = W().iq; iq.mode = 'live'; iq.consultation = chat.slice(); iq.lemonsliceSession = session || '';
  for (const k of OPTIONAL) if (iq[k] == null) iq[k] = '';
  const miss = missing();
  /* every answer in: the account was set up on the first step, so make the profile and go straight in */
  if (!miss.length) { iq.consent = { ...iq.consent, voice: 0, photos: 0 }; return W().createProfile().then(ok => { if (!ok) W().intakeStep(5); }); }
  W().toast(msg || (miss.length === 1 ? 'Bam Bam missed one answer. Fill it in and you\'re done.' : `Bam Bam missed ${miss.length} answers. Fill them in and you're done.`));
  W().intakeStep(STEP[miss[0][1]]);
}

/* ---------- after the call: only the steps with gaps, then the account step with a summary ---------- */
/** Which intake step comes after step s. A live client skips every step Bam Bam already covered. */
function nextStep(s) {
  const iq = W().iq; if (iq.mode !== 'live' || s < 1 || s > 4) return s + 1;
  F.forEach(f => { if (STEP[f[1]] === s) got[f[0]] = 1; }); // the client just answered this step on the form
  const m = missing().find(f => STEP[f[1]] > s);
  return m ? STEP[m[1]] : 5;
}
function afterRender(s) {
  const iq = W().iq, box = $id('intake'); if (iq.mode !== 'live' || !box) return;
  const form = $id('iform'); if (!form) return;
  if (s >= 1 && s <= 4) {
    const gaps = missing().filter(f => STEP[f[1]] === s).map(f => f[2]);
    const p = document.createElement('p'); p.className = 'bb-miss';
    p.textContent = gaps.length ? `Bam Bam didn't catch: ${gaps.join(', ')}. Everything else here is what he logged.` : 'This is what Bam Bam logged. Change anything he got wrong.';
    form.prepend(p); return;
  }
  if (s !== 5) return;
  const rows = F.filter(f => got[f[0]] || NEED.includes(f[0])).map(([k, , label]) => `<div class="bb-r"><span>${esc(label)}</span><span>${esc(shown(k))}</span></div>`).join('');
  const card = document.createElement('div'); card.className = 'bb-sum';
  card.innerHTML = `<h3>Bam Bam logged your intake</h3><p class="small soft">Your coach sees all of this, plus the full conversation.</p>
    <details><summary>See your answers</summary>${rows}</details>
    <div class="bb-fix">${SECS.map((t, i) => `<button type="button" data-step="${STEP[i]}">Change ${esc(t.toLowerCase())}</button>`).join('')}</div>`;
  card.querySelectorAll('[data-step]').forEach(x => x.addEventListener('click', () => W().intakeStep(+x.dataset.step)));
  form.before(card);
}
addEventListener('pagehide', () => { if (call) try { call.sendAppMessage({ event: 'force-end' }, '*'); } catch (e) {} });
document.addEventListener('click', e => { if (call && e.target && e.target.id === 'cancelIntake') teardown(); }, true);

window.WLB = { chooser, nextStep, afterRender };
})();
