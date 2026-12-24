---
tags: [code]
---
# Code Map

## Today (v1)
- `index.html` (570 lines): CSS tokens at the top; sections: the ask, the journey (stops), the finale;
  the script starts with `CONFIG` and `STOPS` (edited by hand), then save/load (`window.storage` →
  `localStorage`), render, rating, finale, the "I can't" dodge, reset and restore.
- `README.md`: v1 setup, GitHub Pages deploy, Wallet pass guide (rewritten for v2 in Plan 5).

## Planned (v2, spec §12)
| Path | What changes there |
|---|---|
| `index.html` | markup + the trattoria CSS, the scene, every screen's section, the chat sheet, the dialogs, the CSP `<meta>` |
| `css/scene.css` | the earlier invite's scene (window, Vespa, lights, table), the Now Playing pill, `body.dim` |
| `app.js` | picks the screen from the link and the saved session |
| `js/lib.js` | pure helpers: links (Maps, walk, route, Google Calendar, `.ics`, WhatsApp), times, status lines, error texts, the finale board (`page.test.js`) |
| `js/config.js` | the `API` URL, the Turnstile site key, `WORDS` (the one chemistry word set) |
| `js/api.js`, `js/ui.js` | the fetch wrapper and session storage; DOM helpers, share, the song |
| `js/newplan.js`, `ask.js`, `login.js` | New plan, the ask, sign-in |
| `js/plan.js`, `forms.js` | the plan screen (candle timeline), approvals, the header's links; the stop and details forms, the On my way sheet |
| `js/chat.js` | the chat sheet: peek and open, send (one at a time, `clientId`), unread dot, the poll timer; Catalyst's bar, chips, ✨ and the ChatGPT link |
| `js/night.js` | the night screen and finale, drawn from the Worker's shared night; Done / Late / Skip / Undo / scores are one request each |
| `worker/e2e/page.test.mjs` | browser test: Chrome drives the host and the guest |
| `worker/src/index.js` | routes and request steps (log, IP block, rate limit, Origin, body checks, auth) |
| `worker/src/plan.js` | PlanDO: storage, actions, messages, Catalyst alarm |
| `worker/src/keeper.js` | KeeperDO: the Codex login; refreshes it inside `blockConcurrencyWhile` |
| `worker/src/codex.js` | the Codex request (SSE) and the OAuth refresh; locally only the fake at 127.0.0.1:8788 |
| `worker/src/rules.js` | pure proposal and approval logic |
| `worker/src/night.js` | pure night rules (`applyNight`), the current stop, and `nightFor` (hides the other person's scores until the end); the page imports it too |
| `worker/src/messages.js` | no I/O: add a chat message once per `clientId`, keep the last 500 |
| `worker/src/catalyst.js` | no I/O: when a check runs (caps, pause, busy), the input, the reply checks |
| `worker/src/phone.js` | pure phone-number normalising and matching |
| `worker/test/*.test.js` | `node --test` |
| `worker/scripts/seed-codex.sh` | loads the Codex login onto the Worker |
