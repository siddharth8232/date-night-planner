---
tags: [setup, run]
---
# Setup and Run

## v1 (works today)
```sh
cd ~/Documents/date-night-planner
python3 -m http.server 8000     # open http://localhost:8000
```

## Live (deployed 2026-12-24)
- **Worker:** https://date-night.date-night-worker.workers.dev, on the personal Cloudflare account
  (free plan; SQLite Durable Objects work there, so spike S0 wasn't needed).
- **Secrets set:** `OWNER_KEY` (a copy in `~/.dnp-owner-key`, mode 600), `SESSION_SECRET`,
  `TURNSTILE_SECRET`.
- **Turnstile site key** (public): `0x4AAAAAAG_L-2qUtTGGq2ic`, widget for `siddharth8232.github.io`;
  in `js/config.js`.
- **Page:** https://siddharth8232.github.io/date-night-planner/ (repo `siddharth8232/date-night-planner`).
  To publish again: `git commit-tree 'v2^{tree}' -p publish` under the neutral author, then push it as `main`.
- **Catalyst:** `gpt-6.2-sol`, web search on (`worker/wrangler.toml`); the browser tests run with it off.
- **Live checks:** `MODE=live BASE=https://date-night.date-night-worker.workers.dev
  ORIGIN=https://siddharth8232.github.io OWNER="$(cat ~/.dnp-owner-key)" bash worker/test/attack.sh`.
  The first run gave 26 of 27; only the flood failed, and it's now local-only, so a live run has 27 (one more since: a preflight from a foreign Origin).
- **Redeploy before go-live:** the deployed Worker predates Plan 3's review fixes (D20).
- **Catalyst:** after Plan 4, redeploy and load the Codex login (Plan 4 Task 5). The live checks
  then number 36, and 37 after Plan 5 (a night tap with no session).
- **No going back past this deploy:** it carries Durable Object migration v2 (it adds KeeperDO), so
  `wrangler rollback` to a version from before it may be refused. Fix forward instead.

## v2 (planned; this becomes real in phase 1–2, see [[Refinement Log]])
1. **Cloudflare:** a *personal* free account, not a work one, with two-factor sign-in on. Then
   `cd worker && npm i && npx wrangler login`.
2. **Secrets:** `npx wrangler secret put OWNER_KEY` (value from `openssl rand -base64 32`), the same
   for `SESSION_SECRET` and `TURNSTILE_SECRET`. Vars in `wrangler.toml`: `ALLOWED_ORIGIN`,
   `CODEX_MODEL`, `BLOCKED_IPS`.
3. **Local:** `npx wrangler dev`, with test values in `.dev.vars` (git-ignored; Turnstile test keys
   only here). The local Durable Objects never get the live Codex login.
4. **Deploy:** `npx wrangler deploy`, then put the Worker URL and the Turnstile site key into
   `js/config.js` (Plan 2 Task 7).
5. **Codex login:**
   ```sh
   mkdir -m700 ~/.codex-datenight && CODEX_HOME=~/.codex-datenight codex login
   worker/scripts/seed-codex.sh      # PUTs auth.json to /api/admin/codex
   rm -rf ~/.codex-datenight
   ```
   This must be a separate login chain, never `~/.codex`. See [[Gotchas and Lessons]].
6. **Page:** GitHub Pages from `main`, folder `/`, at `https://siddharth8232.github.io/date-night-planner/`.
7. **Tests:** `cd worker && npm test` (unit), and `npm run e2e` (Chrome drives the page against a
   fresh local Worker and a fake Codex; ports 8000, 8787 and 8788 must be free).
8. **Use it locally:** `cd worker && npx wrangler dev` in one terminal, and
   `python3 -m http.server 8000 --bind 127.0.0.1` from the repo root in another. Open
   http://localhost:8000/, not 127.0.0.1: the Worker only accepts the `localhost` origin. The
   owner key is `OWNER_KEY` in `worker/.dev.vars`.
