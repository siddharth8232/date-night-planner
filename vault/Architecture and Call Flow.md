---
tags: [architecture, flow]
---
# Architecture and Call Flow

```
phone browser ─▶ GitHub Pages (index.html + app.js, no secrets)
              ─▶ Cloudflare Worker /api/*
                   request steps: log → IP block → rate limit → exact Origin → body checks → auth
                   ├─ PlanDO (one per plan): details, stops, proposals, messages, Catalyst state
                   ├─ KeeperDO (one): Codex login, refreshed one call at a time
                   └─▶ chatgpt.com/backend-api/codex/responses (owner's $20 plan)
```

## Flows
- **Create:** the host fills in New plan, with the owner key → `POST /api/plans` → plan ID + host
  session → share `…/#p=<id>`.
- **Guest login:** the ask (Yes starts the song) → phone + Turnstile → `POST /login` → session (90 days).
- **Change:** an edit becomes a proposal with `needs` = everyone except the proposer → each person in
  `needs` taps Approve → the change applies. Decline or Undo clears it. A stale action → `409` and a
  reload. Rules: `worker/src/rules.js`, see [[Decisions]] D6.
- **Catalyst:** a message or action sets an alarm for 8 s later (an ask: now) → `PlanDO.alarm()` → the
  check runs (no login? paused? capped? busy?) → KeeperDO token → Codex (plan + last 20 messages, no
  phones) → the reply is checked → a chat message and/or proposals that need both people. Its own
  posts never start a check. A failed ask gets the unavailable notice and an Ask in ChatGPT link.
- **Chat:** a message → `POST /api/plans/:id/messages` with a `clientId` → stored once (a retry with
  the same `clientId` is a no-op), the version goes up → the other phone's next poll shows it.
- **Sync:** the chat sheet (`js/chat.js`) polls `GET ?since=` every 3 s while open, every 30 s while
  closed, and not at all while the page is hidden.
- **Night:** "Start the reaction ▶" (once nothing is pending) → `POST /api/plans/:id/night {type:"start"}`
  → `plan.night` on the Worker → both phones open the night screen at their next poll (30 s, 3 s with
  the chat open; 5 s once on the night). Done / Late / Skip / Undo / scores are taps on the same route, with no approval. Late and Skip
  set Catalyst's cue and wake it; its fixes are proposals that need both people. Until End, each phone
  gets only its own scores (`nightFor` in `worker/src/night.js`).
