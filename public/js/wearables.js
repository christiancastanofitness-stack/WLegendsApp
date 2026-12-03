/* W Legends client portal: wearable data upload.
   Reads exports from Apple Health, Garmin, WHOOP, Oura or any CSV inside the browser.
   The file never leaves the device. Only one summary row per day is saved to the profile.
   Loads after js/extras.js and adds a Wearables section on the Progress tab, a coach tool and an overview card. */
(() => {
'use strict';
const X = window.WLX; if (!X) return;
const W = () => window.WL;
const esc = v => W().esc(v);
const KEEP_DAYS = 180, WINDOW_DAYS = 120;

const MET = [
  { k: 'rhr', n: 'Resting heart rate', u: ' bpm', dp: 0, calm: 1 },
  { k: 'hrv', n: 'HRV', u: ' ms', dp: 0, calm: 2 },
  { k: 'sleep', n: 'Sleep', u: ' h', dp: 1, calm: .2 },
  { k: 'steps', n: 'Steps', u: '', dp: 0, calm: 300 },
  { k: 'rec', n: 'Recovery', u: '%', dp: 0, calm: 3 },
  { k: 'vo2', n: 'VO2 max', u: '', dp: 1, calm: .5, latest: 1 },
  { k: 'wt', n: 'Weight', u: ' lb', dp: 1, calm: .5, latest: 1 }
];
const fmt = (m, v) => v == null ? '' : (m.k === 'steps' ? Math.round(v).toLocaleString('en-US') : (+v).toFixed(m.dp)) + m.u;

/* ---------- dates ---------- */
const iso = d => W().iso(d);
const addDays = (s, n) => { const d = W().pd(s); d.setDate(d.getDate() + n); return iso(d); };
const toDay = v => {
  const s = String(v ?? '').trim(); if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const t = Date.parse(s); return isNaN(t) ? null : iso(new Date(t));
};
const appleTime = s => Date.parse(s.replace(' ', 'T').replace(' ', '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));

/* ---------- daily accumulator ---------- */
function Acc(cutoff) {
  const D = {};
  const day = d => D[d] || (D[d] = { avg: {}, last: {}, src: {}, wo: 0, wm: 0 });
  const ok = d => d && d >= cutoff;
  return {
    avg(d, k, v) { if (!ok(d) || !isFinite(v)) return; const a = day(d).avg; (a[k] = a[k] || [0, 0])[0] += v; a[k][1]++; },
    last(d, k, v) { if (ok(d) && isFinite(v)) day(d).last[k] = v; },
    /* steps and sleep come from several sources (watch and phone). Sum per source, keep the largest. */
    src(d, k, s, v) { if (!ok(d) || !isFinite(v)) return; const o = day(d).src; o[k] = o[k] || {}; o[k][s] = (o[k][s] || 0) + v; },
    max(d, k, v) { if (!ok(d) || !isFinite(v)) return; const o = day(d).src; o[k] = o[k] || {}; o[k]._ = Math.max(o[k]._ || 0, v); },
    workout(d, min) { if (!ok(d)) return; const x = day(d); x.wo++; x.wm += isFinite(min) ? min : 0; },
    done() {
      const out = {};
      for (const [d, x] of Object.entries(D)) {
        const r = {};
        for (const [k, [s, n]] of Object.entries(x.avg)) r[k] = s / n;
        Object.assign(r, x.last);
        for (const [k, o] of Object.entries(x.src)) r[k] = Math.max(...Object.values(o));
        if (x.wo) { r.wo = x.wo; r.wm = Math.round(x.wm); }
        for (const m of MET) if (r[m.k] != null) r[m.k] = +(+r[m.k]).toFixed(m.k === 'steps' ? 0 : m.dp + 1);
        if (Object.keys(r).length) out[d] = r;
      }
      return out;
    }
  };
}

/* ---------- zip reading, no library: the browser's own deflate ---------- */
async function zipEntries(file) {
  const tailLen = Math.min(file.size, 65557 + 20);
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let e = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('That zip file looks damaged. Download the export again.');
  let count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), off = tail.getUint32(e + 16, true);
  if ((off === 0xFFFFFFFF || count === 0xFFFF) && e >= 20 && tail.getUint32(e - 20, true) === 0x07064b50) {
    const at = Number(tail.getBigUint64(e - 12, true)), z = new DataView(await file.slice(at, at + 56).arrayBuffer());
    count = Number(z.getBigUint64(32, true)); size = Number(z.getBigUint64(40, true)); off = Number(z.getBigUint64(48, true));
  }
  const cd = new DataView(await file.slice(off, off + size).arrayBuffer()), dec = new TextDecoder(), out = [];
  for (let p = 0, n = 0; n < count && p + 46 <= cd.byteLength && cd.getUint32(p, true) === 0x02014b50; n++) {
    const method = cd.getUint16(p + 10, true), nl = cd.getUint16(p + 28, true), el = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
    let comp = cd.getUint32(p + 20, true), usize = cd.getUint32(p + 24, true), loc = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nl));
    for (let q = p + 46 + nl, end = q + el; q + 4 <= end;) {
      const id = cd.getUint16(q, true), len = cd.getUint16(q + 2, true);
      if (id === 1) { let r = q + 4; if (usize === 0xFFFFFFFF) { usize = Number(cd.getBigUint64(r, true)); r += 8; } if (comp === 0xFFFFFFFF) { comp = Number(cd.getBigUint64(r, true)); r += 8; } if (loc === 0xFFFFFFFF) loc = Number(cd.getBigUint64(r, true)); }
      q += 4 + len;
    }
    if (!name.endsWith('/')) out.push({ name, method, comp, usize, loc });
    p += 46 + nl + el + cl;
  }
  return out;
}
async function entryStream(file, en, prog) {
  const h = new DataView(await file.slice(en.loc, en.loc + 30).arrayBuffer());
  const start = en.loc + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  const raw = counted(file.slice(start, start + en.comp).stream(), prog);
  if (en.method === 0) return raw;
  if (en.method !== 8) throw new Error('This zip uses a format the portal can\'t open. Unzip it and upload the file inside.');
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser can\'t open zip files. Unzip it first (tap it in the Files app), then upload the file inside.');
  return raw.pipeThrough(new DecompressionStream('deflate-raw'));
}
const entryText = async (file, en) => new Response(await entryStream(file, en)).text();
function counted(stream, prog) {
  if (!prog) return stream;
  let n = 0;
  return stream.pipeThrough(new TransformStream({ transform(ch, c) { n += ch.byteLength; prog(n); c.enqueue(ch); } }));
}

/* ---------- Apple Health export.xml, streamed so a 1 GB export is fine ---------- */
const AH = { HKQuantityTypeIdentifierRestingHeartRate: 'rhr', HKQuantityTypeIdentifierHeartRateVariabilitySDNN: 'hrv', HKQuantityTypeIdentifierVO2Max: 'vo2',
  HKQuantityTypeIdentifierStepCount: 'steps', HKQuantityTypeIdentifierBodyMass: 'wt', HKCategoryTypeIdentifierSleepAnalysis: 'sleep' };
const attr = (s, k) => { const i = s.indexOf(' ' + k + '="'); if (i < 0) return ''; const j = i + k.length + 3; return s.slice(j, s.indexOf('"', j)); };
async function parseApple(textStream, acc) {
  const re = /<(Record|Workout) (?:type|workoutActivityType)="([^"]+)"([^>]*)>/g, reader = textStream.getReader();
  let carry = '', found = 0;
  const scan = s => {
    re.lastIndex = 0; let m;
    while ((m = re.exec(s))) {
      const a = m[3];
      if (m[1] === 'Workout') { const dur = +attr(a, 'duration'), u = attr(a, 'durationUnit'); acc.workout(attr(a, 'startDate').slice(0, 10), u === 'min' ? dur : u === 's' ? dur / 60 : u === 'hr' ? dur * 60 : dur); found++; continue; }
      const k = AH[m[2]]; if (!k) continue;
      const start = attr(a, 'startDate'), d = start.slice(0, 10), src = attr(a, 'sourceName') || '?';
      if (k === 'sleep') {
        if (!attr(a, 'value').includes('Asleep')) continue;
        const end = attr(a, 'endDate'); acc.src(end.slice(0, 10), 'sleep', src, (appleTime(end) - appleTime(start)) / 36e5);
      } else if (k === 'steps') acc.src(d, 'steps', src, +attr(a, 'value'));
      else if (k === 'wt') { const v = +attr(a, 'value'), u = attr(a, 'unit'); acc.last(d, 'wt', u === 'kg' ? v * 2.20462 : u === 'g' ? v / 453.592 : v); }
      else if (k === 'vo2') acc.last(d, 'vo2', +attr(a, 'value'));
      else acc.avg(d, k, +attr(a, 'value'));
      found++;
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const buf = carry + value, cut = buf.lastIndexOf('<');
    scan(buf.slice(0, cut)); carry = buf.slice(cut);
  }
  scan(carry + '>');
  return found;
}

/* ---------- CSV: WHOOP, Oura, Garmin activities, or any sheet with a date column ---------- */
function csvRows(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
const num = v => { const s = String(v ?? '').replace(/[, ]/g, '').replace(/%$/, ''); if (/^\d+:\d\d(:\d\d)?$/.test(s)) { const p = s.split(':').map(Number); return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] + p[1] / 60; } const n = parseFloat(s); return isFinite(n) ? n : NaN; };
function parseCsv(text, acc, name) {
  const rows = csvRows(text.replace(/^﻿/, '')); if (rows.length < 2) return { found: 0 };
  const H = rows[0].map(h => h.trim().toLowerCase()), has = f => H.findIndex(f);
  const dateCol = ['date', 'day', 'summary_date', 'calendar date', 'calendardate', 'cycle start time', 'workout start time', 'sleep onset', 'start time', 'timestamp']
    .map(n => H.indexOf(n)).find(i => i >= 0) ?? -1;
  const dc = dateCol >= 0 ? dateCol : has(h => h.includes('date'));
  if (dc < 0) return { found: 0 };
  const isWorkouts = H.includes('activity type') || H.includes('activity name') || H.includes('workout start time');
  const label = /oura/i.test(name) ? 'Oura' : H.some(h => h.includes('recovery score') || h.includes('day strain')) || /whoop|physiological_cycles|workouts\.csv|sleeps\.csv/i.test(name) ? 'WHOOP' : isWorkouts && H.includes('activity type') ? 'Garmin' : 'CSV';
  let found = 0;
  if (isWorkouts) {
    const durCol = has(h => h.includes('duration')) >= 0 ? has(h => h.includes('duration')) : H.indexOf('time');
    for (const r of rows.slice(1)) { const d = toDay(r[dc]); if (!d) continue; let m = num(r[durCol]); if (durCol >= 0 && /sec/.test(H[durCol])) m /= 60; acc.workout(d, m); found++; }
    return { found, label, kind: 'workouts' };
  }
  const cols = {
    rhr: has(h => h.includes('resting') && (h.includes('heart') || h.includes('hr') || h.includes('pulse'))),
    hrv: has(h => h.includes('hrv') || h.includes('heart rate variability')),
    sleep: has(h => /asleep duration|total sleep|sleep duration|sleep time|hours of sleep|^sleep$|^sleep \(h/.test(h) && !/in bed|need|debt|performance|efficiency|score|latency|onset/.test(h)),
    steps: has(h => h.includes('step') && !h.includes('goal')),
    vo2: has(h => h.includes('vo2')),
    rec: has(h => h.includes('recovery score') || h.includes('readiness score') || h === 'readiness'),
    wt: has(h => h.includes('weight'))
  };
  for (const r of rows.slice(1)) {
    const d = toDay(r[dc]); if (!d) continue;
    for (const [k, i] of Object.entries(cols)) {
      if (i < 0) continue; let v = num(r[i]); if (!isFinite(v) || v <= 0) continue;
      if (k === 'sleep') { const h = H[i]; v = /min/.test(h) ? v / 60 : /sec|\(s\)/.test(h) ? v / 3600 : /hour|\(h/.test(h) ? v : v > 1440 ? v / 3600 : v > 24 ? v / 60 : v; acc.max(d, 'sleep', v); }
      else if (k === 'steps') acc.max(d, 'steps', v);
      else if (k === 'wt') acc.last(d, 'wt', /kg/.test(H[i]) ? v * 2.20462 : v);
      else if (k === 'vo2') acc.last(d, 'vo2', v);
      else acc.avg(d, k, v);
      found++;
    }
  }
  return { found, label };
}

/* ---------- Garmin full account export (JSON daily summaries) ---------- */
function walkGarmin(o, acc, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 6) return 0;
  if (Array.isArray(o)) return o.reduce((n, x) => n + walkGarmin(x, acc, depth + 1), 0);
  let n = 0;
  const cd = o.calendarDate && typeof o.calendarDate === 'object' ? o.calendarDate.date : o.calendarDate, d = toDay(cd);
  if (d) {
    if (o.restingHeartRate > 0) { acc.avg(d, 'rhr', +o.restingHeartRate); n++; }
    if (o.totalSteps > 0) { acc.max(d, 'steps', +o.totalSteps); n++; }
    const sl = ['deepSleepSeconds', 'lightSleepSeconds', 'remSleepSeconds'].reduce((s, k) => s + (+o[k] || 0), 0);
    if (sl > 0) { acc.max(d, 'sleep', sl / 3600); n++; }
    if (o.vo2MaxValue > 0) { acc.last(d, 'vo2', +o.vo2MaxValue); n++; }
    if (o.lastNightAvg > 0) { acc.avg(d, 'hrv', +o.lastNightAvg); n++; }
  }
  for (const v of Object.values(o)) if (v && typeof v === 'object') n += walkGarmin(v, acc, depth + 1);
  return n;
}

/* ---------- read any supported file ---------- */
async function readFile(file, cutoff, prog) {
  const acc = Acc(cutoff), name = file.name || 'file', low = name.toLowerCase();
  let label = '', found = 0;
  if (low.endsWith('.zip')) {
    const list = await zipEntries(file);
    const xml = list.filter(e => /\.xml$/i.test(e.name) && !/cda/i.test(e.name)).sort((a, b) => b.usize - a.usize)[0];
    const json = list.filter(e => /\.json$/i.test(e.name) && /UDSFile|sleepData|MaxMet|hrv/i.test(e.name));
    const csv = list.filter(e => /\.csv$/i.test(e.name) && e.usize < 60e6);
    if (xml) { label = 'Apple Health'; found = await parseApple((await entryStream(file, xml, b => prog(b / xml.comp))).pipeThrough(new TextDecoderStream()), acc); }
    else if (json.length) { label = 'Garmin'; for (const [i, e] of json.entries()) { try { found += walkGarmin(JSON.parse(await entryText(file, e)), acc); } catch (err) { /* skip a file that isn't JSON */ } prog((i + 1) / json.length); } }
    else if (csv.length) { const labels = new Set(); for (const [i, e] of csv.entries()) { const r = parseCsv(await entryText(file, e), acc, e.name); found += r.found; if (r.found) labels.add(r.label); prog((i + 1) / csv.length); } label = [...labels].join(' and ') || 'CSV'; }
    else throw new Error('No health data found in that zip. Upload the export.zip from Apple Health, a Garmin export, or a CSV.');
  } else if (low.endsWith('.xml')) {
    label = 'Apple Health'; found = await parseApple(counted(file.stream(), b => prog(b / file.size)).pipeThrough(new TextDecoderStream()), acc);
  } else if (low.endsWith('.json')) {
    label = 'Garmin'; found = walkGarmin(JSON.parse(await file.text()), acc);
  } else if (low.endsWith('.csv') || low.endsWith('.txt')) {
    const r = parseCsv(await file.text(), acc, name); found = r.found; label = r.label || 'CSV';
  } else throw new Error('Upload a .zip, .xml, .csv or .json file.');
  const days = acc.done();
  return { label, found, days };
}

/* ---------- profile storage ---------- */
function sample() {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const days = {}, end = '2026-11-30';
  for (let i = 74; i >= 0; i--) {
    const d = addDays(end, -i), t = (74 - i) / 74, wd = W().pd(d).getDay(), train = [1, 3, 4, 6].includes(wd);
    const r = { rhr: +(58.5 - 4 * t + (rnd() - .5) * 3).toFixed(1), hrv: +(41 + 8 * t + (rnd() - .5) * 10).toFixed(1),
      sleep: +(6.3 + .7 * t + (rnd() - .5) * 1.4).toFixed(2), steps: Math.round(7200 + 2600 * t + (rnd() - .5) * 4200) };
    if (i === 0) { r.hrv = 39; r.rhr = 60; r.sleep = 5.6; }
    if (i % 14 === 0) r.vo2 = +(41 + 4 * t).toFixed(1);
    if (train) { r.wo = 1; r.wm = 55 + Math.round(rnd() * 25); }
    days[d] = r;
  }
  return { days, imports: [{ d: end, src: 'Apple Health', file: 'Sample data', n: 75, from: addDays(end, -74), to: end }] };
}
function ensureW(c) { if (c && !c.wear) c.wear = c.id === 'jordan' ? sample() : { days: {}, imports: [] }; return c; }
function merge(c, res, fileName) {
  const all = c.wear.days;
  for (const [d, r] of Object.entries(res.days)) all[d] = { ...(all[d] || {}), ...r };
  const keep = Object.keys(all).sort().slice(-KEEP_DAYS), next = {}; keep.forEach(d => next[d] = all[d]); c.wear.days = next;
  const ds = Object.keys(res.days).sort();
  c.wear.imports.push({ d: W().today(), src: res.label, file: fileName, n: ds.length, from: ds[0], to: ds.at(-1) });
}

/* ---------- numbers for display ---------- */
const sorted = c => Object.keys(c.wear.days).sort();
function stats(c) {
  const ds = sorted(c); if (!ds.length) return null;
  const end = ds.at(-1), days = c.wear.days;
  const avg = (k, a, b) => { const v = ds.filter(d => d >= a && d <= b).map(d => days[d][k]).filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const lastOf = k => { for (let i = ds.length - 1; i >= 0; i--) if (days[ds[i]][k] != null) return [ds[i], days[ds[i]][k]]; return null; };
  const firstOf = k => { for (const d of ds) if (days[d][k] != null) return [d, days[d][k]]; return null; };
  const tiles = MET.map(m => {
    if (!ds.some(d => days[d][m.k] != null)) return null;
    if (m.latest) { const l = lastOf(m.k), f = firstOf(m.k), ch = l && f && l[0] !== f[0] ? l[1] - f[1] : null;
      return { m, v: l[1], sub: ch == null ? 'As of ' + W().fd(l[0]) : Math.abs(ch) < m.calm ? 'Steady since ' + W().fd(f[0]) : (ch > 0 ? 'Up ' : 'Down ') + fmt(m, Math.abs(ch)) + ' since ' + W().fd(f[0]) }; }
    const a7 = avg(m.k, addDays(end, -6), end), base = avg(m.k, addDays(end, -36), addDays(end, -7));
    if (a7 == null) return null;
    const ch = base == null ? null : a7 - base;
    return { m, v: a7, sub: '7 day average' + (ch == null ? '' : Math.abs(ch) < m.calm ? ', steady vs your normal' : ', ' + (ch > 0 ? 'up ' : 'down ') + fmt(m, Math.abs(ch)) + ' vs your normal') };
  }).filter(Boolean);
  const night = days[end], norm = k => avg(k, addDays(end, -30), addDays(end, -1));
  const flags = [], notes = [];
  if (night.hrv != null && norm('hrv') != null) { notes.push(`HRV ${fmt(MET[1], night.hrv)} (normal ${fmt(MET[1], norm('hrv'))})`); if (night.hrv < norm('hrv') * .9) flags.push('hrv'); }
  if (night.rhr != null && norm('rhr') != null) { notes.push(`resting HR ${fmt(MET[0], night.rhr)} (normal ${fmt(MET[0], norm('rhr'))})`); if (night.rhr > norm('rhr') + 3) flags.push('rhr'); }
  if (night.sleep != null) { notes.push(`sleep ${fmt(MET[2], night.sleep)}`); if (night.sleep < 6) flags.push('sleep'); }
  if (night.rec != null) { notes.push(`recovery ${fmt(MET[4], night.rec)}`); if (night.rec < 34) flags.push('rec', 'rec'); }
  const read = !notes.length ? null : flags.length >= 2 ? { t: 'Under recovered', x: 'Two or more numbers are off your normal. Check in with your coach before going heavy.' }
    : flags.length === 1 ? { t: 'Mostly recovered', x: 'One number is off your normal. Train as planned and listen to your body.' }
    : { t: 'Recovered', x: 'Your numbers are at or better than your normal.' };
  const wk = ds.filter(d => d >= addDays(end, -6)).reduce((s, d) => s + (days[d].wo || 0), 0);
  return { end, tiles, read, notes, wk, count: ds.length };
}

/* ---------- chart: one line, labels in HTML so text stays sharp on phones ---------- */
let metric = 'rhr';
function chart(c) {
  const ds = sorted(c), days = c.wear.days, avail = MET.filter(m => ds.some(d => days[d][m.k] != null));
  if (!avail.length) return '';
  if (!avail.some(m => m.k === metric)) metric = avail[0].k;
  const m = MET.find(x => x.k === metric), pts = ds.map(d => [d, days[d][m.k]]).filter(p => p[1] != null);
  const t0 = W().pd(ds[0]).getTime(), t1 = W().pd(ds.at(-1)).getTime(), span = (t1 - t0) || 1;
  const vs = pts.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * .15 || 1;
  const X = d => ((W().pd(d).getTime() - t0) / span * 1000).toFixed(1), Y = v => (8 + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * 184).toFixed(1);
  let path = '', prev = null;
  for (const [d, v] of pts) { path += (prev && (W().pd(d) - W().pd(prev)) <= 2 * 864e5 ? 'L' : 'M') + X(d) + ' ' + Y(v); prev = d; }
  const marks = pts.length < 25 ? pts.map(([d, v]) => `<circle cx="${X(d)}" cy="${Y(v)}" r="5" vector-effect="non-scaling-stroke"/>`).join('') : '';
  const last = pts.at(-1);
  return `<div class="card x-row"><div class="head" style="margin-bottom:12px"><h3>Trend</h3><div class="chips">${avail.map(x => `<button class="chip" type="button" data-wx="metric" data-k="${x.k}" aria-pressed="${x.k === metric}">${x.n}</button>`).join('')}</div></div>
    <div class="wx-chart-top"><span class="soft small">${esc(m.n)}, ${pts.length} days with data. Range ${fmt(m, lo)} to ${fmt(m, hi)}.</span><span class="disp" style="font-size:24px">${fmt(m, last[1])}</span></div>
    <svg class="wx-chart" viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label="${esc(m.n)} from ${W().fd(ds[0])} to ${W().fd(ds.at(-1))}, latest ${fmt(m, last[1])}">
      ${[0, 1, 2, 3].map(i => `<line x1="0" x2="1000" y1="${8 + i * 61.3}" y2="${8 + i * 61.3}" stroke="#262626" vector-effect="non-scaling-stroke"/>`).join('')}
      <path d="${path}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${marks}</svg>
    <div class="wx-chart-x soft small"><span>${W().fd(ds[0])}</span><span>${W().fd(ds.at(-1))}</span></div></div>`;
}

/* ---------- the panel, shared by client and coach ---------- */
let status = null, armed = false, busy = false;
const HOW = [
  ['Apple Watch or iPhone', 'Open the Health app, tap your photo at the top right, then Export All Health Data. Save the file to Files, then upload export.zip here. Big exports take a minute or two.'],
  ['Garmin', 'Daily stats: on garmin.com, open your account, then Data Management, then Export Your Data. Garmin emails a zip, usually within a few days. Upload that zip. Workouts only: on Garmin Connect on the web, open All Activities and choose Export CSV.'],
  ['WHOOP', 'Request a data export in the WHOOP app settings. You get a zip by email. Upload the zip as it is.'],
  ['Oura', 'Export your data as CSV from your Oura account on the web, then upload the file.'],
  ['Anything else', 'Any CSV works if it has a date column plus columns for resting heart rate, HRV, sleep, steps or VO2 max.']
];
function panel(c, coach) {
  ensureW(c);
  const st = stats(c), f = esc(W().first(c.name)), sampleOnly = c.wear.imports.length && c.wear.imports.every(i => i.file === 'Sample data');
  const msg = status && status.id === c.id ? `<p class="wx-msg${status.err ? ' err' : ''}" role="status">${esc(status.text)}</p>` : '';
  const upload = `<div class="card" id="wxUpload"><h3>${coach ? 'Upload a file for ' + f : 'Upload your data'}</h3>
    <p class="soft small" style="margin:6px 0 14px">The file is read on this device and never sent anywhere. Only one summary row per day is saved${coach ? '' : ', and your coach can see it'}.</p>
    ${msg}<label class="wx-drop" id="wxDrop"><input type="file" id="wxFile" accept=".zip,.xml,.csv,.json,.txt" ${busy ? 'disabled' : ''}>
      <span class="disp" style="font-size:20px">${busy ? 'Reading your file' : 'Choose a file'}</span><span class="soft small" id="wxProg">${busy ? 'Starting' : 'or drop it here. Apple Health zip, Garmin zip, WHOOP zip, or a CSV.'}</span></label>
    <div class="wx-how">${HOW.map(([t, x], i) => `<details${i === 0 && !st ? ' open' : ''}><summary>${t}</summary><p class="soft small">${x}</p></details>`).join('')}</div></div>`;
  const hist = `<div class="card"><h3>Imports</h3>${c.wear.imports.length ? `<div class="list" style="margin-top:12px">${W().byDate(c.wear.imports).slice(0, 6).map(i => `<div><strong>${esc(i.src)}</strong><p class="soft small">${esc(i.file)} · ${i.n} days${i.from ? ', ' + W().fd(i.from) + ' to ' + W().fd(i.to) : ''} · added ${W().fd(i.d)}</p></div>`).join('')}</div>
    <button class="btn ghost" type="button" data-wx="remove" style="margin-top:16px">${armed ? 'Tap again to remove it all' : 'Remove all wearable data'}</button>` : '<p class="empty" style="margin-top:8px">Nothing imported yet.</p>'}</div>`;
  const head = coach ? '' : `<div class="head"><div><p class="soft">Apple Watch, Garmin, WHOOP, Oura</p><h1>Wearables</h1></div><p class="soft" style="max-width:46ch">Bring in your sleep, heart rate, HRV and steps so your coach can see how you recover between sessions.</p></div>`;
  if (!st) return `<div data-wx-for="${esc(c.id)}">${head}<div class="grid g2" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)">${upload}${hist}</div></div>`;
  return `<div data-wx-for="${esc(c.id)}">${head}
    ${sampleOnly ? '<p class="flag" style="margin-bottom:14px">Sample data. Upload a real export to replace it.</p>' : ''}
    ${st.read ? `<div class="card wx-read"><div><p class="soft small">${coach ? f + "'s" : 'Your'} watch read, night of ${W().fd(addDays(st.end, -1))}</p><h2 style="margin:6px 0 6px">${st.read.t}</h2><p>${st.read.x}</p></div><p class="soft small">${esc(st.notes.join(', '))}. Normal is ${coach ? f + "'s" : 'your'} 30 day average. A guide for training, not medical advice.</p></div>` : ''}
    <div class="wx-tiles x-row">${st.tiles.map(t => `<div class="card stat"><div class="k">${t.m.n}</div><div class="v">${fmt(t.m, t.v)}</div><div class="soft small">${esc(t.sub)}</div></div>`).join('')}${st.wk ? `<div class="card stat"><div class="k">Workouts on the watch</div><div class="v">${st.wk}</div><div class="soft small">In the last 7 days</div></div>` : ''}</div>
    ${chart(c)}
    <div class="grid g2 x-row" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)">${upload}${hist}</div></div>`;
}
const overviewCard = c => {
  ensureW(c); const st = stats(c);
  if (!st) return `<div class="card x-row wx-mini"><div><p class="soft small">Wearables</p><h3 style="margin:6px 0 6px">Bring in your watch data</h3><p class="soft">Apple Watch, Garmin, WHOOP or Oura. Your coach sees how you recover between sessions.</p></div><button class="btn ghost" type="button" data-act="go" data-k="progress" data-to="pg-wearables">Upload your data</button></div>`;
  const pick = ['rhr', 'hrv', 'sleep', 'steps'].map(k => st.tiles.find(t => t.m.k === k)).filter(Boolean);
  return `<div class="card x-row wx-mini"><div><p class="soft small">From your watch · latest ${W().fd(st.end)}</p><h3 style="margin:6px 0 6px">${st.read ? st.read.t : 'Your last 7 days'}</h3><p class="soft small">${pick.map(t => t.m.n + ' ' + fmt(t.m, t.v)).join(' · ')}</p></div><button class="btn ghost" type="button" data-act="go" data-k="progress" data-to="pg-wearables">See your trends</button></div>`;
};

/* ---------- import ---------- */
const targetClient = () => { const el = document.querySelector('[data-wx-for]'); return el && W().db.clients.find(c => c.id === el.dataset.wxFor); };
async function handle(file) {
  const c = targetClient(); if (!c || !file || busy) return;
  ensureW(c); busy = true; status = null; W().render();
  const prog = p => { const el = document.getElementById('wxProg'); if (el) el.textContent = Math.min(99, Math.round(p * 100)) + '% read'; };
  try {
    const res = await readFile(file, addDays(W().today(), -WINDOW_DAYS), prog);
    const n = Object.keys(res.days).length;
    if (!n) throw new Error(res.found ? 'That file has no data from the last ' + WINDOW_DAYS + ' days.' : 'No health data found in that file. Check it is the right export.');
    if (c.wear.imports.every(i => i.file === 'Sample data')) { c.wear.days = {}; c.wear.imports = []; }
    merge(c, res, file.name);
    const what = MET.filter(m => Object.values(res.days).some(r => r[m.k] != null)).map(m => /^[A-Z0-9]{2,}/.test(m.n) ? m.n : m.n.toLowerCase());
    const wo = Object.values(res.days).some(r => r.wo);
    const ds = Object.keys(res.days).sort();
    status = { id: c.id, text: `Imported ${n} days from ${res.label}, ${W().fd(ds[0])} to ${W().fd(ds.at(-1))}: ${[...what, ...(wo ? ['workouts'] : [])].join(', ')}.` };
    W().save(); W().toast('Wearable data imported');
  } catch (e) {
    status = { id: c.id, err: 1, text: e && e.message && !/^[A-Z][a-z]+Error/.test(e.message) && e.message.length < 200 ? e.message : 'That file couldn\'t be read. Try the export again, or unzip it and upload the file inside.' };
  }
  busy = false; W().render();
}
document.addEventListener('change', e => { if (e.target.id === 'wxFile' && e.target.files[0]) handle(e.target.files[0]); });
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('#wxDrop'); if (z) { e.preventDefault(); z.classList.add('on'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('#wxDrop'); if (z) z.classList.remove('on'); });
document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('#wxDrop'); if (!z) return; e.preventDefault(); z.classList.remove('on'); if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-wx]'); if (!b) return;
  if (b.dataset.wx === 'metric') { metric = b.dataset.k; return W().render(); }
  if (b.dataset.wx === 'remove') {
    const c = targetClient(); if (!c) return;
    if (!armed) { armed = true; b.textContent = 'Tap again to remove it all'; setTimeout(() => { armed = false; }, 5000); return; }
    armed = false; c.wear = { days: {}, imports: [] }; status = null; W().save(); W().render(); W().toast('Wearable data removed');
  }
});

/* ---------- register with the portal ---------- */
X.views.wearables = c => panel(c, false);
X.tools.push(['wearables', 'Wearables']);
X.toolViews.wearables = c => `<p class="soft small" style="margin-bottom:12px">What ${esc(W().first(c.name))} sees under Wearables on their Progress tab. You can also upload a file they send you.</p>` + panel(c, true);
const prevAfter = X.after;
X.after = (tab, c) => {
  prevAfter(tab, c);
  if (c && tab === 'overview') { const v = document.getElementById('view'); if (v) v.insertAdjacentHTML('beforeend', overviewCard(c)); }
};
window.WLW = { readFile, stats, ensure: ensureW };
})();
