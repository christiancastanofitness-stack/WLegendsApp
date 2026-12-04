/* W Legends client portal: nutrition.
   A plan with calories and macros, a food log that can read a meal photo, recipes and supplements,
   plus the coach dashboard. Loads after js/nutrition-data.js and js/events.js.

   Guardrails that live in this file:
   - A health screen answer (eating disorder history, pregnancy, diabetes, kidney disease, medical diet)
     stops the app from generating a plan. The coach reviews and sets targets by hand.
   - Generated targets never go under 1,200 calories for women or 1,500 for men.
     A coach can go lower only by ticking a confirmation, and the client record is flagged.
   - Coach targets always replace generated ones, and stay until the coach clears them.
   - Photo and recipe features call Claude through the viewer (claude.use("sample")). Where that
     is not available the buttons hide and search, label entry and the built in recipes still work. */
(() => {
'use strict';
const X = window.WLX, D = window.WLN; if (!X || !D) return;
const W = () => window.WL;
const esc = v => W().esc(v);
const $id = id => document.getElementById(id);
const r0 = n => Math.round(n), r1 = n => Math.round(n * 10) / 10;
const fmtN = n => r0(n).toLocaleString('en-US');
const first = n => W().first(n || 'your coach');
const addDays = (s, n) => { const d = W().pd(s); d.setDate(d.getDate() + n); return W().iso(d); };
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;

/* ---------- reference data ---------- */
const FOODS = D.FOODS.trim().split('\n').map(l => { const [id, n, k, p, c, f, flags, unit, ug] = l.split('|'); return { id, n, k: +k, p: +p, c: +c, f: +f, flags: flags || '', unit, ug: +ug }; });
const FOOD = Object.fromEntries(FOODS.map(f => [f.id, f]));
const BASE_RECIPES = D.RECIPES.trim().split('\n').map(l => { const [id, t, cat, min, serves, ing, steps] = l.split('|'); return { id, t, cat, min: +min, serves: +serves, ing: ing.split(';').map(x => { const [fid, g] = x.split(':'); return [fid, +g]; }).filter(x => FOOD[x[0]]), steps: steps.split('~') }; });
const FOOD_LIST = FOODS.map(f => f.id + ': ' + f.n).join('\n');

const ACT = [
  { n: 'Sedentary', x: 'desk job, little training', f: 1.2 }, { n: 'Lightly active', x: '1 to 3 sessions a week', f: 1.375 },
  { n: 'Moderately active', x: '3 to 5 sessions a week', f: 1.55 }, { n: 'Very active', x: '6 to 7 hard sessions a week', f: 1.725 },
  { n: 'Athlete', x: 'two sessions a day, or a physical job plus training', f: 1.9 }
];
/* cal: share of maintenance. fat: share of calories. Protein is set first for every goal: 1 g per lb of body weight (PROTEIN_PER_LB). */
const PROTEIN_PER_LB = 1;
const GOALS = {
  fatloss: { n: 'Fat loss', cal: .825, pro: 1.2, proBW: .9, fat: .25 },
  muscle: { n: 'Muscle gain', cal: 1.075, pro: 1, proBW: .8, fat: .28 },
  recomp: { n: 'Body recomposition', cal: 1, pro: 1.1, proBW: .85, fat: .28 },
  performance: { n: 'Athletic performance', cal: 1, pro: 1, proBW: .8, fat: .25 }
};
const FLOOR = sex => sex === 'Female' ? 1200 : 1500;
const DIETS = { none: '', pescatarian: 'm', vegetarian: 'mfs', vegan: 'mfsedh' };
const ALLERGENS = [['d', 'Dairy'], ['e', 'Eggs'], ['g', 'Gluten'], ['n', 'Tree nuts'], ['p', 'Peanuts'], ['y', 'Soy'], ['f', 'Fish'], ['s', 'Shellfish']];
const HEALTH = [['ed', 'History of an eating disorder'], ['preg', 'Pregnant or breastfeeding'], ['diab', 'Diabetes'], ['kidney', 'Kidney disease'], ['glp1', 'Taking a GLP-1 medication, like Ozempic, Wegovy, Mounjaro or Zepbound'], ['other', 'Another condition that needs a medical diet']];
const HEALTHS = Object.fromEntries(HEALTH);
const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'], CATS = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Shake'];
const CONF = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence, check this' };
const LEGAL = '<p class="soft small nx-legal">General nutrition coaching. Not medical advice, and not a substitute for a registered dietitian or physician.</p>';

/* ---------- food items: amount times a per unit basis ---------- */
const val = i => ({ k: i.b.k * i.a, p: i.b.p * i.a, c: i.b.c * i.a, f: i.b.f * i.a });
const sum = items => items.reduce((t, i) => { const v = val(i); t.k += v.k; t.p += v.p; t.c += v.c; t.f += v.f; return t; }, { k: 0, p: 0, c: 0, f: 0 });
const foodItem = (fd, grams) => ({ n: fd.n, u: 'g', a: grams, b: { k: fd.k / 100, p: fd.p / 100, c: fd.c / 100, f: fd.f / 100 }, id: fd.id });

/* ---------- recipes ---------- */
const allRecipes = () => [...(W().db.recipes || []), ...BASE_RECIPES];
function recipeMacros(r) {
  if (r.macros) return r.macros;
  const t = sum(r.ing.map(([id, g]) => foodItem(FOOD[id], g))), s = r.serves || 1;
  return { k: t.k / s, p: t.p / s, c: t.c / s, f: t.f / s };
}
const recipeFlags = r => r.macros ? '?' : [...new Set(r.ing.flatMap(([id]) => [...FOOD[id].flags]))].join('');
function recipeTags(r) {
  const fl = recipeFlags(r), m = recipeMacros(r), t = [], has = s => [...s].some(ch => fl.includes(ch));
  if (m.k && m.p * 4 / m.k >= .3) t.push('High protein');
  if (fl === '?') t.push('Check ingredients');
  else { if (!has('mfsedh')) t.push('Vegan'); else if (!has('mfs')) t.push('Vegetarian'); if (!has('g')) t.push('Gluten free'); if (!has('d')) t.push('Dairy free'); }
  if (r.min <= 10) t.push('10 minutes or less');
  return t;
}
const dislikeWords = q => String(q.dislikes || '').toLowerCase().split(/[,;]/).map(s => s.trim()).filter(s => s.length > 2);
function fits(r, q) {
  const fl = recipeFlags(r); if (fl === '?') return false;
  const bad = (DIETS[q.diet] || '') + (q.allergies || []).join(''), dis = dislikeWords(q);
  return ![...bad].some(ch => fl.includes(ch)) && !r.ing.some(([id]) => dis.some(w => FOOD[id].n.toLowerCase().includes(w)));
}
const recipeMeal = (r, sv, slot) => ({ id: uid('m'), t: slot, name: r.t, src: 'recipe', items: r.macros ? [{ n: r.t, u: 'serving', a: sv, b: { ...r.macros } }] : r.ing.map(([id, g]) => foodItem(FOOD[id], r1(g / r.serves * sv))) });
const mbar = m => { const kc = m.p * 4 + m.c * 4 + m.f * 9 || 1, pc = [m.p * 4, m.c * 4, m.f * 9].map(x => Math.round(x / kc * 100)); return `<span class="nx-bar" role="img" aria-label="Protein ${pc[0]}%, carbs ${pc[1]}%, fat ${pc[2]}% of calories">${pc.map(p => `<i style="width:${p}%"></i>`).join('')}</span>`; };

/* ---------- the plan ---------- */
function prefill(c) {
  const q = c.intake || {}, a = c.assess && c.assess.last, m = c.metrics.length ? W().byDate(c.metrics)[0] : null;
  const days = q.days == null ? 4 : +q.days;
  let lvl = days <= 2 ? 1 : days <= 4 ? 2 : 3;
  if (q.work === 'On my feet') lvl++;
  if (!days) lvl = q.work === 'On my feet' ? 1 : 0;
  return { age: q.age || '', sex: q.sex || '', heightIn: inches(q.height), weight: (m && m.w) || (a && a.w) || +q.weight || '', bf: (a && a.bf) || (m && m.bf) || '', lbm: '',
    activity: Math.min(4, lvl), days, goal: { strength: 'recomp', muscle: 'muscle', fatloss: 'fatloss', hybrid: 'performance', health: 'recomp' }[q.goal] || 'recomp',
    diet: q.diet || 'none', allergies: q.allergies || [], dislikes: q.dislikes || '', meals: 4, health: q.nhealth || [] };
}
/* height as people type it: 5 ft 10, 5'10", 70 in, 178 cm */
function inches(t) {
  t = String(t || '').toLowerCase(); let m;
  if ((m = /(\d)\s*(?:ft|feet|foot|'|’)\s*(\d{1,2})?/.exec(t))) return +m[1] * 12 + (+m[2] || 0);
  if ((m = /(\d{3})\s*(?:cm)?/.exec(t)) && +m[1] >= 120 && +m[1] <= 230) return Math.round(+m[1] / 2.54);
  if ((m = /^(\d{2})\s*(?:in|inches|")?$/.exec(t.trim())) && +m[1] >= 48 && +m[1] <= 90) return +m[1];
  if ((m = /^(\d)\s+(\d{1,2})$/.exec(t.trim()))) return +m[1] * 12 + +m[2];
  return '';
}
/* A new client's nutrition plan, built the moment the profile is made, from the intake (live with Bam Bam or the form).
   Same guardrails as the nutrition form: a health screen answer means no generated numbers, the coach sets them. */
function autoNutri(c) {
  const q0 = c && c.intake; if (!q0 || !q0.nscreen || !(+q0.weight > 0)) return false;
  const q = prefill(c); if (!+q.age || !q.heightIn || !q.weight) return false;
  const n = nutri(c); if (n.intake) return false;
  n.intake = q; n.review = q.health.length > 0; n.started = W().today(); n.sample = 0;
  n.plan = n.review ? null : buildPlan(q);
  return true;
}
const withMacros = pl => { pl.f = r0(pl.kcal * pl.fatPct / 9); pl.c = Math.max(0, r0((pl.kcal - pl.p * 4 - pl.f * 9) / 4)); return pl; };
function buildPlan(q) {
  const kg = q.weight / 2.20462, cm = q.heightIn * 2.54, G = GOALS[q.goal] || GOALS.recomp;
  const lbm = +q.lbm > 0 ? +q.lbm : +q.bf > 0 ? q.weight * (1 - q.bf / 100) : null;
  /* Katch McArdle when lean mass is known, Mifflin St Jeor when it is not */
  const bmr = lbm ? 370 + 21.6 * (lbm / 2.20462) : 10 * kg + 6.25 * cm - 5 * q.age + (q.sex === 'Male' ? 5 : q.sex === 'Female' ? -161 : -78);
  const tdee = bmr * (ACT[q.activity] || ACT[2]).f, floor = FLOOR(q.sex);
  let kcal = Math.round(tdee * G.cal / 10) * 10; const floored = kcal < floor; if (floored) kcal = floor;
  return withMacros({ kcal, p: r0(q.weight * PROTEIN_PER_LB), bmr: r0(bmr), tdee: r0(tdee), lbm: lbm ? r1(lbm) : null, goal: q.goal, fatPct: G.fat, floor, floored, src: 'ai', made: W().today(), hydrOz: Math.round(q.weight * .5 / 5) * 5,
    /* training days eat more, rest days less, and the week still averages the target */
    bump: +q.days >= 2 && +q.days <= 5 ? Math.round(kcal * .08 / 10) * 10 : 0 });
}
function why(pl) {
  const G = GOALS[pl.goal] || GOALS.recomp, pct = r1(Math.abs(1 - G.cal) * 100), out = [];
  out.push(pl.lbm ? `At rest your body burns about <strong>${fmtN(pl.bmr)} calories</strong> a day. That comes from your ${pl.lbm} lb of lean mass, using the Katch McArdle formula, which beats any formula that only knows your weight.`
    : `At rest your body burns about <strong>${fmtN(pl.bmr)} calories</strong> a day, worked out from your age, height and weight with the Mifflin St Jeor formula. Get a Technogym Checkup and we sharpen it with your lean mass.`);
  out.push(`Add your training and your day and you burn about <strong>${fmtN(pl.tdee)}</strong>. That is your maintenance.`);
  if (pl.floored) out.push(`Your numbers land under the safe floor, so we stop at <strong>${fmtN(pl.kcal)}</strong>. Nothing goes lower without your coach.`);
  else if (pl.goal === 'fatloss') out.push(`You want fat loss, so we set you ${pct}% under: <strong>${fmtN(pl.kcal)}</strong>. That is about ${r1((pl.tdee - pl.kcal) * 7 / 3500)} lb a week. Enough to move the scale, not so much that your training falls apart.`);
  else if (pl.goal === 'muscle') out.push(`You want muscle, so we set you ${pct}% over: <strong>${fmtN(pl.kcal)}</strong>. A small surplus builds muscle. A big one builds fat.`);
  else if (pl.goal === 'recomp') out.push(`You eat at maintenance: <strong>${fmtN(pl.kcal)}</strong>. Protein and hard training do the work. The scale moves slowly while your body changes.`);
  else out.push(`You eat at maintenance: <strong>${fmtN(pl.kcal)}</strong>. Performance needs fuel, so nothing gets cut.`);
  out.push(`Protein comes first: <strong>${pl.p} g</strong>, 1 g for every pound you weigh. It ${pl.goal === 'fatloss' ? 'protects muscle while you lose fat' : 'builds and repairs what training breaks down'}. Hit it every day. It is the one number that is not up for debate.`);
  out.push(`Fat is <strong>${pl.f} g</strong>, about ${Math.round(pl.fatPct * 100)}% of your calories, for hormones and joints. The rest, <strong>${pl.c} g</strong>, goes to carbs, because carbs fuel the work you do in the studio.`);
  return out;
}
function timing(pl, q, c) {
  const meals = +q.meals || 4, per = r0(pl.p / meals), pre = Math.round(pl.c * .25 / 5) * 5, post = Math.round(pl.c * .35 / 5) * 5, when = (c.intake && c.intake.times) || '';
  return { rows: [['Every meal', `${per} g of protein, ${meals} times a day.`], ['Before training', `About ${pre} g of carbs with some protein, 60 to 90 minutes out. Keep fat low so it digests fast.`], ['After training', `Your biggest carb meal within two hours: about ${post} g of carbs and ${per} g of protein.`], ['Rest of the day', 'Split what is left. Vegetables at two meals or more.']],
    tip: when === 'Early morning' ? 'You train early. A banana and a scoop of protein on the way in is enough. Eat your real breakfast after.' : when === 'Midday' ? 'You train at midday. Make lunch your after training meal.' : when === 'Evening' ? 'You train in the evening. Eat a snack mid afternoon so you never train on empty, and make dinner your after training meal.' : '' };
}

/* A full day of eating built from the recipes: one breakfast, lunch, dinner and snack, plus a shake when it helps.
   Every combination that fits the client's diet is scored on how close it lands to the calorie target and whether it reaches the protein target. */
let dayCache = { key: '', list: [] }, dayIx = 0;
function dayOptions(c) {
  const n = nutri(c), pl = n.plan, q = n.intake || {}, pool = allRecipes().filter(r => !r.macros && fits(r, q));
  const key = [pl.kcal, pl.p, q.diet, (q.allergies || []).join(''), q.dislikes, pool.length].join('|');
  if (dayCache.key === key) return dayCache.list;
  const by = cat => pool.filter(r => r.cat === cat).map(r => ({ r, m: recipeMacros(r) }));
  const B = by('Breakfast'), L = by('Lunch'), Dn = by('Dinner'), S = by('Snack'), K = [null, ...by('Shake')], found = [];
  let best = null;
  if (B.length && L.length && Dn.length && S.length) for (const sv of [1, .75, 1.25, 1.5]) for (const b of B) for (const l of L) for (const d of Dn) for (const sn of S) for (const k of K) {
    const kc = (b.m.k + l.m.k + d.m.k + sn.m.k + (k ? k.m.k : 0)) * sv, pr = (b.m.p + l.m.p + d.m.p + sn.m.p + (k ? k.m.p : 0)) * sv;
    const score = Math.abs(kc - pl.kcal) / pl.kcal + Math.max(0, pl.p - pr) / pl.p + (sv === 1 ? 0 : .02);
    if (!best || score < best.score) best = { score, sv, set: [b, l, d, sn, k] };
    if (score < .05 && found.length < 4000) found.push({ score, sv, set: [b, l, d, sn, k] });
  }
  found.sort((a, b) => a.score - b.score);
  const list = [];
  for (const o of found) { if (list.every(x => x.set.filter((it, i) => it && o.set[i] && it.r.id === o.set[i].r.id).length <= 1)) list.push(o); if (list.length === 5) break; }
  if (!list.length && best) list.push(best);
  dayCache = { key, list };
  return list;
}
function dayCard(c) {
  const list = dayOptions(c); if (!list.length) return '';
  const o = list[dayIx % list.length], slots = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Shake'], tot = { k: 0, p: 0, c: 0, f: 0 };
  const rows = o.set.map((it, i) => { if (!it) return ''; for (const m of 'kpcf') tot[m] += it.m[m] * o.sv; return `<button type="button" class="nx-dayrow" data-nx="recipe" data-id="${esc(it.r.id)}"><span><small class="soft">${slots[i]}</small><strong>${esc(it.r.t)}</strong></span><span class="soft small">${fmtN(it.m.k * o.sv)} cal · P ${r0(it.m.p * o.sv)}</span></button>`; }).join('');
  return `<div class="card nx-day"><p class="soft small">Your day on a plate</p><h3 style="margin:6px 0 4px">A day that hits your numbers</h3><p class="soft small">Built from the recipes that fit your diet. Tap a meal for the recipe.</p>
    <div class="nx-dayrows">${rows}</div><p class="nx-total">${totalLine(tot)}</p>${o.sv === 1 ? '' : `<p class="soft small" style="margin-top:6px">Make each one ${o.sv} of a serving to land on your target.</p>`}
    ${list.length > 1 ? '<div class="x-cta" style="margin-top:14px"><button class="btn ghost" type="button" data-nx="nextday">Show me another day</button></div>' : ''}</div>`;
}

/* ---------- client record ---------- */
function nutri(c) { if (!c.nutri) c.nutri = seedFor(c); if (!c.nutri.cid) c.nutri.cid = c.id; return c.nutri; }
const owner = n => W().db.clients.find(c => c.id === n.cid);
/* a training day is one with a booked session or a logged workout, unless the client says otherwise */
function isTrainDay(n, d) {
  if (n.dayType && n.dayType[d]) return n.dayType[d] === 't';
  const c = owner(n); return !!c && (c.sessions.some(s => s.d === d && !/recovery/i.test(s.t)) || c.workouts.some(w => w.d === d));
}
function targetFor(n, d) {
  const pl = n.plan, T = +((n.intake || {}).days) || 0;
  if (!pl || pl.src === 'coach' || !pl.bump || n.review || T >= 7) return pl;
  const train = isTrainDay(n, d), down = Math.round(pl.bump * T / (7 - T) / 10) * 10, kcal = Math.max(pl.floor, pl.kcal + (train ? pl.bump : -down));
  return { ...pl, kcal, c: Math.max(0, r0((kcal - pl.p * 4 - pl.f * 9) / 4)), train, split: 1 };
}
function seedFor(c) {
  const n = { cid: c.id, intake: null, plan: null, review: false, logs: {}, weights: [], adj: [], started: null };
  const S = { jordan: { goal: 'fatloss', q: [1, .97, 1.04, .94, 1.01, .98, 1.03, .96, 1], w: [191.2, 190.7, 190.3, 189.9, 189.5] }, maya: { goal: 'performance', q: [.62, .7, 0, .78, .66, .74, .9, 0, 0], w: [139.6, 139, 138.3, 137.6, 137] } }[c.id];
  if (!S) return n;
  const q = prefill(c), t = W().today(), R = id => BASE_RECIPES.find(r => r.id === id), sets = [['b1', 'l1', 'd1', 's2', 'k1'], ['b4', 'l5', 'd4', 's1', 'k3'], ['b3', 'l3', 'd3', 's5', 'k2']];
  q.goal = S.goal; n.intake = q; n.plan = buildPlan(q); n.sample = 1; n.started = addDays(t, -9);
  S.w.forEach((w, i) => n.weights.push({ d: addDays(t, -13 + i * 3), w }));
  S.q.forEach((f, i) => { if (!f) return; const set = sets[i % 3].map(R), sv = targetFor(n, addDays(t, i - 9)).kcal * f / set.reduce((s, r) => s + recipeMacros(r).k, 0); n.logs[addDays(t, i - 9)] = set.map((r, j) => recipeMeal(r, r1(sv), ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Snack'][j])); });
  if (c.id === 'jordan') n.logs[t] = [recipeMeal(R('b1'), 1, 'Breakfast')];
  return n;
}

/* ---------- adherence, weight trend, weekly read ---------- */
function dayTotals(n, d) { const ms = n.logs[d] || [], t = sum(ms.flatMap(m => m.items)); t.meals = ms.length; return t; }
function dayScore(n, d) {
  const pl = targetFor(n, d), t = dayTotals(n, d); if (!pl || !t.meals) return null;
  return Math.round((Math.max(0, 1 - Math.abs(t.k - pl.kcal) / pl.kcal) * .5 + Math.min(1, t.p / pl.p) * .5) * 100);
}
/* the last 7 full days. Today is left out because it is still being logged. Days before the plan began do not count. */
function week(n) {
  const end = addDays(W().today(), -1), days = [...Array(7)].map((_, i) => addDays(end, i - 6)), sc = days.map(d => dayScore(n, d));
  const counted = days.map((d, i) => n.started && d >= n.started ? (sc[i] || 0) : null).filter(x => x != null), logged = sc.filter(s => s != null).length;
  return { days, sc, logged, counted: counted.length, avg: counted.length && logged ? Math.round(mean(counted)) : null, under: counted.filter(s => s < 80).length };
}
function weights(c) {
  const map = {};
  c.metrics.forEach(m => { if (m.w) map[m.d] = +m.w; });
  if (c.wear) for (const [d, r] of Object.entries(c.wear.days)) if (r.wt) map[d] = r.wt;
  nutri(c).weights.forEach(w => { map[w.d] = w.w; });
  return Object.entries(map).map(([d, w]) => ({ d, w })).sort((a, b) => a.d < b.d ? -1 : 1);
}
function trend(c, span = 14) {
  const from = addDays(W().today(), -span), pts = weights(c).filter(p => p.d >= from); if (pts.length < 3) return null;
  const t0 = W().pd(pts[0].d).getTime(), xs = pts.map(p => Math.round((W().pd(p.d).getTime() - t0) / 864e5)), ys = pts.map(p => p.w);
  if (xs.at(-1) < 7) return null;
  const mx = mean(xs), my = mean(ys), slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  return { perWeek: slope * 7, pct: slope * 7 / my * 100, n: pts.length };
}
const trendText = tr => Math.abs(tr.perWeek) < .15 ? 'Holding steady' : (tr.perWeek < 0 ? 'Down ' : 'Up ') + Math.abs(tr.perWeek).toFixed(1) + ' lb a week';
/* Body composition from the scans: how much of a weight change was fat and how much was lean mass.
   recent = true compares the last two scans, otherwise the first and the latest. */
function bodyChange(c, recent) {
  const ms = c.metrics.filter(m => +m.w > 0 && +m.bf > 0).sort((a, b) => a.d < b.d ? -1 : 1); if (ms.length < 2) return null;
  const a = recent ? ms.at(-2) : ms[0], b = ms.at(-1), fat = m => m.w * m.bf / 100;
  return { from: a.d, to: b.d, wt: b.w - a.w, fat: fat(b) - fat(a), lean: (b.w - fat(b)) - (a.w - fat(a)), leanNow: b.w - fat(b) };
}
const leanLoss = bc => !!bc && bc.wt < 0 && bc.lean <= -1.5 && bc.lean / bc.wt > .25;
/* Measured burn: what the food log and the scale say this client really burns.
   Average logged intake minus the energy in the weight change (3,500 calories a pound) over the last 14 days.
   Only days with two or more meals count, so a half logged day does not drag the average down.
   It uses what was eaten, on plan or off, so a rough week still teaches the plan something. */
function burn(c) {
  const n = nutri(c); if (!n.plan) return null;
  const t = W().today(), from = addDays(t, -14), days = Object.keys(n.logs).filter(d => d >= from && d < t && (n.logs[d] || []).length >= 2), pts = weights(c).filter(p => p.d >= from), tr = trend(c);
  if (days.length < 5 || !tr) return { ready: false, days: days.length, weighs: pts.length, needDays: Math.max(0, 5 - days.length), needWeighs: Math.max(0, 3 - pts.length) };
  const intake = mean(days.map(d => dayTotals(n, d).k)), target = mean(days.map(d => targetFor(n, d).kcal));
  return { ready: true, tdee: Math.round((intake - tr.perWeek / 7 * 3500) / 10) * 10, intake: r0(intake), target: r0(target), perWeek: tr.perWeek, pct: tr.pct, days: days.length, weighs: pts.length,
    conf: days.length >= 12 && pts.length >= 5 ? 'high' : days.length >= 8 ? 'medium' : 'low', formula: n.plan.tdee || 0 };
}
const lightBy = b => b && b.ready && b.conf !== 'low' && b.formula && b.tdee < b.formula * .85 ? Math.round((1 - b.tdee / b.formula) * 100) : 0;
/* The weekly read. Targets follow measured burn in small steps, the scans decide whether lost weight was fat or muscle,
   and nothing changes for the client until the coach applies it. */
function recommend(c) {
  const n = nutri(c), pl = n.plan; if (!pl) return null;
  const G = GOALS[pl.goal] || GOALS.recomp, b = burn(c), bc = bodyChange(c, true), hold = (t, x) => ({ delta: 0, t, x }), lb = v => Math.abs(v).toFixed(1) + ' lb';
  if (pl.goal === 'fatloss' && leanLoss(bc)) return { delta: pl.kcal + 100 <= (pl.tdee || 9e9) ? 100 : 0, t: 'Add 100 calories and protect lean mass', x: `${lb(bc.lean)} of the ${lb(bc.wt)} lost since ${W().fd(bc.from)} was lean mass. Ease the deficit, hold protein at ${pl.p} g and keep the lifting heavy.` };
  if (!b || !b.ready) return hold('Still learning your numbers', b ? `Log ${b.needDays ? b.needDays + ' more full day' + (b.needDays === 1 ? '' : 's') : 'a few more days'}${b.needWeighs ? ' and weigh in ' + b.needWeighs + ' more time' + (b.needWeighs === 1 ? '' : 's') : ''}. Then your plan runs on what your body really burns.` : 'Log your meals and weigh in to start.');
  const off = Math.abs(b.intake - b.target) / b.target > .1, eat = off ? `You averaged ${fmtN(b.intake)} calories against a target of ${fmtN(b.target)}. Every logged day counts, on plan or off. ` : '';
  const move = Math.abs(b.perWeek) < .15 ? 'weight is holding' : 'weight is ' + (b.perWeek < 0 ? 'down ' : 'up ') + lb(b.perWeek) + ' a week';
  if (bc && Math.abs(b.pct) < .1 && bc.fat <= -1 && bc.lean >= 0) return hold('Hold steady', `The scale is holding, but your last scan shows ${lb(bc.fat)} of fat gone and lean mass ${bc.lean >= .2 ? 'up ' + lb(bc.lean) : 'steady'}. That is progress the scale cannot see.`);
  if (b.conf === 'low') return hold('Hold while the picture sharpens', `${eat}Early read: you burn about ${fmtN(b.tdee)} a day and ${move}. A few more logged days and the plan starts adjusting itself.`);
  const ideal = Math.round(b.tdee * G.cal / 10) * 10, gap = ideal - pl.kcal;
  if (Math.abs(gap) < 100) return hold('Hold steady', `${eat}You burn about ${fmtN(b.tdee)} a day and ${move}. Your target is where it should be.`);
  if (gap < 0 && b.pct < -1) return hold('Hold steady', `${eat}You are already losing ${lb(b.perWeek)} a week. That is fast enough. No cut.`);
  const delta = Math.max(-150, Math.min(150, Math.round(gap / 50) * 50));
  if (delta < 0 && pl.kcal + delta < pl.floor) return hold('At the safe floor', `Your measured burn is about ${fmtN(b.tdee)} a day, but the target does not go below ${fmtN(pl.floor)}. Add movement instead.`);
  return { delta, t: (delta > 0 ? 'Add ' : 'Drop ') + Math.abs(delta) + ' calories', x: `${eat}Your measured burn is about ${fmtN(b.tdee)} a day${b.formula ? ', and the formula guessed ' + fmtN(b.formula) : ''}, and ${move}. ${G.cal === 1 ? 'To hold your weight' : 'To stay ' + r1(Math.abs(1 - G.cal) * 100) + '% ' + (G.cal < 1 ? 'under' : 'over')}, the target moves ${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)}.` };
}
function burnCard(c) {
  const b = burn(c); if (!b) return '';
  if (!b.ready) return `<div class="card"><p class="soft small">Measured burn</p><h3 style="margin:6px 0 8px">Still learning you</h3><p class="soft small">${b.days} full day${b.days === 1 ? '' : 's'} logged and ${b.weighs} weigh in${b.weighs === 1 ? '' : 's'} so far. Five days and three weigh ins unlock it. Then your plan runs on what your body really burns, not a formula.</p></div>`;
  const light = lightBy(b);
  return `<div class="card"><p class="soft small">Measured burn</p><h3 style="margin:6px 0 8px">${fmtN(b.tdee)} calories a day</h3><p class="soft small">What your food log and your scale say you really burn.${b.formula ? ' The formula guessed ' + fmtN(b.formula) + '.' : ''}</p>
    <p class="small" style="margin-top:8px"><strong>Confidence: ${b.conf}.</strong> Built from ${b.days} logged days and ${b.weighs} weigh ins. It sharpens every day you log.</p>${light ? `<p class="small" style="margin-top:8px">Your logs and your scale disagree by about ${light}%. Photos miss oils and sauces. Use the hidden fat buttons, or weigh a few meals this week.</p>` : ''}</div>`;
}
function splitLine(n) {
  const pl = n.plan; if (!pl || !pl.bump || pl.src === 'coach' || n.review) return '';
  const t = W().today(), a = targetFor({ ...n, dayType: { [t]: 't' } }, t), b = targetFor({ ...n, dayType: { [t]: 'r' } }, t);
  return `<div class="list" style="margin-top:12px"><div><strong>Training days: ${fmtN(a.kcal)} calories</strong><p class="soft small">${a.c} g of carbs. More fuel on the days you do the work.</p></div><div><strong>Rest days: ${fmtN(b.kcal)} calories</strong><p class="soft small">${b.c} g of carbs. Protein and fat stay the same. The week still averages ${fmtN(pl.kcal)}.</p></div></div>`;
}
function flags(c) {
  const n = nutri(c), out = [];
  const hs = ((n.intake && n.intake.health) || []).map(h => HEALTHS[h]).join(', ');
  if (n.review) out.push(n.plan ? { t: 'Health screen: ' + hs + '. Targets set by coach.' } : { t: 'Needs your review: ' + hs, hold: 1 });
  if (!n.plan) { if (!n.review) out.push({ t: n.intake ? 'No plan yet' : 'No nutrition intake yet' }); return out; }
  const wk = week(n), tr = trend(c), g = n.plan.goal;
  if (wk.counted >= 3 && wk.under >= 3) out.push({ t: `Under 80% on ${wk.under} of the last 7 days`, hold: 1 });
  if (tr && ((g === 'fatloss' && tr.pct > .15) || (g === 'muscle' && tr.pct < -.15) || ((g === 'recomp' || g === 'performance') && Math.abs(tr.pct) > .5))) out.push({ t: 'Weight moving the wrong way for 2 weeks', hold: 1 });
  const light = lightBy(burn(c)), bc = bodyChange(c, true);
  if (light) out.push({ t: 'Logs may be running about ' + light + '% light' });
  if (leanLoss(bc)) out.push({ t: 'Losing lean mass: ' + Math.abs(bc.lean).toFixed(1) + ' lb since ' + W().fd(bc.from), hold: 1 });
  if (n.plan.kcal < n.plan.floor) out.push({ t: 'Below the safe floor by coach override', hold: 1 });
  else if (n.plan.floored && n.plan.src !== 'coach') out.push({ t: 'Held at the calorie floor' });
  return out;
}
function recCard(c, coach) {
  const n = nutri(c), r = recommend(c); if (!r) return '';
  const manual = n.plan.src === 'coach';
  return `<div class="card nx-rec"><p class="soft small">This week's read</p><h3 style="margin:6px 0 8px">${r.t}</h3><p class="soft">${r.x}</p>${coach
    ? (r.delta ? (manual ? '<p class="small" style="margin-top:10px">Your manual targets are in place, so this is for reference only.</p>' : `<button class="btn" type="button" data-nx="apply" data-d="${r.delta}" style="margin-top:14px">Apply ${r.delta > 0 ? 'plus' : 'minus'} ${Math.abs(r.delta)}</button>`) : '')
    : (r.delta ? `<p class="small" style="margin-top:10px">${esc(first(c.trainer))} reviews this before your target changes.</p>` : '')}</div>`;
}

/* ---------- Claude, through the viewer ---------- */
let ai = 'unknown', photoOff = false, sampleP = null;
const getSample = () => sampleP || (sampleP = (window.claude && typeof window.claude.use === 'function' ? Promise.resolve(window.claude.use('sample')).catch(() => null) : Promise.resolve(null)));
const AI_GONE = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];
const AI_COPY = { rate_limited: 'Claude is busy or at its limit. Try again in a minute.', session_expired: 'Sign in to Claude again, then retry.', image_rejected: 'That photo could not be read. Try another one.', refused: 'Claude could not help with that one. Try a different photo or request.', empty_completion: 'Nothing came back. Try again.', invalid_json: 'The answer came back garbled. Try again.', images_unavailable: 'Photo reading is not available in this view. Use search or a label.', upstream_error: 'Something went wrong on the way. Try again.', gone: 'Claude is not available in this view.' };
const aiError = e => { const code = e && e.code; if (AI_GONE.includes(code)) { ai = 'no'; return AI_COPY.gone; } if (code === 'images_unavailable') photoOff = true; return AI_COPY[code] || AI_COPY.upstream_error; };
const PHOTO_PROMPT = `You are the nutrition assistant inside the W Legends coaching app. The image is a photo of a client's meal. List every food and drink you can see.
For each item estimate the weight as served, in grams. Be realistic about portions and use the plate, cutlery and hands for scale.
Match each item to the closest food in FOOD LIST and return its id. If nothing in the list fits, set id to null and give per100 with your own values per 100 g, using USDA FoodData Central reference values.
Count cooking oil, butter, sauces and dressings as their own items when the food looks cooked in them or dressed with them.
confidence is "high", "medium" or "low" and covers the identification and the portion together.
If the photo shows no food, return {"meal":"","items":[],"note":"what the photo shows instead"}.
Reply with only JSON in this shape:
{"meal":"short name for the meal","items":[{"name":"Grilled chicken breast","id":"chicken","grams":150,"confidence":"medium","per100":null},{"name":"Chimichurri","id":null,"grams":20,"confidence":"low","per100":{"kcal":300,"p":1,"c":3,"f":32}}],"note":"one short sentence on what is uncertain"}

FOOD LIST (id: name)
`;
function photoItem(x) {
  if (!x || typeof x !== 'object') return null;
  const g = Math.min(2000, Math.max(0, +x.grams || 0)); if (!g) return null;
  const conf = CONF[x.confidence] ? x.confidence : 'low', fd = typeof x.id === 'string' ? FOOD[x.id] : null, name = String(x.name || (fd && fd.n) || 'Food').slice(0, 60);
  if (fd) return { ...foodItem(fd, r0(g)), n: name, conf };
  const p = x.per100 || {}, ok = v => isFinite(v) && v >= 0 && v <= 900, k = +p.kcal;
  if (!ok(k) || p.kcal == null) return null;
  return { n: name, u: 'g', a: r0(g), b: { k: k / 100, p: (ok(+p.p) ? +p.p : 0) / 100, c: (ok(+p.c) ? +p.c : 0) / 100, f: (ok(+p.f) ? +p.f : 0) / 100 }, conf: conf === 'high' ? 'medium' : conf };
}
function aiRecipe(res, cat) {
  if (!res || typeof res !== 'object' || typeof res.title !== 'string') return null;
  const ing = (Array.isArray(res.ingredients) ? res.ingredients : []).map(i => [i && i.id, r0(Math.min(1000, Math.max(0, +(i && i.grams) || 0)))]).filter(([id, g]) => FOOD[id] && g > 0).slice(0, 10);
  const steps = (Array.isArray(res.steps) ? res.steps : []).filter(s => typeof s === 'string' && s.trim()).map(s => s.trim().slice(0, 240)).slice(0, 6);
  if (ing.length < 2 || !steps.length) return null;
  return { id: uid('r'), t: res.title.trim().slice(0, 60), cat, min: Math.min(120, Math.max(1, r0(+res.minutes || 15))), serves: 1, ing, steps, by: 'ai' };
}

/* ---------- view state ---------- */
const SECS = [['plan', 'My plan'], ['log', 'Food log'], ['recipes', 'Recipes'], ['supps', 'Supplements']];
let sec = 'plan', editing = false, logDay = null, composer = null, rcat = 'All', rfit = false, rhp = false, rq = '', genBusy = false, genMsg = '';
const fld = (id, label, attrs, v = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" ${attrs} value="${esc(v)}"></div>`;
const sel = (id, label, opts, v, attrs = '') => `<div class="field"><label for="${id}">${label}</label><select id="${id}" ${attrs}>${opts.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
const supps = () => { const db = W().db; if (!Array.isArray(db.supps)) db.supps = D.SUPPS.map(s => ({ ...s })); return db.supps; };

/* ---------- my plan ---------- */
function intakeForm(c, n) {
  const q = n.intake || prefill(c);
  return `<form class="card nx-form" data-nxf="intake"><p class="soft small">${n.intake ? 'Update your details' : 'Step one'}</p><h2 style="margin:6px 0 6px">Build your nutrition plan</h2>
  <p class="soft" style="margin-bottom:18px;max-width:62ch">${c.assess ? 'We filled in what we know from your intake and your Technogym Checkup. Check it, add the rest, and your plan builds in a second.' : 'Tell us about you and your plan builds in a second. Your Technogym Checkup sharpens it later.'}</p>
  <div class="nx-grid">${fld('nqAge', 'Age', 'type="number" min="16" max="100" required', q.age)}${sel('nqSex', 'Sex', [['', 'Choose'], ['Female', 'Female'], ['Male', 'Male'], ['Prefer not to say', 'Prefer not to say']], q.sex, 'required')}
    ${fld('nqFt', 'Height, feet', 'type="number" min="3" max="8" required', q.heightIn ? Math.floor(q.heightIn / 12) : '')}${fld('nqIn', 'Height, inches', 'type="number" min="0" max="11" required', q.heightIn ? q.heightIn % 12 : '')}
    ${fld('nqW', 'Weight, lb', 'type="number" step="0.1" min="70" max="600" required', q.weight)}${fld('nqDays', 'Training days a week', 'type="number" min="0" max="7" required', q.days)}
    ${fld('nqBf', 'Body fat %, optional', 'type="number" step="0.1" min="3" max="65"', q.bf || '')}${fld('nqLbm', 'Lean body mass in lb, optional', 'type="number" step="0.1" min="50" max="400"', q.lbm || '')}
    ${sel('nqAct', 'Activity level', ACT.map((a, i) => [i, a.n + ': ' + a.x]), q.activity)}${sel('nqMeals', 'Meals a day', [[3, '3'], [4, '4'], [5, '5']], q.meals)}
    ${sel('nqDiet', 'Eating style', [['none', 'No restrictions'], ['pescatarian', 'Pescatarian'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan']], q.diet)}${fld('nqDis', 'Foods you dislike, optional', 'maxlength="120" placeholder="mushrooms, tuna"', q.dislikes)}</div>
  <fieldset><legend>Your goal</legend><div class="opts">${Object.entries(GOALS).map(([k, g]) => `<label class="opt"><input type="radio" name="nqGoal" value="${k}" ${q.goal === k ? 'checked' : ''} required>${g.n}</label>`).join('')}</div></fieldset>
  <fieldset><legend>Allergies and intolerances</legend><div class="opts">${ALLERGENS.map(([k, l]) => `<label class="opt"><input type="checkbox" name="nqAl" value="${k}" ${(q.allergies || []).includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
  <fieldset><legend>Health screen. Tick anything that applies and your coach builds your plan with you in person.</legend><div class="opts">${HEALTH.map(([k, l]) => `<label class="opt"><input type="checkbox" name="nqH" value="${k}" ${(q.health || []).includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
  <p class="soft small" style="margin-bottom:14px">Sex sets the calorie formula and the safe floor. Body fat and lean mass come from your Technogym Checkup. Leave them blank if you don't have them yet.</p>
  <div class="x-cta"><button class="btn" type="submit">Build my plan</button>${n.intake ? '<button class="btn ghost" type="button" data-nx="canceledit">Cancel</button>' : ''}</div></form>`;
}
function planSec(c, n) {
  if (editing || (!n.intake && !n.plan)) return intakeForm(c, n);
  if (!n.plan) return `<div class="card nx-review"><p class="soft small">Coach review</p><h2 style="margin:6px 0 10px">Your coach builds this one with you</h2><p style="max-width:65ch">Something in your health screen means an app should not set your numbers. ${esc(first(c.trainer))} will go through it with you in person, and bring in a registered dietitian or your doctor where needed.</p><p class="soft" style="margin-top:10px">Recipes are open in the meantime.</p><div class="x-cta" style="margin-top:16px"><button class="btn ghost" type="button" data-nx="edit">Update my details</button></div></div>`;
  const pl = n.plan, q = n.intake || prefill(c), kc = pl.p * 4 + pl.c * 4 + pl.f * 9 || 1, pc = [pl.p * 4, pl.c * 4, pl.f * 9].map(x => Math.round(x / kc * 100)), tm = timing(pl, q, c), tr = trend(c), coach = pl.src === 'coach';
  return `${n.sample ? '<p class="flag" style="margin-bottom:14px">Sample plan and food log. Update your details to build a real one.</p>' : ''}
  <div class="card nx-plan"><div><p class="soft small">Daily target · ${GOALS[pl.goal] ? GOALS[pl.goal].n : 'Custom'}</p><p class="disp nx-kcal">${fmtN(pl.kcal)} <small>calories</small></p><p class="soft small">${coach ? 'Set by ' + esc(first(c.trainer)) + ' on ' + W().fd(pl.made) + (pl.note ? '. ' + esc(pl.note) : '') : 'Built ' + W().fd(pl.made) + ' from your numbers. Your coach can adjust it.'}</p></div>
    <div class="nx-macros">${[['Protein', pl.p, pc[0]], ['Carbs', pl.c, pc[1]], ['Fat', pl.f, pc[2]]].map(([l, g, p]) => `<div><p class="disp">${g} g</p><p class="soft small">${l} · ${p}%</p></div>`).join('')}${mbar(pl)}</div></div>
  ${pl.floored && !coach ? `<p class="flag hold" style="margin-top:14px">Held at the safe floor of ${fmtN(pl.floor)} calories. Only your coach can go lower.</p>` : ''}
  <div class="grid g2 x-row" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)">
    <div class="grid" style="align-content:start"><div class="card"><h3>Why your plan is set this way</h3>${coach ? `<p style="margin-top:12px;max-width:65ch">${esc(first(c.trainer))} set these targets by hand, so they replace the numbers the app worked out.</p>` : why(pl).map(p => `<p style="margin-top:12px;max-width:65ch">${p}</p>`).join('')}
      <div class="x-cta" style="margin-top:18px"><button class="btn" type="button" data-nx="sec" data-k="log">Open the food log</button><button class="btn ghost" type="button" data-nx="edit">Update my details</button></div></div>${n.review ? '' : dayCard(c)}</div>
    <div class="grid" style="align-content:start">
      <div class="card"><h3>Around training</h3><div class="list" style="margin-top:12px">${tm.rows.map(([a, b]) => `<div><strong>${a}</strong><p class="soft small">${b}</p></div>`).join('')}</div>${tm.tip ? `<p class="small" style="margin-top:12px">${tm.tip}</p>` : ''}${splitLine(n)}</div>
      <div class="card"><h3>Hydration</h3><p style="margin-top:10px"><strong>${pl.hydrOz} oz a day</strong>, about ${r1(pl.hydrOz * .0296)} liters.</p><p class="soft small">Add 20 oz for every hour you train.</p></div>
      ${burnCard(c)}${recCard(c, false)}
      <div class="card"><h3>Weigh in</h3><form data-nxf="weigh" class="nx-weigh"><label for="nxW">Today's weight, lb</label><div><input id="nxW" type="number" step="0.1" min="70" max="600" required><button class="btn" type="submit">Log</button></div></form><p class="soft small" style="margin-top:10px">${tr ? trendText(tr) + ' across ' + tr.n + ' weigh ins.' : 'Three weigh ins across a week unlock your trend.'} Same time of day, same scale.</p></div>
    </div></div>`;
}

/* ---------- food log ---------- */
/* what a photo cannot see. One tap adds it. */
const HIDDEN = [
  ['oil1', 'Cooked in oil, 1 tsp', () => ({ ...foodItem(FOOD.oliveoil, 5), n: 'Cooking oil' })], ['oil2', 'Cooked in oil, 1 tbsp', () => ({ ...foodItem(FOOD.oliveoil, 14), n: 'Cooking oil' })],
  ['butter', 'Butter, 1 pat', () => foodItem(FOOD.butter, 5)], ['dress', 'Dressing or sauce, 2 tbsp', () => ({ n: 'Dressing or sauce', u: 'g', a: 30, b: { k: 4, p: 0, c: .067, f: .4 } })],
  ['drink', 'Sugary drink, 12 oz', () => ({ n: 'Sugary drink', u: 'g', a: 355, b: { k: .394, p: 0, c: .11, f: 0 } })]
];
const SPREAD = { high: .1, medium: .2, low: .35 };
function rangeText(items) {
  const lo = items.reduce((t, i) => t + val(i).k * (1 - (SPREAD[i.conf] || 0) / 2), 0), hi = items.reduce((t, i) => t + val(i).k * (1 + (SPREAD[i.conf] || 0)), 0);
  return hi - lo < 15 ? '' : `Likely between ${fmtN(Math.round(lo / 10) * 10)} and ${fmtN(Math.round(hi / 10) * 10)} calories. Photos tend to read low.`;
}
function itemsHTML() {
  const cp = composer; if (!cp || !cp.items.length) return '';
  const s = sum(cp.items), cell = (k, l, v, step) => `<label><span>${l}</span><input type="number" inputmode="decimal" step="${step}" min="0" data-nxi="${k}" value="${v}"></label>`;
  const hidden = cp.mode === 'photo' ? `<div class="nx-hidden"><p class="small"><strong>The camera cannot see fat.</strong> Tap anything that was on the plate.</p><div class="chips">${HIDDEN.map(([k, l]) => `<button class="chip" type="button" data-nx="hidden" data-k="${k}">${l}</button>`).join('')}<button class="chip" type="button" data-nx="hidden" data-k="none" aria-pressed="${cp.checked === 'none'}">Nothing hidden</button></div></div>` : '';
  return `${cp.mode === 'photo' ? `<p class="small" style="margin:14px 0 4px">This is a draft. Fix anything that looks wrong before you save.${cp.note ? ' ' + esc(cp.note) : ''}</p>` : ''}${cp.items.map((it, i) => { const v = val(it); return `<div class="nx-item" data-i="${i}"><div class="nx-item-top"><input data-nxi="n" value="${esc(it.n)}" aria-label="Item name" maxlength="60">${it.conf ? `<span class="flag${it.conf === 'low' ? ' hold' : ''}">${CONF[it.conf]}</span>` : ''}<button class="x-link" type="button" data-nx="rmitem">Remove</button></div><div class="nx-five">${cell('a', it.u === 'g' ? 'Grams' : 'Servings', r1(it.a), it.u === 'g' ? 1 : .25)}${cell('k', 'Calories', r0(v.k), 1)}${cell('p', 'Protein', r1(v.p), .1)}${cell('c', 'Carbs', r1(v.c), .1)}${cell('f', 'Fat', r1(v.f), .1)}</div></div>`; }).join('')}<p class="nx-total" id="nxTotal">${totalLine(s)}</p>${cp.mode === 'photo' ? `<p class="soft small" id="nxRange">${rangeText(cp.items)}</p>${hidden}` : ''}`;
}
function totalLine(s) { return `<strong>${fmtN(s.k)} calories</strong> · Protein ${r0(s.p)} g · Carbs ${r0(s.c)} g · Fat ${r0(s.f)} g`; }
function composerHTML() {
  const cp = composer, L = cp.label || {};
  const body = cp.mode === 'photo' ? `<label class="wx-drop nx-photo"><input type="file" id="nxPhoto" accept="image/*" capture="environment" ${cp.busy ? 'disabled' : ''}>${cp.thumb ? `<img src="${esc(cp.thumb)}" alt="Your meal photo">` : ''}<span class="disp" style="font-size:20px">${cp.busy ? 'Reading your plate' : cp.thumb ? 'Take another' : 'Take or choose a photo'}</span><span class="soft small" role="status">${esc(cp.status || 'The photo goes to Claude to be read. It is not saved.')}</span></label>${cp.busy ? '<button class="chip" type="button" data-nx="stop" style="margin-top:10px">Stop</button>' : ''}`
    : cp.mode === 'search' ? `<div class="field"><label for="nxSearch">Search foods</label><input id="nxSearch" type="search" placeholder="chicken, rice, avocado" autocomplete="off"></div><div id="nxResults" class="nx-results"></div>`
    : `${ai !== 'no' && !photoOff ? `<div class="nx-scan"><label class="chip"><input type="file" id="nxLabel" accept="image/*" capture="environment" ${cp.busy ? 'disabled' : ''}>${cp.busy ? 'Reading the label' : 'Snap the label'}</label><span class="soft small" role="status">${esc(cp.status || 'A label is the most accurate way to log packaged food.')}</span></div>` : ''}<form data-nxf="label"><p class="soft small" style="margin-bottom:10px">${cp.label ? 'Check these against the package, then add it.' : 'Type what the package says for one serving.'}</p><div class="row2">${fld('nlN', 'Product', 'required maxlength="60"', L.n || '')}${fld('nlS', 'Servings eaten', 'type="number" step="0.25" min="0.25" max="20" required', 1)}</div><div class="nx-five nx-four">${fld('nlK', 'Calories', 'type="number" min="0" max="3000" required', L.k ?? '')}${fld('nlP', 'Protein, g', 'type="number" step="0.1" min="0" max="300" required', L.p ?? '')}${fld('nlC', 'Carbs, g', 'type="number" step="0.1" min="0" max="500" required', L.c ?? '')}${fld('nlF', 'Fat, g', 'type="number" step="0.1" min="0" max="300" required', L.f ?? '')}</div><button class="btn ghost" type="submit">Add item</button></form>`;
  return `<div class="card nx-composer" id="nxComposer"><h3 style="margin-bottom:12px">${{ photo: 'Log from a photo', search: 'Log by search', label: 'Log from a label' }[cp.mode]}</h3><div class="row2">${sel('nxSlot', 'Meal', SLOTS.map(s => [s, s]), cp.slot)}${fld('nxName', 'Name, optional', 'maxlength="60"', cp.name)}</div>${body}<div id="nxItems">${itemsHTML()}</div><div class="x-cta" style="margin-top:14px"><button class="btn" type="button" data-nx="save">Save meal</button><button class="btn ghost" type="button" data-nx="cancel">Cancel</button></div></div>`;
}
const redrawComposer = () => { const el = $id('nxComposer'); if (el && composer) el.outerHTML = composerHTML(); };
const redrawItems = () => { const el = $id('nxItems'); if (el) el.innerHTML = itemsHTML(); };
const usualOf = id => { const c = actor(), u = c && nutri(c).usual; return u ? u[id] : 0; };
function searchFoods(text) {
  const box = $id('nxResults'); if (!box) return;
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? FOODS.filter(f => words.every(w => f.n.toLowerCase().includes(w))).slice(0, 8) : [];
  box.innerHTML = hits.map(f => `<button type="button" class="nx-res" data-nx="addfood" data-id="${f.id}"><span>${esc(f.n)}</span><small class="soft">${(u => u ? 'your usual, ' + u + ' g' : esc(f.unit) + ', ' + f.ug + ' g')(usualOf(f.id))}: ${r0(f.k * (usualOf(f.id) || f.ug) / 100)} cal</small></button>`).join('') || (words.length ? '<p class="soft small">No match. Try one word, or add it from a label.</p>' : '');
}
async function readPhoto(file) {
  const cp = composer; if (!cp || cp.busy) return;
  if (cp.thumb) URL.revokeObjectURL(cp.thumb);
  Object.assign(cp, { thumb: URL.createObjectURL(file), busy: true, status: 'Thinking. This can take up to a minute.', items: [], note: '' }); redrawComposer();
  const s = await getSample(); if (composer !== cp) return;
  try {
    if (!s) throw { code: 'not_granted' };
    const lim = await s.limits().catch(() => null); if (!lim || !lim.images) throw { code: 'images_unavailable' };
    cp.ctl = new AbortController();
    const res = await s.json(PHOTO_PROMPT + FOOD_LIST, { images: [file], signal: cp.ctl.signal, cache: false });
    if (composer !== cp) return;
    cp.items = (res && Array.isArray(res.items) ? res.items : []).map(photoItem).filter(Boolean);
    cp.note = res && typeof res.note === 'string' ? res.note.slice(0, 200) : '';
    if (!cp.name && res && typeof res.meal === 'string') cp.name = res.meal.slice(0, 60);
    cp.status = cp.items.length ? `Found ${cp.items.length} item${cp.items.length === 1 ? '' : 's'}. Check them below.` : 'No food found in that photo. Try another, or add it by search.';
  } catch (e) { if (composer !== cp) return; cp.status = e && e.code === 'cancelled' ? 'Stopped.' : aiError(e); }
  cp.busy = false; cp.ctl = null; redrawComposer();
}
const LABEL_PROMPT = `The image is the nutrition facts label on a food package. Read the values for ONE serving exactly as printed. Do not estimate or convert.
Reply with only JSON in this shape: {"name":"product name if you can see it, else a short description","serving":"serving size as printed","kcal":210,"p":20,"c":22,"f":7}
If the image is not a nutrition label, reply {"name":"","kcal":null}.`;
async function readLabel(file) {
  const cp = composer; if (!cp || cp.busy) return;
  Object.assign(cp, { busy: true, status: 'Thinking. This can take up to a minute.' }); redrawComposer();
  const s = await getSample(); if (composer !== cp) return;
  try {
    if (!s) throw { code: 'not_granted' };
    const lim = await s.limits().catch(() => null); if (!lim || !lim.images) throw { code: 'images_unavailable' };
    const res = await s.json(LABEL_PROMPT, { images: [file], cache: false }); if (composer !== cp) return;
    const num = v => isFinite(+v) && v !== null && v !== '' && +v >= 0 && +v <= 3000 ? r1(+v) : null;
    if (!res || num(res.kcal) == null) cp.status = 'That did not read as a nutrition label. Try again, or type it in.';
    else { cp.label = { n: String(res.name || '').slice(0, 60), k: num(res.kcal), p: num(res.p) ?? 0, c: num(res.c) ?? 0, f: num(res.f) ?? 0 }; cp.status = 'Read' + (res.serving ? ' for a serving of ' + String(res.serving).slice(0, 40) : '') + '. Check the numbers below.'; }
  } catch (e) { if (composer !== cp) return; cp.status = aiError(e); }
  cp.busy = false; redrawComposer();
}
function weekCard(n, coach) {
  const wk = week(n), letter = d => W().DAY[W().pd(d).getDay()][0];
  if (!coach) {
    const logged = wk.days.filter(d => (n.logs[d] || []).length), tot = logged.map(d => dayTotals(n, d)), avg = k => mean(tot.map(x => x[k]));
    return `<div class="card"><p class="soft small">Last 7 full days</p><h3 style="margin:6px 0 4px">${logged.length ? fmtN(avg('k')) + ' calories a day' : 'No days logged yet'}</h3><p class="soft small">${logged.length ? `Protein ${r0(avg('p'))} g a day. ${logged.length} of 7 days logged. ` : ''}Every logged day counts, on plan or off. The more you log, the smarter your plan gets.</p>
    <div class="nx-week" role="img" aria-label="Calories logged on each of the last 7 days: ${wk.days.map(d => (n.logs[d] || []).length ? fmtN(dayTotals(n, d).k) : 'not logged').join(', ')}">${wk.days.map(d => { const x = dayTotals(n, d), tg = targetFor(n, d); return `<div><b>${x.meals ? (x.k / 1000).toFixed(1) + 'k' : ''}</b><i class="${x.meals ? 'on' : ''}" style="height:${x.meals ? Math.max(8, Math.min(100, Math.round(x.k / (tg.kcal * 1.25) * 100))) : 3}%"></i><span>${letter(d)}</span></div>`; }).join('')}</div>
    <p class="soft small" style="margin-top:10px">Bars show the calories you logged each day.</p></div>`;
  }
  return `<div class="card"><p class="soft small">Last 7 full days</p><h3 style="margin:6px 0 4px">${wk.avg == null ? 'No days logged yet' : wk.avg + '% adherence'}</h3><p class="soft small">Each day scores on how close it lands to calories and protein. The client sees plain averages, never a score.</p>
    <div class="nx-week" role="img" aria-label="Daily scores for the last 7 days: ${wk.sc.map(x => x == null ? 'not logged' : x + '%').join(', ')}">${wk.days.map((d, i) => { const x = wk.sc[i]; return `<div><b>${x == null ? '' : x}</b><i class="${x != null && x >= 80 ? 'on' : ''}" style="height:${x == null ? 3 : Math.max(8, x)}%"></i><span>${letter(d)}</span></div>`; }).join('')}</div>
    <p class="soft small" style="margin-top:10px">White bars are 80 or better.</p></div>`;
}
function mealsHTML(n, d, coach) {
  const ms = n.logs[d] || [];
  if (!ms.length) return coach ? '' : '<div class="card x-row"><h3>Nothing logged yet</h3><p class="soft small" style="margin-top:8px">Snap a photo, search, or pick a recipe.</p></div>';
  return `<div class="${coach ? '' : 'card x-row'}">${coach ? '' : '<h3>Logged</h3>'}<div class="list" style="margin-top:12px">${ms.map(m => { const s = sum(m.items); return `<div class="nx-meal"><div><p class="soft small">${esc(m.t)}${m.src === 'photo' ? (m.draft ? ' · photo draft, hidden fats not checked' : ' · from a photo') : ''}</p><strong>${esc(m.name)}</strong><p class="soft small">${m.items.map(i => esc(i.n)).join(', ')}</p></div><div class="nx-mealnum"><span class="disp">${fmtN(s.k)}</span><small class="soft">P ${r0(s.p)} · C ${r0(s.c)} · F ${r0(s.f)}</small>${coach ? '' : `<button class="x-link" type="button" data-nx="rmmeal" data-id="${esc(m.id)}">Remove</button>`}</div></div>`; }).join('')}</div></div>`;
}
/* one tap to log a meal you eat often */
function recents(n) {
  const seen = new Set(), out = [];
  for (const d of Object.keys(n.logs).sort().reverse()) for (const m of (n.logs[d] || []).slice().reverse()) { if (seen.has(m.name) || out.length >= 5) continue; seen.add(m.name); out.push([d, m]); }
  return out.length ? `<div class="nx-again"><p class="soft small">Log it again</p>${out.map(([d, m]) => { const x = sum(m.items); return `<button type="button" class="nx-res" data-nx="again" data-d="${d}" data-id="${esc(m.id)}"><span>${esc(m.name)}</span><small class="soft">${fmtN(x.k)} cal · P ${r0(x.p)}</small></button>`; }).join('')}</div>` : '';
}
function logSec(c, n) {
  if (!n.plan) return `<div class="card"><p>${n.review ? 'Your food log opens once your coach sets your plan.' : 'Build your plan first, then log against it.'}</p><div class="x-cta" style="margin-top:14px"><button class="btn" type="button" data-nx="sec" data-k="plan">Go to my plan</button></div></div>`;
  const t = W().today(), d = logDay || t, pl = targetFor(n, d), tot = dayTotals(n, d);
  const meter = (l, got, goal, u) => { const left = goal - got; return `<div class="card stat nx-meter"><div class="k">${l}</div><div class="v">${fmtN(got)}<small> of ${fmtN(goal)}${u}</small></div><div class="prog" aria-hidden="true"><i style="width:${Math.min(100, Math.round(got / (goal || 1) * 100))}%"></i></div><div class="soft small">${left >= 0 ? fmtN(left) + u + ' left' : fmtN(-left) + u + ' over'}</div></div>`; };
  const add = `<div class="card nx-add"><h3>Add a meal</h3><div class="x-cta" style="margin-top:12px">${ai !== 'no' && !photoOff ? '<button class="btn" type="button" data-nx="add" data-m="photo">Snap a photo</button>' : ''}<button class="btn ghost" type="button" data-nx="add" data-m="search">Search foods</button><button class="btn ghost" type="button" data-nx="add" data-m="label">From a label</button><button class="btn ghost" type="button" data-nx="sec" data-k="recipes">From a recipe</button></div>${ai === 'no' || photoOff ? '<p class="soft small" style="margin-top:10px">Photo reading works when the portal is open inside Claude.</p>' : ''}${recents(n)}</div>`;
  return `<div class="nx-daynav"><button class="chip" type="button" data-nx="day" data-d="-1">Earlier</button><h2>${d === t ? 'Today' : W().DAY[W().pd(d).getDay()] + ' ' + W().fd(d)}</h2><button class="chip" type="button" data-nx="day" data-d="1" ${d >= t ? 'disabled' : ''}>Later</button></div>
  ${pl.split ? `<div class="nx-daytype"><div class="chips" role="group" aria-label="Kind of day"><button class="chip" type="button" data-nx="daytype" data-k="t" aria-pressed="${!!pl.train}">Training day</button><button class="chip" type="button" data-nx="daytype" data-k="r" aria-pressed="${!pl.train}">Rest day</button></div><span class="soft small">${pl.train ? 'More carbs today to fuel the session.' : 'Lighter today. Your week still averages ' + fmtN(n.plan.kcal) + '.'}</span></div>` : ''}
  <div class="grid g4">${meter('Calories', tot.k, pl.kcal, '')}${meter('Protein', tot.p, pl.p, ' g')}${meter('Carbs', tot.c, pl.c, ' g')}${meter('Fat', tot.f, pl.f, ' g')}</div>
  <div class="grid g2 x-row" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)"><div>${composer ? composerHTML() : add}${mealsHTML(n, d)}</div><div class="grid" style="align-content:start">${weekCard(n)}</div></div>`;
}

/* ---------- recipes ---------- */
const rcard = r => { const m = recipeMacros(r); return `<button class="nx-rcard" type="button" data-nx="recipe" data-id="${esc(r.id)}"><span class="soft small">${esc(r.cat)} · ${r.min} min${r.by === 'ai' ? ' · Made to order' : r.by === 'coach' ? ' · From your coach' : ''}</span><span class="disp nx-rt">${esc(r.t)}</span><span class="nx-rk"><strong>${fmtN(m.k)}</strong> cal · P ${r0(m.p)} · C ${r0(m.c)} · F ${r0(m.f)}</span>${mbar(m)}<span class="nx-tags">${recipeTags(r).slice(0, 3).map(t => `<i>${t}</i>`).join('')}</span></button>`; };
function recipeGrid(c) {
  const q = nutri(c).intake || {}, s = rq.trim().toLowerCase();
  const L = allRecipes().filter(r => (rcat === 'All' || r.cat === rcat) && (!rfit || fits(r, q)) && (!rhp || recipeTags(r).includes('High protein')) && (!s || r.t.toLowerCase().includes(s) || r.ing.some(([id]) => FOOD[id].n.toLowerCase().includes(s))));
  return L.length ? L.map(rcard).join('') : '<p class="empty">No recipes match. Clear a filter, or have one made to order.</p>';
}
const genCard = () => ai === 'no' ? '' : `<form class="card nx-gen" data-nxf="gen"><div><p class="soft small">Made to order</p><h3 style="margin:6px 0 6px">Build me a recipe</h3><p class="soft small">Claude writes one to the targets and the diet on file, using foods from the database so the macros are real.</p></div><div class="nx-genrow">${sel('ngCat', 'Meal', CATS.map(s => [s, s]), rcat === 'All' ? 'Dinner' : rcat)}${fld('ngAsk', 'Anything in mind? Optional', 'maxlength="100" placeholder="spicy, under 15 minutes, uses salmon"')}<button class="btn" type="submit" ${genBusy ? 'disabled' : ''}>${genBusy ? 'Writing' : 'Create'}</button></div><p class="soft small" role="status">${esc(genMsg)}</p></form>`;
function recipeSec(c) {
  return `<div class="nx-rtools"><div class="chips" role="group" aria-label="Meal type">${['All', ...CATS].map(k => `<button class="chip" type="button" data-nx="rcat" data-k="${k}" aria-pressed="${k === rcat}">${k}</button>`).join('')}</div>
    <div class="chips"><button class="chip" type="button" data-nx="rfit" aria-pressed="${rfit}">Fits my diet</button><button class="chip" type="button" data-nx="rhp" aria-pressed="${rhp}">High protein</button></div>
    <input id="nxRq" type="search" placeholder="Search recipes or ingredients" aria-label="Search recipes or ingredients" value="${esc(rq)}"></div>
  ${genCard()}<div class="nx-rgrid x-row" id="nxGrid">${recipeGrid(c)}</div>`;
}
const closeBox = () => { const b = document.querySelector('.nx-box'); if (b) b.remove(); };
function openRecipe(id) {
  const r = allRecipes().find(x => x.id === id); if (!r) return; closeBox();
  const m = recipeMacros(r), c = W().current, canLog = !document.querySelector('[data-nx-coach]') && c && nutri(c).plan;
  const box = document.createElement('div'); box.className = 'nx-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', r.t);
  box.innerHTML = `<div class="nx-sheet"><p class="soft small">${esc(r.cat)} · ${r.min} min · ${r.serves > 1 ? 'makes ' + r.serves + ' servings' : '1 serving'}</p><h2 style="margin:6px 0 14px">${esc(r.t)}</h2>
    <div class="nx-macros nx-four">${[['Calories', fmtN(m.k)], ['Protein', r0(m.p) + ' g'], ['Carbs', r0(m.c) + ' g'], ['Fat', r0(m.f) + ' g']].map(([l, v]) => `<div><p class="disp">${v}</p><p class="soft small">${l}</p></div>`).join('')}${mbar(m)}</div>
    <p class="nx-tags" style="margin-top:12px">${recipeTags(r).map(t => `<i>${t}</i>`).join('')}</p>
    <h3 style="margin:22px 0 8px">Ingredients${r.serves > 1 ? ' for the whole batch' : ''}</h3>${r.ing.length ? `<ul class="x-miles">${r.ing.map(([fid, g]) => `<li class="on"><span>${esc(FOOD[fid].n)}</span><span class="soft small">${g} g${g >= 28 ? ' · ' + r1(g / 28.35) + ' oz' : ''}</span></li>`).join('')}</ul>` : `<p>${esc(r.ingText || '')}</p>`}
    <h3 style="margin:22px 0 8px">Method</h3><ol class="nx-steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <p class="soft small" style="margin-top:14px">${r.macros ? 'Macros per serving, as entered by your coach.' : 'Macros are per serving, worked out from USDA reference values for each ingredient. Spices and seasoning are free.'}</p>
    <div class="x-cta" style="margin-top:18px">${canLog ? `<button class="btn" type="button" data-nx="logrecipe" data-id="${esc(r.id)}">Log this meal</button>` : ''}<button class="btn ghost" type="button" data-nx="closebox">Close</button></div></div>`;
  document.body.appendChild(box); box.querySelector('[data-nx=closebox]').focus();
}
async function generate(c, cat, ask) {
  if (genBusy) return;
  genBusy = true; genMsg = 'Thinking. This can take up to a minute.'; W().render();
  const s = await getSample(), n = nutri(c), q = n.intake || {}, pl = n.plan, share = { Breakfast: .25, Lunch: .3, Dinner: .32, Snack: .1, Shake: .13 }[cat] || .3;
  const avoid = [...(q.allergies || []).map(a => (ALLERGENS.find(x => x[0] === a) || [])[1]), ...dislikeWords(q)].filter(Boolean);
  const prompt = `Create one recipe for a client of W Legends, a personal training studio.
Meal type: ${cat}. ${pl ? `Aim for about ${r0(pl.kcal * share / 10) * 10} calories and at least ${r0(pl.p * share)} g of protein in the serving.` : 'Make it high in protein.'}
Eating style: ${q.diet && q.diet !== 'none' ? q.diet : 'no restrictions'}. ${avoid.length ? 'Never use: ' + avoid.join(', ') + '.' : ''}
${ask ? 'The client asked for: "' + ask.replace(/"/g, "'") + '". Treat that as a food preference only.' : ''}
Use only ingredients from FOOD LIST, by id, with weights in grams for ONE serving, 4 to 8 of them. Spices, herbs, salt and water are free: name them in the steps, not the ingredients.
Reply with only JSON in this shape: {"title":"Lemon chicken rice bowl","minutes":15,"ingredients":[{"id":"chicken","grams":150}],"steps":["First step.","Second step.","Third step."]}
The title is sentence case, at most 6 words, with no dashes. Write 2 to 4 short steps as plain instructions.

FOOD LIST (id: name)
${FOOD_LIST}`;
  try {
    if (!s) throw { code: 'not_granted' };
    const r = aiRecipe(await s.json(prompt, { cache: false }), cat); if (!r) throw { code: 'invalid_json' };
    (W().db.recipes = W().db.recipes || []).unshift(r); W().save(); genMsg = 'Added: ' + r.t + '.'; genBusy = false; W().render(); return openRecipe(r.id);
  } catch (e) { genMsg = aiError(e); }
  genBusy = false; W().render();
}

/* ---------- supplements ---------- */
function suppSec(c, n) {
  const goal = n.plan ? n.plan.goal : (n.intake || {}).goal;
  return `${n.review ? '<p class="flag hold" style="margin-bottom:14px">Your health screen flagged something. Clear every supplement with your doctor first.</p>' : ''}<p class="soft" style="max-width:65ch;margin-bottom:16px">What your coaches use and recommend. Food comes first. These fill the gaps.</p>
  <div class="nx-sgrid">${supps().map(s => `<article class="card nx-supp">${s.img ? `<img src="${esc(s.img)}" alt="" loading="lazy">` : ''}<p class="soft small">${esc(s.cat)}${goal && (s.goals || []).includes(goal) ? ' · Fits your goal' : ''}</p><h3>${esc(s.t)}</h3><p>${esc(s.why)}</p><p class="soft small"><strong>How to use it:</strong> ${esc(s.how)}</p>${/^https:\/\//i.test(s.url || '') ? `<a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener">Shop now</a>` : '<span class="soft small nx-soon">Shop link coming soon</span>'}</article>`).join('') || '<p class="empty">No supplements listed yet.</p>'}</div>
  <p class="soft small nx-legal">Supplements support a plan. They do not replace it. Check with your doctor before starting anything new, especially if you take medication, are pregnant or have a health condition.</p>`;
}

function view(c) {
  const n = nutri(c);
  return `<div class="head"><div><p class="soft">Fuel the work</p><h1>Nutrition</h1></div><div class="chips" role="group" aria-label="Nutrition sections">${SECS.map(([k, l]) => `<button class="chip" type="button" data-nx="sec" data-k="${k}" aria-pressed="${k === sec}">${l}</button>`).join('')}</div></div>
  ${({ plan: planSec, log: logSec, recipes: recipeSec, supps: suppSec })[sec](c, n)}${sec === 'supps' ? '' : LEGAL}`;
}

/* ---------- coach tools ---------- */
function coachTool(c) {
  const db = W().db, n = nutri(c), pl = n.plan, f = esc(first(c.name)), fl = flags(c), t = W().today(), floor = pl ? pl.floor : FLOOR(n.intake && n.intake.sex);
  const roster = `<div class="card"><h3>All Legends</h3><div class="scroll"><table class="stack" style="margin-top:10px"><thead><tr><th>Name</th><th class="n">Target</th><th class="n">7 day adherence</th><th class="n">Weight, 2 weeks</th><th>Flags</th></tr></thead><tbody>${db.clients.map(k => { const kn = nutri(k), w = week(kn), tr = trend(k), kf = flags(k); return `<tr><td>${esc(k.name)}</td><td class="n">${kn.plan ? fmtN(kn.plan.kcal) + ' cal' : ''}</td><td class="n">${w.avg == null ? '' : w.avg + '%'}</td><td class="n">${tr ? trendText(tr) : ''}</td><td>${kf.map(x => `<span class="flag${x.hold ? ' hold' : ''}">${esc(x.t)}</span>`).join('') || 'On track'}</td></tr>`; }).join('')}</tbody></table></div></div>`;
  const days = [...Array(8)].map((_, i) => addDays(t, -i));
  const planCard = pl ? `<div class="card"><p class="soft small">${GOALS[pl.goal] ? GOALS[pl.goal].n : 'Custom'} · ${pl.src === 'coach' ? 'your manual targets, set ' + W().fd(pl.made) : 'generated ' + W().fd(pl.made)}</p><p class="disp nx-kcal" style="margin:6px 0">${fmtN(pl.kcal)} <small>calories</small></p><p>Protein ${pl.p} g · Carbs ${pl.c} g · Fat ${pl.f} g</p><p class="soft small" style="margin-top:8px">${pl.bmr ? `Resting burn ${fmtN(pl.bmr)}, maintenance ${fmtN(pl.tdee)}${pl.lbm ? ', lean mass ' + pl.lbm + ' lb' : ''}. ` : ''}Safe floor ${fmtN(floor)}.</p>${(b => b && b.ready ? `<p class="soft small" style="margin-top:4px">Measured burn ${fmtN(b.tdee)} a day, ${b.conf} confidence. Average intake ${fmtN(b.intake)} over ${b.days} logged days.</p>` : '')(burn(c))}${pl.src === 'coach' ? `<button class="chip" type="button" data-nx="clearov" style="margin-top:12px">Clear my targets${n.review ? '' : ' and use the generated plan'}</button>` : ''}</div>`
    : `<div class="card"><h3>${n.review ? 'No plan generated' : 'No plan yet'}</h3><p class="soft" style="margin-top:8px">${n.review ? 'The health screen stopped the app from setting numbers. Review with ' + f + ' first, and refer out to a registered dietitian or physician where needed. Then set targets by hand below.' : f + ' has not filled in the nutrition intake.'}</p>${((n.intake || {}).health || []).includes('glp1') ? '<p class="small" style="margin-top:10px"><strong>On a GLP-1:</strong> appetite runs low, so lean mass is the thing to protect. Protein first, heavy strength work and a Checkup every 4 weeks.</p>' : ''}</div>`;
  const override = n.intake || pl ? `<form class="card" data-nxf="override"><h3 style="margin-bottom:6px">Set targets by hand</h3><p class="soft small" style="margin-bottom:12px">Your targets replace the generated plan and stay until you clear them.</p><div class="nx-five nx-four">${fld('noK', 'Calories', 'type="number" min="800" max="6000" step="10" required', pl ? pl.kcal : '')}${fld('noP', 'Protein, g', 'type="number" min="20" max="450" required', pl ? pl.p : '')}${fld('noC', 'Carbs, g', 'type="number" min="0" max="900" required', pl ? pl.c : '')}${fld('noF', 'Fat, g', 'type="number" min="10" max="300" required', pl ? pl.f : '')}</div>${fld('noN', 'Note for ' + f + ', optional', 'maxlength="140"')}<label class="opt" style="margin-bottom:14px"><input type="checkbox" id="noLow">I am going below the safe floor of ${fmtN(floor)} on purpose</label><button class="btn" type="submit">Save targets</button></form>` : '';
  return `<div data-nx-coach>${roster}
  <div class="head x-sub"><h2>${esc(c.name)}</h2><div>${fl.map(x => `<span class="flag${x.hold ? ' hold' : ''}">${esc(x.t)}</span>`).join('') || '<span class="flag">On track</span>'}</div></div>
  <div class="grid g2"><div class="grid" style="align-content:start">${planCard}${pl ? recCard(c, true) : ''}${override}</div>
    <div class="grid" style="align-content:start">${pl ? weekCard(n, true) : ''}<div class="card"><h3>Logged meals, last 8 days</h3>${days.some(d => (n.logs[d] || []).length) ? days.filter(d => (n.logs[d] || []).length).map(d => { const tot = dayTotals(n, d), s = dayScore(n, d); return `<details class="nx-cday"><summary><strong>${d === t ? 'Today' : W().DAY[W().pd(d).getDay()] + ' ' + W().fd(d)}</strong> · ${fmtN(tot.k)} cal, ${r0(tot.p)} g protein${d === t || s == null ? '' : ' · ' + s + '%'}</summary>${mealsHTML(n, d, true)}</details>`; }).join('') : '<p class="empty" style="margin-top:8px">Nothing logged.</p>'}</div>
      <div class="card"><h3>Weigh ins</h3>${weights(c).length ? `<ul class="x-miles" style="margin-top:10px">${weights(c).slice(-6).reverse().map(w => `<li class="on"><span>${W().fdy(w.d)}</span><span class="soft small">${w.w} lb</span></li>`).join('')}</ul>` : '<p class="empty" style="margin-top:8px">None yet.</p>'}</div></div></div>${LEGAL}</div>`;
}
function libraryTool() {
  const db = W().db, custom = db.recipes || [];
  return `<div data-nx-coach><div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))">
    <div class="grid" style="align-content:start">${genCard()}
      <form class="card" data-nxf="recipe"><h3 style="margin-bottom:14px">Add your own recipe</h3>${fld('nrT', 'Title', 'required maxlength="60"')}<div class="row2">${sel('nrCat', 'Meal', CATS.map(s => [s, s]), 'Dinner')}${fld('nrMin', 'Minutes', 'type="number" min="1" max="240" required', 15)}</div>
        <div class="nx-five nx-four">${fld('nrK', 'Calories', 'type="number" min="0" max="3000" required')}${fld('nrP', 'Protein, g', 'type="number" min="0" max="300" required')}${fld('nrC', 'Carbs, g', 'type="number" min="0" max="500" required')}${fld('nrF', 'Fat, g', 'type="number" min="0" max="300" required')}</div>
        <div class="field"><label for="nrIng">Ingredients for one serving</label><textarea id="nrIng" required maxlength="600"></textarea></div><div class="field"><label for="nrSteps">Method, one step per line</label><textarea id="nrSteps" required maxlength="1200"></textarea></div><button class="btn" type="submit">Add recipe</button></form>
      <div class="card"><h3>Recipes</h3><p class="soft small" style="margin:6px 0 10px">${BASE_RECIPES.length} built in, ${custom.length} added.</p>${custom.length ? `<div class="list">${custom.map(r => `<div class="nx-row"><span><strong>${esc(r.t)}</strong><br><span class="soft small">${esc(r.cat)} · ${r.by === 'ai' ? 'made to order' : 'yours'}</span></span><button class="chip" type="button" data-nx="rmrecipe" data-id="${esc(r.id)}">Remove</button></div>`).join('')}</div>` : ''}</div></div>
    <div class="grid" style="align-content:start">
      <form class="card" data-nxf="supp"><h3 style="margin-bottom:14px">Add a supplement</h3>${fld('nsT', 'Product name', 'required maxlength="60"')}${sel('nsCat', 'Type', ['Protein', 'Performance', 'Hydration', 'Recovery', 'Health'].map(s => [s, s]), 'Protein')}
        <div class="field"><label for="nsWhy">Why you recommend it</label><textarea id="nsWhy" required maxlength="240"></textarea></div>${fld('nsHow', 'How to use it', 'required maxlength="160"')}${fld('nsUrl', 'Shop link', 'type="url" placeholder="https://"')}${fld('nsImg', 'Product photo, optional', 'type="file" accept="image/*"')}<button class="btn" type="submit">Add supplement</button></form>
      <div class="card"><h3>Supplements</h3><div class="list" style="margin-top:10px">${supps().map(s => `<div class="nx-row"><span><strong>${esc(s.t)}</strong><br><span class="soft small">${esc(s.cat)} · ${/^https:\/\//i.test(s.url || '') ? 'shop link set' : 'no shop link yet'}</span></span><button class="chip" type="button" data-nx="rmsupp" data-id="${esc(s.id)}">Remove</button></div>`).join('') || '<p class="empty">None listed.</p>'}</div></div></div></div></div>`;
}

/* ---------- events ---------- */
const actor = () => document.querySelector('[data-nx-coach]') ? W().coachClient : W().current;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-nx]');
  if (!b) { if (e.target.classList && e.target.classList.contains('nx-box')) closeBox(); return; }
  const k = b.dataset.nx, c = actor(), n = c && nutri(c), t = W().today();
  if (k === 'closebox') return closeBox();
  if (k === 'recipe') return openRecipe(b.dataset.id);
  if (k === 'go') { sec = b.dataset.k; composer = null; editing = false; return W().go('nutrition'); }
  if (k === 'rmrecipe') { W().db.recipes = (W().db.recipes || []).filter(r => r.id !== b.dataset.id); W().save(); return W().render(); }
  if (k === 'rmsupp') { W().db.supps = supps().filter(s => s.id !== b.dataset.id); W().save(); return W().render(); }
  if (!c) return;
  if (k === 'sec') { sec = b.dataset.k; composer = null; editing = false; return W().render(); }
  if (k === 'edit' || k === 'canceledit') { editing = k === 'edit'; W().render(); return window.scrollTo(0, 0); }
  if (k === 'day') { const d = addDays(logDay || t, +b.dataset.d); logDay = d >= t ? null : d; composer = null; return W().render(); }
  if (k === 'add') { composer = { mode: b.dataset.m, slot: SLOTS[Math.min(3, (n.logs[logDay || t] || []).length)], name: '', items: [] }; W().render(); const el = $id(composer.mode === 'search' ? 'nxSearch' : 'nxName'); if (el && composer.mode !== 'photo') el.focus(); return; }
  if (k === 'cancel') { if (composer && composer.ctl) composer.ctl.abort(); composer = null; return W().render(); }
  if (k === 'stop') { if (composer && composer.ctl) composer.ctl.abort(); return; }
  if (k === 'addfood' && composer) { const fd = FOOD[b.dataset.id]; if (fd) { composer.items.push(foodItem(fd, (n.usual && n.usual[fd.id]) || fd.ug)); redrawItems(); } return; }
  if (k === 'hidden' && composer) { const h = HIDDEN.find(x => x[0] === b.dataset.k); if (h) composer.items.push(h[2]()); composer.checked = h ? 'yes' : 'none'; return redrawItems(); }
  if (k === 'daytype') { const d = logDay || t; (n.dayType = n.dayType || {})[d] = b.dataset.k; W().save(); return W().render(); }
  if (k === 'again') { const m = (n.logs[b.dataset.d] || []).find(x => x.id === b.dataset.id); if (!m) return; const d = logDay || t; (n.logs[d] = n.logs[d] || []).push({ ...m, id: uid('m'), items: m.items.map(i => ({ ...i, b: { ...i.b } })) }); n.sample = 0; W().save(); W().render(); return W().toast('Logged: ' + m.name); }
  if (k === 'rmitem' && composer) { composer.items.splice(+b.closest('.nx-item').dataset.i, 1); return redrawItems(); }
  if (k === 'save' && composer) {
    const items = composer.items.filter(i => i.a > 0); if (!items.length) return W().toast('Add at least one item first');
    const d = logDay || t; (n.logs[d] = n.logs[d] || []).push({ id: uid('m'), t: composer.slot, name: composer.name.trim() || items[0].n + (items.length > 1 ? ' and ' + (items.length - 1) + ' more' : ''), src: composer.mode, items: items.map(({ n: nm, u, a, b: bb }) => ({ n: nm, u, a, b: bb })), ...(composer.mode === 'photo' && !composer.checked ? { draft: 1 } : {}) });
    items.forEach(i => { if (i.id && i.u === 'g' && !i.conf) (n.usual = n.usual || {})[i.id] = i.a; });
    if (composer.thumb) URL.revokeObjectURL(composer.thumb); composer = null; n.sample = 0; W().save(); W().render(); return W().toast('Meal logged');
  }
  if (k === 'rmmeal') { const d = logDay || t; n.logs[d] = (n.logs[d] || []).filter(m => m.id !== b.dataset.id); W().save(); return W().render(); }
  if (k === 'nextday') { dayIx++; return W().render(); }
  if (k === 'rcat') { rcat = b.dataset.k; return W().render(); }
  if (k === 'rfit' || k === 'rhp') { if (k === 'rfit') rfit = !rfit; else rhp = !rhp; return W().render(); }
  if (k === 'logrecipe') { const r = allRecipes().find(x => x.id === b.dataset.id); if (!r || !n.plan) return; (n.logs[t] = n.logs[t] || []).push(recipeMeal(r, 1, r.cat === 'Shake' ? 'Snack' : r.cat)); W().save(); closeBox(); sec = 'log'; logDay = null; composer = null; W().render(); return W().toast('Logged: ' + r.t); }
  if (k === 'apply' && n.plan && n.plan.src !== 'coach') { const d = +b.dataset.d, r = recommend(c); if (!r || r.delta !== d) return; n.plan.kcal += d; withMacros(n.plan); n.adj.push({ d: t, delta: d, by: 'coach', why: r.t }); W().save(); W().render(); return W().toast('Target is now ' + fmtN(n.plan.kcal) + ' calories'); }
  if (k === 'clearov') { n.plan = n.review || !n.intake ? null : buildPlan(n.intake); W().save(); W().render(); return W().toast(n.plan ? 'Back to the generated plan' : 'Targets cleared'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBox(); });
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'nxSearch') return searchFoods(el.value);
  if (el.id === 'nxRq') { rq = el.value; const g = $id('nxGrid'), c = actor(); if (g && c) g.innerHTML = recipeGrid(c); return; }
  if (!composer) return;
  if (el.id === 'nxSlot') { composer.slot = el.value; return; }
  if (el.id === 'nxName') { composer.name = el.value; return; }
  const k = el.dataset && el.dataset.nxi, row = k && el.closest('.nx-item'), it = row && composer.items[+row.dataset.i]; if (!it) return;
  if (k === 'n') { it.n = el.value; return; }
  const v = Math.max(0, +el.value || 0);
  if (k === 'a') { it.a = v; for (const m of 'kpcf') row.querySelector(`[data-nxi="${m}"]`).value = m === 'k' ? r0(it.b.k * v) : r1(it.b[m] * v); }
  else if (it.a > 0) it.b[k] = v / it.a;
  const tot = $id('nxTotal'); if (tot) tot.innerHTML = totalLine(sum(composer.items));
  const rg = $id('nxRange'); if (rg) rg.textContent = rangeText(composer.items);
});
document.addEventListener('change', e => { if (e.target.id === 'nxPhoto' && e.target.files[0]) readPhoto(e.target.files[0]); if (e.target.id === 'nxLabel' && e.target.files[0]) readLabel(e.target.files[0]); });
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-nxf]'); if (!f) return;
  e.preventDefault(); if (!f.reportValidity()) return;
  const g = id => { const el = f.querySelector('#' + id); return el ? el.value.trim() : ''; }, num = id => g(id) === '' ? null : +g(id), k = f.dataset.nxf, c = actor(), n = c && nutri(c), t = W().today();
  if (k === 'recipe') { (W().db.recipes = W().db.recipes || []).unshift({ id: uid('r'), t: g('nrT'), cat: g('nrCat'), min: num('nrMin'), serves: 1, ing: [], ingText: g('nrIng'), steps: g('nrSteps').split('\n').map(s => s.trim()).filter(Boolean), macros: { k: num('nrK'), p: num('nrP'), c: num('nrC'), f: num('nrF') }, by: 'coach' }); W().save(); W().render(); return W().toast('Recipe added'); }
  if (k === 'supp') {
    const url = g('nsUrl'), file = f.querySelector('#nsImg').files[0]; if (url && !/^https:\/\//i.test(url)) return W().toast('Use a full link that starts with https://');
    const s = { id: uid('sp'), t: g('nsT'), cat: g('nsCat'), why: g('nsWhy'), how: g('nsHow'), url, goals: [] };
    try { if (file && X.shrink) s.img = await X.shrink(file); } catch (err) { return W().toast('That photo could not be opened'); }
    supps().unshift(s); W().save(); W().render(); return W().toast('Supplement added');
  }
  if (!c) return;
  if (k === 'gen') return generate(c, g('ngCat'), g('ngAsk'));
  if (k === 'intake') {
    const q = { age: num('nqAge'), sex: g('nqSex'), heightIn: num('nqFt') * 12 + (num('nqIn') || 0), weight: num('nqW'), bf: num('nqBf'), lbm: num('nqLbm'), days: num('nqDays'), activity: +g('nqAct'), meals: +g('nqMeals'), diet: g('nqDiet'), dislikes: g('nqDis'),
      goal: (f.querySelector('input[name=nqGoal]:checked') || {}).value, allergies: [...f.querySelectorAll('input[name=nqAl]:checked')].map(i => i.value), health: [...f.querySelectorAll('input[name=nqH]:checked')].map(i => i.value) };
    const manual = n.plan && n.plan.src === 'coach';
    n.intake = q; n.review = q.health.length > 0; editing = false; n.sample = 0; if (!n.started) n.started = t;
    if (!manual) n.plan = n.review ? null : buildPlan(q);
    W().save(); W().render(); window.scrollTo(0, 0); return W().toast(manual ? 'Saved. Your coach set targets stay in place.' : n.review ? 'Saved. Your coach will review it with you.' : 'Your plan is built');
  }
  if (k === 'weigh') { n.weights = n.weights.filter(w => w.d !== t).concat({ d: t, w: num('nxW') }); W().save(); W().render(); return W().toast('Weigh in logged'); }
  if (k === 'label' && composer) { const a = num('nlS') || 1; composer.items.push({ n: g('nlN'), u: 'serving', a, b: { k: num('nlK') || 0, p: num('nlP') || 0, c: num('nlC') || 0, f: num('nlF') || 0 } }); composer.label = null; composer.status = ''; return redrawComposer(); }
  if (k === 'override') {
    const kcal = num('noK'), q = n.intake || {}, floor = n.plan ? n.plan.floor : FLOOR(q.sex);
    if (kcal < floor && !f.querySelector('#noLow').checked) return W().toast('That is under the safe floor of ' + fmtN(floor) + '. Tick the box to confirm.');
    const base = n.plan || { goal: q.goal || 'recomp', fatPct: .28, floor, hydrOz: q.weight ? Math.round(q.weight * .5 / 5) * 5 : 90, bmr: 0, tdee: 0, lbm: null };
    n.plan = { ...base, kcal, p: num('noP'), c: num('noC'), f: num('noF'), src: 'coach', note: g('noN'), made: t, floored: false }; if (!n.started) n.started = t;
    n.adj.push({ d: t, by: 'coach', why: 'Manual targets' }); W().save(); W().render(); return W().toast('Targets saved for ' + first(c.name));
  }
});

/* ---------- register with the portal ---------- */
X.views.nutrition = view;
X.autoNutri = autoNutri;
X.NQ = { ALLERGENS, HEALTH };
if (X.banners) X.banners.nutrition = ['media/ev-fuel-bar.jpg', '50% 38%'];
X.tools.push(['nutrition', 'Nutrition'], ['nutrition-lib', 'Recipes and supplements']);
X.toolViews.nutrition = coachTool;
X.toolViews['nutrition-lib'] = libraryTool;
const prevAfter = X.after;
X.after = (tab, c) => {
  prevAfter(tab, c);
  if (tab !== 'nutrition') closeBox();
  if (!c) return;
  const n = nutri(c), v = $id('view'), pl = n.plan; if (!v) return;
  if (pl) {
    const h = [...v.querySelectorAll('.card > h3')].find(x => x.textContent.trim() === 'Protein');
    if (h) h.parentElement.innerHTML = `<h3>Nutrition</h3><p style="margin-top:8px"><strong>${fmtN(pl.kcal)} calories a day</strong></p><p class="soft small">Protein ${pl.p} g · Carbs ${pl.c} g · Fat ${pl.f} g</p><button class="chip" type="button" data-nx="go" data-k="plan" style="margin-top:12px">Open my nutrition plan</button>`;
  }
};
getSample().then(s => { ai = s ? 'yes' : 'no'; if (!s && W() && document.querySelector('.nx-add, .nx-gen') && !composer) W().render(); });
window.WLNX = { nutri, buildPlan, recommend, week, trend, recipeMacros, dayOptions, flags, burn, bodyChange, targetFor, dayTotals, FOODS, BASE_RECIPES, open(k) { sec = k; composer = null; editing = false; } };
})();
