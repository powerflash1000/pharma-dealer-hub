# Dealer Hub
Web app that takes a drug dealer's price/stock Excel and enriches each item from the Saudi SFDA registered-drugs database
(agent, manufacturer, active ingredient, registration no., public price, ATC) plus Noon / Amazon.sa / Nahdi / Al-Dawaa search links.

- `web/` — static site (GitHub Pages). The dealer's Excel is processed **in your browser only** and never uploaded or committed.
- `web/data/sfda_drugs.json` — SFDA database (refreshed monthly by the workflow, or run `node scripts/fetch-sfda.mjs`).
- `web/matcher.js` — name matcher. Test: `node scripts/test-match.mjs` (needs a dealer list converted to `/tmp/dealer.json`).
- Your confirmations of uncertain matches are remembered in the browser (localStorage).

Setup: repo → Settings → Pages → Source: **GitHub Actions**. Keep the repo **private** if you want the site private (needs a paid plan for private Pages).
