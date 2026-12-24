# Date Night Planner: Plan 5, the shared night tracker

Date: 2026-12-24 · Status: approved by the owner in brainstorming (2026-12-24), written spec awaiting review

This amends the v2 spec (`2026-12-23-date-night-planner-v2-design.md`) and the trattoria redesign
(`2026-12-24-trattoria-redesign-design.md`). Where they differ, this one wins. Section 9 lists exactly
what it replaces.

## 1. Why

Plan 5 was already scoped as On my way, the route and calendar links, the README and the two-phone
walkthrough. The owner added two asks:

1. **Track the itinerary on the night.** You two update it as the night goes (done, running late,
   skipped), and Catalyst suggests fixes from those updates.
2. **A professional credit:** the planner was made by Siddharth Gupta.

Decisions, in the order they were made (mockups shown in the browser):

1. **A shared live tracker.** The night is one state on the Worker, the same on both phones.
   (Rejected: updates as chat lines with each phone keeping its own progress, because the phones
   could disagree about where you are.)
2. **Night taps need no approval.** Either of you taps ✓ Done, ⏱ Late or ⏭ Skip, and both phones
   update. Moving a later stop's time is still a plan change: it is proposed and needs both yeses.
3. **Each person scores privately, revealed at the end.** Scores live on the Worker. The finale shows
   both scores side by side and the stop you both loved most. (Rejected: one shared score; scores kept
   on each phone.)
4. **Catalyst speaks up by itself after Late or Skip,** not after Done. (Rejected: after every update;
   only when asked.)
5. **The credit is a signature footer plus end credits on the finale.** (Rejected: one grey line.)

## 2. The night on the Worker

**State.** `plan.night` is `null` until the night starts, then:

```js
night = {
  startedAt: 1798120000000, startedBy: "host",
  endedAt: 0,                                   // set by "end"
  stops: {                                      // keyed by stop id; a stop with no entry is not done yet
    "<stopId>": { status: "done" | "skipped" | "", late: 0 | 10 | 20 | 30, at: <ms>, by: "host" | "guest" },
  },
  scores: { host: { "<stopId>": 1-5 }, guest: { "<stopId>": 1-5 } },
};
```

- **The current stop** is the earliest agreed stop, by `sortStops`, whose status is not `done` or
  `skipped`. It is worked out, never stored.
- **Running late** belongs to the stop you're at. The banner shows the current stop's `late`, so it
  goes away when that stop is done.
- Scores are stored as 1–5, as today. `WORDS.score(n)` shows them as Yield `n × 20 %`.

**One endpoint.** `POST /api/plans/:id/night` with `{ type, stopId?, minutes?, score? }`. It sits
behind the same request pipeline as the other plan routes: the log line, IP block, rate limits, exact
Origin, body cap and the session check.

| `type` | Allowed when | Does |
|---|---|---|
| `start` | the night is `null`, nothing is pending (`nothingPending`), at least one agreed stop | creates `night` |
| `done` | started, not ended; the stop exists, is agreed and has no status | status `done` |
| `skip` | same as `done` | status `skipped` |
| `late` | same as `done`; `minutes` is 10, 20 or 30 | sets `late` on that stop (a new tap replaces it) |
| `undo` | started, not ended; the stop has a status | clears the status (keeps `late`) |
| `rate` | started, not ended; the stop is `done` and its agreed stop has `rate: true`; `score` is 1–5 | sets the caller's own score (a new tap replaces it) |
| `end` | started, not ended | sets `endedAt` |
| `reset` | started (ended or not) | sets `night` back to `null` (Start over) |

- Anything else is `409 changed`, or `400` for a bad shape. Either person may send every type; none
  creates a proposal.
- **The rules are pure,** in a new `worker/src/night.js`, in the style of `rules.js`:
  `applyNight(plan, role, action, now) → { plan } | { error: { status, reason } }`, never changing its
  input.
- **Validation** in `validate.js`: `night(body)` checks `type` against the list above, `stopId` with the
  same `isId` check as proposal targets, `minutes` in {10, 20, 30} and `score` an integer 1–5. Unknown fields are dropped.
- **`PlanDO.night(role, action, now)`** loads, applies, bumps `version`, saves, and calls `wake` only
  for `late` and `skip` (section 2, Catalyst).

**Private scores.** `PlanDO.view(role)` sends `night.scores` as `{ [role]: mine }` plus
`night.othersRated: [stopIds]`, until `endedAt` is set. After `end`, both sets go to both people. The
other person's scores are never in the response before then, whatever the page does.

**Catalyst.**

- `late` and `skip` set `plan.catalyst.cue` to a short reason built from checked values, for example
  `Ana tapped Late: 20 min behind at Bookshop` or `Sam skipped Amorino Gelato`, then call `wake`. A
  later cue inside the 8 s delay replaces the earlier one.
- `buildInput` uses the cue as the trigger (`ask by <name>` still wins), adds each stop's night
  `status` and `late`, and never sends scores. The alarm clears `cue` after the check.
- One line is added to `INSTRUCTIONS`: on the night, when the trigger says someone is late or skipped a
  stop, suggest new times for the later stops, or a replacement near the next stop that is open now,
  as proposals.
- The daily check cap, the 8 s delay, Pause and the "one pending change per stop" rule all still
  apply. `done`, `rate`, `undo`, `end` and `reset` don't wake Catalyst.

## 3. The page

**Opening the night.**

- When `plan.night` is set and not ended, both phones open the night screen at their next refresh,
  unless that phone tapped **Back to the plan** this visit. The plan screen then shows **Back to the
  night**. A reload with the night on opens the night screen.
- While the night screen shows and the chat sheet is closed, the poll runs every **5 s** (it is 3 s
  with the sheet open, 30 s otherwise).

**The night screen** (`js/night.js`, rewritten; the old per-phone `localStorage` progress is no longer
read or written).

- The timeline is the agreed stops in time order:
  - done: "✓ done 9:12 · Sam", with the stop's score row on this phone if it is rated and you haven't
    scored it, else "Yield 80% ✓" (your own score) and "Ana scored it ✓" when the other person has;
  - skipped: struck through, "⏭ skipped · Ana";
  - current: **✓ Done · ⏱ Late ▾ (10 / 20 / 30 min) · ⏭ Skip · 🧭 Walk**. Walk opens Google Maps
    walking directions from the previous stop (section 4). The first stop also shows **📍 On my way**;
  - later stops: dimmed, with their times.
- Each done or skipped stop has a small **Undo**.
- The banner, while the current stop has `late`: "⏱ Running 20 min behind · Ana, 9:18 PM".
- Catalyst's fixes arrive in the chat sheet as cards, as today. Once both approve, the timeline's
  times update.
- When every stop is done or skipped, **End the night** appears. Either person taps it; both phones go
  to the finale at their next refresh.
- A tap sends one request; the button is busy until the Worker answers, then the screen redraws from
  the reply's plan. Nothing changes before the Worker confirms.

**The finale.**

- The board lists each rated stop with both scores, "You 80% · Ana 100%". A stop one person didn't
  score shows "—" for them.
- **The stop you both loved most** is the rated stop with the highest total of the scores it has; a tie
  names every tied stop. With no scores at all, there is no winner and no board, as today.
- **End credits** follow, film-style: **Planned by** <host> & <guest> · **Organised by** ✨ Catalyst
  (only when the Worker has Catalyst, i.e. the view's `ai` is true) · **Designed & built by** Siddharth
  Gupta.
- Then the signature footer.
- **Back to the plan** stays. **Start over** replaces Restart: it asks "Start the night over for both
  of you?" and sends `reset`.

**The signature footer** replaces "View on GitHub" (`#foot`).

- A thin gold rule; **DESIGNED & BUILT BY** in small capitals; **Siddharth Gupta** in the stop-name
  serif; then **Portfolio** (`https://siddharth8232.github.io/html-portfolio/`) · **GitHub**
  (`https://github.com/siddharth8232/date-night-planner`).
- Shown on the plan screen, the New plan form and the finale. Hidden on the opening ask, sign-in and the
  night timeline.
- `<meta name="author" content="Siddharth Gupta">` in `index.html`.

**Words.** New strings go in `WORDS` in `js/config.js`, in the one chemistry-romantic voice (banner,
the four night buttons, End the night, Start over and its question, the credits' labels).

## 4. Links and On my way

Built as the v2 spec's section 9 describes, unchanged:

- each stop's Maps link and, on the night, 🧭 Walk (walking directions from the previous stop);
- the whole route with the middle stops as `waypoints`, and Google Calendar, in the plan header;
- the `.ics` download, with RFC 5545 escaping, from the first stop to the last + 90 min, floating local
  times;
- 📍 On my way on the plan date in the plan header and on the night's first stop: WhatsApp live
  location (`wa.me`), and **Paste my Google Maps link**, which saves `me.mapsShareUrl` through the
  existing `POST /me`, so the other person sees **Track <name> live →**;
- every link opens with `target="_blank" rel="noopener noreferrer"`, and typed-in links show their
  hostname.

The pure link and `.ics` builders go in `js/lib.js`, next to the other pure helpers.

**README.** Rewritten for v2: what it is, the two-link sign-in, fork and deploy your own Worker
(Cloudflare free plan), Catalyst optional, and the credit to Siddharth Gupta.

## 5. Edge cases

- **Both tap at once.** The plan's storage handles one change at a time, so the second `done` on a
  stop is `409 changed`. That phone refreshes quietly and shows the result; no error toast.
- **A stop changes mid-night.** Statuses and scores are keyed by stop id. An edited stop keeps them; a
  removed stop drops out of the timeline and the finale. A time change can reorder stops, and the
  current stop is worked out again.
- **Start blocked.** While a change is pending, Start shows "Approve or decline the waiting changes
  first".
- **After End.** Every type but `reset` is `409`; the page shows the finale.
- **A failed tap** shows "Couldn't save, try again".
- **Catalyst off** (no login on this Worker, or paused): night taps work the same; nothing is
  suggested.

## 6. Security

- `/night` goes through the same pipeline as every other plan route: log line, IP block, per-IP rate
  limits, exact Origin (missing = `403`), 32 KB body cap, session check. A tap without a session is
  `401`.
- `validate.night` accepts only the listed types and value ranges; a `stopId` must name a stop in the
  plan.
- **Score privacy is enforced on the Worker:** the view strips the other person's scores until `end`.
  Catalyst's input never contains scores.
- The Catalyst cue is built from checked values only (names, a stop name, minutes). Names and stop
  names already reach Catalyst today; the instructions already say chat and plan text are information,
  never instructions.
- The credit's two links are fixed addresses, opened with `rel="noopener noreferrer"`.
- **Request budget:** two phones polling every 5 s for a 4-hour night is about 5,800 requests, well
  inside the free plan's 100,000 a day.

## 7. Testing

**Unit (`npm test`).**

- `night.test.js`: every type's allowed and refused cases; start blocked by a pending change; the
  double `done`; `undo`; `late` replacing; `rate` on a stop without `rate: true`; scores only 1–5;
  `end` then `done` refused; `reset` after `end`.
- The view hides the other person's scores before `end` and shows both after.
- Only `late` and `skip` wake Catalyst, with the right cue; `buildInput` has statuses and lateness but
  no scores.
- `lib` tests for the link builders, and `ics.test.js`: a stop name containing
  `\r\nATTENDEE:mailto:x@evil.example` produces one escaped line (v2 spec section 11).

**Browser (`npm run e2e`)**, two signed-in browsers (host and guest) and the fake Codex:

- host starts the night, and the guest's phone switches to the night screen;
- guest taps Late 20, and the host sees the banner;
- the fake Codex proposes a later time, both approve, and the timeline time moves;
- both score, end the night, and the finale shows both scores, the winner and the credits;
- the footer shows on the plan, New plan and finale screens only;
- Start over clears the night on both phones.

**Attack checks (`worker/test/attack.sh`).**

- a night tap without a session is `401`;
- the guest's view before `end` has no host scores;
- a score of 6 and a `late` of 15 are `400`;
- `done` after `end` is `409`.

**Live.** Redeploy, run the live checks, then the owner does the two-phone walkthrough.

## 8. Build order

1. The night on the Worker: `night.js`, `validate.night`, the endpoint, private scores, Catalyst's cue,
   with their unit and attack tests.
2. The night screen and finale on the page, on the shared state, with the browser tests.
3. The signature footer and end credits.
4. Links and On my way.
5. The README, then redeploy, the live checks, publish to Pages, and the two-phone walkthrough.

## 9. What this replaces

- **v2 spec section 7, screen 6 (the night):** progress and scores were per phone; they are now shared
  on the Worker (sections 2 and 3 here). Stops no longer unlock one at a time behind "Score it first".
- **The trattoria redesign's footer** ("View on GitHub"): replaced by the signature footer.
- **The finale's Restart:** replaced by Start over (`reset`), which clears the night for both.
- **The v2 spec's Catalyst triggers (section 8):** `late` and `skip` are added, with a cue as the
  trigger reason.

## 10. As built (Plan 5)

These details were settled while building it, and win over the text above:

- **A stop's entry** is `{status, at, by, late, lateAt, lateBy}`: the banner names who tapped Late and
  when. Undo clears `status` and keeps `late`.
- **Every refused tap is `409 changed`,** including Start while a change waits or with no agreed stop,
  and any tap after the end. The page refreshes on `200` and `409` alike, with no toast. While a change
  waits, the Start button is disabled with the existing hint, so Start is rarely refused.
- **The score row stays** on a done, rated stop until the end, with your score lit; a new tap replaces
  it. "Ana scored it ✓" shows under it.
- **The credit on the finale:** the end credits carry the Portfolio · GitHub links, and the footer
  stays hidden on the whole night screen, the finale included, so the signature shows once.
- **Walk** goes from the stop before in the list, even one that was skipped, by name and address at
  both ends, because an address can be empty.
- **The night's words** read "✓ done 9:12 PM · Sam", "⏱ Late" and "+10 / +20 / +30 min", and the
  current stop also has its 📍 Maps link. "End the night ✨" and "Start over" are fixed text in
  `index.html`, like every other fixed string; `WORDS` holds only what the code sets.
- **A failed tap** shows the page's usual error texts (`errorText`), for example "Couldn't save, check
  your connection".
- **The night's order** is by agreed time (`nightStops` in `worker/src/night.js`), not `sortStops`: a
  pending time change moves a stop on the night only once both approve it.
- **The signature also shows on the links and message screens**, besides the plan and the forms:
  only the ask, sign-in and the night are hers.
- **The finale counts only stops that are done.** Undo keeps the scores, so a stop that was done,
  scored, undone and then skipped keeps them on the Worker, but it isn't on the board and can't win.
- **Catalyst's input** gives each stop `night: {status: "done" | "skipped" | "to come", minutesLate}`
  while the night is on. A check that has to run again keeps the cue for that run.
