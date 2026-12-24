---
tags: [debug, runbook]
---
# Debugging Playbook

Symptom → likely cause → fix. Expected cases from the design; replace them with real ones as they
happen. Pair with [[Gotchas and Lessons]].

| Symptom | Likely cause | Fix |
|---|---|---|
| "✨ Catalyst is unavailable right now" | The Codex login is dead (`refresh_token_reused` / `invalid_refresh_token`) or over its limit | `GET /api/admin/codex` (owner key): read `lastError`. If dead, re-seed from a fresh `CODEX_HOME=~/.codex-datenight codex login` |
| Catalyst never speaks | Paused, the 100 checks/day cap reached, or no login loaded | Check the chat header (Paused?) and the system message about the cap; `GET /api/admin/codex` → `loaded` |
| Every call returns `403` | `Origin` doesn't exactly match `ALLOWED_ORIGIN`, or the IP is in `BLOCKED_IPS` | Fix the var (no trailing slash, exact scheme and host) |
| Login always returns `400` | Turnstile failing: wrong sitekey or secret, or the domain isn't in the widget's list | Check the Turnstile dashboard's domains (`siddharth8232.github.io`) and `TURNSTILE_SECRET` |
| Login returns `429` | 5 wrong numbers on the plan in 60 min, or 10 tries from one IP in 10 min | Wait for `Retry-After`; check the logs for the IP doing it, and add it to `BLOCKED_IPS` if hostile |
| "That just changed, here's the latest" keeps appearing | The other person (or Catalyst) acts on the same stop at the same time | Expected (`409`); tap again after the reload |
| The song doesn't start on iPhone | `play()` ran outside the tap handler (e.g. after an `await`) | Call `song.play()` first thing in the tap handler; the mute toggle retries it |
| Worker errors under load | The free-plan CPU limit while reading the Codex stream | Spike S1 numbers; move to Workers Paid |
| Someone is hammering the API | A bot or scanner; the log lines show its `ip` and `net` | Add their IP to `BLOCKED_IPS` (comma-separated) in `worker/wrangler.toml` `[vars]`, or in the dashboard's Variables, then deploy. For IPv6, copy the `net` value from our log line (for example `2001:db8:0:0::/64`) to block the whole /64. The `ip` value blocks one address. |
