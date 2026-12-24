---
tags: [moc, home]
---
# 🧪 Date Night Planner — Vault Home

Notes for building, running and fixing the date planner. Repo: `siddharth8232/date-night-planner`
(v2 grew out of v1, a single-file invite). The full design is in
`docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md`.

> **New here (human or AI)?** Read [[Project Overview]], then [[Architecture and Call Flow]]. Keep
> [[Gotchas and Lessons]] open before you touch the Codex login or deploy anything.

## Status (2026-12-23)
- v1 was a single-file invite; v2 grew out of it and is published as a fresh history.
- The v2 spec and security review are **approved** (the owner accepted all 6 risks).
- **Plan 1, local part done:** the Worker API is built and reviewed. `npm test` in `worker/` gives 62/62,
  and `worker/test/attack.sh` against `wrangler dev` gives 36/36. Next: the owner's steps, which are
  spikes S0–S3 (Plan 1 Tasks 2–4) and the deploy (Task 15).
- **Plan 2, the page, built locally** and reviewed: `npm test` gives 71/71 and `npm run e2e` (Chrome)
  19/19.
  Try it at http://localhost:8000/ ([[Setup and Run]]). It goes live with Plan 2 Task 7, after the
  deploy.
- **Redesign (2026-12-24):** the owner wants the earlier invite's candlelit trattoria look and an
  itinerary with a chat sheet. Spec: `docs/superpowers/specs/2026-12-24-trattoria-redesign-design.md`.
- **Plan 3, the redesign, built locally:** the trattoria look, one chemistry word set, and the chat
  sheet with chat between the two of you. `npm test` gives 76/76, `npm run e2e` 26/26 and
  `attack.sh` 46/46.
- **Plan 4, Catalyst, built locally** against a fake Codex: the ✨ button, the chips, Pause, its
  proposals needing both of you, and the Ask in ChatGPT link. `npm test` gives 111/111,
  `npm run e2e` 34/34 and `attack.sh` 57/57. Next: the owner loads the Codex login on the live
  Worker (Plan 4 Task 5), then Plan 5 (On my way, links, README).
- **Plan 5, the shared night, built locally:** Done / Late / Skip on both phones, private scores
  revealed at the finale, Catalyst's suggestions after Late or Skip, the signature footer and end
  credits, the route and calendar links, On my way, and the v2 README. `npm test` gives 132/132,
  `npm run e2e` 37/37 and `attack.sh` 70/70. Next: the owner's steps (Plan 5 Task 6).

## 30-second model
Two people (host and guest) plan one date together on a static page. Every change is a proposal the
others approve. An AI member, **✨ Catalyst**, reads the shared chat and proposes changes too, which
need a yes from both. The plan lives in a Cloudflare Worker (one Durable Object per plan). The AI runs
on the owner's $20 ChatGPT/Codex login. On the night, both phones track the same evening (Done, Late,
Skip), with "Scenes from an Italian Restaurant" playing, and the finale reveals both people's scores.

## Map of content
- **Start here:** [[Project Overview]] · [[Setup and Run]]
- **Understand:** [[Architecture and Call Flow]] · [[Code Map]] · [[Decisions]]
- **Fix and refine:** [[Debugging Playbook]] · [[Gotchas and Lessons]] · [[Refinement Log]]
- **Look up:** [[References and Glossary]]
