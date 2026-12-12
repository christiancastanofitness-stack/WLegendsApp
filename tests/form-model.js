/* A side view body moving through squats, built from known joint angles. Test data only: lets the measurement be checked
   against numbers that are true by construction. Works in node and in the browser (window.FCMODEL). */
(function (root) {
  const rad = d => d * Math.PI / 180;
  /* K knee angle, s shin tilt forward, T trunk lean, u upper arm forward of straight down, E elbow angle. ar = width / height. */
  function body({ K = 180, s = 0, T = 0, u = 20, E = 60 }, ar = 9 / 16, far = 0.55) {
    const LS = 0.2, LT = 0.2, LK = 0.25, LU = 0.13, LF = 0.12;
    const q = 180 - K - s, w = E - u;
    const ankle = { x: 0.5 * ar, y: 0.86 };
    const knee = { x: ankle.x + LS * Math.sin(rad(s)), y: ankle.y - LS * Math.cos(rad(s)) };
    const hip = { x: knee.x - LT * Math.sin(rad(q)), y: knee.y - LT * Math.cos(rad(q)) };
    const sh = { x: hip.x + LK * Math.sin(rad(T)), y: hip.y - LK * Math.cos(rad(T)) };
    const el = { x: sh.x + LU * Math.sin(rad(u)), y: sh.y + LU * Math.cos(rad(u)) };
    const wr = { x: el.x + LF * Math.sin(rad(w)), y: el.y - LF * Math.cos(rad(w)) };
    const heel = { x: ankle.x - 0.02, y: ankle.y + 0.03 }, toe = { x: ankle.x + 0.07, y: ankle.y + 0.035 };
    const nose = { x: sh.x + 0.09 * Math.sin(rad(T)) + 0.03, y: sh.y - 0.09 * Math.cos(rad(T)) };
    const lm = Array.from({ length: 33 }, () => ({ x: nose.x / ar, y: nose.y, z: 0, visibility: 0.9 }));
    const put = (i, p, v, dx = 0) => { lm[i] = { x: (p.x + dx) / ar, y: p.y, z: 0, visibility: v }; };
    /* left side faces the camera; the right side sits a little behind it and is seen less well */
    [[11, sh], [13, el], [15, wr], [23, hip], [25, knee], [27, ankle], [29, heel], [31, toe]].forEach(([i, p]) => put(i, p, 0.97));
    [[12, sh], [14, el], [16, wr], [24, hip], [26, knee], [28, ankle], [30, heel], [32, toe]].forEach(([i, p]) => put(i, p, far, 0.012));
    return { lm, truth: { knee: K, hip: 180 - (T + q), shoulder: u + T, elbow: E, trunk: T } };
  }
  /* squats: one every `period` seconds, standing tall to a 85 degree knee */
  function pose(t, period = 3) {
    const d = 0.5 * (1 - Math.cos(2 * Math.PI * t / period));
    return { K: 180 - 95 * d, s: 28 * d, T: 4 + 34 * d, u: 20 + 25 * d, E: 60 };
  }
  const at = (t, ar, period) => body(pose(t, period), ar);
  const api = { body, pose, at };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FCMODEL = api;
})(typeof window !== 'undefined' ? window : globalThis);
