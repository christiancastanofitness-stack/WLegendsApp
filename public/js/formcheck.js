/* W Legends client portal: Form Check. Step 1 of the prototype: the camera, pose tracking and skeleton playback.
   Two ways in, both on the client side:
   - The camera on the bottom bar opens Live Form Check: the camera with the skeleton and joint angles drawn on the client as
     they move. It shows what it sees and says nothing about form. Nothing is recorded.
   - Check my form, beside Today's workout on Home: film or upload one set of up to 20 seconds, then go through it frame by
     frame with the skeleton and the measured angles.
   Pose comes from MediaPipe Pose Landmarker (BlazePose, 33 points) running in the client's own browser. In this step no video
   and no landmarks leave the phone and nothing is saved.
   Not built yet: rep counting, tempo and the form rules (step 2); the report, storage and coach review (step 3).
   It is experimental, never a medical or rehab tool, and every screen says so.
   The measuring is in js/form-pose.js. Loads after js/shell.js. */
(() => {
'use strict';
const W = () => window.WL, P = () => window.WLPOSE, $id = id => document.getElementById(id), esc = v => W().esc(v);

/* ---------- settings ---------- */
const CFG = {
  /* MediaPipe Tasks Vision, pinned. The code and the model download once to the phone, then run there. */
  bundle: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.33/vision_bundle.mjs',
  wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.33/wasm',
  /* lite keeps the live camera fast; full is steadier and reads the recorded set */
  models: {
    lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'
  },
  maxSec: 20,     /* the longest set that is read. A longer upload is cut to its first 20 seconds. */
  countdown: 5,   /* seconds to get in position after tapping record */
  lostMs: 400,    /* live: how long the body can drop out before the screen says tracking is lost */
  minFrames: 10   /* a clip with fewer frames than this is not shown */
};
/* The four movements in the prototype, picked because they film well from the side. read: the angles that matter most for each. */
const EX = [
  { id: 'squat', name: 'Bodyweight or Goblet Squat', short: 'Squat', read: ['knee', 'hip', 'trunk'] },
  { id: 'lunge', name: 'Forward Lunge', short: 'Lunge', read: ['knee', 'hip', 'trunk'] },
  { id: 'hinge', name: 'Hip Hinge or Romanian Deadlift', short: 'Hinge', read: ['hip', 'knee', 'trunk'] },
  { id: 'pushup', name: 'Push Up', short: 'Push Up', read: ['elbow', 'shoulder', 'hip'] }
];
const READ = [['knee', 'Knee'], ['hip', 'Hip'], ['shoulder', 'Shoulder'], ['elbow', 'Elbow'], ['trunk', 'Trunk']];
const SETUP = ['Prop your phone to the side of you', 'Full body in frame, head to feet', 'Stand 3 to 6 feet away (1 to 2 meters)', 'Good light', 'One person in the shot'];
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const ICON = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', prev: '<path d="M14 6l-6 6 6 6"/>', next: '<path d="M10 6l6 6-6 6"/>',
  play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M7 4v16M17 4v16"/>',
  flip: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><path d="M9.5 12.5a2.8 2.8 0 0 1 5-1M14.5 14.5a2.8 2.8 0 0 1-5 1M14.6 9.6v2h-2M9.4 17.4v-2h2"/>'
};
const svg = (k, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
let ex = 'squat';
const exOf = () => EX.find(e => e.id === ex) || EX[0];
const fail = code => Object.assign(new Error(code), { code });

/* ---------- the tracker: MediaPipe Pose Landmarker, loaded the first time it is needed ---------- */
let visionP = null, engP = null, engKind = '', lastStamp = 0;
function loadVision() {
  return visionP || (visionP = import(CFG.bundle).then(async m => ({ m, files: await m.FilesetResolver.forVisionTasks(CFG.wasm) })).catch(e => { visionP = null; throw e; }));
}
/** The tracker for the live camera ('lite') or for a recorded set ('full'). Only one is kept in memory at a time. */
function engine(kind) {
  if (API.engine) return Promise.resolve(API.engine(kind)); /* tests put their own tracker here */
  if (engP && engKind === kind) return engP;
  const prev = engP; engKind = kind;
  const p = engP = (async () => {
    if (prev) { try { (await prev).close(); } catch (e) {} }
    const { m, files } = await loadVision();
    const make = (model, delegate) => m.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: CFG.models[model], delegate }, runningMode: 'VIDEO', numPoses: 1 });
    const start = async model => { try { return await make(model, 'GPU'); } catch (e) { return make(model, 'CPU'); } }; /* a phone without the graphics path still runs, slower */
    try { return await start(kind); } catch (e) { if (kind === 'lite') throw e; return start('lite'); } /* if the full model will not load, the lite one reads the set */
  })();
  p.catch(() => { if (engP === p) engP = null; });
  return p;
}
/* the tracker wants a time that only ever goes up, across clips and cameras */
const stamp = () => (lastStamp = Math.max(lastStamp + 1, Math.round(performance.now())));
/** One body in this frame, as 33 plain points, or null when no body was found. */
function detect(e, video) {
  const r = e.detectForVideo(video, stamp()), lm = r && r.landmarks && r.landmarks[0];
  return lm && lm.length >= 33 ? lm.map(p => ({ x: p.x, y: p.y, z: p.z || 0, visibility: p.visibility == null ? 1 : p.visibility })) : null;
}
/** Calls fn(time in the video) once for every new frame the video shows. Returns a function that stops it. */
function eachFrame(video, fn) {
  const byVideo = typeof video.requestVideoFrameCallback === 'function'; let on = true, id = 0, last = -1;
  const again = () => { id = byVideo ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(() => tick()); };
  function tick(now, meta) {
    if (!on) return; const t = meta && typeof meta.mediaTime === 'number' ? meta.mediaTime : video.currentTime;
    if (byVideo || (video.readyState >= 2 && t !== last)) { last = t; fn(t); }
    if (on) again();
  }
  again();
  return () => { on = false; if (byVideo && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(id); else cancelAnimationFrame(id); };
}

/* ---------- drawing the skeleton over the video ---------- */
/** Sizes the canvas to sit exactly on the picture inside the video box (the video is letterboxed, never cropped). */
function fit(v, c) {
  const vw = v.videoWidth, vh = v.videoHeight, bw = v.clientWidth, bh = v.clientHeight; if (!vw || !vh || !bw || !bh) return false;
  const s = Math.min(bw / vw, bh / vh), w = vw * s, h = vh * s, dpr = Math.min(2, window.devicePixelRatio || 1);
  const key = [bw, bh, vw, vh, dpr].join(); if (c._fit === key) return true; c._fit = key; /* runs on every frame, so it only touches the canvas when the box changes */
  c.style.left = (bw - w) / 2 + 'px'; c.style.top = (bh - h) / 2 + 'px'; c.style.width = w + 'px'; c.style.height = h + 'px';
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  return true;
}
const wipe = c => { if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); };
/** White lines and joints with a black edge, so they read on any background. The side facing the camera is drawn solid,
    the far side lighter. A point the tracker is not sure of is not drawn at all. */
function draw(c, lm, side) {
  const g = c.getContext('2d'), w = c.width, h = c.height; g.clearRect(0, 0, w, h); if (!lm) return;
  const u = Math.max(1, w / 360), min = P().SETTINGS.minVis, ok = i => P().vis(lm[i]) >= min, near = new Set(Object.values(P().SIDES[side]));
  const X = i => lm[i].x * w, Y = i => lm[i].y * h, isNear = ([a, b]) => near.has(a) && near.has(b);
  const bones = P().BONES.filter(([a, b]) => ok(a) && ok(b)), far = bones.filter(b => !isNear(b)), nr = bones.filter(isNear);
  const stroke = (list, width, color) => { if (!list.length) return; g.beginPath(); for (const [a, b] of list) { g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); } g.lineWidth = width; g.strokeStyle = color; g.stroke(); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  stroke(far, 4.5 * u, 'rgba(8,8,8,.5)'); stroke(far, 2 * u, 'rgba(255,255,255,.6)');
  stroke(nr, 6.5 * u, '#080808'); stroke(nr, 3.5 * u, '#fff');
  for (const i of JOINTS) if (ok(i)) { const n = near.has(i); g.beginPath(); g.arc(X(i), Y(i), (n ? 5 : 3.5) * u, 0, Math.PI * 2); g.fillStyle = n ? '#fff' : 'rgba(255,255,255,.65)'; g.fill(); g.lineWidth = 1.5 * u; g.strokeStyle = '#080808'; g.stroke(); }
}

/* ---------- the screen. S holds everything while Form Check is open, and is null when it is closed. ---------- */
let S = null;
const alive = run => !!S && S.run === run;
function box() {
  let b = $id('wlFc'); if (b) return b;
  b = document.createElement('div'); b.id = 'wlFc'; b.className = 'wl-fc'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', 'Form check');
  document.body.appendChild(b); return b;
}
/** Opens Form Check. mode is 'check' (film or upload a set) or 'live' (the live camera). pick preselects an exercise. */
function open(mode, pick) {
  if (S || !W() || !W().current) return;
  if (pick && EX.some(e => e.id === pick)) ex = pick;
  S = { mode: mode === 'live' ? 'live' : 'check', screen: '', run: 0, facing: 'user', stream: null, stop: null, rec: null, counting: false, timers: [], wake: null, url: '', hint: 0, clip: null, i: 0, why: '' };
  document.body.classList.add('wl-fc-on');
  try { history.pushState({ wlfc: 1 }, ''); } catch (e) {}
  go(S.mode === 'live' ? 'live' : 'setup');
}
/** Stops whatever the current screen is doing: the camera, the recorder, the frame loop and every timer. */
function halt() {
  if (!S) return; S.run++;
  if (S.stop) { const f = S.stop; S.stop = null; f(); }
  S.timers.forEach(id => { clearTimeout(id); clearInterval(id); }); S.timers = []; S.counting = false;
  if (S.rec) { const r = S.rec; S.rec = null; r.ondataavailable = null; r.onstop = null; try { if (r.state !== 'inactive') r.stop(); } catch (e) {} }
  if (S.stream) { S.stream.getTracks().forEach(t => t.stop()); S.stream = null; }
  if (S.wake) { const w = S.wake; S.wake = null; try { w.release().catch(() => {}); } catch (e) {} }
  const v = $id('wlFcV'); if (v) { try { v.pause(); } catch (e) {} v.srcObject = null; }
}
/** The phone is propped up and nobody is touching it, so ask it not to dim or lock while the camera is on. */
function stayAwake(run) {
  try { if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(w => { if (alive(run)) S.wake = w; else w.release().catch(() => {}); }).catch(() => {}); } catch (e) {}
}
function shut() {
  if (!S) return; halt(); if (S.url) URL.revokeObjectURL(S.url); S = null;
  const b = $id('wlFc'); if (b) b.remove(); document.body.classList.remove('wl-fc-on');
}
/* closing goes through the phone's own back, so the back gesture and the X do the same thing */
function close() { if (!S) return; if (history.state && history.state.wlfc) history.back(); else shut(); }
function go(screen) {
  halt(); S.screen = screen; const b = box();
  b.innerHTML = screen === 'setup' ? setupHtml() : screen === 'record' ? camHtml(false) : screen === 'live' ? camHtml(true) : screen === 'reading' ? readingHtml() : screen === 'review' ? reviewHtml() : problemHtml();
  b.classList.toggle('cam', screen === 'record' || screen === 'live' || screen === 'reading'); b.scrollTop = 0;
  if (screen === 'record') startRecord(); if (screen === 'live') startLive(); if (screen === 'reading') startReading(); if (screen === 'review') startReview();
}
function problem(why) { if (!S) return; S.why = why; go('problem'); }
const say = t => { const m = $id('wlFcMsg'); if (!m) return; if (m.textContent !== t) m.textContent = t; m.hidden = !t; };
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const clockT = t => `${clock(t)}.${Math.floor(t * 10) % 10}`;

/* ---------- pieces shared by the screens ---------- */
const head = title => `<div class="wl-fc-h"><button class="ig-ic" type="button" data-fc="close" aria-label="Close">${svg('x')}</button><strong>${esc(title)}</strong><span class="wl-fc-exp">Experimental</span></div>`;
const chips = () => `<div class="wl-fc-chips" role="group" aria-label="Exercise">${EX.map(e => `<button class="wl-fc-chip" type="button" data-fc-ex="${e.id}" aria-pressed="${e.id === ex}">${esc(e.short)}</button>`).join('')}</div><p class="wl-fc-exname">${esc(exOf().name)}</p>`;
const setupList = () => `<ol class="wl-fc-setup">${SETUP.map((t, i) => `<li><b class="disp">${i + 1}</b><span>${t}</span></li>`).join('')}</ol>`;
const LEGAL = '<p class="small soft">Experimental. Not a medical or rehab tool.</p>';
const readCells = () => { const key = exOf().read; return READ.map(([k, n]) => `<div class="${key.includes(k) ? 'key' : ''}"><small>${n}</small><b class="disp none" data-r="${k}">No read</b></div>`).join(''); };
/** Puts one frame's readings on screen. A joint that was not seen says so; it never shows a guessed number. */
function setRead(m) {
  const b = $id('wlFcRead'); if (!b) return;
  for (const [k] of READ) { const el = b.querySelector(`[data-r="${k}"]`), v = m ? m[k] : null, t = v == null ? 'No read' : Math.round(v) + '°'; if (el && el.textContent !== t) { el.textContent = t; el.classList.toggle('none', v == null); } }
}

/* ---------- Check my form, screen 1: pick the exercise, read the setup card, record or upload ---------- */
function setupHtml() {
  return `<div class="wl-fc-in">${head('Check my form')}<div class="wl-fc-b">
    <h1>Check my form</h1><p class="wl-fc-lead">Film one set. Then go through it frame by frame with your skeleton and joint angles on screen.</p>
    <h3>Pick the exercise</h3>${chips()}
    <h3>Set up the shot</h3>${setupList()}
    <p class="small soft">One set, up to ${CFG.maxSec} seconds. A longer clip is cut to its first ${CFG.maxSec} seconds.</p>
    <div class="wl-fc-cta"><button class="btn" type="button" data-fc="record">Record a set</button><button class="btn ghost" type="button" data-fc="upload">Upload a clip</button></div>
    <input type="file" id="wlFcFile" accept="video/*" hidden>
    <p class="small soft">This check stays on your phone. Nothing is saved or sent yet.</p>${LEGAL}</div></div>`;
}

/* ---------- the camera screens: recording a set, and the live camera ---------- */
function camHtml(live) {
  return `<div class="wl-fc-in wl-fc-cam"><div class="wl-fc-stage"><video id="wlFcV" playsinline muted autoplay></video><canvas id="wlFcC"></canvas>
    <div class="wl-fc-top"><button class="ig-ic" type="button" data-fc="${live ? 'close' : 'setup'}" aria-label="${live ? 'Close' : 'Back'}">${svg(live ? 'x' : 'back')}</button>
      <span class="wl-fc-tag">${esc(exOf().short)}${live ? '<i>Experimental</i>' : ''}</span>${live ? '<span class="wl-fc-fps" id="wlFcFps"></span>' : ''}
      <button class="ig-ic" type="button" data-fc="flip" aria-label="Switch camera">${svg('flip')}</button></div>
    <div class="wl-fc-count disp" id="wlFcCount" hidden></div>
    <p class="wl-fc-banner" id="wlFcMsg" role="status">Starting the camera</p></div>
    ${live ? `<div class="wl-fc-read" id="wlFcRead">${readCells()}</div><p class="wl-fc-foot small soft" id="wlFcFoot">Runs on your phone. Nothing is recorded or uploaded.</p>`
      : `<div class="wl-fc-bar"><span class="wl-fc-time" id="wlFcT">0:00 / ${clock(CFG.maxSec)}</span><button class="wl-fc-rec" type="button" data-fc="rec" aria-label="Start recording" aria-pressed="false"><i></i></button><span class="wl-fc-hint" id="wlFcHint">Tap to record</span></div>`}</div>`;
}
async function showCamera(live, run) {
  const md = navigator.mediaDevices; if (!md || !md.getUserMedia) throw fail('nocam');
  const size = live ? { width: { ideal: 640 }, height: { ideal: 480 } } : { width: { ideal: 1280 }, height: { ideal: 720 } };
  let stream;
  try { stream = await md.getUserMedia({ audio: false, video: { facingMode: S.facing, frameRate: { ideal: 30 }, ...size } }); }
  catch (e) { throw fail(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'blocked' : 'nocam'); }
  if (!alive(run)) { stream.getTracks().forEach(t => t.stop()); return null; }
  S.stream = stream; const v = $id('wlFcV'), c = $id('wlFcC'), tr = stream.getVideoTracks()[0], set = tr && tr.getSettings ? tr.getSettings() : {};
  /* the selfie camera shows like a mirror, the back camera as it is */
  const mirror = (set.facingMode || S.facing) !== 'environment'; v.classList.toggle('mirror', mirror); c.classList.toggle('mirror', mirror);
  v.srcObject = stream; await v.play().catch(() => {});
  if (!alive(run)) return null;
  stayAwake(run); return v;
}
async function startRecord() {
  const run = S.run;
  try {
    if (!(await showCamera(false, run))) return;
    say('Full body in frame, side on to the camera');
    engine('full').catch(() => {}); /* the tracker starts downloading while they set up the shot */
  } catch (e) { if (alive(run)) problem(e.code || 'nocam'); }
}
function recUi(state) {
  const b = document.querySelector('#wlFc .wl-fc-rec'), h = $id('wlFcHint'); if (!b) return;
  b.setAttribute('aria-pressed', String(state === 'rec')); b.setAttribute('aria-label', state === 'rec' ? 'Stop recording' : state === 'count' ? 'Cancel' : 'Start recording');
  if (h) h.textContent = state === 'rec' ? 'Tap to stop' : state === 'count' ? 'Tap to cancel' : 'Tap to record';
}
function recTap() {
  if (!S || S.screen !== 'record' || !S.stream) return;
  if (S.rec) return stopRec();
  if (S.counting) { clearInterval(S.countId); S.counting = false; $id('wlFcCount').hidden = true; recUi('idle'); return say('Full body in frame, side on to the camera'); }
  let n = CFG.countdown; const el = $id('wlFcCount'); S.counting = true; el.hidden = false; el.textContent = n; say('Get in position'); recUi('count');
  S.countId = setInterval(() => { if (--n > 0) { el.textContent = n; return; } clearInterval(S.countId); S.counting = false; el.hidden = true; beginRec(); }, 1000);
  S.timers.push(S.countId);
}
function beginRec() {
  const type = window.MediaRecorder ? ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) : null;
  if (type == null) return problem('norec');
  let rec; try { rec = new MediaRecorder(S.stream, { mimeType: type, videoBitsPerSecond: 4e6 }); } catch (e) { return problem('norec'); }
  const chunks = [], t0 = performance.now(), run = S.run; S.rec = rec;
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    if (!alive(run)) return; clearInterval(S.tickId); S.rec = null;
    const secs = (performance.now() - t0) / 1000, blob = new Blob(chunks, { type: rec.mimeType || type });
    if (!blob.size || secs < 1.5) { recUi('idle'); $id('wlFcT').textContent = `0:00 / ${clock(CFG.maxSec)}`; return say('Too short to read. Record a few reps.'); }
    useClip(blob, secs);
  };
  rec.onerror = () => { if (alive(run)) problem('norec'); };
  rec.start(); recUi('rec'); say('Recording');
  S.tickId = setInterval(() => { const s = (performance.now() - t0) / 1000, t = $id('wlFcT'); if (t) t.textContent = `${clock(Math.min(s, CFG.maxSec))} / ${clock(CFG.maxSec)}`; if (s >= CFG.maxSec) stopRec(); }, 200);
  S.timers.push(S.tickId);
}
function stopRec() { if (S && S.rec && S.rec.state !== 'inactive') { try { S.rec.stop(); } catch (e) {} } }
/** A recorded or uploaded clip. It is held in the phone's memory only. */
function useClip(blob, secs) { if (!S) return; if (S.url) URL.revokeObjectURL(S.url); S.url = URL.createObjectURL(blob); S.hint = secs || 0; S.clip = null; S.i = 0; go('reading'); }

/* ---------- live: the skeleton and the angles on the camera, nothing more ---------- */
async function startLive() {
  const run = S.run;
  try {
    const v = await showCamera(true, run); if (!v) return; const c = $id('wlFcC');
    say('Loading the tracker');
    let e; try { e = await engine('lite'); } catch (err) { throw fail('load'); }
    if (!alive(run)) return;
    say('Step back until your whole body is in frame');
    const sm = P().smoother(3), stamps = []; let side = 'left', bias = 0, lostAt = 0, lost = true, fpsAt = 0, sideShown = '';
    S.stop = eachFrame(v, () => {
      if (!alive(run)) return;
      let lm; try { lm = detect(e, v); } catch (err) { return problem('load'); }
      const now = performance.now(); stamps.push(now); while (now - stamps[0] > 1000) stamps.shift();
      if (now - fpsAt > 500) { fpsAt = now; const f = $id('wlFcFps'); if (f) f.textContent = stamps.length + ' FPS'; }
      if (lm) { bias = bias * 0.9 + P().sideScore(lm) * 0.1; if (Math.abs(bias) > 0.3) side = bias > 0 ? 'left' : 'right'; }
      if (lm && P().tracked(lm, side)) {
        lostAt = 0; if (lost) { lost = false; say(''); }
        const s = sm.push(lm); if (fit(v, c)) draw(c, s, side);
        setRead(P().measure(s, v.videoWidth / v.videoHeight, side));
        if (side !== sideShown) { sideShown = side; const f = $id('wlFcFoot'); if (f) f.textContent = `Reading your ${side} side. Runs on your phone. Nothing is recorded or uploaded.`; }
      } else if (!lost) {
        /* a short dropout holds the last picture; a real one clears the screen. It never draws or reads through a lost track. */
        if (!lostAt) lostAt = now;
        if (now - lostAt > CFG.lostMs) { lost = true; sm.reset(); wipe(c); setRead(null); say('Tracking lost. Adjust your position.'); }
      }
    });
  } catch (err) { if (alive(run)) problem(err.code || 'nocam'); }
}

/* ---------- reading a clip: it plays through once while the tracker reads every frame it can ---------- */
function readingHtml() {
  return `<div class="wl-fc-in wl-fc-cam"><div class="wl-fc-stage"><video id="wlFcV" playsinline muted preload="auto"></video><canvas id="wlFcC"></canvas>
    <div class="wl-fc-top"><span class="wl-fc-tag" style="padding-left:12px">${esc(exOf().short)}</span></div></div>
    <div class="wl-fc-prog"><strong class="disp">Reading your movement</strong><div class="prog"><i id="wlFcP" style="width:0"></i></div>
      <p class="small soft" id="wlFcPs" role="status">Opening the clip</p>
      <button class="btn" type="button" id="wlFcTap" data-fc="tap" hidden>Tap to read the clip</button><button class="btn ghost" type="button" data-fc="setup">Cancel</button></div></div>`;
}
const progress = (p, t) => { const b = $id('wlFcP'), s = $id('wlFcPs'); if (b) b.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%'; if (s && t && s.textContent !== t) s.textContent = t; };
const waitFor = (el, good, ms) => new Promise((res, rej) => {
  const end = f => () => { clearTimeout(t); el.removeEventListener(good, yes); el.removeEventListener('error', no); f(); };
  const yes = end(res), no = end(() => rej(fail('video'))), t = setTimeout(no, ms);
  el.addEventListener(good, yes); el.addEventListener('error', no);
});
/** How long the clip is. A clip straight off the recorder can arrive without a length; jumping far ahead makes the browser work it out. */
async function clipLength(v, hint) {
  const known = () => isFinite(v.duration) && v.duration > 0;
  if (!known()) {
    await new Promise(res => {
      const t = setTimeout(done, 2500); function done() { clearTimeout(t); v.removeEventListener('durationchange', check); v.removeEventListener('timeupdate', check); res(); }
      function check() { if (known()) done(); }
      v.addEventListener('durationchange', check); v.addEventListener('timeupdate', check);
      try { v.currentTime = 1e101; } catch (e) { done(); }
    });
    try { v.currentTime = 0; await waitFor(v, 'seeked', 2000).catch(() => {}); } catch (e) {}
  }
  return known() ? v.duration : hint || 0;
}
async function startReading() {
  const run = S.run, v = $id('wlFcV'), c = $id('wlFcC');
  try {
    v.src = S.url; await waitFor(v, 'loadedmetadata', 20000); if (!alive(run)) return;
    const dur = await clipLength(v, S.hint); if (!alive(run)) return;
    const end = Math.min(dur || CFG.maxSec, CFG.maxSec);
    progress(0, 'Loading the tracker');
    let e; try { e = await engine('full'); } catch (err) { throw fail('load'); }
    if (!alive(run)) return;
    const frames = await track(v, c, e, end, run); if (!alive(run)) return;
    const ar = v.videoWidth / v.videoHeight, r = P().read(frames, ar);
    if (frames.length < CFG.minFrames || r.share < P().SETTINGS.minSeen) return problem('track'); /* a retake beats a bad read */
    S.clip = { frames, r, ar, end, trimmed: dur > CFG.maxSec + 0.25 }; S.i = 0; go('review');
  } catch (err) { if (alive(run) && err.code !== 'stopped') problem(err.code || 'video'); }
}
function track(v, c, e, end, run) {
  return new Promise((res, rej) => {
    const frames = []; let ms = 0, lastAt = performance.now(), done = false, stopLoop = null, dog = 0;
    const finish = err => { if (done) return; done = true; clearInterval(dog); if (stopLoop) stopLoop(); if (S && S.stop === cancel) S.stop = null; v.removeEventListener('ended', onEnd); v.removeEventListener('error', onErr); try { v.pause(); v.playbackRate = 1; } catch (x) {} err ? rej(err) : res(frames); };
    const cancel = () => finish(fail('stopped')), onEnd = () => finish(), onErr = () => finish(fail('video'));
    v.addEventListener('ended', onEnd); v.addEventListener('error', onErr); S.stop = cancel;
    stopLoop = eachFrame(v, t => {
      if (done) return; if (!alive(run)) return cancel();
      if (t > end) return finish();
      const t0 = performance.now(); let lm; try { lm = detect(e, v); } catch (err) { return finish(fail('load')); }
      const took = performance.now() - t0; ms = ms ? ms * 0.8 + took * 0.2 : took; lastAt = performance.now();
      if (!frames.length || t > frames[frames.length - 1].t) frames.push({ t, lm });
      if (fit(v, c)) draw(c, lm, lm && P().sideScore(lm) < 0 ? 'right' : 'left');
      progress(t / end, `Frame ${frames.length}`);
      /* A slower phone plays the clip slower instead of skipping through it, so it still gets 15 or more readings for
         every second of the set. Slower than that and the readings thin out, but it never fails. */
      if (frames.length % 8 === 0) { const rate = ms <= 66 ? 1 : ms <= 88 ? 0.75 : ms <= 132 ? 0.5 : 0.25; if (v.playbackRate !== rate) v.playbackRate = rate; }
    });
    /* a clip that stops giving frames: keep what was read if it reached the end, otherwise say it would not play */
    dog = setInterval(() => { if (document.hidden || v.paused && !v.ended && $id('wlFcTap') && !$id('wlFcTap').hidden) { lastAt = performance.now(); return; } if (performance.now() - lastAt > 6000) finish(frames.length >= CFG.minFrames && (v.ended || v.currentTime >= end - 0.5) ? null : fail('video')); }, 1000);
    const start = () => v.play().then(() => { const b = $id('wlFcTap'); if (b) b.hidden = true; });
    /* some phones (low power mode) will not start a video without a tap: ask for one */
    S.tap = () => start().catch(() => finish(fail('video')));
    start().catch(() => { const b = $id('wlFcTap'); if (b) b.hidden = false; progress(0, 'Your phone needs a tap to start'); });
  });
}

/* ---------- playback: the set with its skeleton, one frame at a time ---------- */
function reviewHtml() {
  const k = S.clip, r = k.r, notes = [];
  if (k.trimmed) notes.push(`Clip trimmed to the first ${CFG.maxSec} seconds.`);
  if (r.sideOn === false) notes.push('This looks filmed from the front or at an angle. These angles are measured for a side view, so treat them as rough and retake from the side.');
  if (r.fps && r.fps < 15) notes.push(`Read at ${Math.round(r.fps)} frames a second, which is on the low side. Timing between frames is less exact.`);
  return `<div class="wl-fc-in">${head(exOf().short)}
    <div class="wl-fc-stage wl-fc-rev"><video id="wlFcV" playsinline muted preload="auto"></video><canvas id="wlFcC"></canvas><p class="wl-fc-banner" id="wlFcMsg" role="status" hidden></p></div>
    <div class="wl-fc-scrub"><button class="ig-ic" type="button" data-fc="prev" aria-label="Previous frame">${svg('prev')}</button><button class="ig-ic" type="button" data-fc="play" id="wlFcPlay" aria-label="Play">${svg('play')}</button>
      <input type="range" id="wlFcR" min="0" max="${k.frames.length - 1}" step="1" value="${S.i}" aria-label="Frame"><button class="ig-ic" type="button" data-fc="next" aria-label="Next frame">${svg('next')}</button></div>
    <p class="wl-fc-pos"><span id="wlFcFr"></span><span id="wlFcTm"></span></p>
    <div class="wl-fc-read" id="wlFcRead">${readCells()}</div>
    <div class="wl-fc-b"><p class="small soft">Angles in degrees for the frame on screen, read from your ${r.side} side. Trunk is how far you lean from upright.</p>
      <ul class="wl-fc-facts"><li><b class="disp">${Math.round(r.share * 100)}%</b><span>of frames tracked</span></li><li><b class="disp">${Math.round(r.fps)}</b><span>frames a second</span></li><li><b class="disp">${r.n}</b><span>frames read</span></li></ul>
      ${notes.map(n => `<p class="wl-fc-flag">${n}</p>`).join('')}
      <div class="wl-fc-cta"><button class="btn" type="button" data-fc="close">Done</button><button class="btn ghost" type="button" data-fc="setup">Retake</button></div>
      <p class="small soft">This check stays on your phone. Nothing is saved or sent yet. Rep counts and form notes are the next step.</p>${LEGAL}</div></div>`;
}
function startReview() {
  const v = $id('wlFcV'), run = S.run; v.src = S.url;
  const first = () => { if (alive(run)) showFrame(S.i); };
  v.addEventListener('loadeddata', first, { once: true }); v.addEventListener('seeked', () => { if (alive(run) && !S.stop) paintFrame(); });
}
/** Draws the skeleton and the readings for the chosen frame, without moving the video. */
function paintFrame() {
  const k = S && S.clip, v = $id('wlFcV'), c = $id('wlFcC'); if (!k || !v || !c) return; const i = S.i;
  if (fit(v, c)) draw(c, k.r.lms[i], k.r.side);
  setRead(k.r.meas[i]); say(k.r.lms[i] ? '' : 'Not tracked in this frame');
  const r = $id('wlFcR'), a = $id('wlFcFr'), b = $id('wlFcTm'); if (r && +r.value !== i) r.value = i;
  if (a) a.textContent = `Frame ${i + 1} of ${k.frames.length}`; if (b) b.textContent = clockT(k.frames[i].t);
}
function showFrame(i) {
  const k = S && S.clip, v = $id('wlFcV'); if (!k || !v) return;
  S.i = Math.max(0, Math.min(k.frames.length - 1, i)); try { v.currentTime = k.frames[S.i].t; } catch (e) {}
  paintFrame();
}
function playUi(on) { const b = $id('wlFcPlay'); if (b) { b.innerHTML = svg(on ? 'pause' : 'play'); b.setAttribute('aria-label', on ? 'Pause' : 'Play'); } }
function pause() { if (!S) return; if (S.stop) { const f = S.stop; S.stop = null; f(); } const v = $id('wlFcV'); if (v) v.pause(); playUi(false); }
function play() {
  const k = S && S.clip, v = $id('wlFcV'); if (!k || !v) return; if (S.stop) return pause();
  const last = k.frames.length - 1, run = S.run; if (S.i >= last) showFrame(0);
  const loop = eachFrame(v, t => { if (!alive(run)) return; S.i = P().nearest(k.frames, t); paintFrame(); if (t >= k.frames[last].t || v.ended) pause(); });
  S.stop = loop; playUi(true); v.play().catch(() => pause());
}

/* ---------- when something stops it: say what happened and how to fix it ---------- */
const PROBLEMS = {
  track: ['Retake that one', 'We could not track your body through most of that clip, so there is nothing reliable to show. A retake beats a bad read.', ['Full body in frame, head to feet', 'Film from the side', 'Good light', 'One person in the shot']],
  video: ['That clip would not play', 'Try another clip, or record the set here in the app.'],
  load: ['Form Check could not load', 'The tracker did not download. Check your connection and try again.'],
  blocked: ['Camera is blocked', 'Allow camera access for this site in your browser settings, then try again.'],
  nocam: ['No camera found', 'This device did not give the app a camera. You can still upload a clip from Check my form.'],
  norec: ['Recording is not available here', 'This browser cannot record inside the app. Upload a clip from your camera roll instead.']
};
function problemHtml() {
  const [t, d, tips] = PROBLEMS[S.why] || PROBLEMS.video, live = S.mode === 'live';
  return `<div class="wl-fc-in">${head(live ? 'Live form check' : 'Check my form')}<div class="wl-fc-b"><h1>${t}</h1><p class="wl-fc-lead">${d}</p>
    ${tips ? `<ol class="wl-fc-setup">${tips.map((x, i) => `<li><b class="disp">${i + 1}</b><span>${x}</span></li>`).join('')}</ol>` : ''}
    <div class="wl-fc-cta"><button class="btn" type="button" data-fc="${live ? 'live' : 'setup'}">Try again</button><button class="btn ghost" type="button" data-fc="close">Close</button></div>${LEGAL}</div></div>`;
}

/* ---------- the camera tab on the bottom bar: where Live Form Check starts ---------- */
function liveView() {
  return `<div class="wl-fc-land"><div class="wl-fc-b"><p class="wl-fc-exp">Experimental</p><h1>Live form check</h1>
    <p class="wl-fc-lead">Open the camera and watch your skeleton and joint angles move with you.</p>
    <h3>Pick the exercise</h3>${chips()}
    <h3>Set up the shot</h3>${setupList()}
    <div class="wl-fc-cta"><button class="btn" type="button" data-fc-open="live">Start camera</button><button class="btn ghost" type="button" data-fc-open="check">Check my form</button></div>
    <p class="small soft">The live camera runs on your phone. Nothing is recorded or uploaded. Check my form films one set so you can go through it frame by frame.</p>${LEGAL}</div></div>`;
}

/* ---------- taps, the scrubber, files and leaving ---------- */
document.addEventListener('click', e => {
  const o = e.target.closest('[data-fc-open]'); if (o) { e.preventDefault(); return open(o.dataset.fcOpen, o.dataset.fcPick); }
  const x = e.target.closest('[data-fc-ex]'); if (x) { ex = x.dataset.fcEx; if (!S) W().render(); else if (S.screen === 'setup') go('setup'); return; }
  const b = e.target.closest('[data-fc]'); if (!b || !S) return; const k = b.dataset.fc;
  if (k === 'close') return close();
  if (k === 'setup' || k === 'record' || k === 'live') return go(k);
  if (k === 'upload') { const f = $id('wlFcFile'); if (f) { f.value = ''; f.click(); } return; }
  if (k === 'rec') return recTap();
  if (k === 'flip') { if (S.rec || S.counting) return; S.facing = S.facing === 'user' ? 'environment' : 'user'; return go(S.screen); }
  if (k === 'tap') { if (S.tap) S.tap(); return; }
  if (k === 'play') return play();
  if (k === 'prev' || k === 'next') { pause(); return showFrame(S.i + (k === 'next' ? 1 : -1)); }
});
document.addEventListener('input', e => { if (S && e.target.id === 'wlFcR') { pause(); showFrame(+e.target.value); } });
document.addEventListener('change', e => {
  if (!S || e.target.id !== 'wlFcFile') return; const f = e.target.files && e.target.files[0]; if (!f) return;
  if (f.type && !f.type.startsWith('video/')) return problem('video');
  useClip(f, 0);
});
document.addEventListener('keydown', e => {
  if (!S) return; if (e.key === 'Escape') return close();
  if (S.screen === 'review' && e.target.id !== 'wlFcR' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { pause(); showFrame(S.i + (e.key === 'ArrowRight' ? 1 : -1)); }
});
addEventListener('popstate', () => { if (S) shut(); });
addEventListener('pagehide', shut);
addEventListener('resize', () => { if (S && S.screen === 'review' && !S.stop) paintFrame(); });
/* leaving the app mid recording: keep what was filmed so far rather than a broken file */
document.addEventListener('visibilitychange', () => { if (!document.hidden || !S || S.screen !== 'record') return; if (S.rec) stopRec(); else if (S.counting) recTap(); });

const API = { open, liveView, EX, CFG, engine: null };
window.WLFC = API;
})();
