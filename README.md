# W Legends, Legend Portal

The W Legends client and coach app. Plain HTML, CSS and JavaScript, no build step.

## Run it

Open a terminal in this folder and run:

    python3 -m http.server 8000

Then go to http://localhost:8000. Demo logins (password `legend`):

- jordan@thewlegends.demo (client)
- maya@thewlegends.demo (client)
- coach@thewlegends.demo (coach)

## What is where

| File | What it does |
|---|---|
| `index.html` | Sign in, tabs, the original client and coach screens |
| `css/extras.css` | Every added style. Black, white, Anton italic and Inter |
| `js/extras.js` | Coaches, video library, Mindbody booking links (`CONFIG.mindbody`) |
| `js/train.js` | Train tab: today, session logger, suggested loads, rest clock |
| `js/nutrition.js`, `js/nutrition-data.js` | Plan, food log, recipes, supplements, coach nutrition |
| `js/wearables.js` | Watch data uploads (Apple Health, Garmin, WHOOP, Oura) |
| `js/events.js` | Exclusive events, films and photo wall |
| `js/coach.js` | Coach triage board and weekly note |
| `js/exercise-data.js` | The 407 built in exercises |
| `js/exercise-library.js` | **All exercise, workout and template data functions.** Connect a backend here |
| `js/builder.js` | Coach exercise library, workout builder, template library |
| `media/` | Photos and compressed event films |

## Before this goes live

This started as a prototype inside Claude, so a few things still need a real backend:

1. **Accounts and data.** Everything saves in the browser (`localStorage`, key `wl-portal-demo-v2`). Logins are demo only.
2. **Video uploads and the shared exercise library.** Inside Claude these use `window.claude.use("assets")` and `use("db")`. Outside Claude those return nothing, so uploads hide and the library saves per browser. Replace `uploadVideo`, `uploadThumb`, `store` and `persist` in `js/exercise-library.js` with real storage (for example S3 or Cloudflare R2 for clips, and a database for the library).
3. **Photo food logging, label reading, recipe builder, weekly note drafts.** These call `window.claude.use("sample")`. Outside Claude they hide. Swap in the Claude API through your own server.
4. **Food values** are a starter table from USDA reference numbers, not a live lookup. FoodData Central has a free API.
