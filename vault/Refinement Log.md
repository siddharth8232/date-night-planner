---
tags: [changelog, roadmap]
---
# Refinement Log

Newest first.

## 2026-12-24: Live on GitHub Pages, Catalyst answering
- **Page:** https://siddharth8232.github.io/date-night-planner/, from `siddharth8232/date-night-planner`
  `main`. It is one commit with no parent and a neutral author, so no other account is named (D22's scan).
- **Worker:** redeployed with Plan 4 (migration v2, KeeperDO); live checks 36/36. The owner key was
  replaced, and the page no longer stores it (D22).
- **Codex login:** loaded with `seed-codex.sh`, the local copy deleted; spike S3 (a refresh from the
  Worker) passed.
- **Spike S1:** `gpt-5.5`, `gpt-6.2` and `gpt-5.6-terra` are refused for a ChatGPT login;
  `gpt-6.2-sol` answers (5 ms CPU of the free plan's 10, 3.7 s in all). Web search works (3 ms CPU,
  6.5 s), so it's on; its markdown citations are taken out of replies. Codex errors now record OpenAI's
  short reason in `lastError`.

## 2026-12-24: Plan 4 built (Catalyst)
- Catalyst in the chat sheet: the ✨ button and `@Catalyst`, two chips (Suggest a plan, Tidy my plan),
  Pause for an hour, proposal cards that need both of you, and Ask in ChatGPT when it's unavailable.
- Built against a fake Codex; the live login and spikes S1/S3 come after (D21).
- `npm test` 111/111, `npm run e2e` 34/34, `attack.sh` 57/57 (live 36).

## 2026-12-24: Plan 3, the redesign, built
- Drafted and tested in a scratch copy first, then written up as Plan 3 and built from it.
- The trattoria look (`css/scene.css` from the earlier invite), one chemistry word set, names in the
  links (D19), and the chat sheet with people chat (`POST /messages`, `clientId`).
- `npm test` 76/76, `npm run e2e` 26/26, `attack.sh` 46/46 (new: messages, a flood check, and a
  crafted-link check: names in a link show as text and are cleaned like the server's).
- Found by the draft: Enter while a message was sending posted a second, merged message (see
  [[Gotchas and Lessons]]).
- Found by the reviews and fixed: "I can't" could dodge onto Yes; the chat opened at the top of
  a long thread; every poll redrew the whole thread (a screen reader re-read it) and pulled you down
  while reading back; CORS preflights used up the rate limit (D20).

## 2026-12-24: the trattoria redesign, designed
- The owner's feedback on Plan 2: it should be an itinerary tracker with a chatbot, modern and
  romantic like the earlier invite, not classic.
- Brainstormed with phone-size mockups in the browser: layout B, one trattoria look, the full scene
  for the opening and a dim backdrop elsewhere, restyle in place, chemistry only (said romantically).
- Spec: `docs/superpowers/specs/2026-12-24-trattoria-redesign-design.md`. It amends the v2 spec.

## 2026-12-23: Plan 2, the page
- The page was drafted and tested in Chrome first, then written up as Plan 2 and built by subagents
  from it.
- After 5 reviews, a final review and two rounds of fixes: `npm test` 71/71 (62 Worker + 9 page),
  `npm run e2e` 19/19 (host and guest end to end, typed text shown as text, no CSP violations).
- Review fixes:
  - a form builds its action from the plan as it was when it opened, so a change that arrived
    meanwhile gets "That just changed" and the form closes, instead of being replaced unseen;
  - sign-in opens the plan without a reload, so the song from Yes keeps playing;
  - Turnstile failing to load or erroring now says so; a deleted plan says "Plan not found";
  - an expired session on your own link goes back to sign-in (the key is dropped only after);
  - a late poll answer can't roll the plan back; a failed first load shows a message;
  - links must be https, link ids must be 22 characters, unknown themes fall back to classic;
  - a stop never rated can't win at 0%; the host link's Copy copies (no share sheet);
  - one dodge per tap on phones; field errors take the focus; the toast is announced;
  - CSP adds `object-src 'none'; base-uri 'none'; form-action 'none'`;
  - the browser test always stops its servers, even on Ctrl-C.
- Final review fixes: a toast now shows on top of an open form (an offline save says so); an
  expired session without a key says "You're signed out"; after a reload mid-night a 🔇 button can
  start the song; `.nojekyll` so Pages serves the docs as they are; Home Screen from your own link.
- The song, the CSP and each stop's Maps and booking links moved forward from Plan 4.
- Going live (Task 7) waits for the deploy (Plan 1 Task 15) and the owner's OK.

## 2026-12-23: Plan 1 run (local tasks)
- Tasks 1 and 5–14 were built by subagents and checked against the plan's code. Each was then
  reviewed; 6 reviews ran, plus a final one ("ready to deploy").
- Review fixes:
  - stored numbers can't start with 0;
  - Maps links are checked after normalising;
  - broken Unicode and invisible direction characters are rejected;
  - dates must be real dates;
  - links can't carry `user@` parts;
  - the session token must have exactly 3 parts;
  - Turnstile times out after 5 s;
  - IPv6 is rate-limited by /64;
  - one counter call per owner-key try;
  - the body cap applies while streaming;
  - the server refuses to run outside localhost with example or short secrets, or with test Turnstile keys.
- **Owner decisions:**
  - **Per-person links** (`#p=<plan>&k=<key>`): her link can't sign in as you.
  - **Accepted:** one IP can use up the free plan's daily quota (about 50,000 API requests).
- `attack.sh` had to build JSON bodies outside `"$(…)"`, because macOS bash 3.2 mangles `\"` there.

## 2026-12-23: Plan 1 written
- Plan 1 of 4: spikes S0–S3 and the Worker API core, with TDD steps. Its unit tests (50) were
  extracted from the plan and pass. Plans 2–4 are written after the spikes, because their results
  decide the details.
- Codex: Catalyst signs in to an existing ChatGPT Plus account in its own Codex folder (a separate
  chain), and never copies that account's tokens from the app already using them.

## 2026-12-23: v2 designed (brainstorming)
- Cloned v1 into `~/Documents/date-night-planner`, branch `v2` (v1's remote renamed, so
  nothing is pushed back there).
- Design approved section by section, in the spec. The security review found 3 red-line gaps (bot
  check, IP block and rate limit, request log); all are folded into the spec.
- Vault created.

## Roadmap
- [x] The owner reviews the spec and security review (and accepts the 3 "proposed for acceptance"
  risks)
- [x] Implementation plan, Plan 1 of 4 (Plans 2–4 follow the spike results)
- [ ] Phase 1: spikes S0–S3 (DO on the free plan + rate-limit binding, Codex from a Worker + web search
  + CPU, KeeperDO refresh; S2 dropped: the song is an MP3)
- [ ] Phase 2: Worker core + request steps + Turnstile login + rules; page: new plan, ask, login, plan,
  night
- [x] Redesign spec (the trattoria look, the words, the chat sheet)
- [x] Plan 3: the redesign, people chat, the messages endpoint (with `clientId`), theme removal
- [x] Plan 4: Catalyst, built and tested locally
- [x] Load the Codex login on the live Worker; spikes S1 and S3 (Plan 4 Task 5)
- [x] Plan 5: the shared night tracker (D23–D25), the credit (D26), On my way, route and calendar links, README, built and tested locally
- [ ] Plan 5 Task 6: redeploy, live checks, publish to Pages, the two-phone walkthrough
- [x] Plan 2: the page, built and tested locally
- [x] Create the `siddharth8232/date-night-planner` repo, push, and turn on Pages (Plan 2 Task 7)
