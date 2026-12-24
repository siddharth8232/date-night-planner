---
tags: [gotchas]
---
# Gotchas and Lessons

Known before any code; they come from other projects and platform rules.

- **Codex refresh tokens rotate.** Whoever refreshes first kills the other holder's token
  (`refresh_token_reused`). The Worker needs its own chain:
  `CODEX_HOME=~/.codex-datenight codex login` (the folder must exist first). Never reuse `~/.codex`,
  and never run a login or logout in a way that touches the Worker's chain. The same goes for an
  account another app already uses: sign in to it again in the new folder (a separate chain); never
  copy that app's tokens.
- **A Codex request without `store:false` or `instructions` gets a `400`** with no quota headers, so
  it looks like an auth failure but isn't.
- **iPhone Safari clears site storage after ~7 days without a visit**, which means logging in again.
  Adding the page to the Home Screen avoids it.
- **An iPhone Home Screen web app has its own storage, separate from Safari**, and the page drops the
  key from the address after sign-in, so adding it after signing in opens on "Open your own link"
  with no address bar. Add it to the Home Screen from your own link, before signing in: the icon then
  keeps the key and signs in inside the web app.
- **iPhone stops page GPS when the screen locks**, which is why live location is handed off to
  WhatsApp or Maps. **WhatsApp can't start live location from a link**: the link opens the chat, and
  the person taps + → Location.
- **iPhone audio starts only from a tap**, so `play()` runs inside the Yes and Start-the-night tap
  handlers. A `play()` call made after an `await` may lose the tap and be blocked.
- **The Cloudflare free plan allows ~10 ms of CPU per call**: reading the Codex stream must fit (spike
  S1), otherwise Workers Paid at $5/month.
- **The `gh` account on this Mac is a work account.** Use `GH_TOKEN` per command
  for `siddharth8232`.
- **Turnstile's test keys accept anything.** Only in local `.dev.vars`, never deployed.
- **`form.requestSubmit()` from Enter ignores a disabled Send button**, so disabling the button
  doesn't stop a second send. `js/chat.js` keeps a `sending` flag; without it a second message merged
  with text typed meanwhile (found by the Plan 3 draft, covered by an e2e test).
- **Playwright's `hasText` is a case-insensitive substring match**: `hasText: "one"` also matches
  "onerror". Use a regex like `/^one$/` to count exact messages.
- **CORS preflights reach the Worker too.** The `Authorization` header and JSON bodies need one, and
  the browser caches it per URL, so each new `?since=` costs another. Counted, they made the e2e suite
  hit 429 at 130 requests a minute, 40 of them preflights (D20).
- **A toast outlives the next test.** `toast()` clears after 4 s, so a test waiting for an error toast
  must first wait for any earlier one to go (`#toast:not(:empty)` hidden), or it passes on the old one.
- **A Durable Object doesn't hold other requests while it awaits a fetch.** Two Catalyst checks could
  both refresh the Codex login, and the second refresh kills it (refresh tokens rotate). KeeperDO
  refreshes inside `ctx.blockConcurrencyWhile` and reads the login again inside it.
- **A Durable Object alarm that throws is retried.** `PlanDO.alarm()` and `KeeperDO.token()` catch Codex
  and refresh failures and record them in `lastError`, so an outage can't turn into a retry loop.
- **A ChatGPT login refuses most Codex model names with a 400.** "The '<model>' model is not supported
  when using Codex with a ChatGPT account." On 2026-12-24 `gpt-6.2-sol` and `gpt-6-astra` worked;
  `gpt-5.5`, `gpt-6.2` and `gpt-5.6-terra` didn't. `lastError` now shows the reason.
- **A Durable Object keeps the old code for a while after a deploy.** A check 10 s after deploying ran
  the previous version; wait about a minute before testing a change that runs in a DO.
- **Cloudflare's bot check refuses Python's default user agent** (`error code: 1010`): send one, as curl does.
- **The footer is the page's bottom room.** `.foot` carries the 152 px that keeps the last stop clear of
  the chat sheet. Hiding it on the night put the last stop's Skip under the composer, until
  `body:has(#foot[hidden]) .journey` got the same padding (found by the Plan 5 browser test).
- **`currentStop()` builds new objects,** so compare stops by `id`, never with `===` or `indexOf`.
