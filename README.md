# W Legends, Legend Portal

The W Legends client and coach app. Plain HTML, CSS and JavaScript, no build step.

## Run it

**Live:** https://wlegendsapp.christiancastanofitness.workers.dev. People sign up with Become a W Legend. Coaches are the emails in `COACH_EMAILS` in `wrangler.jsonc`.

**Offline demo:** double-click `public/index.html`. With no server it runs as the old demo, saving in that browser. Demo logins (password `legend`):

- jordan@thewlegends.demo (client)
- maya@thewlegends.demo (client)
- coach@thewlegends.demo (coach)

## What is where

| File | What it does |
|---|---|
| `public/index.html` | Sign in, tabs, the original client and coach screens |
| `public/css/extras.css` | Every added style. Black, white, Anton italic and Inter |
| `public/js/extras.js` | Coaches, video library, Mindbody booking links (`CONFIG.mindbody`) |
| `public/js/train.js` | Train tab: today, session logger, suggested loads, rest clock |
| `public/js/nutrition.js`, `js/nutrition-data.js` | Plan, food log, recipes, supplements, coach nutrition |
| `public/js/wearables.js` | Watch data uploads (Apple Health, Garmin, WHOOP, Oura) |
| `public/js/events.js` | Exclusive events, films and photo wall |
| `public/js/coach.js` | Coach triage board and weekly note |
| `public/js/exercise-data.js` | The 407 built in exercises |
| `public/js/exercise-library.js` | **All exercise, workout and template data functions.** Connect a backend here |
| `public/js/builder.js` | Coach exercise library, workout builder, template library |
| `public/js/shell.js`, `css/shell.css` | The client's Instagram style layout: home, bottom bar, Workouts, Search, Messages, Profile |
| `public/js/formcheck.js`, `css/formcheck.css` | **Form Check (experimental).** The camera on the bottom bar (live skeleton and joint angles) and Check my form on Home (film or upload a set, scrub it frame by frame). Step 1 only: no reps, rules, report or storage yet |
| `public/js/form-pose.js` | Form Check's measuring: BlazePose landmarks in, joint angles out. Starter thresholds sit in `SETTINGS` at the top |
| `tests/` | `node tests/form-pose.test.js` checks the Form Check measuring against a body built from known joint angles. Not part of the site |
| `public/media/` | Photos and compressed event films |
| `src/worker.js`, `src/api/` | The Cloudflare Worker: uploads, video streaming, the shared exercise library |
| `wrangler.jsonc` | Cloudflare settings: site folder, storage bucket |

**Going online with video uploads:** follow [DEPLOY.md](DEPLOY.md).

## Before this goes live

This started as a prototype inside Claude, so a few things still need a real backend:

1. **Accounts and data** are done on Cloudflare: D1 database `wlegends-db` holds accounts, sessions, client records and shared coach data (`src/api/accounts.js`, `src/api/data.js`). Not built yet: password reset by email.
2. **Video uploads and the shared exercise library** are done for Cloudflare: see DEPLOY.md. All of it runs through `public/js/exercise-library.js` and `src/api/`. Opened as a plain file, the library saves in that browser only.
3. **Photo food logging, label reading, recipe builder, weekly note drafts.** These call `window.claude.use("sample")`. Outside Claude they hide. Swap in the Claude API through your own server.
4. **Food values** are a starter table from USDA reference numbers, not a live lookup. FoodData Central has a free API.
