/* Checks public/js/form-pose.js against a body whose joint angles are known by construction (tests/form-model.js).
   Run from the repo root: node tests/form-pose.test.js */
const assert = require('assert'), path = require('path');
globalThis.window = globalThis; require(path.join(__dirname, '..', 'public', 'js', 'form-pose.js'));
const P = globalThis.WLPOSE, M = require('./form-model.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const near = (a, b, tol, msg) => assert.ok(a != null && Math.abs(a - b) <= tol, `${msg || ''} got ${a}, want ${b} within ${tol}`);

ok('basic angles', () => {
  near(P.angle({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }), 90, 1e-9);
  near(P.angle({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }), 180, 1e-9);
  /* a frame twice as tall as wide: the same picture needs ar to read 90 */
  near(P.angle({ x: 0.5, y: 0.25 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0.5 }, 0.5), 90, 1e-9);
  near(P.angle({ x: 0.5, y: 0.25 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0.75 }, 0.5), 135, 1e-9);
  assert.strictEqual(P.angle({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }), null);
});
ok('trunk lean', () => {
  near(P.lean({ x: .5, y: .6 }, { x: .5, y: .3 }), 0, 1e-9);
  near(P.lean({ x: .5, y: .6 }, { x: .8, y: .6 }), 90, 1e-9);
  near(P.lean({ x: .5, y: .6 }, { x: .2, y: .6 }), 90, 1e-9);
  near(P.lean({ x: .5, y: .6 }, { x: .8, y: .3 }), 45, 1e-9);
  near(P.lean({ x: .5, y: .6 }, { x: .8, y: .3 }, 0.5), Math.atan2(.15, .3) * 180 / Math.PI, 1e-9);
});
for (const ar of [9 / 16, 16 / 9, 3 / 4, 1]) ok(`every reading matches the built body, frame ${ar.toFixed(2)}`, () => {
  for (let t = 0; t <= 3; t += 0.05) {
    const { lm, truth } = M.at(t, ar), m = P.measure(lm, ar, 'left');
    for (const k of ['knee', 'hip', 'shoulder', 'elbow', 'trunk']) near(m[k], truth[k], 1e-6, `${k} at t=${t.toFixed(2)}`);
  }
});
ok('side facing the camera', () => {
  const frames = []; for (let t = 0; t < 3; t += 1 / 30) frames.push({ t, lm: M.at(t).lm });
  assert.strictEqual(P.pickSide(frames), 'left');
  const flip = frames.map(f => ({ t: f.t, lm: f.lm.map((p, i) => ({ ...p, visibility: [11, 13, 15, 23, 25, 27].includes(i) ? 0.3 : [12, 14, 16, 24, 26, 28].includes(i) ? 0.97 : p.visibility })) }));
  assert.strictEqual(P.pickSide(flip), 'right');
});
ok('a joint the tracker cannot see is null, never a number', () => {
  const { lm } = M.at(1); lm[25].visibility = 0.2;
  const m = P.measure(lm, 9 / 16, 'left');
  assert.strictEqual(m.knee, null); assert.strictEqual(m.hip, null); assert.notStrictEqual(m.elbow, null); assert.notStrictEqual(m.trunk, null);
  assert.deepStrictEqual(P.measure(null), { knee: null, hip: null, shoulder: null, elbow: null, trunk: null });
  /* the far side sits below the bar in this body, so nothing is read from it */
  const far = P.measure(M.body({ K: 120, s: 15, T: 20 }, 9 / 16, 0.3).lm, 9 / 16, 'right');
  assert.ok(Object.values(far).every(v => v === null));
});
ok('smoothing: steadier than the raw track, and true to the motion', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) - 0.5;
  const ar = 9 / 16, frames = [], truth = [];
  for (let i = 0; i < 180; i++) { const t = i / 30, b = M.at(t, ar); truth.push(b.truth.knee); frames.push({ t, lm: b.lm.map(p => ({ ...p, x: p.x + rnd() * 0.012, y: p.y + rnd() * 0.012 })) }); }
  const raw = frames.map(f => P.measure(f.lm, ar, 'left').knee), sm = P.smooth(frames, 5).map(l => P.measure(l, ar, 'left').knee);
  const rms = v => Math.sqrt(v.reduce((s, x, i) => s + (x - truth[i]) ** 2, 0) / v.length);
  console.log(`      knee error, raw ${rms(raw).toFixed(2)} deg, smoothed ${rms(sm).toFixed(2)} deg`);
  assert.ok(rms(sm) < rms(raw) * 0.7, 'smoothing should cut the jitter');
  /* on a clean track, the average of 5 frames at 30 a second barely moves the reading */
  const clean = []; for (let i = 0; i < 180; i++) clean.push({ t: i / 30, lm: M.at(i / 30, ar).lm });
  const cs = P.smooth(clean, 5).map(l => P.measure(l, ar, 'left').knee);
  const worst = Math.max(...cs.map((v, i) => Math.abs(v - truth[i])));
  console.log(`      most a clean reading moves from smoothing: ${worst.toFixed(2)} deg`);
  assert.ok(worst < 1);
});
ok('smoothing never reaches across lost frames', () => {
  const f = []; for (let i = 0; i < 10; i++) f.push({ t: i / 30, lm: i === 4 ? null : M.at(i === 5 ? 1.5 : 0).lm });
  const s = P.smooth(f, 5);
  assert.strictEqual(s[4], null);
  /* frame 5 is a deep squat next to a gap: it must stay itself, not blend with the standing frames */
  near(P.measure(s[5], 9 / 16, 'left').knee, M.at(1.5).truth.knee, 1e-6);
  near(P.measure(s[3], 9 / 16, 'left').knee, 180, 1e-6);
  const live = P.smoother(3); live.push(M.at(0).lm); live.push(M.at(0).lm); live.reset();
  near(P.measure(live.push(M.at(1.5).lm), 9 / 16, 'left').knee, M.at(1.5).truth.knee, 1e-6);
});
ok('side on or turned to the camera', () => {
  const side = M.at(0).lm; assert.ok(P.turn(side, 9 / 16) < P.SETTINGS.sideOnMax);
  const front = side.map(p => ({ ...p })); front[11].x -= 0.18; front[12].x += 0.18; front[23].x -= 0.12; front[24].x += 0.12;
  assert.ok(P.turn(front, 9 / 16) > P.SETTINGS.sideOnMax);
  const hidden = side.map(p => ({ ...p })); hidden[12].visibility = 0.1; assert.strictEqual(P.turn(hidden, 9 / 16), null);
});
ok('nearest frame in time', () => {
  const f = [0, 0.04, 0.09, 0.2, 0.21].map(t => ({ t }));
  assert.deepStrictEqual([-1, 0, 0.03, 0.06, 0.07, 0.15, 0.204, 0.206, 9].map(t => P.nearest(f, t)), [0, 0, 1, 1, 2, 3, 3, 4, 4]);
  assert.strictEqual(P.nearest([], 1), -1);
});
ok('a whole clip: tracked share, sample rate, side, lowest knee angle', () => {
  const ar = 9 / 16, frames = []; for (let i = 0; i <= 270; i++) frames.push({ t: i / 30, lm: i >= 100 && i < 110 ? null : M.at(i / 30, ar).lm });
  const r = P.read(frames, ar);
  assert.strictEqual(r.side, 'left'); assert.strictEqual(r.n, 271); assert.strictEqual(r.seen, 261); near(r.fps, 30, 1e-6); assert.strictEqual(r.sideOn, true);
  const knees = r.meas.map(m => m.knee).filter(v => v != null); near(Math.min(...knees), 85, 0.5, 'deepest knee');
  near(Math.max(...knees), 180, 0.5, 'tallest knee');
  assert.ok(r.meas.slice(100, 110).every(m => Object.values(m).every(v => v === null)), 'lost frames carry no numbers');
});
console.log(`\n${n} checks passed`);
