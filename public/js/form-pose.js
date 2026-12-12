/* W Legends client portal: pose measurement for Form Check.
   Pure functions, no screen and no camera: BlazePose landmarks in, joint angles out. Form Check (js/formcheck.js) runs the
   recorded set and the live camera through these same functions, so both read a body the same way.
   Rep counting, tempo and the form rules join this file in step 2.
   A landmark is one of the 33 BlazePose points: { x, y, z, visibility }, with x and y from 0 to 1 across the frame.
   Nothing here guesses: a joint the tracker could not see well enough comes back as null, never as a number. */
(() => {
'use strict';
/* the BlazePose point numbers for each side of the body */
const SIDES = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 }
};
/* the lines of the skeleton: arms, trunk, legs and feet. The face points are left out. */
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];
/* Starter values. A coach can tune these without touching the code below.
   minVis: how sure the tracker must be of a point (0 to 1) before it is drawn or measured.
   smooth: how many frames the moving average covers (odd number).
   sideOnMax: shoulder width over trunk length. Above this the body is turned toward the camera and side angles read wrong.
   minSeen: the share of frames with a tracked body a clip needs before anything is shown. */
const SETTINGS = { minVis: 0.5, smooth: 5, sideOnMax: 0.45, minSeen: 0.6 };

const vis = p => !p ? 0 : p.visibility == null ? 1 : p.visibility;
/** The angle at b, in degrees, between the lines b to a and b to c. ar is frame width over height, so x and y share a scale. */
function angle(a, b, c, ar = 1) {
  const ux = (a.x - b.x) * ar, uy = a.y - b.y, vx = (c.x - b.x) * ar, vy = c.y - b.y, d = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (!d) return null;
  return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / d))) * 180 / Math.PI;
}
/** How far the hip to shoulder line leans from straight up, in degrees: 0 is upright, 90 is flat. */
function lean(hip, shoulder, ar = 1) {
  const dx = (shoulder.x - hip.x) * ar, dy = shoulder.y - hip.y;
  if (!dx && !dy) return null;
  return Math.atan2(Math.abs(dx), -dy) * 180 / Math.PI;
}
/** The five readings for one frame, on one side of the body. Any joint not seen well enough is null.
    knee: hip, knee, ankle (180 is a straight leg). hip: shoulder, hip, knee (180 is standing tall).
    shoulder: elbow, shoulder, hip (0 is the arm at the side). elbow: shoulder, elbow, wrist (180 is a straight arm).
    trunk: lean of the hip to shoulder line from vertical. */
function measure(lm, ar = 1, side = 'left', minVis = SETTINGS.minVis) {
  const out = { knee: null, hip: null, shoulder: null, elbow: null, trunk: null };
  if (!lm) return out;
  const S = SIDES[side], p = k => lm[S[k]], ok = (...ks) => ks.every(k => vis(p(k)) >= minVis);
  if (ok('hip', 'knee', 'ankle')) out.knee = angle(p('hip'), p('knee'), p('ankle'), ar);
  if (ok('shoulder', 'hip', 'knee')) out.hip = angle(p('shoulder'), p('hip'), p('knee'), ar);
  if (ok('elbow', 'shoulder', 'hip')) out.shoulder = angle(p('elbow'), p('shoulder'), p('hip'), ar);
  if (ok('shoulder', 'elbow', 'wrist')) out.elbow = angle(p('shoulder'), p('elbow'), p('wrist'), ar);
  if (ok('shoulder', 'hip')) out.trunk = lean(p('hip'), p('shoulder'), ar);
  return out;
}
/** Left minus right: which side of the body the camera sees better in this frame. Above zero means the left side. */
function sideScore(lm) {
  if (!lm) return 0; let s = 0;
  for (const k of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) s += vis(lm[SIDES.left[k]]) - vis(lm[SIDES.right[k]]);
  return s;
}
/** The side facing the camera across a whole clip. */
function pickSide(frames) { let s = 0; for (const f of frames) if (f && f.lm) s += sideScore(f.lm); return s >= 0 ? 'left' : 'right'; }
/** Shoulder width over trunk length. Small means filmed from the side. Null when the trunk is not seen. */
function turn(lm, ar = 1, minVis = SETTINGS.minVis) {
  if (!lm || [11, 12, 23, 24].some(i => vis(lm[i]) < minVis)) return null;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), d = (a, b) => Math.hypot((a.x - b.x) * ar, a.y - b.y);
  const trunk = d(mid(lm[11], lm[12]), mid(lm[23], lm[24]));
  return trunk ? d(lm[11], lm[12]) / trunk : null;
}
/** True when the points that carry the trunk and the leg are seen well enough on that side. */
function tracked(lm, side = 'left', minVis = SETTINGS.minVis) {
  if (!lm) return false; const S = SIDES[side];
  return ['shoulder', 'hip', 'knee', 'ankle'].reduce((s, k) => s + vis(lm[S[k]]), 0) / 4 >= minVis;
}
const avg = list => list[0].map((p, i) => { let x = 0, y = 0, z = 0; for (const l of list) { x += l[i].x; y += l[i].y; z += l[i].z || 0; } const n = list.length; return { x: x / n, y: y / n, z: z / n, visibility: p.visibility }; });
/** A moving average over the frames around each frame, positions only. It never reaches across a gap where the body was lost,
    and each point keeps the visibility of its own frame. Returns one list of landmarks (or null) per frame. */
function smooth(frames, n = SETTINGS.smooth) {
  const h = Math.max(0, Math.floor(n / 2));
  return frames.map((f, i) => {
    if (!f.lm) return null;
    let a = i, b = i;
    while (a > 0 && i - a < h && frames[a - 1].lm) a--;
    while (b < frames.length - 1 && b - i < h && frames[b + 1].lm) b++;
    const r = Math.min(i - a, b - i); /* the same reach both ways, so the average stays centered on this frame */
    const list = []; for (let j = i - r; j <= i + r; j++) list.push(frames[j].lm);
    const out = avg(list); out.forEach((p, k) => { p.visibility = f.lm[k].visibility; }); return out;
  });
}
/** The live camera has no frames ahead, so it averages the last few. Call reset() when the body is lost. */
function smoother(n = 3) {
  let buf = [];
  return { push(lm) { buf.push(lm); if (buf.length > n) buf.shift(); const out = avg(buf); out.forEach((p, k) => { p.visibility = lm[k].visibility; }); return out; }, reset() { buf = []; } };
}
/** The frame closest in time to t (seconds). frames must be in time order. */
function nearest(frames, t) {
  let a = 0, b = frames.length - 1; if (b < 0) return -1;
  while (b - a > 1) { const m = (a + b) >> 1; if (frames[m].t <= t) a = m; else b = m; }
  return Math.abs(frames[a].t - t) <= Math.abs(frames[b].t - t) ? a : b;
}
const median = v => { if (!v.length) return null; const s = [...v].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** One recorded set, measured. frames is [{ t, lm }] in time order, lm null where no body was found.
    Returns the side read, the smoothed landmarks and the five readings for every frame, how much of the clip was tracked,
    the frames per second it was sampled at, and whether it was filmed side on. */
function read(frames, ar = 1, set = SETTINGS) {
  const side = pickSide(frames), lms = smooth(frames, set.smooth), meas = lms.map(l => measure(l, ar, side, set.minVis));
  const seen = frames.filter((f, i) => f.lm && tracked(lms[i], side, set.minVis)).length;
  const span = frames.length > 1 ? frames[frames.length - 1].t - frames[0].t : 0;
  const t = median(lms.map(l => turn(l, ar, set.minVis)).filter(v => v != null));
  return { side, lms, meas, n: frames.length, seen, share: frames.length ? seen / frames.length : 0, fps: span > 0 ? (frames.length - 1) / span : 0, turn: t, sideOn: t == null ? null : t <= set.sideOnMax };
}
window.WLPOSE = { SIDES, BONES, SETTINGS, vis, angle, lean, measure, sideScore, pickSide, turn, tracked, smooth, smoother, nearest, read };
})();
