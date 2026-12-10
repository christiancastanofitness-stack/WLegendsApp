/* The week in review: one client's training week as a PDF sized for a phone screen (half letter, so it also prints).
   Two steps, both with no dependencies so they run the same in the app and on the server:
     buildWeekReview(client, weekStart, today)  reads the client's record into a plain summary of the week
     renderWeekReview(summary, antonFontBytes)  draws that summary as PDF bytes
   Type is Anton (embedded, slanted for the W Legends italic) for titles and Helvetica for everything else. */
import { HELV, HELVB, ANTON, LOGO } from './week-review-data.mjs';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SPREAD = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const at = s => new Date(s + 'T12:00:00Z'), iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const t = at(s); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
export const mondayOf = s => addDays(s, -((at(s).getUTCDay() + 6) % 7));
const first = n => String(n || '').trim().split(/\s+/)[0];
const num = n => Math.round(n).toLocaleString('en-US');

/* ---------- the summary ---------- */
const fmtSet = v => v.kind === 'time' ? (+v.v >= 60 && +v.v % 60 === 0 ? +v.v / 60 + ' min' : v.v + ' s') : v.kind === 'dist' ? (+v.v >= 1000 && +v.v % 1000 === 0 ? +v.v / 1000 + ' km' : v.v + ' m') : String(v.v);
/** One exercise's sets as "4 x 8" and "135 lb", or set by set when they differ. */
function describe(sets) {
  const vals = sets.map(fmtSet), ws = sets.map(s => +s.w || 0);
  const sr = !vals.some(v => v.trim()) ? `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}` : vals.every(v => v === vals[0]) ? `${sets.length} x ${vals[0]}` : vals.map(v => v || '?').join(', ');
  const load = !ws.some(Boolean) ? '' : ws.every(w => w === ws[0]) ? `${num(ws[0])} lb` : ws.map(w => w ? num(w) : 'BW').join(', ') + ' lb';
  return { sr, load };
}
const volumeOf = sets => sets.reduce((a, s) => a + (s.kind === 'reps' || !s.kind ? (parseFloat(s.v) || 0) * (+s.w || 0) : 0), 0);
/** Which of a week's workouts falls on each weekday: named days keep their day, numbered days take the app's usual spread. */
function byWeekday(week) {
  const out = Array(7).fill(null), named = week.map(d => DAYS.findIndex(n => new RegExp('\\b' + n.slice(0, 3), 'i').test((d.n || '') + ' ' + (d.day || ''))));
  if (week.length <= 7 && named.every(i => i >= 0)) { named.forEach((w, i) => { if (!out[w]) out[w] = week[i]; }); return out; }
  (SPREAD[Math.min(7, week.length)] || []).forEach((w, i) => { out[w] = week[i]; }); return out;
}
/**
 * Read one week out of a client's record.
 * @param {object} c the client record
 * @param {string} weekStart any YYYY-MM-DD date inside the week
 * @param {string} today YYYY-MM-DD, so days still to come read as planned, not missed
 */
export function buildWeekReview(c, weekStart, today) {
  const p = c.program && (Array.isArray(c.program.days) || Array.isArray(c.program.plan)) ? c.program : null, from = mondayOf(weekStart), to = addDays(from, 6);
  const cur = p ? Math.max(1, p.week || 1) : 1, plan = !p ? [] : Array.isArray(p.plan) && p.plan.length ? p.plan.map((d, i) => i === cur - 1 && Array.isArray(p.days) ? p.days : d) : [p.days || []];
  const wi = p && p.start ? Math.floor((Date.parse(from) - Date.parse(mondayOf(p.start))) / 6048e5) : cur - 1;
  const week = byWeekday(plan.length === 1 ? plan[0] : plan[wi] || []), logs = (c.workouts || []).filter(x => x && x.d >= from && x.d <= to);
  let sets = 0, volume = 0;
  const days = DAYS.map((name, i) => {
    const date = addDays(from, i), w = week[i], log = logs.filter(x => x.d === date).pop(), coached = !!(w && w.done && w.done.d === date);
    const base = { name, date, title: (w && (w.t || w.name)) || (log && log.t) || '', items: [], note: '', effort: (coached && w.done.rpe) || (log && log.rpe) || '', by: '' };
    if (!w && !log) return { ...base, status: 'rest' };
    const status = coached || log ? 'done' : date > today ? 'planned' : 'missed';
    if (w) base.items = (w.items || []).map(it => {
      /* a session logged in the app keeps the sets the client did under each lift */
      const did = !coached && log ? ((c.lifts || {})[it.ex] || []).find(l => l.d === date) : null;
      const s = did ? did.sets.map(v => ({ kind: 'reps', v: String(v.r), w: v.w })) : it.sets || [];
      if (status === 'done') { sets += s.length; volume += volumeOf(s); }
      const d = s.length ? describe(s) : { sr: it.rx || '', load: '' };
      return { name: it.ex, sr: d.sr, load: d.load, note: coached ? it.note || '' : '' };
    });
    else base.items = String(log.x || '').split(' · ').filter(Boolean).slice(0, 14).map(t => ({ name: t.slice(0, 80), sr: '', load: '', note: '' }));
    base.note = coached ? w.note || '' : '';
    base.by = coached ? first(w.done.by) : log && log.src === 'ai' ? first(log.by) : '';
    return { ...base, status };
  });
  const training = days.filter(d => d.status !== 'rest'), done = days.filter(d => d.status === 'done'), efforts = done.map(d => +d.effort).filter(Boolean);
  const weighIns = [...(((c.nutri || {}).weights) || []), ...(c.metrics || [])].filter(m => m && m.w && m.d <= to).sort((a, b) => a.d < b.d ? -1 : 1);
  const inWeek = weighIns.filter(m => m.d >= from), before = weighIns.filter(m => m.d < from), nowW = inWeek.length ? inWeek[inWeek.length - 1].w : null;
  return {
    client: c.name || '', coach: first(c.trainer), program: p ? p.name || '' : '', week: p ? Math.max(1, wi + 1) : 0, weeks: p ? Math.max(+p.weeks || 0, plan.length) : 0, from, to, days,
    stats: { done: done.length, planned: training.length, sets, volume: Math.round(volume), effort: efforts.length ? Math.round(efforts.reduce((a, b) => a + b, 0) / efforts.length * 10) / 10 : null,
      weight: nowW ? Math.round(nowW * 10) / 10 : null, weightChange: nowW && before.length ? Math.round((nowW - before[before.length - 1].w) * 10) / 10 : null },
    bests: (c.prs || []).filter(x => x && x.d >= from && x.d <= to).map(x => ({ lift: x.lift, now: x.u === 'time' ? Math.floor(x.now / 60) + ':' + String(x.now % 60).padStart(2, '0') : num(x.now) + ' ' + (x.u || 'lb'), was: x.start && x.start !== x.now ? (x.u === 'time' ? Math.floor(x.start / 60) + ':' + String(x.start % 60).padStart(2, '0') : num(x.start) + ' ' + (x.u || 'lb')) : '' })),
    notes: (c.notes || []).filter(x => x && x.d >= from && x.d <= to && x.x).slice(-3).map(x => ({ text: String(x.x), by: first(x.by) || first(c.trainer) })),
  };
}

/* ---------- drawing ---------- */
const PW = 396, PH = 612, M = 26, CW = PW - M * 2, SLANT = 0.2126, FOOT = 44;
const INK = 0.031, MUTE = 0.36, RULE = 0.8;
const WIDTHS = { H: HELV, B: HELVB, O: HELV, A: ANTON.widths };
/* the PDF sets text in Windows-1252: these are the characters above Latin-1 it has room for */
const CP1252 = { 0x20AC: 128, 0x201A: 130, 0x192: 131, 0x201E: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x2C6: 136, 0x2030: 137, 0x160: 138, 0x2039: 139, 0x152: 140, 0x17D: 142, 0x2018: 145, 0x2019: 146, 0x201C: 147, 0x201D: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x2DC: 152, 0x2122: 153, 0x161: 154, 0x203A: 155, 0x153: 156, 0x17E: 158, 0x178: 159 };
const codes = t => Array.from(String(t == null ? '' : t)).map(ch => { const u = ch.codePointAt(0); return u < 128 || (u >= 160 && u < 256) ? u : CP1252[u] || 63; }).filter(c => c >= 32);
const widthOf = (t, f, size, track = 0) => { const c = codes(t); return c.reduce((a, k) => a + (WIDTHS[f][k - 32] || 0), 0) * size / 1000 + track * c.length; };
const lit = t => '(' + codes(t).map(c => c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8)).join('') + ')';
const n2 = v => (Math.round(v * 100) / 100).toString();
function wrap(t, f, size, max) {
  const out = []; let line = '';
  String(t || '').split(/\s+/).filter(Boolean).forEach(w => { const next = line ? line + ' ' + w : w; if (line && widthOf(next, f, size) > max) { out.push(line); line = w; } else line = next; });
  if (line) out.push(line); return out;
}
/** Cut text to fit a width, ending in three dots. */
function fit(t, f, size, max) { t = String(t || ''); if (widthOf(t, f, size) <= max) return t; while (t.length > 1 && widthOf(t + '...', f, size) > max) t = t.slice(0, -1); return t.trimEnd() + '...'; }

/** One page's drawing commands. y runs down from the top of the page, like a screen. */
class Sheet {
  constructor() { this.ops = []; }
  box(x, y, w, h, gray) { this.ops.push(`${n2(gray)} g ${n2(x)} ${n2(PH - y - h)} ${n2(w)} ${n2(h)} re f`); }
  frame(x, y, w, h, gray, lw = 0.75) { this.ops.push(`${n2(gray)} G ${n2(lw)} w ${n2(x + lw / 2)} ${n2(PH - y - h + lw / 2)} ${n2(w - lw)} ${n2(h - lw)} re S`); }
  rule(x1, y, x2, gray, lw = 0.5) { this.ops.push(`${n2(gray)} G ${n2(lw)} w ${n2(x1)} ${n2(PH - y)} m ${n2(x2)} ${n2(PH - y)} l S`); }
  vrule(x, y1, y2, gray, lw = 0.5) { this.ops.push(`${n2(gray)} G ${n2(lw)} w ${n2(x)} ${n2(PH - y1)} m ${n2(x)} ${n2(PH - y2)} l S`); }
  /** f: H Helvetica, B bold, O oblique, A Anton italic. y is the baseline. align: l, r or c around x. */
  text(t, x, y, f, size, gray, align = 'l', track = 0) {
    const w = widthOf(t, f, size, track) - track, x0 = align === 'r' ? x - w : align === 'c' ? x - w / 2 : x;
    this.ops.push(`BT /${f} ${n2(size)} Tf ${n2(gray)} g ${n2(track)} Tc 1 0 ${f === 'A' ? SLANT : 0} 1 ${n2(x0)} ${n2(PH - y)} Tm ${lit(t)} Tj ET`);
    return w;
  }
  logo(x, y, w, gray) { const k = w / LOGO.w; this.ops.push(`q ${n2(gray)} g ${n2(k)} 0 0 ${n2(k)} ${n2(x)} ${n2(PH - y - LOGO.h * k)} cm ${LOGO.ops} f* Q`); return LOGO.h * k; }
}

const dateShort = s => MONTHS[at(s).getUTCMonth()].slice(0, 3) + ' ' + at(s).getUTCDate();
function range(from, to) {
  const a = at(from), b = at(to), m = d => MONTHS[d.getUTCMonth()];
  return a.getUTCMonth() === b.getUTCMonth() ? `${m(a)} ${a.getUTCDate()} to ${b.getUTCDate()}, ${b.getUTCFullYear()}` : `${m(a)} ${a.getUTCDate()} to ${m(b)} ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
}
const STATUS = { done: 'Done', missed: 'Not logged', planned: 'Coming up', rest: 'Rest' };
const C1 = M, C2 = M + 172, ROW = 15.5;

/**
 * Draw a week summary as a PDF.
 * @param {object} s from buildWeekReview
 * @param {Uint8Array} anton the bytes of fonts/anton-review.ttf
 * @param {{sample?: boolean}} [opt]
 * @returns {Uint8Array}
 */
export function renderWeekReview(s, anton, opt = {}) {
  const pages = []; let pg, y;
  const label = (t, x, yy, gray = MUTE, align = 'l', size = 6.5) => pg.text(String(t).toUpperCase(), x, yy, 'B', size, gray, align, 0.9);
  const newPage = () => {
    pg = new Sheet(); pages.push(pg);
    if (pages.length === 1) return;
    pg.logo(M, 18, 40, INK); label(`Week ${s.week || ''} in review`.replace('  ', ' '), PW - M, 28, INK, 'r'); pg.text(s.client, PW - M, 39, 'H', 7.5, MUTE, 'r');
    y = 58;
  };
  const room = h => { if (y + h > PH - FOOT) newPage(); };

  /* ----- page 1: who, which week, and the week at a glance ----- */
  newPage();
  const HEAD = 204; pg.box(0, 0, PW, HEAD, INK);
  pg.logo(M, 24, 62, 1);
  if (s.week) label(`Week ${s.week} of ${s.weeks}`, PW - M, 38, 1, 'r', 7);
  if (opt.sample) { const w = widthOf('SAMPLE', 'B', 6.5, 0.9) + 10; pg.frame(PW - M - w, 46, w, 14, 1, 0.75); label('Sample', PW - M - 5, 56, 1, 'r'); }
  const tSize = Math.min(64, CW / (widthOf('WEEK IN REVIEW', 'A', 1) + SLANT * 0.72));
  pg.text('WEEK IN REVIEW', M, 138, 'A', tSize, 1);
  pg.text(fit(s.client, 'B', 12, CW * 0.55), M, 166, 'B', 12, 1); pg.text(range(s.from, s.to), PW - M, 166, 'H', 9.5, 1, 'r');
  if (s.program) pg.text(fit(s.program, 'H', 9.5, CW * 0.55), M, 181, 'H', 9.5, 0.84);
  if (s.coach) pg.text('Coach ' + s.coach, PW - M, 181, 'H', 9.5, 0.84, 'r');

  const st = s.stats, cells = [[`${st.done} of ${st.planned}`, 'Workouts done'], [num(st.sets), 'Sets'], [num(st.volume), 'Pounds lifted']];
  if (st.weight) cells.push([String(st.weight), 'Body weight, lb' + (st.weightChange ? (st.weightChange > 0 ? ', up ' : ', down ') + Math.abs(st.weightChange) : '')]);
  else if (st.effort) cells.push([String(st.effort), 'Average effort, of 10']);
  const cw = CW / cells.length; y = HEAD;
  cells.forEach(([big, small], i) => { const x = M + cw * i; if (i) pg.vrule(x, y + 16, y + 58, RULE); pg.text(big, x + (i ? 10 : 0), y + 42, 'A', Math.min(25, (cw - 18) / widthOf(big, 'A', 1)), INK);
    wrap(small.toUpperCase(), 'B', 6, cw - 14).slice(0, 2).forEach((ln, k) => pg.text(ln, x + (i ? 10 : 0), y + 54 + k * 8, 'B', 6, MUTE, 'l', 0.7)); });
  y += 76; pg.rule(M, y, PW - M, INK, 1.5); y += 12;

  const gap = 3, dw = (CW - gap * 6) / 7;
  s.days.forEach((d, i) => {
    const x = M + (dw + gap) * i, done = d.status === 'done', rest = d.status === 'rest', ink = done ? 1 : rest ? 0.62 : INK;
    if (done) pg.box(x, y, dw, 50, INK); else pg.frame(x, y, dw, 50, rest ? RULE : INK, 0.75);
    pg.text(d.name.slice(0, 3).toUpperCase(), x + dw / 2, y + 12, 'B', 6.5, ink, 'c', 0.8);
    pg.text(String(at(d.date).getUTCDate()), x + dw / 2 - 1.5, y + 32, 'A', 17, ink, 'c');
    pg.text(STATUS[d.status].toUpperCase(), x + dw / 2, y + 43.5, 'B', d.status === 'missed' || d.status === 'planned' ? 4.6 : 5.2, ink, 'c', 0.45);
  });
  y += 50 + 22;

  /* ----- each workout: what was planned or done, exercise by exercise ----- */
  s.days.filter(d => d.status !== 'rest').forEach(d => {
    const notes = d.note ? wrap(d.note, 'O', 8.5, CW) : [], rows = d.items.length;
    const meta = d.status === 'done' ? [d.by ? 'Logged with ' + d.by : 'Logged in the app', d.effort ? `effort ${d.effort} of 10` : ''].filter(Boolean).join(', ') : d.status === 'missed' ? 'Planned, no session logged' : 'Planned for later this week';
    room(Math.min(65 + rows * ROW + d.items.filter(it => it.note).length * 12.5 + (notes.length ? notes.length * 11 + 7 : 0) + 16, PH - FOOT - 58));
    pg.rule(M, y, PW - M, INK, 1.5);
    label(`${d.name}, ${dateShort(d.date)}`, M, y + 13);
    const chip = STATUS[d.status].toUpperCase(), cwid = widthOf(chip, 'B', 6.5, 0.9) + 12;
    if (d.status === 'done') pg.box(PW - M - cwid, y + 5, cwid, 14, INK); else pg.frame(PW - M - cwid, y + 5, cwid, 14, INK, 0.75);
    pg.text(chip, PW - M - 6, y + 15, 'B', 6.5, d.status === 'done' ? 1 : INK, 'r', 0.9);
    pg.text(fit((d.title || 'Workout').toUpperCase(), 'A', 20, CW - 8), M, y + 36, 'A', 20, INK);
    pg.text(meta + '.', M, y + 48, 'H', 8, MUTE);
    y += 62;
    const split = d.items.some(it => it.sr || it.load);
    if (split) { label('Exercise', C1, y, MUTE, 'l', 6); label('Sets x reps', C2, y, MUTE, 'l', 6); label('Weight', PW - M, y, MUTE, 'r', 6); y += 5; pg.rule(M, y, PW - M, INK, 0.75); }
    d.items.forEach(it => {
      const extra = it.note ? wrap(it.note, 'O', 7.5, CW - 10).slice(0, 2) : [];
      room(ROW + extra.length * 9.5);
      pg.text(fit(it.name, 'H', 9, split ? C2 - C1 - 8 : CW), C1, y + 11, 'H', 9, INK);
      if (it.sr) pg.text(fit(it.sr, 'B', 9, 96), C2, y + 11, 'B', 9, INK);
      if (it.load) pg.text(fit(it.load, 'H', 9, PW - M - C2 - (it.sr ? widthOf(fit(it.sr, 'B', 9, 96), 'B', 9) + 8 : 0)), PW - M, y + 11, 'H', 9, INK, 'r');
      y += ROW; extra.forEach(ln => { pg.text(ln, C1 + 8, y + 4, 'O', 7.5, MUTE); y += 9.5; }); if (extra.length) y += 3;
      pg.rule(M, y, PW - M, RULE);
    });
    if (notes.length) { y += 13; notes.slice(0, 4).forEach(ln => { room(11); pg.text(ln, M, y, 'O', 8.5, 0.2); y += 11; }); y -= 6; }
    y += 16;
  });

  /* ----- what stood out ----- */
  if (s.bests.length) {
    room(40 + s.bests.length * ROW); pg.rule(M, y, PW - M, INK, 1.5); pg.text('NEW BESTS', M, y + 27, 'A', 21, INK); y += 38;
    s.bests.forEach(b => { pg.text(fit(b.lift, 'H', 9, 180), M, y + 11, 'H', 9, INK); pg.text(b.now, PW - M, y + 11, 'B', 9, INK, 'r'); if (b.was) pg.text('was ' + b.was, PW - M - 78, y + 11, 'H', 8, MUTE, 'r'); y += ROW; pg.rule(M, y, PW - M, RULE); });
    y += 16;
  }
  if (s.notes.length) {
    const blocks = s.notes.map(nt => wrap(nt.text, 'H', 9, CW).slice(0, 8));
    room(40 + blocks[0].length * 12.5); pg.rule(M, y, PW - M, INK, 1.5); pg.text('FROM YOUR COACH', M, y + 27, 'A', 21, INK); y += 42;
    blocks.forEach((lines, i) => { room(lines.length * 12.5 + 16); lines.forEach(ln => { pg.text(ln, M, y, 'H', 9, INK); y += 12.5; }); if (s.notes[i].by) { pg.text(s.notes[i].by, M, y + 1, 'B', 8, MUTE); y += 12; } y += 8; });
  }

  /* ----- foot of every page; the last one closes on the line the brand trains by ----- */
  pages.forEach((sheet, i) => {
    const last = i === pages.length - 1, top = PH - 30;
    if (last) { sheet.box(0, top, PW, 30, INK); sheet.text("IF IT DOESN'T CHALLENGE YOU, IT DOESN'T CHANGE YOU.", M, PH - 11, 'A', 10.5, 1); }
    else sheet.text('thewlegends.com', M, PH - 12, 'H', 7, MUTE);
    sheet.text(`${i + 1} of ${pages.length}`, PW - M, PH - 12, 'H', 7, last ? 1 : MUTE, 'r');
  });

  /* ----- the file ----- */
  const enc = new TextEncoder(), chunks = [], offsets = []; let size = 0;
  const put = v => { const b = typeof v === 'string' ? enc.encode(v) : v; chunks.push(b); size += b.length; };
  const obj = (id, body, stream) => { offsets[id] = size; put(`${id} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  const kids = pages.map((_, i) => `${9 + i * 2} 0 R`).join(' ');
  put('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
  obj(6, `<< /Type /Font /Subtype /TrueType /BaseFont /Anton-Regular /FirstChar 32 /LastChar 255 /Widths [${ANTON.widths.join(' ')}] /FontDescriptor 7 0 R /Encoding /WinAnsiEncoding >>`);
  obj(7, `<< /Type /FontDescriptor /FontName /Anton-Regular /Flags 32 /FontBBox [${ANTON.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${ANTON.ascent} /Descent ${ANTON.descent} /CapHeight ${ANTON.cap} /StemV 140 /FontFile2 8 0 R >>`);
  obj(8, `<< /Length ${anton.length} /Length1 ${anton.length} >>`, anton);
  pages.forEach((sheet, i) => {
    const body = enc.encode(sheet.ops.join('\n'));
    obj(9 + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /H 3 0 R /B 4 0 R /O 5 0 R /A 6 0 R >> >> /Contents ${10 + i * 2} 0 R >>`);
    obj(10 + i * 2, `<< /Length ${body.length} >>`, body);
  });
  const count = 9 + pages.length * 2, xref = size;
  put(`xref\n0 ${count}\n0000000000 65535 f \n` + Array.from({ length: count - 1 }, (_, i) => String(offsets[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
  put(`trailer\n<< /Size ${count} /Root 1 0 R /Info << /Title ${lit(`Week ${s.week || ''} in review, ${s.client}`)} /Author (W Legends) >> >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size); let o = 0; chunks.forEach(b => { out.set(b, o); o += b.length; });
  return out;
}
