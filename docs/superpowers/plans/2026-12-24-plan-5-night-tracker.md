# Date Night Planner v2, Plan 5: The Shared Night Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the night one shared state on the Worker. Either person taps ✓ Done, ⏱ Late or ⏭ Skip
and both phones show it; Late and Skip wake ✨ Catalyst, whose fixes need both yeses. Each person
scores the stops privately, and the finale reveals both scores, then end credits signed by Siddharth
Gupta. Add the signature footer, the route and calendar links, 📍 On my way, and the v2 README.
Everything is built and tested locally; the owner deploys and walks it on two phones afterwards.

**Architecture:**
- `worker/src/night.js` is new and pure, in the style of `rules.js`: `applyNight()` checks and applies
  a tap, `currentStop()` works out where you are, and `nightFor()` hides the other person's scores
  until the end. The page imports it too, so both sides agree on the current stop.
- One route, `POST /api/plans/:id/night`, behind the same request pipeline as the other plan routes.
  `PlanDO.night()` applies the tap, bumps the version, and for Late and Skip sets
  `plan.catalyst.cue` and wakes Catalyst. `buildInput()` sends the cue and each stop's status, never
  the scores.
- The page: `js/night.js` is rewritten to draw the Worker's night (no more per-phone `localStorage`),
  `js/plan.js` opens the night on both phones, and `js/chat.js` polls every 5 s on the night. The
  link and `.ics` builders go in `js/lib.js`; On my way's sheet goes in `js/forms.js`.

**Tech Stack:** HTML, CSS, JavaScript ES modules (no build step), Cloudflare Workers + Durable Objects
(`wrangler dev`), `node --test`, `playwright-core` 1.66 with the installed Google Chrome and the
in-process fake Codex, bash + curl for `attack.sh`.

**Spec:** `docs/superpowers/specs/2026-12-24-plan-5-night-tracker-design.md` (D23–D26), which amends
the v2 spec and the trattoria redesign. Task 5 adds its "As built" list (§10). Personal project.

---

## Where this plan sits

| Plan | Builds | State |
|---|---|---|
| 1 | Spikes and the Worker API | Done |
| 2 | The page | Done; live on GitHub Pages |
| 3 | The trattoria look, the chat sheet, people chat | Done |
| 4 | Catalyst | Done; live on `gpt-6.2-sol` with web search |
| **5 (this file)** | The shared night, private scores, Catalyst after Late or Skip, the credit, links, On my way, README, the two-phone walkthrough | |

## Before you start

- Work on branch `v2` in `~/Documents/date-night-planner`, at the commit that adds this file or later.
  `cd worker && npm test` passes 113 and `npm run e2e` passes 34.
- `worker/.dev.vars` exists (`cp worker/.dev.vars.example worker/.dev.vars`). The tests read
  `OWNER_KEY` from it.
- Google Chrome is installed in `/Applications`.
- These ports are free: **8000** and **8787** (the browser test starts the page and the Worker there),
  **8788** (its fake Codex) and **8789** (the Worker the `attack.sh` block starts). The browser test
  refuses to run if something answers on its ports, so stop any `wrangler dev` or `http.server` you
  left running for local use first.
- Internet access: the page loads Google Fonts and Turnstile. Nothing in Tasks 1–5 reaches OpenAI.
- **Every code change in this plan is a patch that was tested exactly as written.** Apply it with the
  `awk … | git apply` command its step gives, from the repo root. The command pulls the patch out of
  this file between its `<!-- patch … -->` marker and the closing `~~~`, so nothing is retyped. If a
  patch doesn't apply, stop and report it; don't edit it by hand.
- Tasks 1–5 commit on `v2` only and push nothing. Task 6 is the owner's: it deploys and publishes.

## How the night works

- **State:** `plan.night` is `null` until Start, then `{startedAt, startedBy, endedAt, stops, scores}`.
  `stops` is keyed by stop id, each `{status: "done" | "skipped" | "", at, by, late, lateAt, lateBy}`;
  `scores` is `{host: {stopId: 1–5}, guest: {…}}`. The current stop is the earliest agreed stop with no
  status, worked out each time and never stored.
- **Taps:** `start`, `done`, `skip`, `late` (10, 20 or 30 min), `undo`, `rate` (1–5), `end` and
  `reset`. Either person sends any of them, and none needs approval. Anything not allowed right now is
  `409 changed`; a bad shape is `400`.
- **Private scores:** until `end`, each person's plan view holds only their own scores plus
  `othersRated` (the stop ids the other person has scored). After `end`, both get both.
- **Catalyst:** `late` and `skip` set a cue such as `Ana tapped Late: 20 min behind at Bookshop` and
  wake it (the usual 8 s delay, caps and Pause apply). It suggests new times or a replacement as
  proposals, which need both yeses. Other taps don't wake it.
- **The page:** once the night starts, both phones open the night screen at their next refresh,
  unless that phone tapped Back to the plan. The poll runs every 5 s on the night. A tap sends one
  request and the screen redraws from the Worker's answer; a `409` just refreshes.
- **The credit:** the signature footer on the plan and the New plan form, hidden on the ask, sign-in
  and the whole night screen; the finale has end credits instead, with the same links.

## File structure

| Path | Change |
|---|---|
| `worker/src/night.js` | **New.** Pure: `nightStops()`, `entryOf()`, `currentStop()`, `applyNight()`, `nightFor()` |
| `worker/src/validate.js` | `NIGHT_TYPES`, `night()` |
| `worker/src/plan.js` | `PlanDO.night()`; `view()` sends `nightFor()`; `alarm()` passes the cue and clears it |
| `worker/src/catalyst.js` | `nightCue()`; `buildInput()` takes the cue and adds each stop's night status; one line in `INSTRUCTIONS` |
| `worker/src/index.js` | The `/night` route; a new plan starts with `night: null` and `catalyst.cue: ""` |
| `worker/test/night.test.js` | **New.** Unit tests for the rules and the private scores |
| `worker/test/validate.test.js`, `catalyst.test.js`, `page.test.js` | New checks |
| `worker/test/attack.sh` | A night tap with no session, and a local night block (12 checks) |
| `worker/e2e/page.test.mjs` | The night on two phones (3 tests), the credit, the plan header's links, On my way |
| `index.html` | The banner, End the night, the footer and credits, the plan links, On my way's sheet, CSS |
| `js/night.js` | Rewritten: the shared timeline, taps, scores, the finale, the credits |
| `js/plan.js` | Start / Back to the night, follow the night, the plan links, `saveMe()` |
| `js/lib.js` | `finale()`, `walkLink()`, `routeLink()`, `calendarLink()`, `icsFile()`, `waLink()`, `onDate()`; drops v1's `nightStops()` and `results()` |
| `js/forms.js` | `wayLinks()`, On my way's sheet |
| `js/config.js`, `js/chat.js`, `js/ui.js` | The night's words; the 5 s poll; no footer on the night |
| `README.md` | Rewritten for v2 |
| `vault/*.md`, the two specs | Notes, the `/night` route, the spec's "As built" list |

The `attack.sh` block used in Task 1 starts a fresh local Worker on port 8789:

```bash
cd worker
ST=$(mktemp -d)
npx wrangler dev --port 8789 --persist-to "$ST" > "$ST.log" 2>&1 &
for _ in $(seq 60); do curl -s -o /dev/null http://localhost:8789/ && break; sleep 1; done
BASE=http://localhost:8789 OWNER="$(grep '^OWNER_KEY=' .dev.vars | cut -d= -f2-)" bash test/attack.sh | grep -E '^FAIL|passed'
pkill -f "persist-to $ST"
```

---

### Task 1: The night on the Worker

**Files:**
- Create: `worker/src/night.js`, `worker/test/night.test.js`
- Modify: `worker/src/validate.js`, `worker/src/plan.js`, `worker/src/catalyst.js`, `worker/src/index.js`
- Test: `worker/test/validate.test.js`, `worker/test/catalyst.test.js`, `worker/test/attack.sh`

- [ ] **Step 1: Add the failing tests**

This adds `worker/test/night.test.js` (every tap, the double tap, Undo, the end, Start over, and the
private scores), the `night()` check in `validate.test.js`, two Catalyst tests (the cue, and an input
with the night's statuses and no scores), and the night checks in `attack.sh`:

<!-- patch t1-test -->
~~~diff
diff --git a/worker/test/attack.sh b/worker/test/attack.sh
index 5d1b56a..9cfc493 100644
--- a/worker/test/attack.sh
+++ b/worker/test/attack.sh
@@ -6,7 +6,7 @@
 # Live (after deploy):
 #   MODE=live BASE=https://date-night.<subdomain>.workers.dev ORIGIN=https://siddharth8232.github.io \
 #     OWNER="$(cat ~/.dnp-owner-key)" bash worker/test/attack.sh
-# Local gives 57 checks, live 36: the lockouts and the flood run locally only. Live, the rate limiter
+# Local gives 70 checks, live 37: the lockouts and the flood run locally only. Live, the rate limiter
 # answers about one request at a time, so a flood just times out (and would block your own IP).
 # Each live run uses 2 of the 5 wrong owner keys an IP gets per hour, so run it live at most twice an hour.
 #
@@ -47,7 +47,7 @@ check() { # check NAME WANT GOT
   fi
 }
 
-field() { python3 -I -c 'import json, sys; d = json.load(open(sys.argv[1])); print(eval(sys.argv[2]))' "$TMP/body" "$1"; }
+field() { python3 -I -c 'import json, sys; d = json.load(open(sys.argv[1])); print(eval(sys.argv[2]))' "$TMP/body" "$@"; }
 rid() { python3 -I -c 'import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(16)).decode().rstrip("="))'; }
 
 # PLAN_BODY still sends the old "theme" field: the server must ignore it.
@@ -119,6 +119,9 @@ fi
 check "owner reads the login's state → 200" 200 "$(call GET /api/admin/codex '' "Owner $OWNER")"
 check "…which never holds a token" True "$(field 'sorted(d) == ["expiresAt", "lastError", "lastRefreshAt", "loaded"] and "attack" not in json.dumps(d)')"
 
+echo "== night"
+check "night tap with no session → 401" 401 "$(call POST "/api/plans/$PLAN/night" '{"type":"start"}')"
+
 echo "== login"
 if [ "$MODE" = live ]; then
   check "fake Turnstile token → 400" 400 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
@@ -150,6 +153,33 @@ if [ "$MODE" != live ]; then
   check "approving it again → 409" 409 "$(call POST "/api/plans/$PLAN/actions" "$APPROVE" "Bearer $HOST")"
   check "guest deletes the plan → 403" 403 "$(call DELETE "/api/plans/$PLAN" '' "Bearer $GUEST")"
 
+  echo "== night (local: it needs the guest's session)"
+  PROPOSE='{"type":"propose","target":"new","kind":"add","data":{"time":"21:00","name":"Bookshop","rate":true}}'
+  call POST "/api/plans/$PLAN/actions" "$PROPOSE" "Bearer $HOST" > /dev/null
+  call GET "/api/plans/$PLAN" '' "Bearer $GUEST" > /dev/null
+  SID=$(field '[s for s in d["plan"]["stops"] if s["pending"]][0]["id"]')
+  PID=$(field '[s for s in d["plan"]["stops"] if s["pending"]][0]["pending"]["id"]')
+  APPROVE="{\"type\":\"approve\",\"proposalId\":\"$PID\"}"
+  call POST "/api/plans/$PLAN/actions" "$APPROVE" "Bearer $GUEST" > /dev/null
+  check "guest starts the night → 200" 200 "$(call POST "/api/plans/$PLAN/night" '{"type":"start"}' "Bearer $GUEST")"
+  check "starting it again → 409" 409 "$(call POST "/api/plans/$PLAN/night" '{"type":"start"}' "Bearer $HOST")"
+  TAP="{\"type\":\"late\",\"stopId\":\"$SID\",\"minutes\":15}"
+  check "late by 15 min → 400" 400 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $GUEST")"
+  TAP="{\"type\":\"done\",\"stopId\":\"$SID\"}"
+  check "host marks Bookshop done → 200" 200 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
+  check "…and again → 409" 409 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $GUEST")"
+  TAP="{\"type\":\"rate\",\"stopId\":\"$SID\",\"score\":6}"
+  check "a score of 6 → 400" 400 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
+  TAP="{\"type\":\"rate\",\"stopId\":\"$SID\",\"score\":4}"
+  check "host scores it 4 → 200" 200 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
+  call GET "/api/plans/$PLAN" '' "Bearer $GUEST" > /dev/null
+  check "…the guest's view has no host scores before the end" False "$(field '"host" in d["plan"]["night"]["scores"]')"
+  check "…only that the host scored it" True "$(field 'd["plan"]["night"]["othersRated"] == [sys.argv[3]]' "$SID")"
+  check "guest ends the night → 200" 200 "$(call POST "/api/plans/$PLAN/night" '{"type":"end"}' "Bearer $GUEST")"
+  check "done after the end → 409" 409 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
+  call GET "/api/plans/$PLAN" '' "Bearer $GUEST" > /dev/null
+  check "…after the end, the guest sees the host's score" 4 "$(field 'd["plan"]["night"]["scores"]["host"][sys.argv[3]]' "$SID")"
+
   echo "== lockout"
   LOGIN=$(printf '{"phone":"2025550100","key":"%s","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}' "$GUESTKEY")
   check "guest's link with the host's number → 401" 401 "$(call POST "/api/plans/$PLAN/login" "$LOGIN")"
diff --git a/worker/test/catalyst.test.js b/worker/test/catalyst.test.js
index c9e8f90..060d629 100644
--- a/worker/test/catalyst.test.js
+++ b/worker/test/catalyst.test.js
@@ -1,6 +1,6 @@
 import { test } from "node:test";
 import assert from "node:assert/strict";
-import { CAPS, SAY, admit, buildInput, parseReply, unverified } from "../src/catalyst.js";
+import { CAPS, SAY, admit, buildInput, nightCue, parseReply, unverified } from "../src/catalyst.js";
 
 const NOW = Date.parse("2027-01-09T18:00:00Z");
 const fresh = { pausedUntil: 0, day: "2027-01-09", checks: 0, asks: { host: 0, guest: 0 }, busy: 0, recheck: false };
@@ -180,3 +180,28 @@ test("a new place, or a renamed one, is unverified without web search; a time ch
   assert.equal(unverified(p, { kind: "remove", target: "s1", data: null }), false);
   assert.equal(unverified(p, { kind: "edit", target: "details", data: p.details }), false);
 });
+
+test("on the night, Late and Skip wake Catalyst with the reason; the other taps don't", () => {
+  const p = plan();
+  assert.equal(nightCue(p, "guest", { type: "late", stopId: "s2", minutes: 20 }), "Ana tapped Late: 20 min behind at Bookshop");
+  assert.equal(nightCue(p, "host", { type: "skip", stopId: "s1" }), "Sam skipped Trattoria");
+  for (const a of [{ type: "done", stopId: "s1" }, { type: "rate", stopId: "s1", score: 4 }, { type: "undo", stopId: "s1" }, { type: "start" }, { type: "end" }, { type: "reset" }]) {
+    assert.equal(nightCue(p, "host", a), "");
+  }
+});
+
+test("Codex sees the night's statuses and lateness, the cue as the trigger, and never the scores", () => {
+  const p = plan();
+  assert.equal("night" in JSON.parse(buildInput(p, "", NOW)).stops[0], false); // before the night: nothing
+  p.night = {
+    startedAt: NOW, startedBy: "host", endedAt: 0,
+    stops: { s1: { status: "done", at: NOW, by: "host", late: 10, lateAt: NOW, lateBy: "guest" } },
+    scores: { host: { s1: 4 }, guest: { s1: 5 } },
+  };
+  const raw = buildInput(p, "", NOW, "Ana tapped Late: 20 min behind at Bookshop");
+  const input = JSON.parse(raw);
+  assert.equal(input.trigger, "Ana tapped Late: 20 min behind at Bookshop");
+  assert.deepEqual(input.stops.map((s) => s.night), [{ status: "done", minutesLate: 10 }, { status: "to come", minutesLate: 0 }]);
+  assert.equal(raw.includes("scores"), false);
+  assert.equal(JSON.parse(buildInput(p, "guest", NOW, "Sam skipped Trattoria")).trigger, "ask by Ana"); // an ask still wins
+});
diff --git a/worker/test/night.test.js b/worker/test/night.test.js
new file mode 100644
index 0000000..a38b311
--- /dev/null
+++ b/worker/test/night.test.js
@@ -0,0 +1,132 @@
+import { test } from "node:test";
+import assert from "node:assert/strict";
+import { applyNight, currentStop, entryOf, nightFor, nightStops } from "../src/night.js";
+
+const NOW = 1_000_000;
+const data = (time, name, rate = false) => ({ time, name, address: "", mapsUrl: "", bookingUrl: "", notes: [], rate });
+const agreed = (id, time, name, rate) => ({ id, agreed: data(time, name, rate), pending: null });
+const plan = (night = null) => ({
+  details: { title: "T", date: "2027-01-09", area: "", about: "", walletUrl: "" },
+  detailsPending: null,
+  // Out of order on purpose: the night goes by time, and 00:30 is after midnight.
+  stops: [agreed("s2", "21:00", "Bookshop", true), agreed("s1", "19:00", "Trattoria", true), agreed("s3", "00:30", "Nightcap")],
+  night,
+});
+
+// Runs a tap and fails the test if it's refused.
+function ok(p, role, a, now = NOW) {
+  const r = applyNight(p, role, a, now);
+  assert.equal(r.error, undefined, JSON.stringify(r.error));
+  return r.plan;
+}
+const refused = (p, role, a) => assert.deepEqual(applyNight(p, role, a, NOW).error, { status: 409, reason: "changed" });
+const started = () => ok(plan(), "host", { type: "start" });
+
+test("the night's stops are the agreed ones in time order, after midnight last", () => {
+  const p = plan();
+  p.stops.push({ id: "s4", agreed: null, pending: { id: "p1" } }); // only proposed: not on the night
+  assert.deepEqual(nightStops(p).map((s) => s.id), ["s1", "s2", "s3"]);
+  assert.equal(nightStops(p)[0].name, "Trattoria");
+});
+
+test("start: either person, once, only with nothing pending and an agreed stop", () => {
+  const p = ok(plan(), "guest", { type: "start" }, 5);
+  assert.deepEqual(p.night, { startedAt: 5, startedBy: "guest", endedAt: 0, stops: {}, scores: { host: {}, guest: {} } });
+  refused(p, "host", { type: "start" }); // already on
+  const waiting = plan();
+  waiting.stops[0].pending = { id: "p1" };
+  refused(waiting, "host", { type: "start" });
+  refused({ ...plan(), stops: [] }, "host", { type: "start" });
+});
+
+test("done and skip move the current stop; either person taps, and who and when are kept", () => {
+  let p = started();
+  assert.equal(currentStop(p).id, "s1");
+  p = ok(p, "host", { type: "done", stopId: "s1" }, 7);
+  assert.deepEqual(entryOf(p.night, "s1"), { status: "done", at: 7, by: "host", late: 0, lateAt: 0, lateBy: "" });
+  assert.equal(currentStop(p).id, "s2");
+  p = ok(p, "guest", { type: "skip", stopId: "s2" });
+  assert.equal(entryOf(p.night, "s2").status, "skipped");
+  assert.equal(currentStop(p).id, "s3");
+  p = ok(p, "guest", { type: "done", stopId: "s3" });
+  assert.equal(currentStop(p), null);
+});
+
+test("the second tap on the same stop is refused, so a double tap or two phones at once count once", () => {
+  const p = ok(started(), "host", { type: "done", stopId: "s1" });
+  refused(p, "guest", { type: "done", stopId: "s1" });
+  refused(p, "guest", { type: "skip", stopId: "s1" });
+  refused(p, "guest", { type: "late", stopId: "s1", minutes: 10 });
+});
+
+test("late belongs to its stop, a new tap replaces it, and done keeps it", () => {
+  let p = ok(started(), "guest", { type: "late", stopId: "s1", minutes: 10 }, 8);
+  p = ok(p, "host", { type: "late", stopId: "s1", minutes: 20 }, 9);
+  assert.deepEqual(entryOf(p.night, "s1"), { status: "", at: 0, by: "", late: 20, lateAt: 9, lateBy: "host" });
+  assert.equal(currentStop(p).id, "s1"); // late isn't done
+  p = ok(p, "guest", { type: "done", stopId: "s1" });
+  assert.equal(entryOf(p.night, "s1").late, 20);
+});
+
+test("undo clears a done or skipped stop, and only those", () => {
+  let p = ok(started(), "host", { type: "done", stopId: "s1" });
+  p = ok(p, "guest", { type: "undo", stopId: "s1" });
+  assert.equal(entryOf(p.night, "s1").status, "");
+  assert.equal(currentStop(p).id, "s1");
+  refused(p, "guest", { type: "undo", stopId: "s1" });
+});
+
+test("rate: only a done stop marked for rating, each person's own score, and a new tap replaces it", () => {
+  let p = started();
+  refused(p, "host", { type: "rate", stopId: "s1", score: 4 }); // not done yet
+  p = ok(p, "host", { type: "done", stopId: "s1" });
+  p = ok(p, "host", { type: "rate", stopId: "s1", score: 4 });
+  p = ok(p, "guest", { type: "rate", stopId: "s1", score: 5 });
+  p = ok(p, "host", { type: "rate", stopId: "s1", score: 3 });
+  assert.deepEqual(p.night.scores, { host: { s1: 3 }, guest: { s1: 5 } });
+  p = ok(p, "host", { type: "skip", stopId: "s2" });
+  refused(p, "host", { type: "rate", stopId: "s2", score: 4 }); // skipped
+  p = ok(p, "host", { type: "done", stopId: "s3" });
+  refused(p, "host", { type: "rate", stopId: "s3", score: 4 }); // not marked for rating
+});
+
+test("a stop that isn't agreed, or isn't there, is refused", () => {
+  const p = started();
+  refused(p, "host", { type: "done", stopId: "nope" });
+  p.stops[0].agreed = null;
+  refused(p, "host", { type: "done", stopId: "s2" });
+});
+
+test("before the start, and after the end, only the right taps work; reset clears it for both", () => {
+  refused(plan(), "host", { type: "done", stopId: "s1" });
+  refused(plan(), "host", { type: "end" });
+  refused(plan(), "host", { type: "reset" });
+  let p = ok(started(), "guest", { type: "end" }, 11);
+  assert.equal(p.night.endedAt, 11);
+  for (const a of [{ type: "end" }, { type: "done", stopId: "s1" }, { type: "undo", stopId: "s1" }, { type: "rate", stopId: "s1", score: 4 }]) {
+    refused(p, "host", a);
+  }
+  p = ok(p, "host", { type: "reset" });
+  assert.equal(p.night, null);
+  p = ok(p, "host", { type: "start" }); // and it can start again
+  assert.deepEqual(p.night.scores, { host: {}, guest: {} });
+});
+
+test("the input is never changed", () => {
+  const p = started();
+  const before = structuredClone(p);
+  applyNight(p, "host", { type: "done", stopId: "s1" }, NOW);
+  assert.deepEqual(p, before);
+});
+
+test("each person is sent only their own scores until the end, then both", () => {
+  assert.equal(nightFor(null, "host"), null);
+  assert.equal(nightFor(undefined, "host"), null); // a plan made before Plan 5
+  const night = { startedAt: 1, startedBy: "host", endedAt: 0, stops: {}, scores: { host: { s1: 4 }, guest: { s1: 5, s2: 2 } } };
+  assert.deepEqual(nightFor(night, "host").scores, { host: { s1: 4 } });
+  assert.deepEqual(nightFor(night, "host").othersRated, ["s1", "s2"]);
+  assert.deepEqual(nightFor(night, "guest").scores, { guest: { s1: 5, s2: 2 } });
+  assert.equal(JSON.stringify(nightFor(night, "guest").scores).includes("host"), false);
+  const ended = { ...night, endedAt: 9 };
+  assert.deepEqual(nightFor(ended, "guest").scores, night.scores);
+});
diff --git a/worker/test/validate.test.js b/worker/test/validate.test.js
index d49e34f..ff3c202 100644
--- a/worker/test/validate.test.js
+++ b/worker/test/validate.test.js
@@ -117,3 +117,18 @@ test("codexLogin keeps the three token fields, from a body or a codex auth.json"
   assert.throws(() => v.codexLogin({ ...tokens, access_token: "x".repeat(8001) }), { field: "access_token" });
   assert.throws(() => v.codexLogin({}), { field: "access_token" });
 });
+
+test("night: the known taps, each with only its own checked fields", () => {
+  assert.deepEqual(v.night({ type: "start", stopId: "s1", by: "host" }), { type: "start" });
+  assert.deepEqual(v.night({ type: "done", stopId: "s1", score: 5 }), { type: "done", stopId: "s1" });
+  assert.deepEqual(v.night({ type: "late", stopId: "s1", minutes: 20 }), { type: "late", stopId: "s1", minutes: 20 });
+  assert.deepEqual(v.night({ type: "rate", stopId: "s1", score: 5 }), { type: "rate", stopId: "s1", score: 5 });
+  for (const type of ["skip", "undo"]) assert.deepEqual(v.night({ type, stopId: "s1" }), { type, stopId: "s1" });
+  for (const type of ["end", "reset"]) assert.deepEqual(v.night({ type }), { type });
+  assert.throws(() => v.night({ type: "approve" }), { field: "type" });
+  assert.throws(() => v.night(null), { field: "type" });
+  assert.throws(() => v.night({ type: "done" }), { field: "stopId" });
+  assert.throws(() => v.night({ type: "done", stopId: "a b" }), { field: "stopId" });
+  for (const minutes of [15, 0, "20", 20.5]) assert.throws(() => v.night({ type: "late", stopId: "s1", minutes }), { field: "minutes" });
+  for (const score of [0, 6, 2.5, "4"]) assert.throws(() => v.night({ type: "rate", stopId: "s1", score }), { field: "score" });
+});
~~~

Apply it from the repo root:

```bash
awk -v id=t1-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm test`
Expected: `ℹ pass 95`, `ℹ fail 3`: `test/catalyst.test.js` (it can't import `nightCue`),
`test/night.test.js` (it can't import `src/night.js`) and `night: the known taps, each with only its
own checked fields` (`validate.js` has no `night` yet).

Run the `attack.sh` block above.
Expected: `== 58 passed, 12 failed`: the local night block (the route answers `404`). `night tap with
no session → 401` already passes, because a request without a session is refused before the route.

- [ ] **Step 3: Add the night rules, the route, private scores and Catalyst's cue**

<!-- patch t1-src -->
~~~diff
diff --git a/worker/src/catalyst.js b/worker/src/catalyst.js
index 6abf85c..445d708 100644
--- a/worker/src/catalyst.js
+++ b/worker/src/catalyst.js
@@ -2,6 +2,7 @@
 // check may run. Pure: no I/O. The Codex call is in codex.js; PlanDO.alarm runs the check.
 import * as v from "./validate.js";
 import { sortStops } from "./rules.js";
+import { entryOf } from "./night.js";
 
 export const DELAY_MS = 8_000; // a burst of messages and actions becomes one check
 export const CAPS = { checks: 100, asks: 30 }; // proactive checks per plan per day; asks per person per day
@@ -20,10 +21,11 @@ export const INSTRUCTIONS = [
   "You are Catalyst, the third organiser of a date night that two people are planning together in a shared chat.",
   "Your voice: warm and brief, with a little chemistry said romantically (reactions, bonds, catalysts), never at the cost of being clear. You don't take part in the reaction; you help it along.",
   "",
-  "You get a JSON object: today's date, why you're being called (the trigger), the two people's names, the plan's details, its stops (agreed, and any pending change with who proposed and who approved it), and the last 20 chat messages.",
+  "You get a JSON object: today's date, why you're being called (the trigger), the two people's names, the plan's details, its stops (agreed, and any pending change with who proposed and who approved it; on the night, also whether each is done or skipped and how many minutes late they're running), and the last 20 chat messages.",
   "Today's date and message times are UTC; stop times are local to the date's area.",
   "",
   'Speak only when it\'s useful: when someone asks you (the trigger says "ask by <name>": then always reply), when they\'re deciding something, when the timeline has a problem (overlapping times, a walk too tight between stops, a place closed at that hour), or when there\'s a gap worth filling. Stay silent during banter.',
+  "On the night, the trigger may say someone is running late or skipped a stop. Then suggest new times for the later stops, or a replacement near the next stop that is open now, as proposals.",
   "Keep the reply under 600 characters, plain text, no markdown.",
   "Suggest real places only. When you can search the web, check them.",
   'You can\'t change the plan yourself. To suggest a change, put it in "proposals": each one needs a yes from both people. Never propose on a stop that already has a pending change; say so in the reply instead.',
@@ -70,22 +72,37 @@ export function admit(cat, now) {
 }
 
 // What Codex sees. The top-level fields are picked one by one, so phone numbers, Maps share links, link keys,
-// sessions and sign-in failures never leave the Worker. details, agreed and pending data are sent whole:
-// that's safe because the validators shape them, so they hold nothing but the checked fields.
-export function buildInput(plan, ask, now) {
+// sessions, sign-in failures and the night's scores never leave the Worker. details, agreed and pending
+// data are sent whole: that's safe because the validators shape them, so they hold nothing but the checked
+// fields. cue is a night tap's reason (nightCue).
+export function buildInput(plan, ask, now, cue = "") {
   const names = { host: plan.people.host.name, guest: plan.people.guest.name, catalyst: "Catalyst", system: "System" };
   const pending = (p) => p && { by: names[p.by], kind: p.kind, data: p.data, approvedBy: p.approvals.map((r) => names[r]) };
+  const night = (id) => {
+    if (!plan.night) return {};
+    const e = entryOf(plan.night, id);
+    return { night: { status: e.status || "to come", minutesLate: e.late } };
+  };
   return JSON.stringify({
     today: today(now),
-    trigger: ask ? `ask by ${names[ask]}` : "a new message or plan change",
+    trigger: ask ? `ask by ${names[ask]}` : cue || "a new message or plan change",
     people: [names.host, names.guest],
     details: plan.details,
     detailsPending: pending(plan.detailsPending),
-    stops: sortStops(plan.stops).map((s) => ({ id: s.id, agreed: s.agreed, pending: pending(s.pending) })),
+    stops: sortStops(plan.stops).map((s) => ({ id: s.id, agreed: s.agreed, pending: pending(s.pending), ...night(s.id) })),
     messages: plan.messages.slice(-20).map((m) => ({ by: names[m.by], at: new Date(m.at).toISOString().slice(0, 16) + "Z", text: m.text })),
   });
 }
 
+// Late and Skip wake Catalyst with the reason (Plan 5 spec §2), built from checked values only. "" for
+// the other night taps, which don't wake it.
+export function nightCue(plan, role, a) {
+  if (a.type !== "late" && a.type !== "skip") return "";
+  const who = plan.people[role].name;
+  const where = plan.stops.find((s) => s.id === a.stopId).agreed.name;
+  return a.type === "late" ? `${who} tapped Late: ${a.minutes} min behind at ${where}` : `${who} skipped ${where}`;
+}
+
 // Codex's answer, checked (spec §8). null = it doesn't make sense: bad JSON, the wrong shape, an empty
 // reply when it speaks, or more than 6 proposals. A single bad proposal is dropped, not the reply.
 // Returns { speak, reply, proposals }, each proposal a ready propose action.
diff --git a/worker/src/index.js b/worker/src/index.js
index 6d6ed76..1e58d6e 100644
--- a/worker/src/index.js
+++ b/worker/src/index.js
@@ -113,6 +113,7 @@ async function handle(req, env, url, ip, net, log) {
     if (sub === "actions" && req.method === "POST") return out(env, await plan.act(role, v.action(body), now));
     if (sub === "messages" && req.method === "POST") return out(env, await plan.post(role, v.message(body), now));
     if (sub === "catalyst" && req.method === "POST") return out(env, await plan.pause(v.pauseMinutes(body.pauseMinutes), now));
+    if (sub === "night" && req.method === "POST") return out(env, await plan.night(role, v.night(body), now));
     if (sub === "me" && req.method === "POST") return out(env, await plan.setMe(role, v.mapsShareUrl(body.mapsShareUrl)));
     return reply(env, 404, { error: "not found" });
   } catch (e) {
@@ -145,7 +146,8 @@ async function createPlan(req, env, body, rate, now, log) {
     people,
     stops: [],
     messages: [],
-    catalyst: { pausedUntil: 0, day: "", checks: 0, asks: { host: 0, guest: 0 }, busy: false, recheck: false },
+    night: null,
+    catalyst: { pausedUntil: 0, day: "", checks: 0, asks: { host: 0, guest: 0 }, busy: false, recheck: false, cue: "" },
     keys,
     logins: { failures: [] },
   };
diff --git a/worker/src/night.js b/worker/src/night.js
new file mode 100644
index 0000000..8dd89f5
--- /dev/null
+++ b/worker/src/night.js
@@ -0,0 +1,74 @@
+// The night (Plan 5 spec §2): one shared state in the plan, the same on both phones. Either person
+// taps; nothing here is a proposal. Pure: no I/O, never changes its input. Also loaded by the page.
+import { nothingPending } from "./rules.js";
+
+const CHANGED = { status: 409, reason: "changed" };
+
+const minutes = (time) => {
+  const [h, m] = time.split(":").map(Number);
+  return (h < 5 ? h + 24 : h) * 60 + m; // before 05:00 counts as after midnight
+};
+
+// The night's stops: agreed ones only, in agreed-time order. A pending change doesn't move a stop until
+// both say yes.
+export function nightStops(plan) {
+  return plan.stops
+    .filter((s) => s.agreed)
+    .map((s) => ({ id: s.id, ...s.agreed }))
+    .sort((a, b) => minutes(a.time) - minutes(b.time));
+}
+
+const BLANK = { status: "", at: 0, by: "", late: 0, lateAt: 0, lateBy: "" };
+export const entryOf = (night, id) => ({ ...BLANK, ...night?.stops[id] });
+
+// The stop you're at: the first that isn't done or skipped. null when there is none.
+export function currentStop(plan) {
+  return nightStops(plan).find((s) => !entryOf(plan.night, s.id).status) ?? null;
+}
+
+// applyNight(plan, role, action, now) → { plan } or { error: { status, reason } }. action comes from
+// validate.night, so its type and values are already checked.
+export function applyNight(input, role, a, now) {
+  const plan = structuredClone(input);
+  const night = plan.night ?? null;
+  if (a.type === "start") {
+    if (night || !nothingPending(plan) || !plan.stops.some((s) => s.agreed)) return { error: CHANGED };
+    plan.night = { startedAt: now, startedBy: role, endedAt: 0, stops: {}, scores: { host: {}, guest: {} } };
+    return { plan };
+  }
+  if (!night) return { error: CHANGED };
+  if (a.type === "reset") {
+    plan.night = null;
+    return { plan };
+  }
+  if (night.endedAt) return { error: CHANGED };
+  if (a.type === "end") {
+    night.endedAt = now;
+    return { plan };
+  }
+  const stop = plan.stops.find((s) => s.id === a.stopId && s.agreed);
+  if (!stop) return { error: CHANGED };
+  const e = entryOf(night, stop.id);
+  if (a.type === "undo") {
+    if (!e.status) return { error: CHANGED };
+    night.stops[stop.id] = { ...e, status: "", at: now, by: role };
+  } else if (a.type === "rate") {
+    if (e.status !== "done" || !stop.agreed.rate) return { error: CHANGED };
+    night.scores[role][stop.id] = a.score; // a new tap replaces it
+  } else if (e.status) {
+    return { error: CHANGED }; // done, skip and late are for a stop still to come
+  } else if (a.type === "late") {
+    night.stops[stop.id] = { ...e, late: a.minutes, lateAt: now, lateBy: role };
+  } else {
+    night.stops[stop.id] = { ...e, status: a.type === "done" ? "done" : "skipped", at: now, by: role };
+  }
+  return { plan };
+}
+
+// What one person is sent of the night: until it ends, only their own scores, and which stops the
+// other person has scored. After the end, both.
+export function nightFor(night, role) {
+  if (!night || night.endedAt) return night ?? null;
+  const other = role === "host" ? "guest" : "host";
+  return { ...night, scores: { [role]: night.scores[role] }, othersRated: Object.keys(night.scores[other]) };
+}
diff --git a/worker/src/plan.js b/worker/src/plan.js
index 14d8430..323227d 100644
--- a/worker/src/plan.js
+++ b/worker/src/plan.js
@@ -4,9 +4,10 @@ import { addMessage } from "./messages.js";
 import { samePhone } from "./phone.js";
 import { lockedFor, recentFailures } from "./lockout.js";
 import { randomId, sameKey } from "./session.js";
-import { BUSY_MS, DELAY_MS, INSTRUCTIONS, SAY, admit, buildInput, parseReply, unverified } from "./catalyst.js";
+import { BUSY_MS, DELAY_MS, INSTRUCTIONS, SAY, admit, buildInput, nightCue, parseReply, unverified } from "./catalyst.js";
 import { askCodex, codexConfig } from "./codex.js";
 import { keeperOf } from "./keeper.js";
+import { applyNight, nightFor } from "./night.js";
 
 // One object per plan (spec §2, §4). Each method only awaits storage, so Cloudflare runs it as one
 // uninterrupted step: two people saving at once can't interleave.
@@ -43,6 +44,7 @@ export class PlanDO extends DurableObject {
     if (!plan) return { status: 404 };
     if (since === plan.version) return { status: 204 };
     const { logins, keys, ...shared } = plan;
+    shared.night = nightFor(plan.night, role); // before the end, never the other person's scores
     return { version: plan.version, plan: shared, me: role };
   }
 
@@ -57,6 +59,20 @@ export class PlanDO extends DurableObject {
     return { version: r.plan.version };
   }
 
+  // A tap on the night (Plan 5 spec §2). Late and Skip wake Catalyst with the reason; the rest don't.
+  async night(role, action, now) {
+    const plan = await this.load();
+    if (!plan) return { status: 404 };
+    const r = applyNight(plan, role, action, now);
+    if (r.error) return r.error;
+    r.plan.version += 1;
+    const cue = nightCue(r.plan, role, action);
+    if (cue) r.plan.catalyst.cue = cue; // a later cue before the check runs replaces it
+    await this.save(r.plan);
+    if (cue) await this.wake(r.plan, now);
+    return { version: r.plan.version };
+  }
+
   async post(role, msg, now) {
     const plan = await this.load();
     if (!plan) return { status: 404 };
@@ -93,6 +109,9 @@ export class PlanDO extends DurableObject {
     if (!plan || (!login && !plan.catalyst.ask && !plan.catalyst.asking)) return; // no Catalyst on this Worker: nothing to check
     const gate = admit(plan.catalyst, now);
     plan.catalyst = gate.catalyst;
+    // A night tap's reason is used once, by this check. A busy check leaves it for the recheck.
+    const cue = gate.catalyst.recheck ? "" : plan.catalyst.cue || "";
+    if (!gate.catalyst.recheck) plan.catalyst.cue = "";
     if (gate.notice) say(plan, "system", gate.notice, now);
     if (gate.ask) plan.version += 1; // both pages show "thinking…"
     await this.save(plan);
@@ -106,7 +125,7 @@ export class PlanDO extends DurableObject {
     let r;
     try {
       if (!login) throw new Error("no login");
-      r = { reply: parseReply(await askCodex(login, cfg, INSTRUCTIONS, buildInput(plan, gate.ask, now)), plan) };
+      r = { reply: parseReply(await askCodex(login, cfg, INSTRUCTIONS, buildInput(plan, gate.ask, now, cue)), plan) };
     } catch (e) {
       r = { error: String(e?.message || e).slice(0, 200) };
     }
diff --git a/worker/src/validate.js b/worker/src/validate.js
index 273611d..64c97c5 100644
--- a/worker/src/validate.js
+++ b/worker/src/validate.js
@@ -94,6 +94,26 @@ export function pauseMinutes(m) {
   return m;
 }
 
+// A tap on the night (Plan 5 spec §2). Only known fields are copied; the role comes from the session.
+export const NIGHT_TYPES = ["start", "done", "skip", "late", "undo", "rate", "end", "reset"];
+export function night(a) {
+  if (!a || typeof a !== "object" || !NIGHT_TYPES.includes(a.type)) throw new Bad("type");
+  const out = { type: a.type };
+  if (["done", "skip", "late", "undo", "rate"].includes(a.type)) {
+    if (!isId(a.stopId)) throw new Bad("stopId");
+    out.stopId = a.stopId;
+  }
+  if (a.type === "late") {
+    if (![10, 20, 30].includes(a.minutes)) throw new Bad("minutes");
+    out.minutes = a.minutes;
+  }
+  if (a.type === "rate") {
+    if (!Number.isInteger(a.score) || a.score < 1 || a.score > 5) throw new Bad("score");
+    out.score = a.score;
+  }
+  return out;
+}
+
 // The Codex login the owner loads (spec §8): the three fields, from a body or from a codex auth.json
 // (which keeps them under "tokens"). Nothing else is stored.
 export function codexLogin(body) {
~~~

```bash
awk -v id=t1-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test`
Expected: `ℹ pass 127`, `ℹ fail 0`.

Run the `attack.sh` block above.
Expected: `== 70 passed, 0 failed`.

- [ ] **Step 5: Commit**

```bash
git add worker/src worker/test
git commit -m "The night on the Worker: one shared state, private scores, Catalyst's cue after Late or Skip"
```

---

### Task 2: The night screen on both phones

**Files:**
- Modify: `js/night.js` (rewritten), `js/plan.js`, `js/lib.js`, `js/config.js`, `js/chat.js`, `index.html`
- Test: `worker/test/page.test.js`, `worker/e2e/page.test.mjs`

- [ ] **Step 1: Add the failing tests**

This replaces v1's per-phone night tests with `finale()` and `walkLink()` unit tests, and with three
browser tests on two phones: start on one and the other follows, Done / Late / Skip / Undo and the
banner, private scores and the reveal, End the night, Back to the plan, and Start over:

<!-- patch t2-test -->
~~~diff
diff --git a/worker/e2e/page.test.mjs b/worker/e2e/page.test.mjs
index 1eb769d..a0d584c 100644
--- a/worker/e2e/page.test.mjs
+++ b/worker/e2e/page.test.mjs
@@ -574,43 +574,6 @@ test("Start the night waits until nothing is pending; Tell shares the plain link
   await host.locator("#startNight:not([disabled])").waitFor();
 });
 
-test("the night: stops unlock one at a time, it survives a reload, and the finale names the winner", async () => {
-  await host.click("#startNight");
-  await host.locator("#night").waitFor();
-  assert.equal(await host.isVisible("#chat"), true); // the chat stays one pull away on the night
-  assert.equal(await host.evaluate(() => document.getElementById("song").paused), false);
-  assert.equal(await host.textContent("#journeyTitle"), "Pizza <b>night</b>");
-  assert.equal(await host.textContent("#journeyStep"), "Tonight · step 1 of 2");
-  const stop = (i) => host.locator("#nightStops > li").nth(i);
-  assert.match(await stop(0).getAttribute("class"), /is-current/);
-  assert.equal(await stop(0).locator("[data-next]").textContent(), "Score it first");
-  assert.equal(await stop(0).locator(".rate__btn").nth(3).textContent(), "80%"); // chemistry: yield in %
-  await stop(0).locator(".rate__btn").nth(3).click();
-  await stop(0).locator("[data-next]").click();
-  assert.match(await stop(1).getAttribute("class"), /is-current/);
-
-  await host.reload();
-  await host.locator("#night").waitFor();
-  // A reload reopens the night without a tap, so the song can't start: the button offers it.
-  await host.locator('#mute[aria-label="Play the song"]', { hasText: "🔇" }).waitFor();
-  await host.click("#mute");
-  await host.locator('#mute[aria-label="Mute the song"]', { hasText: "🔊" }).waitFor();
-  assert.equal(await host.evaluate(() => document.getElementById("song").paused), false);
-  assert.match(await stop(1).getAttribute("class"), /is-current/);
-  assert.equal(await stop(0).locator("[data-score]").textContent(), "Yield 80% ✓");
-  await stop(1).locator(".rate__btn").nth(4).click();
-  await stop(1).locator("[data-next]").click();
-  await host.locator("#finale").waitFor();
-  assert.equal(await host.textContent("#journeyStep"), "Tonight · the finale");
-  assert.equal(await host.textContent("#winnerLabel"), "The Product");
-  assert.equal(await host.textContent("#champ"), "Bookshop");
-  assert.equal(await host.textContent("#champSub"), "100%, the best of the night.");
-  assert.equal(await host.textContent("#board"), "Bookshop100%Trattoria80%");
-
-  await host.click("#backToPlan");
-  await host.locator("#plan").waitFor();
-});
-
 // ---------- Catalyst (Plan 4), against the fake Codex ----------
 const timeline = (page, name) => page.locator("#planStops .entry", { has: page.locator(".entry__name", { hasText: name }) });
 
@@ -768,6 +731,133 @@ test("catalyst: Decline on a suggestion card in the chat declines it", async ()
   }
 });
 
+// ---------- The night (Plan 5), shared on both phones ----------
+const nightStop = (page, name) => page.locator("#nightStops > li", { has: page.locator(".stop__name", { hasText: name }) });
+
+test("the night: the host starts it, her phone follows, and Done and her score show on his", async () => {
+  await host.click("#startNight");
+  await host.locator("#night").waitFor();
+  assert.equal(await host.evaluate(() => document.getElementById("song").paused), false);
+  assert.equal(await host.isVisible("#chat"), true); // the chat stays one pull away on the night
+  assert.equal(await host.textContent("#journeyTitle"), "Pizza <b>night</b>");
+  assert.equal(await host.textContent("#journeyStep"), "Tonight · step 1 of 3");
+  assert.match(await nightStop(host, "Trattoria").getAttribute("class"), /is-current/);
+  const walk = await nightStop(host, "Trattoria").locator(".out").count();
+  assert.equal(walk, 1); // the first stop has Maps, and no walk from anywhere
+
+  await wake(guest);
+  await guest.locator("#night").waitFor();
+  // Her phone opened the night without a tap, so the song can't start: the button offers it.
+  await guest.locator('#mute[aria-label="Play the song"]', { hasText: "🔇" }).waitFor();
+
+  await nightStop(host, "Trattoria").getByRole("button", { name: "✓ Done" }).click();
+  await nightStop(host, "Trattoria").locator(".stop__by", { hasText: /^✓ done \d{1,2}:\d\d [AP]M · Sam · Undo$/ }).waitFor();
+  assert.match(await nightStop(host, "Bookshop").getAttribute("class"), /is-current/);
+  assert.equal(await nightStop(host, "Bookshop").locator(".out").nth(1).textContent(), "🧭 Walk · google.com");
+  await wake(guest);
+  await nightStop(guest, "Trattoria").locator(".stop__by", { hasText: "· Sam" }).waitFor();
+  assert.equal(await guest.textContent("#journeyStep"), "Tonight · step 2 of 3");
+
+  await nightStop(guest, "Trattoria").locator(".rate__btn").nth(4).click();
+  await nightStop(guest, "Trattoria").locator(".rate__btn.is-on").nth(4).waitFor();
+  // No wake: his poll went to 5 s when the night opened.
+  await nightStop(host, "Trattoria").locator(".rate__them", { hasText: "Ana scored it ✓" }).waitFor({ timeout: 8000 });
+  assert.equal(await nightStop(host, "Trattoria").locator(".rate__btn.is-on").count(), 0); // her score isn't his
+
+  // Back to the plan, and back again; a reload reopens the night.
+  await host.click("#backToPlan");
+  await host.locator("#plan").waitFor();
+  assert.equal(await host.textContent("#startNight"), "Back to the night ▶");
+  await host.click("#startNight");
+  await host.locator("#night").waitFor();
+  await host.reload();
+  await host.locator("#night").waitFor();
+  await host.locator('#mute[aria-label="Play the song"]').waitFor();
+});
+
+test("the night: her Late shows on his phone and wakes Catalyst, whose new time needs both yeses", async () => {
+  const trigger = "Ana tapped Late: 20 min behind at Bookshop";
+  codex.reply = (input) => {
+    if (input.trigger !== trigger) return null;
+    const gelato = input.stops.find((x) => x.agreed?.name === "Amorino Gelato");
+    return { speak: true, reply: "20 minutes behind, nothing lost. Gelato at 10:50 instead?", proposals: [{ kind: "edit", stopId: gelato.id, data: { ...gelato.agreed, time: "22:50" } }] };
+  };
+  try {
+    await nightStop(guest, "Bookshop").locator("summary", { hasText: "⏱ Late" }).click();
+    await nightStop(guest, "Bookshop").getByRole("button", { name: "+20 min" }).click();
+    await guest.locator("#behind", { hasText: /^⏱ Running 20 min behind · Ana, \d{1,2}:\d\d [AP]M$/ }).waitFor();
+    await wake(host);
+    await host.locator("#behind", { hasText: "⏱ Running 20 min behind · Ana" }).waitFor();
+
+    await host.click("#chatPeek");
+    const inChat = host.locator("#thread .msg--ai .entry", { hasText: "Amorino Gelato" });
+    await inChat.waitFor({ timeout: 20000 }); // after the 8 s quiet
+    const [asked] = asks(trigger);
+    assert.deepEqual(asked.input.stops.map((x) => [x.agreed.name, x.night.status, x.night.minutesLate]),
+      [["Trattoria", "done", 0], ["Bookshop", "to come", 20], ["Amorino Gelato", "to come", 0]]);
+    assert.equal(asked.raw.includes("scores"), false); // her score never goes to Codex
+    await inChat.getByRole("button", { name: "✓ Approve" }).click();
+    await inChat.locator(".status", { hasText: "You approved · waiting for Ana" }).waitFor();
+    await host.keyboard.press("Escape");
+    assert.equal(await nightStop(host, "Amorino Gelato").locator(".stop__time").textContent(), "10:30 PM"); // not yet
+
+    await guest.click("#chatPeek");
+    await guest.locator("#thread .msg--ai .entry", { hasText: "Amorino Gelato" }).getByRole("button", { name: "✓ Approve" }).click();
+    await guest.keyboard.press("Escape");
+    await nightStop(guest, "Amorino Gelato").locator(".stop__time", { hasText: "10:50 PM" }).waitFor();
+  } finally {
+    codex.reply = () => null;
+  }
+});
+
+test("the night: scores stay private until the end; the finale shows both; Start over clears it for both", async () => {
+  await wake(host);
+  await nightStop(host, "Bookshop").getByRole("button", { name: "✓ Done" }).click();
+  await nightStop(host, "Bookshop").locator(".rate__btn").nth(3).click();
+  await nightStop(host, "Bookshop").locator(".rate__btn.is-on").nth(3).waitFor();
+  await nightStop(host, "Trattoria").locator(".rate__btn").nth(2).click();
+  await nightStop(host, "Trattoria").locator(".rate__btn.is-on").nth(2).waitFor();
+  await wake(guest);
+  await nightStop(guest, "Bookshop").locator(".rate__btn").nth(4).click();
+  await nightStop(guest, "Bookshop").locator(".rate__btn.is-on").nth(4).waitFor();
+
+  // What the Worker sends him before the end: his own scores, and only which stops she scored.
+  const view = await host.evaluate(async () => {
+    const id = new URLSearchParams(location.hash.slice(1)).get("p");
+    const token = localStorage.getItem(`dnp:${id}:session`);
+    return (await fetch(`http://localhost:8787/api/plans/${id}`, { headers: { Authorization: `Bearer ${token}` } })).json();
+  });
+  assert.deepEqual(Object.keys(view.plan.night.scores), ["host"]);
+  assert.equal(view.plan.night.othersRated.length, 2);
+
+  await nightStop(guest, "Amorino Gelato").getByRole("button", { name: "⏭ Skip" }).click();
+  await nightStop(guest, "Amorino Gelato").locator(".stop__by", { hasText: "⏭ skipped · Ana" }).waitFor();
+  await nightStop(guest, "Amorino Gelato").getByRole("button", { name: "Undo" }).click(); // a slip of the thumb
+  await nightStop(guest, "Amorino Gelato").locator(".stop__foot").waitFor(); // the current stop again, with its taps
+  await nightStop(guest, "Amorino Gelato").getByRole("button", { name: "⏭ Skip" }).click();
+  await nightStop(guest, "Amorino Gelato").locator(".stop__by", { hasText: "⏭ skipped · Ana" }).waitFor();
+  await wake(host);
+  await host.locator("#endNight").waitFor();
+  await host.click("#endNight");
+  await host.locator("#finale").waitFor();
+  assert.equal(await host.textContent("#journeyStep"), "Tonight · the finale");
+  assert.equal(await host.textContent("#winnerLabel"), "The Product");
+  assert.equal(await host.textContent("#champ"), "Bookshop");
+  assert.equal(await host.textContent("#champSub"), "You 80% · Ana 100%, the best of the night.");
+  assert.equal(await host.textContent("#board"), "BookshopYou 80% · Ana 100%TrattoriaYou 60% · Ana 100%");
+  assert.equal(await host.locator("#nightStops button").count(), 0); // no taps after the end
+  await wake(guest);
+  await guest.locator("#finale").waitFor();
+  assert.equal(await guest.textContent("#board"), "BookshopYou 100% · Sam 80%TrattoriaYou 100% · Sam 60%");
+
+  host.once("dialog", (d) => d.accept());
+  await host.click("#restart");
+  await host.locator("#plan").waitFor();
+  assert.equal(await host.textContent("#startNight"), "Start the reaction ▶");
+  await wake(guest);
+  await guest.locator("#plan").waitFor();
+});
+
 test("catalyst: refreshes run one at a time and rotate; a refused refresh hides Catalyst", async () => {
   const admin = (path, method) => fetch(`http://127.0.0.1:8787/api/admin/codex${path}`, {
     method,
diff --git a/worker/test/page.test.js b/worker/test/page.test.js
index 40f0582..2883f3f 100644
--- a/worker/test/page.test.js
+++ b/worker/test/page.test.js
@@ -149,21 +149,32 @@ test("tellText counts the teller's own pending changes", () => {
   assert.equal(lib.tellText(plan, "host", "L"), "I changed 2 things in our plan, take a look: L");
 });
 
-test("the night uses agreed stops in time order, and the finale finds the winner or a tie", () => {
-  const plan = { stops: [
-    { id: "b", agreed: stop("00:30", "Late", { rate: true }), pending: null },
-    { id: "a", agreed: stop("19:00", "Early", { rate: true }), pending: null },
-    { id: "c", agreed: null, pending: proposal("host", "add", stop("20:00", "New")) },
-    { id: "d", agreed: stop("21:00", "Walk"), pending: null },
-  ] };
-  const night = lib.nightStops(plan);
-  assert.deepEqual(night.map((s) => s.id), ["a", "d", "b"]);
-  assert.deepEqual(lib.results(night, { a: 3, b: 5 }).winners, [{ name: "Late", n: 5 }]);
-  assert.equal(lib.results(night, { a: 4, b: 4 }).winners.length, 2);
-  assert.deepEqual(lib.results([night[1]], {}), { rated: [], winners: [] });
-  // a rated stop with no score (it was skipped) is not on the board and can't win at 0
-  assert.deepEqual(lib.results(night, { b: 5 }), { rated: [{ name: "Late", n: 5 }], winners: [{ name: "Late", n: 5 }] });
-  assert.deepEqual(lib.results(night, {}), { rated: [], winners: [] });
+test("the finale: both scores per rated stop, best total first, and the winner or a tie", () => {
+  const stops = [
+    { id: "a", ...stop("19:00", "Trattoria", { rate: true }) },
+    { id: "b", ...stop("21:00", "Bookshop", { rate: true }) },
+    { id: "c", ...stop("22:30", "Walk") },
+    { id: "d", ...stop("23:30", "Skipped bar", { rate: true }) },
+  ];
+  // d was done and scored, then undone and skipped: Undo keeps scores, but only done stops count.
+  const night = (scores) => ({ stops: { a: { status: "done" }, b: { status: "done" }, c: { status: "done" }, d: { status: "skipped" } }, scores });
+  const scores = { host: { a: 3, b: 4, c: 5, d: 5 }, guest: { a: 5, b: 5, d: 5 } };
+  const host = lib.finale(stops, night(scores), "host");
+  assert.deepEqual(host.rated, [
+    { name: "Bookshop", mine: 4, theirs: 5, total: 9 },
+    { name: "Trattoria", mine: 3, theirs: 5, total: 8 },
+  ]); // a stop not marked for rating, with no score, or skipped isn't on the board
+  assert.deepEqual(host.winners.map((w) => w.name), ["Bookshop"]);
+  assert.deepEqual(lib.finale(stops, night(scores), "guest").rated[0], { name: "Bookshop", mine: 5, theirs: 4, total: 9 });
+  assert.deepEqual(lib.finale(stops, night({ host: { a: 4 }, guest: { b: 4 } }), "host").winners.map((w) => w.name), ["Trattoria", "Bookshop"]);
+  assert.deepEqual(lib.finale(stops, night({ host: { b: 2 }, guest: {} }), "guest").rated, [{ name: "Bookshop", mine: 0, theirs: 2, total: 2 }]);
+  assert.deepEqual(lib.finale(stops, night({ host: {}, guest: {} }), "host"), { rated: [], winners: [] });
+});
+
+test("the walk: Google Maps walking directions from the stop before, by name and address", () => {
+  const url = new URL(lib.walkLink(stop("19:00", "Trattoria", { address: "1 Bleecker St" }), stop("21:00", "Bookshop & Café")));
+  assert.equal(url.origin + url.pathname, "https://www.google.com/maps/dir/");
+  assert.deepEqual(Object.fromEntries(url.searchParams), { api: "1", origin: "Trattoria, 1 Bleecker St", destination: "Bookshop & Café", travelmode: "walking" });
 });
 
 test("errorText covers every status the page can get", () => {
~~~

```bash
awk -v id=t2-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm test`
Expected: `ℹ pass 126`, `ℹ fail 2`: `the finale: both scores per rated stop, best total first, and the
winner or a tie` and `the walk: Google Maps walking directions from the stop before, by name and
address` (`lib.js` has neither yet).

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 32`, `ℹ fail 4`: the three `the night: …` tests, and `only the host can delete the plan; then it's gone for both`, which times out because the failed night tests leave the host on the night screen.

- [ ] **Step 3: Draw the Worker's night**

`js/night.js` draws the timeline from `plan.night`, and each tap is one `POST /night`. `js/plan.js`
starts the night, follows it on the other phone, and remembers Back to the plan for this visit. The
poll switches to every 5 s as soon as the night opens, and the list redraws only when
something on it changes, so a chat message doesn't replay the card's animation or shut the Late menu. The finale counts only stops that are done, because Undo keeps
the scores:

<!-- patch t2-src -->
~~~diff
diff --git a/index.html b/index.html
index a16bdb9..c045bda 100644
--- a/index.html
+++ b/index.html
@@ -198,20 +198,20 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
 .stop__name{font-family:var(--display);font-weight:600;font-size:19px;line-height:1.25;margin:0}
 .stop__where{font-size:12.5px;color:var(--muted);margin:2px 0 0}
 .stop.is-locked{opacity:.5}
-.stop.is-locked .stop__body,.stop.is-done .stop__body{display:none}
-.stop__next{display:none;font-size:12px;color:var(--cream);margin:2px 0 0}
-.stop.is-current + .stop.is-locked .stop__next{display:block}
-.stop.is-done{cursor:pointer}
-.stop.is-done:hover,.stop.is-done:focus-visible{background-image:linear-gradient(rgba(255,210,122,.05),rgba(255,210,122,.05))}
-.stop__revisit{display:none;font-size:11px;color:var(--muted);margin:4px 0 0}
-.stop.is-done .stop__revisit{display:block}
+.stop.is-skipped{opacity:.5}
+.stop.is-skipped .stop__name{text-decoration:line-through}
+.stop__by{font-size:12px;color:var(--muted);margin:4px 0 0}
+.late{display:inline-flex;gap:6px;flex-wrap:wrap}
+.late summary{list-style:none}
+.late summary::-webkit-details-marker{display:none}
+.banner{margin:0 0 16px;padding:9px 14px;border-radius:14px;background:rgba(255,170,80,.16);border:1px solid rgba(255,190,100,.55);color:var(--amber);font-size:13px;font-weight:700}
+.rate__them{margin:8px 0 0;font-size:12px;color:var(--muted)}
+#endNight{margin:4px 0 22px}
 .stop__body{margin-top:10px;animation:slide .5s cubic-bezier(.2,.7,.3,1) both}
 @keyframes slide{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
 .stop__note{margin:0;font-family:var(--romance);font-style:italic;font-size:17px;line-height:1.35}
 .stop__note + .stop__note{margin-top:8px}
 .stop__foot{margin-top:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
-.stop__score{display:none;margin-top:2px;font-size:12px;color:var(--muted)}
-.stop.is-done .stop__score:not(:empty){display:block}
 
 .rate{margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
 .rate__label{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--amber);margin:0 0 8px}
@@ -351,15 +351,17 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
   </section>
 
   <!-- ============ THE NIGHT ============ -->
-  <section class="journey" id="night" hidden aria-live="polite">
-    <p class="eyebrow" id="journeyStep"></p>
+  <section class="journey" id="night" hidden>
+    <p class="eyebrow" id="journeyStep" aria-live="polite"></p>
     <h2 class="display journey__title" id="journeyTitle"></h2>
     <p class="journey__meta" id="journeyMeta"></p>
     <p class="journey__tools">
       <button class="linkish" id="backToPlan" type="button">← Back to the plan</button>
       <button class="linkish" id="restart" type="button">Start over</button>
     </p>
+    <p class="banner" id="behind" role="status" hidden></p>
     <ol class="stops" id="nightStops"></ol>
+    <button class="btn" id="endNight" type="button" hidden>End the night ✨</button>
     <div class="finale" id="finale" hidden>
       <div class="verdict" id="verdict">
         <p class="verdict__label" id="winnerLabel"></p>
@@ -372,7 +374,6 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
       </div>
       <h2 class="display finale__title" id="finaleTitle"></h2>
       <p class="finale__sub">Irreversible, I hope. 💛</p>
-      <button class="btn btn--ghost btn--small" id="backFinale" type="button">← Go back</button>
     </div>
   </section>
 
diff --git a/js/chat.js b/js/chat.js
index 63032c5..8657aa7 100644
--- a/js/chat.js
+++ b/js/chat.js
@@ -3,12 +3,13 @@ import { chatgptLink, clientId, errorText, unread } from "./lib.js";
 import { $, covered, el, outLink, toast } from "./ui.js";
 
 // The chat sheet (redesign spec §5): it peeks under the timeline with the latest message and pulls up
-// into the whole thread. It also owns the plan's poll timer: every 3 s while open, 30 s while closed,
-// never while the page is hidden.
+// into the whole thread. It also owns the plan's poll timer: every 3 s while open, 5 s on the night,
+// 30 s otherwise, never while the page is hidden.
 // api = { state: () => ({ plan, me, ai }), refresh, send: (body) => Promise<{ status, body }>,
 //         cards: (proposalIds) => [card elements], pause: (minutes) => Promise }
 const OPEN_MS = 3_000;
 const CLOSED_MS = 30_000;
+const NIGHT_MS = 5_000; // the night is live on both phones (Plan 5 spec §3)
 let api;
 let planId = "";
 let timer = 0;
@@ -74,14 +75,14 @@ export function startChat(id, planApi) {
   schedule();
 }
 
-// The poll: one timer, restarted whenever the sheet opens or closes.
-function schedule() {
+// The poll: one timer, restarted whenever the sheet opens or closes, or the night screen opens or closes.
+export function schedule() {
   clearTimeout(timer);
   timer = setTimeout(async () => {
     if (!document.hidden && !sheet().hidden) await api.refresh();
     renderChat(); // a pause runs out with no news from the Worker
     schedule();
-  }, isOpen() ? OPEN_MS : CLOSED_MS);
+  }, isOpen() ? OPEN_MS : $("night").hidden ? CLOSED_MS : NIGHT_MS);
 }
 
 function setOpen(open) {
diff --git a/js/config.js b/js/config.js
index 564749d..ef9a112 100644
--- a/js/config.js
+++ b/js/config.js
@@ -24,12 +24,27 @@ export const WORDS = {
   checkPlace: "⚠ Check this place: nobody has looked it up yet",
   messageTo: (name, ai) => (ai ? `Message ${name} or ask Catalyst…` : `Message ${name}…`),
   noMessages: "No messages yet.",
+  startNight: "Start the reaction ▶",
+  backToNight: "Back to the night ▶",
   step: (i, n) => (i < n ? `Tonight · step ${i + 1} of ${n}` : "Tonight · the finale"),
-  next: "Unlocks next",
+  done: "✓ Done",
+  late: "⏱ Late",
+  lateBy: (m) => `+${m} min`,
+  skip: "⏭ Skip",
+  walk: "🧭 Walk",
+  undo: "Undo",
+  doneBy: (time, name) => `✓ done ${time} · ${name}`,
+  skippedBy: (name) => `⏭ skipped · ${name}`,
+  behind: (m, name, time) => `⏱ Running ${m} min behind · ${name}, ${time}`,
+  theyScored: (name) => `${name} scored it ✓`,
+  startOverAsk: "Start the night over for both of you?",
   rateLabel: "Yield",
   rateValues: [20, 40, 60, 80, 100],
   score: (n) => `${n * 20}%`,
   winner: "The Product",
   board: "Lab report",
   finale: "Reaction complete.",
+  both: (mine, name, theirs) => `You ${mine} · ${name} ${theirs}`,
+  best: (mine, name, theirs) => `You ${mine} · ${name} ${theirs}, the best of the night.`,
+  tie: "A dead heat, which means we have to do this again.",
 };
diff --git a/js/lib.js b/js/lib.js
index 2c38999..665e560 100644
--- a/js/lib.js
+++ b/js/lib.js
@@ -1,4 +1,5 @@
 // Pure helpers for the page: no DOM, no fetch, no storage. Tested by worker/test/page.test.js.
+import { entryOf } from "../worker/src/night.js";
 import { sortStops } from "../worker/src/rules.js";
 
 // "#p=<plan id>&k=<key>&to=<name>&from=<name>&h=1" → { planId, key, to, from, host, bad }. Ids and keys
@@ -56,6 +57,12 @@ export function mapsLink(stop) {
   return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
 }
 
+// Walking directions in Google Maps from one stop to the next (spec §9). A place is its name and address.
+const place = (s) => [s.name, s.address].filter(Boolean).join(", ");
+export function walkLink(from, to) {
+  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin: place(from), destination: place(to), travelmode: "walking" })}`;
+}
+
 export const STOP_FIELDS = [
   ["time", "Time"], ["name", "Place"], ["address", "Address"], ["notes", "Notes"],
   ["mapsUrl", "Maps link"], ["bookingUrl", "Booking link"], ["rate", "Rating"],
@@ -167,25 +174,19 @@ export function unread(messages, seenId, me) {
   return messages.slice(from).some((m) => m.by !== me);
 }
 
-// The night is built from agreed stops only, in time order (before 05:00 counts as after midnight).
-export function nightStops(plan) {
-  const minutes = (t) => {
-    const [h, m] = t.split(":").map(Number);
-    return (h < 5 ? h + 24 : h) * 60 + m;
-  };
-  return plan.stops
-    .filter((s) => s.agreed)
-    .map((s) => ({ id: s.id, ...s.agreed }))
-    .sort((a, b) => minutes(a.time) - minutes(b.time));
-}
-
-// The finale: rated stops that got a score, best first, and the winner (several on a tie).
-export function results(stops, scores) {
+// The finale (Plan 5 spec §3): each rated stop that got a score, with both people's (0 = none), best
+// total first, and the stop you both loved most: every stop tied for the best total.
+export function finale(stops, night, me) {
+  const other = me === "host" ? "guest" : "host";
+  const { scores } = night;
   const rated = stops
-    .filter((s) => s.rate && scores[s.id])
-    .map((s) => ({ name: s.name, n: scores[s.id] }))
-    .sort((a, b) => b.n - a.n);
-  return { rated, winners: rated.length ? rated.filter((r) => r.n === rated[0].n) : [] };
+    // Undo keeps scores, so only stops that are done count: a scored stop that was undone and skipped can't win.
+    .filter((s) => s.rate && entryOf(night, s.id).status === "done")
+    .map((s) => ({ name: s.name, mine: scores[me]?.[s.id] || 0, theirs: scores[other]?.[s.id] || 0 }))
+    .map((r) => ({ ...r, total: r.mine + r.theirs }))
+    .filter((r) => r.total)
+    .sort((a, b) => b.total - a.total);
+  return { rated, winners: rated.filter((r) => r.total === rated[0].total) };
 }
 
 const FIELD_TEXT = {
diff --git a/js/night.js b/js/night.js
index b2aecb9..c956a1a 100644
--- a/js/night.js
+++ b/js/night.js
@@ -1,125 +1,105 @@
 import { WORDS as t } from "./config.js";
-import { fmtDate, fmtTime, nightStops, results } from "./lib.js";
-import { $, el, show } from "./ui.js";
+import { finale, fmtDate, fmtTime, mapsLink, walkLink } from "./lib.js";
+import { currentStop, entryOf, nightStops } from "../worker/src/night.js";
+import { $, el, outLink } from "./ui.js";
 
-const key = (planId) => `dnp:${planId}:night`;
-function load(planId) {
-  try {
-    return JSON.parse(localStorage.getItem(key(planId))) || null;
-  } catch {
-    return null;
-  }
+// The night (Plan 5 spec §3): the Worker's shared night, drawn the same on both phones. Every tap is one
+// request, and the screen changes only when the Worker has answered.
+// api = { state: () => ({ plan, me, ai }), night: (action) => Promise<{ status }>, back: () => void }
+let api;
+let drawn = ""; // what the list shows now, so a chat message doesn't redraw it
+
+export function wireNight(planApi) {
+  api = planApi;
+  $("nightStops").onclick = (e) => {
+    const b = e.target.closest("button[data-tap]");
+    if (b) press(b, JSON.parse(b.dataset.tap));
+  };
+  $("endNight").onclick = (e) => press(e.currentTarget, { type: "end" });
+  $("restart").onclick = (e) => confirm(t.startOverAsk) && press(e.currentTarget, { type: "reset" });
+  $("backToPlan").onclick = () => api.back();
 }
-export const nightOn = (planId) => Boolean(load(planId)?.on);
-export const clearNight = (planId) => localStorage.removeItem(key(planId));
 
-// The night (spec §7 screen 6): v1's journey over the agreed stops. Stops unlock one at a time;
-// progress and scores stay on this phone, keyed by stop id.
-export function startNight(plan, planId, back) {
-  const stops = nightStops(plan);
-  const st = { current: 0, scores: {}, ...load(planId), on: true };
-  st.current = Math.min(st.current, stops.length);
-  const save = () => localStorage.setItem(key(planId), JSON.stringify(st));
-  save();
+// Disabled while in flight, so a double tap sends once. The list may be redrawn before it comes back.
+async function press(button, action) {
+  button.disabled = true;
+  await api.night(action);
+  button.disabled = false;
+}
+
+const clock = (ms) => fmtTime(new Date(ms).toTimeString().slice(0, 5));
+const tap = (label, action, cls = "btn btn--ghost btn--small") =>
+  el("button", { type: "button", class: cls, "data-tap": JSON.stringify(action) }, label);
+const score = (n) => (n ? t.score(n) : "—");
 
+export function renderNight() {
+  const { plan, me } = api.state();
+  const night = plan.night;
+  if (!night) return;
+  const names = { host: plan.people.host.name, guest: plan.people.guest.name };
+  const other = me === "host" ? "guest" : "host";
+  const stops = nightStops(plan);
+  const cur = currentStop(plan);
+  const ended = Boolean(night.endedAt);
   $("journeyTitle").textContent = plan.details.title;
   $("journeyMeta").textContent = [fmtDate(plan.details.date), plan.details.area].filter(Boolean).join(" · ");
-  const list = $("nightStops");
-  list.replaceChildren(...stops.map((s, i) => el("li", { class: "stop is-locked", "data-i": i },
-    el("span", { class: "stop__dot", "aria-hidden": "true" }),
-    el("span", { class: "stop__time" }, fmtTime(s.time)),
-    el("h3", { class: "stop__name" }, s.name),
-    s.address && el("p", { class: "stop__where" }, s.address),
-    el("p", { class: "stop__next" }, t.next),
-    el("p", { class: "stop__score", "data-score": true }),
-    el("p", { class: "stop__revisit" }, "Tap to revisit ↩"),
-    el("div", { class: "stop__body" },
-      s.notes.map((n) => el("p", { class: "stop__note" }, n)),
-      s.rate && el("div", { class: "rate" },
-        el("p", { class: "rate__label" }, t.rateLabel),
-        el("div", { class: "rate__row" }, t.rateValues.map((v, k) =>
-          el("button", { type: "button", class: "rate__btn", "data-n": k + 1, "aria-label": t.score(k + 1) }, `${v}%`)))),
-      el("div", { class: "stop__foot" },
-        i > 0 && el("button", { type: "button", class: "btn btn--ghost btn--small", "data-back": true }, "← Back"),
-        el("button", { type: "button", class: "btn btn--small", "data-next": true }))))));
+  $("journeyStep").textContent = t.step(cur ? stops.findIndex((s) => s.id === cur.id) : stops.length, stops.length);
 
-  function render() {
-    [...list.children].forEach((li, i) => {
-      const s = stops[i];
-      const n = st.scores[s.id] || 0;
-      li.className = `stop ${i < st.current ? "is-done" : i === st.current ? "is-current" : "is-locked"}`;
-      if (i < st.current) li.tabIndex = 0;
-      else li.removeAttribute("tabindex");
-      li.querySelectorAll(".rate__btn").forEach((b) => b.classList.toggle("is-on", +b.dataset.n <= n));
-      li.querySelector("[data-score]").textContent = s.rate && n ? `${t.rateLabel} ${t.score(n)} ✓` : "";
-      const next = li.querySelector("[data-next]");
-      next.disabled = s.rate && !n;
-      next.textContent = next.disabled ? "Score it first" : i === stops.length - 1 ? "That's the evening" : "Next stop →";
-    });
-    $("journeyStep").textContent = t.step(st.current, stops.length);
-    const done = st.current >= stops.length;
-    $("finale").hidden = !done;
-    if (done) finale();
-  }
+  // A redraw replays the card's animation and shuts the Late menu, so it waits until something on it changes.
+  const key = JSON.stringify([night, stops, names, me]);
+  if (key === drawn) return;
+  drawn = key;
 
-  function goTo(i) {
-    st.current = Math.max(0, Math.min(i, stops.length));
-    save();
-    render();
-    const target = st.current < stops.length ? list.children[st.current] : $("finale");
-    target.scrollIntoView({ behavior: "smooth", block: st.current < stops.length ? "center" : "start" });
-  }
+  const late = cur && !ended ? entryOf(night, cur.id) : null;
+  $("behind").hidden = !late?.late;
+  if (late?.late) $("behind").textContent = t.behind(late.late, names[late.lateBy], clock(late.lateAt));
 
-  function finale() {
-    const { rated, winners } = results(stops, st.scores);
-    $("winnerLabel").textContent = t.winner;
-    $("boardLabel").textContent = t.board;
-    $("finaleTitle").textContent = t.finale;
-    $("verdict").hidden = $("boardCard").hidden = !rated.length; // no rated stops: no winner
-    if (!rated.length) return;
-    const top = winners[0];
-    $("champ").textContent = winners.map((w) => w.name).join(" & ");
-    $("champSub").textContent = winners.length > 1
-      ? `A dead heat at ${t.score(top.n)}, which means we have to do this again.`
-      : `${t.score(top.n)}, the best of the night.`;
-    $("board").replaceChildren(...rated.map((r) => el("li", {}, el("b", {}, r.name), el("span", {}, t.score(r.n)))));
-  }
+  $("nightStops").replaceChildren(...stops.map((s, i) => {
+    const e = entryOf(night, s.id);
+    const state = e.status || (s.id === cur?.id ? "current" : "locked");
+    const mine = night.scores[me]?.[s.id] || 0;
+    const theyScored = night.othersRated?.includes(s.id);
+    const undo = !ended && [" · ", tap(t.undo, { type: "undo", stopId: s.id }, "linkish")];
+    return el("li", { class: `stop is-${state}`, "data-stop": s.id },
+      el("span", { class: "stop__dot", "aria-hidden": "true" }),
+      el("span", { class: "stop__time" }, fmtTime(s.time)),
+      el("h3", { class: "stop__name" }, s.name),
+      s.address && el("p", { class: "stop__where" }, s.address),
+      state === "done" && el("p", { class: "stop__by" }, t.doneBy(clock(e.at), names[e.by]), undo),
+      state === "skipped" && el("p", { class: "stop__by" }, t.skippedBy(names[e.by]), undo),
+      state === "done" && s.rate && !ended && el("div", { class: "rate" },
+        el("p", { class: "rate__label" }, t.rateLabel),
+        el("div", { class: "rate__row" }, t.rateValues.map((v, k) => {
+          const b = tap(`${v}%`, { type: "rate", stopId: s.id, score: k + 1 }, `rate__btn${k < mine ? " is-on" : ""}`);
+          b.setAttribute("aria-label", t.score(k + 1));
+          return b;
+        })),
+        theyScored && el("p", { class: "rate__them" }, t.theyScored(names[other]))),
+      state === "current" && el("div", { class: "stop__body" },
+        s.notes.map((n) => el("p", { class: "stop__note" }, n)),
+        // ponytail: walks from the stop before in the list, even if that one was skipped
+        el("p", { class: "entry__links" }, outLink(mapsLink(s), "📍 Maps"), i > 0 && outLink(walkLink(stops[i - 1], s), t.walk)),
+        !ended && el("div", { class: "stop__foot" },
+          tap(t.done, { type: "done", stopId: s.id }, "btn btn--small"),
+          el("details", { class: "late" },
+            el("summary", { class: "btn btn--ghost btn--small" }, t.late),
+            [10, 20, 30].map((m) => tap(t.lateBy(m), { type: "late", stopId: s.id, minutes: m }))),
+          tap(t.skip, { type: "skip", stopId: s.id }))),
+    );
+  }));
 
-  list.onclick = (e) => {
-    const rate = e.target.closest(".rate__btn");
-    if (rate) {
-      st.scores[stops[+rate.closest(".stop").dataset.i].id] = +rate.dataset.n;
-      save();
-      render();
-      return;
-    }
-    if (e.target.closest("[data-back]")) return goTo(st.current - 1);
-    const next = e.target.closest("[data-next]");
-    if (next && !next.disabled) return goTo(st.current + 1);
-    const done = e.target.closest(".stop.is-done"); // tapping a finished stop returns to it
-    if (done) goTo(+done.dataset.i);
-  };
-  list.onkeydown = (e) => {
-    if (e.key !== "Enter" && e.key !== " ") return;
-    const li = e.target.closest(".stop.is-done");
-    if (li && e.target === li) {
-      e.preventDefault();
-      goTo(+li.dataset.i);
-    }
-  };
-  $("backFinale").onclick = () => goTo(stops.length - 1);
-  $("restart").onclick = () => {
-    st.current = 0;
-    st.scores = {};
-    save();
-    render();
-    window.scrollTo({ top: 0 });
-  };
-  $("backToPlan").onclick = () => {
-    st.on = false;
-    save();
-    back();
-  };
-  show("night");
-  render();
+  $("endNight").hidden = ended || Boolean(cur);
+  $("finale").hidden = !ended;
+  if (!ended) return;
+  const { rated, winners } = finale(stops, night, me);
+  $("winnerLabel").textContent = t.winner;
+  $("boardLabel").textContent = t.board;
+  $("finaleTitle").textContent = t.finale;
+  $("verdict").hidden = $("boardCard").hidden = !rated.length; // no scores: no winner
+  if (!rated.length) return;
+  const w = winners[0];
+  $("champ").textContent = winners.map((r) => r.name).join(" & ");
+  $("champSub").textContent = winners.length > 1 ? t.tie : t.best(score(w.mine), names[other], score(w.theirs));
+  $("board").replaceChildren(...rated.map((r) =>
+    el("li", {}, el("b", {}, r.name), el("span", {}, t.both(score(r.mine), names[other], score(r.theirs))))));
 }
diff --git a/js/plan.js b/js/plan.js
index 68efd63..478310a 100644
--- a/js/plan.js
+++ b/js/plan.js
@@ -4,14 +4,15 @@ import { DETAIL_FIELDS, STOP_FIELDS, changes, errorText, fmtDate, fmtTime, mapsL
 import { nothingPending, sortStops, waitingFor } from "../worker/src/rules.js";
 import { $, el, message, outLink, playSong, share, show, toast } from "./ui.js";
 import { openDetailsForm, openStopForm } from "./forms.js";
-import { renderChat, startChat } from "./chat.js";
-import { clearNight, nightOn, startNight } from "./night.js";
+import { renderChat, schedule, startChat } from "./chat.js";
+import { renderNight, wireNight } from "./night.js";
 
 let planId = "";
 let token = "";
 let state = null; // { version, plan, me, ai } from GET /api/plans/:id; ai: this Worker has Catalyst
 let gone = false; // the plan was deleted: stop asking for it
-const api = { state: () => state, act, send, refresh, cards, pause };
+let away = false; // this phone went back to the plan while the night is on
+const api = { state: () => state, act, send, refresh, cards, pause, night, back };
 
 export async function startPlan(id) {
   planId = id;
@@ -19,8 +20,7 @@ export async function startPlan(id) {
   wire();
   if (!(await refresh())) return;
   history.replaceState(null, "", `#p=${id}`); // signed in: the key isn't needed any more
-  if (nightOn(planId)) openNight();
-  else show("plan");
+  if ($("night").hidden) show("plan"); // the first render opens the night if it's on
   startChat(planId, api); // the chat sheet, and the poll timer behind it
 }
 
@@ -70,6 +70,14 @@ async function act(action) {
   return r;
 }
 
+// A tap on the night. 409 means the other phone got there first: just show what happened.
+async function night(action) {
+  const r = await call("POST", `/api/plans/${planId}/night`, { body: action, token });
+  if (r.status === 200 || r.status === 409) await refresh();
+  else fail(r);
+  return r;
+}
+
 // A chat message. 0 and 400 are shown by the chat, which keeps the text to send again.
 async function send(body) {
   const r = await call("POST", `/api/plans/${planId}/messages`, { body, token });
@@ -110,10 +118,27 @@ function render() {
   $("noStops").hidden = plan.stops.length > 0;
   $("tell").textContent = `Tell ${names[me === "host" ? "guest" : "host"]} ↗`;
   const ready = nothingPending(plan) && plan.stops.some((s) => s.agreed);
-  $("startNight").disabled = !ready;
-  $("startHint").textContent = ready ? "" : plan.stops.length ? "Start once nothing is waiting for a yes." : "Add a stop to start.";
+  $("startNight").textContent = plan.night ? WORDS.backToNight : WORDS.startNight;
+  $("startNight").disabled = !plan.night && !ready;
+  $("startHint").textContent = plan.night || ready ? "" : plan.stops.length ? "Start once nothing is waiting for a yes." : "Add a stop to start.";
   $("deletePlan").hidden = me !== "host";
+  renderNight();
   renderChat();
+  follow();
+}
+
+// Both phones follow the shared night: it opens when either person starts it, unless this phone went
+// back to the plan, and it closes on Start over.
+function follow() {
+  const onNight = !$("night").hidden;
+  if (state.plan.night && !away && !onNight) openNight();
+  if (!state.plan.night) {
+    away = false;
+    if (onNight) {
+      show("plan");
+      schedule(); // back to the 30 s poll
+    }
+  }
 }
 
 // The cards under one of Catalyst's chat messages: its proposals that are still waiting, drawn exactly
@@ -188,16 +213,22 @@ function buttons(entry, state, edit, removable) {
 }
 
 function wire() {
+  wireNight(api);
   $("addStop").onclick = () => openStopForm(api, null, "Add a stop");
   $("tell").onclick = () => share(tellText(state.plan, state.me, plainLink(location.origin + location.pathname, planId)));
-  $("startNight").onclick = () => {
+  $("startNight").onclick = async (e) => {
     playSong(); // first, inside the tap
-    openNight();
+    if (state.plan.night) return openNight();
+    const button = e.currentTarget;
+    button.disabled = true;
+    await night({ type: "start" }); // its refresh opens the night on this phone
+    render(); // sets the button again, whatever the answer was
   };
   $("deletePlan").onclick = deletePlan;
 }
 
 function openNight() {
+  away = false;
   if ($("song").paused) {
     // A reload reopens the night without a tap, and iPhone plays audio only from one: offer the song.
     const mute = $("mute");
@@ -206,10 +237,14 @@ function openNight() {
     mute.onclick = playSong;
     mute.hidden = false;
   }
-  startNight(state.plan, planId, () => {
-    show("plan");
-    refresh();
-  });
+  show("night");
+  schedule(); // the 5 s poll starts now, not after the 30 s one already waiting
+}
+
+function back() {
+  away = true;
+  show("plan");
+  schedule();
 }
 
 async function deletePlan() {
@@ -220,6 +255,5 @@ async function deletePlan() {
   if (r.status !== 204) return fail(r);
   gone = true;
   session.clear(planId);
-  clearNight(planId);
   message("Plan deleted", "It's gone for both of you.");
 }
~~~

```bash
awk -v id=t2-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test`
Expected: `ℹ pass 128`, `ℹ fail 0`.

Run: `cd worker && npm run e2e` (about 4 minutes).
Expected: `ℹ pass 36`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add index.html js worker/test worker/e2e
git commit -m "The night screen on both phones: Done, Late, Skip, Undo, private scores, the finale reveal"
```

---

### Task 3: The signature footer and the end credits

**Files:**
- Modify: `index.html`, `js/night.js`, `js/ui.js`
- Test: `worker/e2e/page.test.mjs`

- [ ] **Step 1: Add the failing tests**

The first browser test checks the footer's name, links and `meta[name=author]`; the ask and the night
check that the footer is hidden; the finale checks the credits and their links:

<!-- patch t3-test -->
~~~diff
diff --git a/worker/e2e/page.test.mjs b/worker/e2e/page.test.mjs
index a0d584c..c4722a6 100644
--- a/worker/e2e/page.test.mjs
+++ b/worker/e2e/page.test.mjs
@@ -166,9 +166,17 @@ async function signIn(page, phone) {
   await page.click('#loginForm button[type="submit"]');
 }
 
-test("the page opens on the New plan form", async () => {
+test("the page opens on the New plan form, signed by its maker", async () => {
   host = await open(hostCtx, PAGE);
   await host.locator("#newPlan").waitFor();
+  await host.locator("#foot").waitFor();
+  assert.equal(await host.textContent("#foot .sig__name"), "Siddharth Gupta");
+  const links = await host.locator("#foot a").evaluateAll((as) => as.map((a) => [a.textContent, a.href, a.target, a.rel]));
+  assert.deepEqual(links, [
+    ["Portfolio", "https://siddharth8232.github.io/html-portfolio/", "_blank", "noopener noreferrer"],
+    ["GitHub", "https://github.com/siddharth8232/date-night-planner", "_blank", "noopener noreferrer"],
+  ]);
+  assert.equal(await host.getAttribute('meta[name="author"]', "content"), "Siddharth Gupta");
 });
 
 test("a wrong owner key is refused; the right one creates the plan and shows both links once", async () => {
@@ -271,6 +279,7 @@ test("the guest gets the ask; it gives in and starts the song; a wrong number do
   assert.equal(await guest.textContent("#eyebrow"), "for Ana, from Sam");
   assert.equal(await guest.textContent("#yes"), "Yes, let's react 🍷");
   assert.equal(await guest.evaluate(() => document.body.classList.contains("dim")), false); // the full scene
+  assert.equal(await guest.isHidden("#foot"), true); // no signature on her moment
   // Stacked, with a gap, before and after every dodge. No transitions, so the boxes are final; and
   // Math.random() = 0 is the dodge that moves "I can't" closest to Yes.
   await guest.emulateMedia({ reducedMotion: "reduce" });
@@ -739,6 +748,7 @@ test("the night: the host starts it, her phone follows, and Done and her score s
   await host.locator("#night").waitFor();
   assert.equal(await host.evaluate(() => document.getElementById("song").paused), false);
   assert.equal(await host.isVisible("#chat"), true); // the chat stays one pull away on the night
+  assert.equal(await host.isHidden("#foot"), true); // no signature on the night
   assert.equal(await host.textContent("#journeyTitle"), "Pizza <b>night</b>");
   assert.equal(await host.textContent("#journeyStep"), "Tonight · step 1 of 3");
   assert.match(await nightStop(host, "Trattoria").getAttribute("class"), /is-current/);
@@ -846,6 +856,17 @@ test("the night: scores stay private until the end; the finale shows both; Start
   assert.equal(await host.textContent("#champSub"), "You 80% · Ana 100%, the best of the night.");
   assert.equal(await host.textContent("#board"), "BookshopYou 80% · Ana 100%TrattoriaYou 60% · Ana 100%");
   assert.equal(await host.locator("#nightStops button").count(), 0); // no taps after the end
+  assert.equal(await host.locator("#finale .credits").innerText(),
+    "PLANNED BY\nSam & Ana\n\nORGANISED BY\n✨ Catalyst\n\nDESIGNED & BUILT BY\nSiddharth Gupta\nPortfolio · GitHub");
+  const credit = await host.locator("#finale .credits a").evaluateAll((as) => as.map((a) => [a.textContent, a.href, a.rel]));
+  assert.deepEqual(credit, [
+    ["Portfolio", "https://siddharth8232.github.io/html-portfolio/", "noopener noreferrer"],
+    ["GitHub", "https://github.com/siddharth8232/date-night-planner", "noopener noreferrer"],
+  ]);
+  assert.equal(await host.isHidden("#foot"), true); // the credits sign the finale, so the footer stays away
+  await host.reload(); // and the same when the finale is reopened
+  await host.locator("#finale").waitFor();
+  assert.equal(await host.isHidden("#foot"), true);
   await wake(guest);
   await guest.locator("#finale").waitFor();
   assert.equal(await guest.textContent("#board"), "BookshopYou 100% · Sam 80%TrattoriaYou 100% · Sam 60%");
~~~

```bash
awk -v id=t3-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 31`, `ℹ fail 5`: `the page opens on the New plan form, signed by its maker` (no signature yet) and `the night: the host starts it, …` (the footer still shows on the night). The other two `the night: …` tests and `only the host can delete the plan; …` then time out, because the first night test stops with both phones mid-night.

- [ ] **Step 3: Add the footer and the credits**

The footer replaces "View on GitHub". `show()` hides it on the night screen, and the night screen
gets the bottom room the footer used to give it, so the chat sheet never covers the last stop:

<!-- patch t3-src -->
~~~diff
diff --git a/index.html b/index.html
index c045bda..2751efd 100644
--- a/index.html
+++ b/index.html
@@ -5,7 +5,8 @@
 <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
 <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src http://localhost:8787 https://date-night.date-night-worker.workers.dev; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'">
 <title>Date Night Planner</title>
-<meta name="description" content="Plan a date together: a shared plan you both approve, then an evening that unlocks one stop at a time.">
+<meta name="description" content="Plan a date together: a shared plan you both approve, then an evening you track together on both phones.">
+<meta name="author" content="Siddharth Gupta">
 <link rel="preconnect" href="https://fonts.googleapis.com">
 <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
 <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=DM+Sans:wght@400;500;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap" rel="stylesheet">
@@ -180,6 +181,7 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
 
 /* ---------- the night: the same timeline, as a tracker ---------- */
 .journey{padding-top:84px}
+body:has(#foot[hidden]) .journey{padding-bottom:152px} /* the room the signature leaves for the chat sheet */
 .journey__title{font-size:clamp(26px,7vw,34px);margin-bottom:4px}
 .journey__meta{color:var(--muted);font-size:13px;margin:0 0 8px}
 .journey__tools{margin:0 0 22px;display:flex;gap:18px;flex-wrap:wrap}
@@ -235,7 +237,17 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
 .signoff{margin-top:30px;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:13px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center}
 
 .foot{position:relative;z-index:3;text-align:center;padding:28px var(--pad) 152px;font-size:12px;color:var(--muted)}
+.foot::before{content:"";display:block;width:46px;height:1px;margin:0 auto 12px;background:linear-gradient(90deg,transparent,var(--amber),transparent)}
+.foot p{margin:0}
 .foot a{color:var(--muted);text-underline-offset:3px}
+.sig__label,.credits b{display:block;font-family:var(--body);font-style:normal;font-size:9.5px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--muted)}
+.sig__name,.credits__me{font-family:var(--display);font-weight:600;font-size:18px;color:var(--cream)}
+.sig__name{margin:3px 0 5px!important}
+.credits{text-align:center;margin:26px 0 8px;font-family:var(--romance);font-style:italic;font-size:17px;line-height:1.5}
+.credits p{margin:0 0 10px}
+.credits__me{font-style:normal}
+.credits__links{display:block;font-family:var(--body);font-style:normal;font-size:12px;color:var(--muted)}
+.credits__links a{color:var(--muted);text-underline-offset:3px}
 
 @media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
 </style>
@@ -374,6 +386,12 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
       </div>
       <h2 class="display finale__title" id="finaleTitle"></h2>
       <p class="finale__sub">Irreversible, I hope. 💛</p>
+      <div class="credits">
+        <p><b>Planned by</b><span id="creditPeople"></span></p>
+        <p id="creditAi"><b>Organised by</b>✨ Catalyst</p>
+        <p><b>Designed &amp; built by</b><span class="credits__me">Siddharth Gupta</span>
+          <span class="credits__links"><a href="https://siddharth8232.github.io/html-portfolio/" target="_blank" rel="noopener noreferrer">Portfolio</a> · <a href="https://github.com/siddharth8232/date-night-planner" target="_blank" rel="noopener noreferrer">GitHub</a></span></p>
+      </div>
     </div>
   </section>
 
@@ -440,7 +458,9 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
 <audio id="song" src="assets/song.mp3" loop preload="metadata"></audio>
 
 <footer class="foot" id="foot" hidden>
-  <a href="https://github.com/siddharth8232/date-night-planner" target="_blank" rel="noopener noreferrer">View on GitHub</a>
+  <p class="sig__label">Designed &amp; built by</p>
+  <p class="sig__name">Siddharth Gupta</p>
+  <p><a href="https://siddharth8232.github.io/html-portfolio/" target="_blank" rel="noopener noreferrer">Portfolio</a> · <a href="https://github.com/siddharth8232/date-night-planner" target="_blank" rel="noopener noreferrer">GitHub</a></p>
 </footer>
 
 <script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script>
diff --git a/js/night.js b/js/night.js
index c956a1a..4807e67 100644
--- a/js/night.js
+++ b/js/night.js
@@ -33,7 +33,7 @@ const tap = (label, action, cls = "btn btn--ghost btn--small") =>
 const score = (n) => (n ? t.score(n) : "—");
 
 export function renderNight() {
-  const { plan, me } = api.state();
+  const { plan, me, ai } = api.state();
   const night = plan.night;
   if (!night) return;
   const names = { host: plan.people.host.name, guest: plan.people.guest.name };
@@ -46,7 +46,7 @@ export function renderNight() {
   $("journeyStep").textContent = t.step(cur ? stops.findIndex((s) => s.id === cur.id) : stops.length, stops.length);
 
   // A redraw replays the card's animation and shuts the Late menu, so it waits until something on it changes.
-  const key = JSON.stringify([night, stops, names, me]);
+  const key = JSON.stringify([night, stops, names, me, ai]);
   if (key === drawn) return;
   drawn = key;
 
@@ -91,6 +91,8 @@ export function renderNight() {
   $("endNight").hidden = ended || Boolean(cur);
   $("finale").hidden = !ended;
   if (!ended) return;
+  $("creditPeople").textContent = `${names.host} & ${names.guest}`;
+  $("creditAi").hidden = !ai; // a Worker without Catalyst doesn't credit it
   const { rated, winners } = finale(stops, night, me);
   $("winnerLabel").textContent = t.winner;
   $("boardLabel").textContent = t.board;
diff --git a/js/ui.js b/js/ui.js
index 420ac78..a1ff93a 100644
--- a/js/ui.js
+++ b/js/ui.js
@@ -21,7 +21,9 @@ export function show(id) {
   for (const s of SCREENS) $(s).hidden = s !== id;
   const full = id === "ask" || id === "login";
   document.body.classList.toggle("dim", !full);
-  $("foot").hidden = full; // hidden until the first screen, so it never flashes at the top
+  // The signature (Plan 5 spec §3): hidden until the first screen, so it never flashes at the top, and off
+  // her moments: the ask, sign-in and the night (the finale's end credits sign it instead).
+  $("foot").hidden = full || id === "night";
   $("chat").hidden = id !== "plan" && id !== "night"; // the chat sheet peeks under the plan and the night
   if ($("chat").hidden) {
     $("chat").classList.remove("open");
~~~

```bash
awk -v id=t3-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test`
Expected: `ℹ pass 128`, `ℹ fail 0`.

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 36`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add index.html js worker/e2e
git commit -m "The signature footer and the end credits"
```

---

### Task 4: Links and On my way

**Files:**
- Modify: `js/lib.js`, `js/forms.js`, `js/plan.js`, `js/night.js`, `js/config.js`, `index.html`
- Test: `worker/test/page.test.js`, `worker/e2e/page.test.mjs`

- [ ] **Step 1: Add the failing tests**

Unit tests for the route, Google Calendar, the `.ics` file (a name can't add a field) and On my way's
WhatsApp link and date check; a browser test for the plan header's links; and On my way in the first
night test (the WhatsApp link, a bad Maps link refused, and the other phone's Track link):

<!-- patch t4-test -->
~~~diff
diff --git a/worker/e2e/page.test.mjs b/worker/e2e/page.test.mjs
index c4722a6..4e2bcb6 100644
--- a/worker/e2e/page.test.mjs
+++ b/worker/e2e/page.test.mjs
@@ -583,6 +583,22 @@ test("Start the night waits until nothing is pending; Tell shares the plain link
   await host.locator("#startNight:not([disabled])").waitFor();
 });
 
+test("the plan header: the whole route, Google Calendar and an .ics for iPhone", async () => {
+  const links = host.locator("#planLinks a.out");
+  assert.deepEqual(await links.allTextContents(), ["🗺 Route · google.com", "📅 Google Calendar · calendar.google.com"]);
+  const route = new URL(await links.nth(0).getAttribute("href"));
+  assert.deepEqual([route.searchParams.get("origin"), route.searchParams.get("destination")], ["Trattoria, 1 Bleecker St", "Bookshop"]);
+  const calendar = new URL(await links.nth(1).getAttribute("href"));
+  assert.equal(calendar.searchParams.get("dates"), "20270109T190000/20270109T223000");
+  const [download] = await Promise.all([host.waitForEvent("download"), host.getByRole("button", { name: "📅 iPhone Calendar" }).click()]);
+  assert.equal(download.suggestedFilename(), "date-night.ics");
+  const ics = readFileSync(await download.path(), "utf8");
+  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
+  assert.match(ics, /\r\nSUMMARY:Pizza <b>night<\/b>\r\nLOCATION:Trattoria\\, 1 Bleecker St\r\n/);
+  // On my way shows in the header only on the plan's date, and 2027-01-09 isn't today.
+  assert.equal(await host.locator("#planLinks").getByRole("button", { name: "📍 On my way" }).count(), 0);
+});
+
 // ---------- Catalyst (Plan 4), against the fake Codex ----------
 const timeline = (page, name) => page.locator("#planStops .entry", { has: page.locator(".entry__name", { hasText: name }) });
 
@@ -755,11 +771,29 @@ test("the night: the host starts it, her phone follows, and Done and her score s
   const walk = await nightStop(host, "Trattoria").locator(".out").count();
   assert.equal(walk, 1); // the first stop has Maps, and no walk from anywhere
 
+  // Her phone is on the night before he shares, so his Track link has to reach an open night screen.
   await wake(guest);
   await guest.locator("#night").waitFor();
   // Her phone opened the night without a tap, so the song can't start: the button offers it.
   await guest.locator('#mute[aria-label="Play the song"]', { hasText: "🔇" }).waitFor();
 
+  // On my way, on the first stop: WhatsApp to her number, or his Google Maps link for her to follow.
+  await nightStop(host, "Trattoria").getByRole("button", { name: "📍 On my way" }).click();
+  await host.locator("#wayDialog[open]").waitFor();
+  assert.equal(await host.getAttribute("#wayWhatsApp", "href"),
+    "https://wa.me/15550000002?text=On%20my%20way%2C%20sharing%20my%20live%20location%20%F0%9F%93%8D");
+  assert.equal(await host.textContent("#wayWhatsApp"), "Share live location with Ana on WhatsApp");
+  await host.fill('#wayForm [name="mapsShareUrl"]', "https://evil.example/track");
+  await host.click('#wayForm button[type="submit"]');
+  await host.locator('#wayForm [data-field="mapsShareUrl"] .err', { hasText: "Paste a Google Maps share link" }).waitFor();
+  await host.fill('#wayForm [name="mapsShareUrl"]', "https://maps.app.goo.gl/SamLive1");
+  await host.click('#wayForm button[type="submit"]');
+  await host.locator("#wayDialog").waitFor({ state: "hidden" });
+
+  await wake(guest);
+  const track = nightStop(guest, "Trattoria").getByRole("link", { name: "Track Sam live → · maps.app.goo.gl" });
+  assert.equal(await track.getAttribute("href"), "https://maps.app.goo.gl/SamLive1");
+
   await nightStop(host, "Trattoria").getByRole("button", { name: "✓ Done" }).click();
   await nightStop(host, "Trattoria").locator(".stop__by", { hasText: /^✓ done \d{1,2}:\d\d [AP]M · Sam · Undo$/ }).waitFor();
   assert.match(await nightStop(host, "Bookshop").getAttribute("class"), /is-current/);
diff --git a/worker/test/page.test.js b/worker/test/page.test.js
index 2883f3f..fab3810 100644
--- a/worker/test/page.test.js
+++ b/worker/test/page.test.js
@@ -177,6 +177,68 @@ test("the walk: Google Maps walking directions from the stop before, by name and
   assert.deepEqual(Object.fromEntries(url.searchParams), { api: "1", origin: "Trattoria, 1 Bleecker St", destination: "Bookshop & Café", travelmode: "walking" });
 });
 
+const outing = () => ({
+  id: "PLAN1",
+  details: { title: "Pizza, night; ours", date: "2027-01-09", area: "", about: "", walletUrl: "" },
+  stops: [
+    { id: "c", agreed: stop("00:30", "Nightcap"), pending: null }, // after midnight: the next morning
+    { id: "a", agreed: stop("19:00", "Trattoria", { address: "1 Bleecker St" }), pending: null },
+    { id: "x", agreed: null, pending: proposal("host", "add", stop("20:00", "Only proposed")) },
+    { id: "b", agreed: stop("21:00", "Bookshop"), pending: null },
+  ],
+});
+
+test("the route: first stop to last, the ones between as waypoints, agreed stops only", () => {
+  const stops = [stop("19:00", "Trattoria", { address: "1 Bleecker St" }), stop("21:00", "Bookshop"), stop("22:30", "Gelato")];
+  const url = new URL(lib.routeLink(stops));
+  assert.equal(url.origin + url.pathname, "https://www.google.com/maps/dir/");
+  assert.deepEqual(Object.fromEntries(url.searchParams), {
+    api: "1", origin: "Trattoria, 1 Bleecker St", destination: "Gelato", travelmode: "walking", waypoints: "Bookshop",
+  });
+  assert.equal(new URL(lib.routeLink(stops.slice(0, 2))).searchParams.has("waypoints"), false);
+  assert.equal(lib.routeLink(stops.slice(0, 1)), "");
+});
+
+test("Google Calendar: the first agreed stop to the last + 90 min, floating local times", () => {
+  const url = new URL(lib.calendarLink(outing()));
+  assert.equal(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
+  assert.deepEqual(Object.fromEntries(url.searchParams), {
+    action: "TEMPLATE",
+    text: "Pizza, night; ours",
+    dates: "20270109T190000/20270110T020000",
+    location: "Trattoria, 1 Bleecker St",
+    details: "7:00 PM Trattoria, 1 Bleecker St\n9:00 PM Bookshop\n12:30 AM Nightcap",
+  });
+  assert.equal(lib.calendarLink({ ...outing(), stops: [] }), "");
+});
+
+test("the .ics file: one event, escaped as RFC 5545 asks, so a name can't add a field", () => {
+  const plan = outing();
+  plan.stops[1].agreed.name = "Trattoria\r\nATTENDEE:mailto:x@evil.example";
+  const lines = lib.icsFile(plan, Date.parse("2026-12-24T10:00:00Z")).split("\r\n");
+  assert.deepEqual(lines, [
+    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Date Night Planner//EN", "BEGIN:VEVENT",
+    "UID:PLAN1@date-night-planner",
+    "DTSTAMP:20261224T100000Z",
+    "DTSTART:20270109T190000",
+    "DTEND:20270110T020000",
+    "SUMMARY:Pizza\\, night\\; ours",
+    "LOCATION:Trattoria\\nATTENDEE:mailto:x@evil.example\\, 1 Bleecker St",
+    "DESCRIPTION:7:00 PM Trattoria\\nATTENDEE:mailto:x@evil.example\\, 1 Bleecker St\\n9:00 PM Bookshop\\n12:30 AM Nightcap",
+    "END:VEVENT", "END:VCALENDAR", "",
+  ]);
+  assert.equal(lines.some((l) => l.startsWith("ATTENDEE")), false);
+  assert.equal(lib.icsFile({ ...plan, details: { ...plan.details, title: "a\\b" } }, 0).includes("SUMMARY:a\\\\b\r\n"), true);
+});
+
+test("On my way: WhatsApp to the other person's number, and only on the plan's date", () => {
+  assert.equal(lib.waLink("15550000002"), "https://wa.me/15550000002?text=On%20my%20way%2C%20sharing%20my%20live%20location%20%F0%9F%93%8D");
+  const noon = new Date(2027, 0, 9, 12).getTime(); // local time, like the phone's
+  assert.equal(lib.onDate("2027-01-09", noon), true);
+  assert.equal(lib.onDate("2027-01-10", noon), false);
+  assert.equal(lib.fieldText("mapsShareUrl"), "Paste a Google Maps share link (https://maps.app.goo.gl/…)");
+});
+
 test("errorText covers every status the page can get", () => {
   assert.equal(lib.errorText(0), "Couldn't save, check your connection");
   assert.equal(lib.errorText(400, { error: "turnstile" }), "Couldn't check you're human, try again");
~~~

```bash
awk -v id=t4-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm test`
Expected: `ℹ pass 128`, `ℹ fail 4`: `the route: …`, `Google Calendar: …`, `the .ics file: …` and
`On my way: …` (`lib.js` has none of them yet).

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 32`, `ℹ fail 5`: `the plan header: the whole route, Google Calendar and an .ics for iPhone` (no links yet) and `the night: the host starts it, …` (no 📍 On my way on the first stop). The other two `the night: …` tests and `only the host can delete the plan; …` then time out, as in Task 3.

- [ ] **Step 3: Add the links and On my way**

The plan header gets 🗺 Route (two or more agreed stops), 📅 Google Calendar, 📅 iPhone Calendar (an
`.ics` download) and, on the plan's date, 📍 On my way. The night's first stop gets On my way too. Its
sheet opens WhatsApp to the other person and saves a Google Maps live link through `POST /me`:

<!-- patch t4-src -->
~~~diff
diff --git a/index.html b/index.html
index 2751efd..af5fe80 100644
--- a/index.html
+++ b/index.html
@@ -118,6 +118,9 @@ body{background:var(--bg);color:var(--cream);font-family:var(--body);font-size:1
 .entry__about{font-family:var(--romance);font-style:italic;font-size:16px;margin:6px 0 0;white-space:pre-line}
 .entry__notes{margin:6px 0 0;padding-left:0;list-style:none;font-family:var(--romance);font-style:italic;font-size:16px;line-height:1.35}
 .entry__links{display:flex;gap:14px;flex-wrap:wrap;margin:6px 0 0;font-size:12.5px}
+.plan__links{margin:12px 0 0;align-items:center}
+.plan__links:empty{display:none}
+#wayDialog .hint{margin:6px 0 14px}
 .out{color:var(--muted);text-underline-offset:3px}
 .status{display:inline-block;margin:8px 0 0;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;color:var(--go);background:rgba(167,227,180,.1)}
 .status--mine,.status--theirs,.status--approved{color:var(--amber);background:rgba(255,210,122,.16)}
@@ -351,6 +354,7 @@ body:has(#foot[hidden]) .journey{padding-bottom:152px} /* the room the signature
     <p class="eyebrow" id="planMeta"></p>
     <h1 class="display page__title" id="planTitle"></h1>
     <p class="waiting" id="waiting" hidden></p>
+    <p class="entry__links plan__links" id="planLinks"></p>
     <ol class="entries" id="planStops"></ol>
     <p class="empty" id="noStops" hidden>An empty flask. Add the first stop.</p>
     <div class="actions">
@@ -448,6 +452,20 @@ body:has(#foot[hidden]) .journey{padding-bottom:152px} /* the room the signature
   </form>
 </dialog>
 
+<dialog id="wayDialog">
+  <form id="wayForm">
+    <h2 class="display dialog__title">📍 On my way</h2>
+    <p><a class="btn" id="wayWhatsApp" target="_blank" rel="noopener noreferrer"></a></p>
+    <p class="hint">In WhatsApp, tap + → Location → Share live location.</p>
+    <label class="field" data-field="mapsShareUrl"><span>Or paste your Google Maps live link</span><input name="mapsShareUrl" type="url" placeholder="https://maps.app.goo.gl/…"><em class="err"></em></label>
+    <p class="hint">In Google Maps, tap your blue dot → Share location → Copy link.</p>
+    <div class="row">
+      <button class="btn" type="submit">Save</button>
+      <button class="btn btn--ghost" type="button" data-close>Close</button>
+    </div>
+  </form>
+</dialog>
+
 <p id="toast" role="status"></p>
 <button id="mute" type="button" aria-label="Mute the song" hidden>
   <span class="vinyl" aria-hidden="true"><span class="vinyl-hole"></span></span>
diff --git a/js/config.js b/js/config.js
index ef9a112..40d2361 100644
--- a/js/config.js
+++ b/js/config.js
@@ -26,6 +26,13 @@ export const WORDS = {
   noMessages: "No messages yet.",
   startNight: "Start the reaction ▶",
   backToNight: "Back to the night ▶",
+  route: "🗺 Route",
+  gcal: "📅 Google Calendar",
+  ics: "📅 iPhone Calendar",
+  onMyWay: "📍 On my way",
+  track: (name) => `Track ${name} live →`,
+  wayTo: (name) => `Share live location with ${name} on WhatsApp`,
+  wayShared: (name) => `${name} can follow you now.`,
   step: (i, n) => (i < n ? `Tonight · step ${i + 1} of ${n}` : "Tonight · the finale"),
   done: "✓ Done",
   late: "⏱ Late",
diff --git a/js/forms.js b/js/forms.js
index 60ab86d..2aa5f5e 100644
--- a/js/forms.js
+++ b/js/forms.js
@@ -1,5 +1,6 @@
-import { detailsAction, errorText, stopAction } from "./lib.js";
-import { $, clearErrors, fieldError, toast } from "./ui.js";
+import { WORDS } from "./config.js";
+import { detailsAction, errorText, stopAction, waLink } from "./lib.js";
+import { $, clearErrors, el, fieldError, outLink, toast } from "./ui.js";
 
 const BLANK = { time: "19:00", name: "", address: "", notes: [], mapsUrl: "", bookingUrl: "", rate: false };
 const DETAIL_KEYS = ["title", "date", "area", "about", "walletUrl"];
@@ -60,6 +61,41 @@ export function openDetailsForm(api) {
   open(dialog, form);
 }
 
+// 📍 On my way (spec §9): a button that opens the sheet, and the other person's live link if they saved one.
+// api = { state, saveMe: (body) => Promise<{ status, body }> }
+export function wayLinks(api, withButton = true) {
+  const { plan, me } = api.state();
+  const other = plan.people[me === "host" ? "guest" : "host"];
+  return [
+    withButton && el("button", { type: "button", class: "btn btn--ghost btn--small", onclick: () => openWay(api) }, WORDS.onMyWay),
+    other.mapsShareUrl && outLink(other.mapsShareUrl, WORDS.track(other.name)),
+  ].filter(Boolean);
+}
+
+// WhatsApp live location to the other person, or save a Google Maps share link they can follow.
+function openWay(api) {
+  const dialog = $("wayDialog");
+  const form = $("wayForm");
+  const { plan, me } = api.state();
+  const other = plan.people[me === "host" ? "guest" : "host"];
+  $("wayWhatsApp").href = waLink(other.phone);
+  $("wayWhatsApp").textContent = WORDS.wayTo(other.name);
+  form.elements.mapsShareUrl.value = plan.people[me].mapsShareUrl;
+  form.onsubmit = async (e) => {
+    e.preventDefault();
+    clearErrors(form);
+    const button = form.querySelector('button[type="submit"]');
+    button.disabled = true;
+    const r = await api.saveMe({ mapsShareUrl: form.elements.mapsShareUrl.value.trim() });
+    button.disabled = false;
+    if (r.status === 400) return fieldError(form, "mapsShareUrl");
+    if (r.status !== 200 && r.status !== 401 && r.status !== 404) return; // keep the link to try again
+    dialog.close();
+    if (r.status === 200 && form.elements.mapsShareUrl.value.trim()) toast(WORDS.wayShared(other.name));
+  };
+  open(dialog, form);
+}
+
 function open(dialog, form) {
   clearErrors(form);
   dialog.querySelector("[data-close]").onclick = () => dialog.close();
diff --git a/js/lib.js b/js/lib.js
index 665e560..9a5d6c5 100644
--- a/js/lib.js
+++ b/js/lib.js
@@ -1,5 +1,5 @@
 // Pure helpers for the page: no DOM, no fetch, no storage. Tested by worker/test/page.test.js.
-import { entryOf } from "../worker/src/night.js";
+import { entryOf, nightStops } from "../worker/src/night.js";
 import { sortStops } from "../worker/src/rules.js";
 
 // "#p=<plan id>&k=<key>&to=<name>&from=<name>&h=1" → { planId, key, to, from, host, bad }. Ids and keys
@@ -63,6 +63,60 @@ export function walkLink(from, to) {
   return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin: place(from), destination: place(to), travelmode: "walking" })}`;
 }
 
+// The whole route in Google Maps: first stop to last, the ones between as waypoints. "" with under two.
+// ponytail: phone browsers take only 3 waypoints, so a night of 6+ stops drops some; split the route if that bites
+export function routeLink(stops) {
+  if (stops.length < 2) return "";
+  const q = { api: "1", origin: place(stops[0]), destination: place(stops.at(-1)), travelmode: "walking" };
+  if (stops.length > 2) q.waypoints = stops.slice(1, -1).map(place).join("|");
+  return `https://www.google.com/maps/dir/?${new URLSearchParams(q)}`;
+}
+
+// A floating local time for calendars, "20270109T190000". Before 05:00 is the next morning.
+function stamp(date, time, addMinutes = 0) {
+  const [y, mo, d] = date.split("-").map(Number);
+  const [h, m] = time.split(":").map(Number);
+  return new Date(Date.UTC(y, mo - 1, d + (h < 5 ? 1 : 0), h, m + addMinutes)).toISOString().slice(0, 19).replace(/[-:]/g, "");
+}
+const when = (plan, stops) => [stamp(plan.details.date, stops[0].time), stamp(plan.details.date, stops.at(-1).time, 90)];
+const agenda = (stops) => stops.map((s) => `${fmtTime(s.time)} ${place(s)}`).join("\n");
+
+// Google Calendar's ready event (spec §9): the first stop to the last + 90 min. "" with no agreed stop.
+export function calendarLink(plan) {
+  const stops = nightStops(plan);
+  if (!stops.length) return "";
+  const [start, end] = when(plan, stops);
+  const q = { action: "TEMPLATE", text: plan.details.title, dates: `${start}/${end}`, location: place(stops[0]), details: agenda(stops) };
+  return `https://calendar.google.com/calendar/render?${new URLSearchParams(q)}`;
+}
+
+// The same event as an .ics file for iPhone. Text is escaped as RFC 5545 asks, so a name can't add a field.
+// ponytail: lines aren't folded at 75 octets; calendars read long lines, fold them if one doesn't.
+const icsText = (v) => String(v).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n|\r/g, "\\n");
+export function icsFile(plan, now) {
+  const stops = nightStops(plan);
+  const [start, end] = when(plan, stops);
+  return [
+    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Date Night Planner//EN", "BEGIN:VEVENT",
+    `UID:${plan.id}@date-night-planner`,
+    `DTSTAMP:${new Date(now).toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`,
+    `DTSTART:${start}`, `DTEND:${end}`,
+    `SUMMARY:${icsText(plan.details.title)}`,
+    `LOCATION:${icsText(place(stops[0]))}`,
+    `DESCRIPTION:${icsText(agenda(stops))}`,
+    "END:VEVENT", "END:VCALENDAR", "",
+  ].join("\r\n");
+}
+
+// 📍 On my way (spec §9): WhatsApp to the other person, ready to share a live location.
+export const waLink = (phone) => `https://wa.me/${phone}?text=${encodeURIComponent("On my way, sharing my live location 📍")}`;
+
+// Is it the plan's date on this phone? On my way shows in the plan header on the day.
+export function onDate(date, now) {
+  const d = new Date(now);
+  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` === date;
+}
+
 export const STOP_FIELDS = [
   ["time", "Time"], ["name", "Place"], ["address", "Address"], ["notes", "Notes"],
   ["mapsUrl", "Maps link"], ["bookingUrl", "Booking link"], ["rate", "Rating"],
@@ -197,6 +251,7 @@ const FIELD_TEXT = {
   notes: "Up to 4 lines, 300 characters each",
   owner: "Only this site's owner can create plans. Fork the repo to run your own.",
   text: "A message can be up to 1,000 characters",
+  mapsShareUrl: "Paste a Google Maps share link (https://maps.app.goo.gl/…)",
 };
 export const fieldText = (field) => FIELD_TEXT[field] || "Check this";
 
diff --git a/js/night.js b/js/night.js
index 4807e67..9cf3ffb 100644
--- a/js/night.js
+++ b/js/night.js
@@ -2,10 +2,11 @@ import { WORDS as t } from "./config.js";
 import { finale, fmtDate, fmtTime, mapsLink, walkLink } from "./lib.js";
 import { currentStop, entryOf, nightStops } from "../worker/src/night.js";
 import { $, el, outLink } from "./ui.js";
+import { wayLinks } from "./forms.js";
 
 // The night (Plan 5 spec §3): the Worker's shared night, drawn the same on both phones. Every tap is one
 // request, and the screen changes only when the Worker has answered.
-// api = { state: () => ({ plan, me, ai }), night: (action) => Promise<{ status }>, back: () => void }
+// api = { state: () => ({ plan, me, ai }), night: (action) => Promise<{ status }>, back: () => void, saveMe } (forms.js wayLinks)
 let api;
 let drawn = ""; // what the list shows now, so a chat message doesn't redraw it
 
@@ -46,7 +47,7 @@ export function renderNight() {
   $("journeyStep").textContent = t.step(cur ? stops.findIndex((s) => s.id === cur.id) : stops.length, stops.length);
 
   // A redraw replays the card's animation and shuts the Late menu, so it waits until something on it changes.
-  const key = JSON.stringify([night, stops, names, me, ai]);
+  const key = JSON.stringify([night, stops, plan.people, me, ai]); // people: names, and the Track live link
   if (key === drawn) return;
   drawn = key;
 
@@ -79,6 +80,7 @@ export function renderNight() {
         s.notes.map((n) => el("p", { class: "stop__note" }, n)),
         // ponytail: walks from the stop before in the list, even if that one was skipped
         el("p", { class: "entry__links" }, outLink(mapsLink(s), "📍 Maps"), i > 0 && outLink(walkLink(stops[i - 1], s), t.walk)),
+        i === 0 && !ended && el("p", { class: "entry__links" }, wayLinks(api)), // on the way to the first stop
         !ended && el("div", { class: "stop__foot" },
           tap(t.done, { type: "done", stopId: s.id }, "btn btn--small"),
           el("details", { class: "late" },
diff --git a/js/plan.js b/js/plan.js
index 478310a..bfec0c2 100644
--- a/js/plan.js
+++ b/js/plan.js
@@ -1,18 +1,19 @@
 import { call, session } from "./api.js";
 import { WORDS } from "./config.js";
-import { DETAIL_FIELDS, STOP_FIELDS, changes, errorText, fmtDate, fmtTime, mapsLink, parseHash, plainLink, statusLine, tellText } from "./lib.js";
+import { DETAIL_FIELDS, STOP_FIELDS, calendarLink, changes, errorText, fmtDate, fmtTime, icsFile, mapsLink, onDate, parseHash, plainLink, routeLink, statusLine, tellText } from "./lib.js";
 import { nothingPending, sortStops, waitingFor } from "../worker/src/rules.js";
 import { $, el, message, outLink, playSong, share, show, toast } from "./ui.js";
-import { openDetailsForm, openStopForm } from "./forms.js";
+import { openDetailsForm, openStopForm, wayLinks } from "./forms.js";
 import { renderChat, schedule, startChat } from "./chat.js";
 import { renderNight, wireNight } from "./night.js";
+import { nightStops } from "../worker/src/night.js";
 
 let planId = "";
 let token = "";
 let state = null; // { version, plan, me, ai } from GET /api/plans/:id; ai: this Worker has Catalyst
 let gone = false; // the plan was deleted: stop asking for it
 let away = false; // this phone went back to the plan while the night is on
-const api = { state: () => state, act, send, refresh, cards, pause, night, back };
+const api = { state: () => state, act, send, refresh, cards, pause, night, back, saveMe };
 
 export async function startPlan(id) {
   planId = id;
@@ -78,6 +79,14 @@ async function night(action) {
   return r;
 }
 
+// Your Google Maps live link (On my way). 400 is shown by the sheet.
+async function saveMe(body) {
+  const r = await call("POST", `/api/plans/${planId}/me`, { body, token });
+  if (r.status === 200) await refresh();
+  else if (r.status !== 400) fail(r);
+  return r;
+}
+
 // A chat message. 0 and 400 are shown by the chat, which keeps the text to send again.
 async function send(body) {
   const r = await call("POST", `/api/plans/${planId}/messages`, { body, token });
@@ -110,6 +119,13 @@ function render() {
   const names = namesOf(plan);
   $("planTitle").textContent = plan.details.title;
   $("planMeta").textContent = [fmtDate(plan.details.date), plan.details.area].filter(Boolean).join(" · ");
+  const agreed = nightStops(plan);
+  $("planLinks").replaceChildren(...[
+    agreed.length > 1 && outLink(routeLink(agreed), WORDS.route),
+    agreed.length > 0 && outLink(calendarLink(plan), WORDS.gcal),
+    agreed.length > 0 && el("button", { type: "button", class: "linkish", onclick: downloadIcs }, WORDS.ics),
+    ...wayLinks(api, onDate(plan.details.date, Date.now())),
+  ].filter(Boolean));
   const n = waitingFor(plan, me);
   $("waiting").hidden = !n;
   $("waiting").textContent = WORDS.waiting(n);
@@ -247,6 +263,13 @@ function back() {
   schedule();
 }
 
+// The .ics for iPhone Calendar, made on the phone: nothing is sent anywhere.
+function downloadIcs() {
+  const url = URL.createObjectURL(new Blob([icsFile(state.plan, Date.now())], { type: "text/calendar" }));
+  el("a", { href: url, download: "date-night.ics" }).click();
+  setTimeout(() => URL.revokeObjectURL(url), 60_000); // iPhone Safari reads it after its download prompt
+}
+
 async function deletePlan() {
   if (!confirm("Delete this plan for both of you? This can't be undone.")) return;
   $("deletePlan").disabled = true; // a second tap would send a second DELETE, and its 404
~~~

```bash
awk -v id=t4-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test`
Expected: `ℹ pass 132`, `ℹ fail 0`.

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 37`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add index.html js worker/test worker/e2e
git commit -m "Links and On my way: the route, Google Calendar, .ics, WhatsApp live location, Track live"
```

---

### Task 5: The README and the notes

**Files:**
- Modify: `README.md` (rewritten for v2), `docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md`
  (the `/night` route), `docs/superpowers/specs/2026-12-24-plan-5-night-tracker-design.md` (§10 "As
  built"), `vault/Home.md`, `vault/Code Map.md`, `vault/Architecture and Call Flow.md`,
  `vault/Gotchas and Lessons.md`, `vault/Setup and Run.md`, `vault/Refinement Log.md`

- [ ] **Step 1: Rewrite the README**

What it does, running it locally, deploying your own (Cloudflare free plan and GitHub Pages),
Catalyst as an option, making it yours, and the credit:

<!-- patch t5-readme -->
~~~diff
diff --git a/README.md b/README.md
index 821cd46..bbd6140 100644
--- a/README.md
+++ b/README.md
@@ -1,323 +1,126 @@
 # Date Night Planner
 
-A single-file, interactive date invite and itinerary. You fill in the plan, send a
-link, and they get a playful "yes / no" ask, a route of stops that unlock one at a
-time, a 1–5 score at each stop you choose, a scoreboard at the end, and an
-optional **Apple Wallet / Google Wallet ticket** for the evening.
+A shared plan for one evening, made by two people and an AI. One of you starts the plan and sends the
+other a link. You both add and change the stops, and every change waits for the other person's yes. A
+third member, **✨ Catalyst**, reads the chat, suggests places and times, and its ideas need both yeses
+too. On the night, you both track the evening as it happens, and the finale reveals how you each
+scored it.
 
-No build step, no framework, no dependencies: one `index.html` you edit and host
-anywhere, including GitHub Pages for free.
-
-**Good for:** date ideas, food crawls ("find the best dumpling in town"), bar or
-bookshop hops, anniversary surprises, birthday plans, or any outing where the
-plan itself is part of the fun.
+It's a static page (GitHub Pages) and a small Cloudflare Worker, both on free plans. No build step,
+no framework.
 
 ---
 
-## Demo: what they see
-
-1. **The ask.** A headline (personalised with their name if you set one), a short
-   pitch for the evening, and the full plan as a timeline. There's an optional
-   "Last time" card if this is a sequel to an earlier outing.
-2. **Yes / I can't.** "I can't" dodges away three times while "Yes" grows, then
-   gives up and turns into a yes.
-3. **The stops.** A vertical route. Only the current stop is open; the rest are
-   locked until you get there. Each stop has a time, a place, an address, your
-   notes, and a button to move on. Stops marked `rate: true` ask for a 1–5 score
-   before the next one unlocks.
-4. **Going back.** A Back button on every stop, tap any finished stop to reopen
-   it, "Back to the plan" at the top. Scores are kept.
-5. **The finale.** The winner of the night, a scoreboard (including last time's
-   score if you set one), a closing question, and a **Copy my answer** button
-   that puts your pre-written reply on their clipboard so they can paste it back
-   to you.
-6. **Saved progress.** They can close the page mid-evening and pick up where they
-   left off. "Start over" clears it.
-
-Open `index.html` in a browser to see it with placeholder text.
+## What it does
+
+- **The ask.** The person you invite opens their link to a candlelit trattoria scene and a question.
+  "I can't" dodges three times while "Yes" grows, then gives in.
+- **Signing in.** Each of you has your own link. The first time, you type your own phone number;
+  after that the phone stays signed in for 90 days. Nothing is sent by text message.
+- **The plan.** Details and stops, each with a Google Maps link. Either of you proposes an addition,
+  a change or a removal; the other approves or declines it. Nothing changes until both agree.
+- **The chat.** One thread for the two of you and Catalyst, in a sheet at the bottom of the plan.
+- **Catalyst.** It answers when you ask (✨), and also speaks up by itself when something in the
+  plan or the chat calls for it. Its ideas arrive as cards that you both approve. It can be paused,
+  and the planner works without it.
+- **Links.** The whole route in Google Maps, Google Calendar, and an `.ics` file for iPhone Calendar.
+- **📍 On my way.** On the day, share your live location on WhatsApp, or paste a Google Maps live
+  link so the other person can tap **Track <name> live →**.
+- **The night.** Either of you taps **✓ Done**, **⏱ Late** (+10, +20 or +30 min) or **⏭ Skip** at
+  the current stop, and both phones show it. After a Late or a Skip, Catalyst suggests new times or
+  a replacement that's open now, and you both approve it.
+- **The finale.** You each score the stops on your own phone, without seeing the other's scores. The
+  end of the night reveals both, and the stop you both loved most.
 
 ---
 
-## Setup
+## Run it on your computer
+
+You need Node 22 or later and Python 3.
 
 ```sh
-git clone https://github.com/<your-username>/date-night-planner.git
-cd date-night-planner
-python3 -m http.server 8000      # then open http://localhost:8000
-# or: npx serve .
+cd worker
+npm ci
+cp .dev.vars.example .dev.vars      # test values only
+npx wrangler dev --port 8787
 ```
 
-You can also just double-click `index.html`. Progress saving may not work from
-`file://` in some browsers, but everything else will.
-
-The only network request is Google Fonts (Fraunces + Archivo). Offline, the page
-falls back to Georgia / Helvetica.
-
----
-
-## Customise it
-
-Everything you need to change is at the top of the `<script>` in `index.html`:
-the `CONFIG` object and the `STOPS` array. Text fields accept simple HTML:
-`<em>…</em>` highlights a phrase in yellow, `<strong>…</strong>` makes it bold.
-
-### `CONFIG`
-
-| Field | What it does | Example |
-|---|---|---|
-| `toName` | Their name, added to the headline. Blank keeps it generic. | `"[Their name]"` |
-| `eyebrow` | Small label above the headline. | `"Date night · [Theme]"` |
-| `headline` | The big line on the first screen. | `"Let's go find <em>the one</em>."` |
-| `intro` | One or two lines pitching the evening. | `"[The idea.] <strong>[Day] evening.</strong>"` |
-| `dateLine` | Date shown above the stops. | `"[Day, Month DD]"` |
-| `area` | Neighbourhood or city, shown next to the date. | `"[Neighbourhood / city]"` |
-| `lastTime` | Optional earlier round: `{ name, score, note }`. Shows a "Last time" card and adds it to the scoreboard. `null` hides both. | `{ name:"[Place]", score:3, note:"[How it went]" }` |
-| `rateLabel` | Label above the 1–5 buttons. | `"Rate it · 1 to 5"` |
-| `finaleTitle` | Closing question. | `"So. [Day]?"` |
-| `finaleBody` | Line under the closing question. | `"[Time] at [meeting point]. <strong>Say yes.</strong>"` |
-| `answer` | Plain text copied by **Copy my answer**. | `"[Day]. Yes. [Time], [meeting point]."` |
-| `signoff` | Small closing line at the bottom. | `"[A closing line.]"` |
-| `walletUrl` | Link to your Wallet pass. Blank hides the button. See [Apple Wallet pass](#apple-wallet-pass). | `"https://www.pass2u.net/p/[YOUR-PASS-ID]"` |
-| `storageKey` | Where progress is saved in their browser. Change it for each new invite so old progress doesn't carry over. | `"date-night-planner"` |
+In a second terminal, from the repo root:
 
-### `STOPS`
-
-One object per stop, in order. Add or remove as many as you like; the plan, the
-route and the "N stops" heading update themselves.
-
-```js
-{ time:"[7:00 PM] · Stop one",   // small label above the name
-  name:"[Place name]",
-  where:"[Address]",
-  notes:[                         // one paragraph per string
-    "[Why you picked it.]",
-    "[What to try.] <em>[A line to set the bar.]</em>"
-  ],
-  cta:"[On to the next]",         // button text to move on
-  rate:true }                     // optional: ask for a 1–5 score first
+```sh
+python3 -m http.server 8000 --bind 127.0.0.1
 ```
 
-If no stop has `rate: true` and `lastTime` is `null`, the winner and scoreboard
-are hidden and the finale is just your closing question.
+Open <http://localhost:8000>. The New plan form asks for the owner key: use the `OWNER_KEY` from
+`worker/.dev.vars`. On `localhost` the page uses Cloudflare Turnstile's always-pass test key, and
+Catalyst stays hidden, because a local Worker never talks to OpenAI.
 
-### Look and feel
-
-- **Colours:** the `:root` block at the top of the `<style>`: `--navy`
-  (background), `--sun` (accent), `--sky` (secondary accent), `--muted` (body
-  text).
-- **Fonts:** swap the Google Fonts `<link>` and the `--display` / `--body`
-  variables.
-- **Icon:** the steaming-dish `<svg class="mark">` on the first screen. Replace it
-  with any inline SVG or an `<img>`.
-- **Footer link:** the "View on GitHub" link in `<footer class="foot">` points to
-  this template's repo. Point it at your own fork, or delete the footer before you
-  send the invite.
-- **The dodge:** the `excuses` array in the script holds the labels "I can't"
-  cycles through.
-
----
-
-## Deploy on GitHub Pages
-
-1. Push the repo to GitHub.
-2. Go to **Settings → Pages**.
-3. Under **Build and deployment**, set **Source** to *Deploy from a branch*,
-   **Branch** to `main`, folder `/ (root)`, and save.
-4. After a minute your invite is live at
-   `https://<your-username>.github.io/<repo-name>/`.
-
-Or with the GitHub CLI:
+Tests:
 
 ```sh
-gh api -X POST repos/<your-username>/<repo-name>/pages \
-  -f 'source[branch]=main' -f 'source[path]=/'
+cd worker
+npm test          # unit tests
+npm run e2e       # two browsers in Chrome against wrangler dev; ports 8000, 8787 and 8788 must be free
 ```
 
-> **Privacy:** a GitHub Pages site is public to anyone with the link, and on
-> GitHub's free plan the repo has to be public too. Everything in `index.html`
-> (names, meeting points, addresses, notes) can be read by anyone who finds it.
-> Keep it vague, or use a host with password protection if that matters.
-> Unpublish the site when the date is over: **Settings → Pages →
-> Unpublish site**, or `gh api -X DELETE repos/<your-username>/<repo-name>/pages`.
-
-Any other static host works the same way: Netlify, Vercel or Cloudflare Pages.
-Drop in the folder and `index.html` is the entry point.
-
 ---
 
-## Apple Wallet pass
-
-The **Add your ticket to Wallet** button opens whatever URL you put in
-`CONFIG.walletUrl`. That URL must point to a Wallet pass. There are two ways to
-make one.
-
-### Option A: no code, with Pass2U (recommended)
-
-[Pass2U](https://www.pass2u.net) is a web and mobile tool that builds
-**event-ticket passes for both Apple Wallet and Google Wallet** and gives you a
-share link. The link opens a page that offers the right wallet for the phone it's
-opened on, so the template doesn't need to detect the device.
-
-1. **Design a pass.** On pass2u.net (or in the Pass2U Wallet app), create a new
-   pass and pick the **Event Ticket** style. Pass2U's labels change over time, so
-   look for the closest match to each step.
-2. **Set the look.** Background colour, text colour and label colour. To match
-   the template's default theme:
-   - background `#0a2544`, rgb(10, 37, 68)
-   - value text `#ffffff`
-   - labels `#ffd23f`, rgb(255, 210, 63)
-3. **Upload images** (PNG, see [image sizes](#image-sizes)): an **icon** (shown
-   in notifications and on the lock screen) and a **logo** (top-left of the
-   pass).
-4. **Fill in the fields.** A ticket layout that works well:
-
-   | Pass area | Label | Value |
-   |---|---|---|
-   | Logo text | (none) | `[Name of the evening]` |
-   | Header | DATE | `[Day, Month DD]` |
-   | Primary | ADMIT | `[Their name]` |
-   | Secondary | CALL TIME | `[6:00 PM]` |
-   | Secondary | MEET AT | `[Meeting point]` |
-   | Auxiliary | FEATURE | `[The main event]` |
-   | Back of pass | THE PLAN | `[Stop 1 – time]` / `[Stop 2 – time]` / … |
-   | Back of pass | NOTE | `[A short note]` |
-
-   Optional extras: a **barcode/QR** (purely decorative here; put any text in
-   it), a **relevant date** so the pass appears on the lock screen around the
-   start time, and a **location** so it appears when they're near the meeting
-   point.
-5. **Save and share.** Save or issue the pass, then copy its **share link**. It
-   looks like `https://www.pass2u.net/p/[YOUR-PASS-ID]`.
-6. **Paste it into the template:**
-
-   ```js
-   walletUrl: "https://www.pass2u.net/p/[YOUR-PASS-ID]",
+## Deploy your own
+
+1. **Fork this repo** and turn on GitHub Pages for `main` (Settings → Pages).
+2. **Create a Turnstile widget** in the Cloudflare dashboard (Turnstile → Add widget), with your
+   Pages hostname (for example `you.github.io`) and the **Invisible** mode.
+3. **Point the Worker at your page.** In `worker/wrangler.toml`, set `ALLOWED_ORIGIN` to your Pages
+   origin, for example `https://you.github.io`.
+4. **Deploy the Worker** and set its three secrets:
+
+   ```sh
+   cd worker
+   npm ci
+   npx wrangler login
+   npx wrangler deploy
+   (umask 077; openssl rand -base64 32 | tr -d '\n' > ~/.dnp-owner-key)
+   npx wrangler secret put OWNER_KEY < ~/.dnp-owner-key
+   openssl rand -base64 32 | tr -d '\n' | npx wrangler secret put SESSION_SECRET
+   npx wrangler secret put TURNSTILE_SECRET     # paste the widget's secret key
    ```
 
-7. **Test it on a phone.** Open the hosted invite, tap **Add your ticket to
-   Wallet**, and check the pass adds. On iPhone, open the link in Safari, not
-   inside a messaging app's built-in browser.
-
-### Option B: build and sign your own `.pkpass`
-
-Use this if you want full control and already have an
-[Apple Developer Program](https://developer.apple.com/programs/) membership,
-which is required to sign passes. Apple's reference:
-[Wallet Passes](https://developer.apple.com/documentation/walletpasses).
-
-**1. Get a Pass Type ID and certificate**
-
-- In your Apple Developer account, go to **Certificates, Identifiers & Profiles →
-  Identifiers → Pass Type IDs** and register one, e.g.
-  `pass.[com.yourdomain].datenight`.
-- Create a **Pass Type ID certificate** for it, download it, double-click it to
-  add it to Keychain, then export it (certificate + private key) as
-  `Certificates.p12`.
-- Download Apple's **WWDR intermediate certificate (G4)** from
-  [Apple PKI](https://www.apple.com/certificateauthority/).
-
-**2. Make a folder with the pass contents**
-
-```
-ticket.pass/
-  pass.json
-  icon.png    icon@2x.png    icon@3x.png
-  logo.png    logo@2x.png    logo@3x.png
-```
-
-**3. Write `pass.json`** (event ticket, placeholders only):
-
-```json
-{
-  "formatVersion": 1,
-  "passTypeIdentifier": "pass.[com.yourdomain].datenight",
-  "teamIdentifier": "[YOUR_TEAM_ID]",
-  "serialNumber": "[unique-id-001]",
-  "organizationName": "[Your name or project]",
-  "description": "[Ticket for the evening]",
-  "logoText": "[Name of the evening]",
-  "backgroundColor": "rgb(10, 37, 68)",
-  "foregroundColor": "rgb(255, 255, 255)",
-  "labelColor": "rgb(255, 210, 63)",
-  "relevantDate": "[2030-01-01T18:00:00-05:00]",
-  "locations": [{ "latitude": 0.0, "longitude": 0.0, "relevantText": "[You're nearly there]" }],
-  "barcodes": [{ "format": "PKBarcodeFormatQR", "message": "[any text]", "messageEncoding": "iso-8859-1" }],
-  "eventTicket": {
-    "headerFields":    [{ "key": "date",  "label": "DATE",      "value": "[Day, Month DD]" }],
-    "primaryFields":   [{ "key": "admit", "label": "ADMIT",     "value": "[Their name]" }],
-    "secondaryFields": [{ "key": "time",  "label": "CALL TIME", "value": "[6:00 PM]" },
-                        { "key": "meet",  "label": "MEET AT",   "value": "[Meeting point]" }],
-    "auxiliaryFields": [{ "key": "feature", "label": "FEATURE", "value": "[The main event]" }],
-    "backFields":      [{ "key": "plan",  "label": "THE PLAN",  "value": "[Stop 1 – time]\n[Stop 2 – time]" },
-                        { "key": "note",  "label": "NOTE",      "value": "[A short note]" }]
-  }
-}
-```
-
-Required keys: `formatVersion`, `passTypeIdentifier`, `teamIdentifier`,
-`serialNumber`, `organizationName` and `description`, plus one style key
-(`eventTicket` here). Every field needs a unique `key`. `relevantDate`,
-`locations` and `barcodes` are optional. Delete them if you don't need them.
+   Keep the owner key in your password manager: only the person with it can start a plan.
+5. **Point the page at your Worker.** In `js/config.js`, set `API` to the address the deploy printed
+   and `TURNSTILE_SITE_KEY` to the widget's site key. Put the same Worker address in the `connect-src`
+   of the Content-Security-Policy `<meta>` at the top of `index.html`, or the page can't reach it.
+   Commit and push.
 
-**4. Create `manifest.json`**: the SHA-1 hash of every file in the folder.
+Then open your Pages address, start a plan with the owner key, and send the other person their link.
 
-```sh
-cd ticket.pass
-python3 - <<'PY'
-import hashlib, json, os
-files = [f for f in sorted(os.listdir('.')) if f not in ('manifest.json', 'signature') and not f.startswith('.')]
-json.dump({f: hashlib.sha1(open(f, 'rb').read()).hexdigest() for f in files}, open('manifest.json', 'w'), indent=2)
-PY
-```
+### Catalyst (optional)
 
-**5. Sign the manifest**
+Catalyst uses the Codex login of a ChatGPT plan. To turn it on, sign in once and load the login into
+the Worker:
 
 ```sh
-# split the .p12 into a cert and key (OpenSSL 3 may need -legacy)
-openssl pkcs12 -in ../Certificates.p12 -clcerts -nokeys -out ../pass-cert.pem
-openssl pkcs12 -in ../Certificates.p12 -nocerts -out ../pass-key.pem
-openssl x509 -inform der -in ../AppleWWDRCAG4.cer -out ../wwdr.pem
-
-openssl smime -binary -sign \
-  -certfile ../wwdr.pem -signer ../pass-cert.pem -inkey ../pass-key.pem \
-  -in manifest.json -out signature -outform DER
+mkdir -m700 ~/.codex-datenight && CODEX_HOME=~/.codex-datenight codex login
+BASE=https://<your-worker>.workers.dev ORIGIN=https://you.github.io bash worker/scripts/seed-codex.sh
+rm -rf ~/.codex-datenight
 ```
 
-**6. Zip it into a `.pkpass`** (the files go at the top level of the zip, not
-inside a folder):
-
-```sh
-zip -X ../ticket.pkpass pass.json manifest.json signature *.png
-```
+Delete the folder straight away: the Worker refreshes the login itself, and a second copy refreshing
+it too would end it. `CODEX_MODEL` and `CODEX_WEB_SEARCH` in `wrangler.toml` choose the model and
+whether it may look places up. When Catalyst checks, the plan and the last 20 messages go to OpenAI.
 
-Any change to a file means regenerating `manifest.json` and `signature`, then
-zipping again. Never commit the `.p12`, `.pem` key or its password to the repo.
+### Make it yours
 
-**7. Host it and set the URL.** Put `ticket.pkpass` in the repo next to
-`index.html` and set:
+- **The words** are in `js/config.js` (`WORDS`), written as chemistry said romantically. Change them
+  to suit the person you're inviting.
+- **The song** is `assets/song.mp3`, played after the "Yes". Replace it with your own.
 
-```js
-walletUrl: "ticket.pkpass",
-```
-
-Safari only offers "Add to Apple Wallet" if the file is served as
-`application/vnd.apple.pkpass`. Check with
-`curl -sI https://<your-site>/ticket.pkpass | grep -i content-type`. A
-self-signed `.pkpass` is Apple Wallet only. For Google Wallet use Option A, or
-Google's own [Wallet API](https://developers.google.com/wallet).
-
-### Image sizes
-
-Apple sizes are in points. Supply 1×, 2× and 3× files (`icon.png`,
-`icon@2x.png`, `icon@3x.png`). For Pass2U, upload the largest size.
+---
 
-| Image | 1× | 2× | 3× | Notes |
-|---|---|---|---|---|
-| `icon` | 29 × 29 | 58 × 58 | 87 × 87 | Required. Shown in notifications and on the lock screen. |
-| `logo` | up to 160 × 50 | 320 × 100 | 480 × 150 | Top-left of the pass. Narrower usually looks better. |
-| `strip` | 375 × 98 | 750 × 196 | 1125 × 294 | Optional banner behind the primary field. If you use a strip, don't also use a background or thumbnail. |
+## Credits
 
----
+Designed and built by **Siddharth Gupta** ·
+[Portfolio](https://siddharth8232.github.io/html-portfolio/) ·
+[GitHub](https://github.com/siddharth8232/date-night-planner)
 
 ## Licence
 
~~~

```bash
awk -v id=t5-readme '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
git add README.md
git commit -m "README for v2: what it does, run it, deploy your own, Catalyst optional, the credit"
```

- [ ] **Step 2: Update the notes**

<!-- patch t5-notes -->
~~~diff
diff --git a/docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md b/docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md
index 657bc86..9a6dd95 100644
--- a/docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md
+++ b/docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md
@@ -241,13 +241,15 @@ cross-site request forgery doesn't apply.
 | `POST /api/plans/:id/me` | session | `{mapsShareUrl}` → `{version}` (a personal setting, no approval) |
 | `POST /api/plans/:id/messages` | session | `{text, ask: boolean}` → `{version}` (`ask` = the ✨ button or text starting with `@Catalyst`) |
 | `POST /api/plans/:id/catalyst` | session | `{pauseMinutes: 60}` or `{pauseMinutes: 0}` (resume) → `{version}` |
+| `POST /api/plans/:id/night` | session | `{type, stopId?, minutes?, score?}` → `{version}` · `400` · `409` (Plan 5 spec §2) |
 | `DELETE /api/plans/:id` | host session or owner | Wipes the PlanDO storage → `204` |
 | `PUT /api/admin/codex` | owner | `{access_token, refresh_token, account_id}` → `204` |
 | `GET /api/admin/codex` | owner | `{loaded, expiresAt, lastRefreshAt, lastError}`. Never token values. |
 
 The plan returned to members includes both phone numbers, which the WhatsApp link needs.
 
-`/messages` is built (Plan 3); `/catalyst` and `/api/admin/codex` are built (Plan 4, see §8 "As built").
+`/messages` is built (Plan 3); `/catalyst` and `/api/admin/codex` are built (Plan 4, see §8 "As built");
+`/night` is built (Plan 5).
 
 **Error bodies.** Every error is JSON:
 
diff --git a/docs/superpowers/specs/2026-12-24-plan-5-night-tracker-design.md b/docs/superpowers/specs/2026-12-24-plan-5-night-tracker-design.md
index 49715f9..01058ea 100644
--- a/docs/superpowers/specs/2026-12-24-plan-5-night-tracker-design.md
+++ b/docs/superpowers/specs/2026-12-24-plan-5-night-tracker-design.md
@@ -243,3 +243,32 @@ The pure link and `.ics` builders go in `js/lib.js`, next to the other pure help
 - **The finale's Restart:** replaced by Start over (`reset`), which clears the night for both.
 - **The v2 spec's Catalyst triggers (section 8):** `late` and `skip` are added, with a cue as the
   trigger reason.
+
+## 10. As built (Plan 5)
+
+These details were settled while building it, and win over the text above:
+
+- **A stop's entry** is `{status, at, by, late, lateAt, lateBy}`: the banner names who tapped Late and
+  when. Undo clears `status` and keeps `late`.
+- **Every refused tap is `409 changed`,** including Start while a change waits or with no agreed stop,
+  and any tap after the end. The page refreshes on `200` and `409` alike, with no toast. While a change
+  waits, the Start button is disabled with the existing hint, so Start is rarely refused.
+- **The score row stays** on a done, rated stop until the end, with your score lit; a new tap replaces
+  it. "Ana scored it ✓" shows under it.
+- **The credit on the finale:** the end credits carry the Portfolio · GitHub links, and the footer
+  stays hidden on the whole night screen, the finale included, so the signature shows once.
+- **Walk** goes from the stop before in the list, even one that was skipped, by name and address at
+  both ends, because an address can be empty.
+- **The night's words** read "✓ done 9:12 PM · Sam", "⏱ Late" and "+10 / +20 / +30 min", and the
+  current stop also has its 📍 Maps link. "End the night ✨" and "Start over" are fixed text in
+  `index.html`, like every other fixed string; `WORDS` holds only what the code sets.
+- **A failed tap** shows the page's usual error texts (`errorText`), for example "Couldn't save, check
+  your connection".
+- **The night's order** is by agreed time (`nightStops` in `worker/src/night.js`), not `sortStops`: a
+  pending time change moves a stop on the night only once both approve it.
+- **The signature also shows on the links and message screens**, besides the plan and the forms:
+  only the ask, sign-in and the night are hers.
+- **The finale counts only stops that are done.** Undo keeps the scores, so a stop that was done,
+  scored, undone and then skipped keeps them on the Worker, but it isn't on the board and can't win.
+- **Catalyst's input** gives each stop `night: {status: "done" | "skipped" | "to come", minutesLate}`
+  while the night is on. A check that has to run again keeps the cue for that run.
diff --git a/vault/Architecture and Call Flow.md b/vault/Architecture and Call Flow.md
index 190449f..d7d76b8 100644
--- a/vault/Architecture and Call Flow.md	
+++ b/vault/Architecture and Call Flow.md	
@@ -27,5 +27,8 @@ phone browser ─▶ GitHub Pages (index.html + app.js, no secrets)
   the same `clientId` is a no-op), the version goes up → the other phone's next poll shows it.
 - **Sync:** the chat sheet (`js/chat.js`) polls `GET ?since=` every 3 s while open, every 30 s while
   closed, and not at all while the page is hidden.
-- **Night:** "Start the reaction ▶" (once nothing is pending) → v1's journey from the agreed stops, with
-  progress saved in localStorage.
+- **Night:** "Start the reaction ▶" (once nothing is pending) → `POST /api/plans/:id/night {type:"start"}`
+  → `plan.night` on the Worker → both phones open the night screen at their next poll (30 s, 3 s with
+  the chat open; 5 s once on the night). Done / Late / Skip / Undo / scores are taps on the same route, with no approval. Late and Skip
+  set Catalyst's cue and wake it; its fixes are proposals that need both people. Until End, each phone
+  gets only its own scores (`nightFor` in `worker/src/night.js`).
diff --git a/vault/Code Map.md b/vault/Code Map.md
index d306a04..ba0f6f8 100644
--- a/vault/Code Map.md	
+++ b/vault/Code Map.md	
@@ -7,7 +7,7 @@ tags: [code]
 - `index.html` (570 lines): CSS tokens at the top; sections: the ask, the journey (stops), the finale;
   the script starts with `CONFIG` and `STOPS` (edited by hand), then save/load (`window.storage` →
   `localStorage`), render, rating, finale, the "I can't" dodge, reset and restore.
-- `README.md`: v1 setup, GitHub Pages deploy, Wallet pass guide.
+- `README.md`: v1 setup, GitHub Pages deploy, Wallet pass guide (rewritten for v2 in Plan 5).
 
 ## Planned (v2, spec §12)
 | Path | What changes there |
@@ -15,19 +15,20 @@ tags: [code]
 | `index.html` | markup + the trattoria CSS, the scene, every screen's section, the chat sheet, the dialogs, the CSP `<meta>` |
 | `css/scene.css` | the earlier invite's scene (window, Vespa, lights, table), the Now Playing pill, `body.dim` |
 | `app.js` | picks the screen from the link and the saved session |
-| `js/lib.js` | pure helpers: links, times, status lines, error texts, night scores (`page.test.js`) |
+| `js/lib.js` | pure helpers: links (Maps, walk, route, Google Calendar, `.ics`, WhatsApp), times, status lines, error texts, the finale board (`page.test.js`) |
 | `js/config.js` | the `API` URL, the Turnstile site key, `WORDS` (the one chemistry word set) |
 | `js/api.js`, `js/ui.js` | the fetch wrapper and session storage; DOM helpers, share, the song |
 | `js/newplan.js`, `ask.js`, `login.js` | New plan, the ask, sign-in |
-| `js/plan.js`, `forms.js` | the plan screen (candle timeline), approvals; the stop and details forms |
+| `js/plan.js`, `forms.js` | the plan screen (candle timeline), approvals, the header's links; the stop and details forms, the On my way sheet |
 | `js/chat.js` | the chat sheet: peek and open, send (one at a time, `clientId`), unread dot, the poll timer; Catalyst's bar, chips, ✨ and the ChatGPT link |
-| `js/night.js` | the night (v1's journey), saved under `dnp:<plan id>:night` |
+| `js/night.js` | the night screen and finale, drawn from the Worker's shared night; Done / Late / Skip / Undo / scores are one request each |
 | `worker/e2e/page.test.mjs` | browser test: Chrome drives the host and the guest |
 | `worker/src/index.js` | routes and request steps (log, IP block, rate limit, Origin, body checks, auth) |
 | `worker/src/plan.js` | PlanDO: storage, actions, messages, Catalyst alarm |
 | `worker/src/keeper.js` | KeeperDO: the Codex login; refreshes it inside `blockConcurrencyWhile` |
 | `worker/src/codex.js` | the Codex request (SSE) and the OAuth refresh; locally only the fake at 127.0.0.1:8788 |
 | `worker/src/rules.js` | pure proposal and approval logic |
+| `worker/src/night.js` | pure night rules (`applyNight`), the current stop, and `nightFor` (hides the other person's scores until the end); the page imports it too |
 | `worker/src/messages.js` | no I/O: add a chat message once per `clientId`, keep the last 500 |
 | `worker/src/catalyst.js` | no I/O: when a check runs (caps, pause, busy), the input, the reply checks |
 | `worker/src/phone.js` | pure phone-number normalising and matching |
diff --git a/vault/Gotchas and Lessons.md b/vault/Gotchas and Lessons.md
index 1235989..9f06a3a 100644
--- a/vault/Gotchas and Lessons.md	
+++ b/vault/Gotchas and Lessons.md	
@@ -50,3 +50,7 @@ Known before any code; they come from other projects and platform rules.
 - **A Durable Object keeps the old code for a while after a deploy.** A check 10 s after deploying ran
   the previous version; wait about a minute before testing a change that runs in a DO.
 - **Cloudflare's bot check refuses Python's default user agent** (`error code: 1010`): send one, as curl does.
+- **The footer is the page's bottom room.** `.foot` carries the 152 px that keeps the last stop clear of
+  the chat sheet. Hiding it on the night put the last stop's Skip under the composer, until
+  `body:has(#foot[hidden]) .journey` got the same padding (found by the Plan 5 browser test).
+- **`currentStop()` builds new objects,** so compare stops by `id`, never with `===` or `indexOf`.
diff --git a/vault/Home.md b/vault/Home.md
index f7bc210..2df666e 100644
--- a/vault/Home.md
+++ b/vault/Home.md
@@ -29,13 +29,17 @@ Notes for building, running and fixing the date planner. Repo: `siddharth8232/da
   proposals needing both of you, and the Ask in ChatGPT link. `npm test` gives 111/111,
   `npm run e2e` 34/34 and `attack.sh` 57/57. Next: the owner loads the Codex login on the live
   Worker (Plan 4 Task 5), then Plan 5 (On my way, links, README).
+- **Plan 5, the shared night, built locally:** Done / Late / Skip on both phones, private scores
+  revealed at the finale, Catalyst's suggestions after Late or Skip, the signature footer and end
+  credits, the route and calendar links, On my way, and the v2 README. `npm test` gives 132/132,
+  `npm run e2e` 37/37 and `attack.sh` 70/70. Next: the owner's steps (Plan 5 Task 6).
 
 ## 30-second model
 Two people (host and guest) plan one date together on a static page. Every change is a proposal the
 others approve. An AI member, **✨ Catalyst**, reads the shared chat and proposes changes too, which
 need a yes from both. The plan lives in a Cloudflare Worker (one Durable Object per plan). The AI runs
-on the owner's $20 ChatGPT/Codex login. On the night, the page becomes v1's step-by-step evening,
-with "Scenes from an Italian Restaurant" playing.
+on the owner's $20 ChatGPT/Codex login. On the night, both phones track the same evening (Done, Late,
+Skip), with "Scenes from an Italian Restaurant" playing, and the finale reveals both people's scores.
 
 ## Map of content
 - **Start here:** [[Project Overview]] · [[Setup and Run]]
diff --git a/vault/Refinement Log.md b/vault/Refinement Log.md
index 3a3642d..e9bbbd1 100644
--- a/vault/Refinement Log.md	
+++ b/vault/Refinement Log.md	
@@ -111,6 +111,7 @@ Newest first.
 - [x] Plan 3: the redesign, people chat, the messages endpoint (with `clientId`), theme removal
 - [x] Plan 4: Catalyst, built and tested locally
 - [x] Load the Codex login on the live Worker; spikes S1 and S3 (Plan 4 Task 5)
-- [ ] Plan 5: the shared night tracker (D23–D25), the credit (D26), On my way, route and calendar links, README, two-phone walkthrough
+- [x] Plan 5: the shared night tracker (D23–D25), the credit (D26), On my way, route and calendar links, README, built and tested locally
+- [ ] Plan 5 Task 6: redeploy, live checks, publish to Pages, the two-phone walkthrough
 - [x] Plan 2: the page, built and tested locally
 - [x] Create the `siddharth8232/date-night-planner` repo, push, and turn on Pages (Plan 2 Task 7)
diff --git a/vault/Setup and Run.md b/vault/Setup and Run.md
index 1e46fe7..28d28d2 100644
--- a/vault/Setup and Run.md	
+++ b/vault/Setup and Run.md	
@@ -24,7 +24,7 @@ python3 -m http.server 8000     # open http://localhost:8000
   The first run gave 26 of 27; only the flood failed, and it's now local-only, so a live run has 27 (one more since: a preflight from a foreign Origin).
 - **Redeploy before go-live:** the deployed Worker predates Plan 3's review fixes (D20).
 - **Catalyst:** after Plan 4, redeploy and load the Codex login (Plan 4 Task 5). The live checks
-  then number 36.
+  then number 36, and 37 after Plan 5 (a night tap with no session).
 - **No going back past this deploy:** it carries Durable Object migration v2 (it adds KeeperDO), so
   `wrangler rollback` to a version from before it may be refused. Fix forward instead.
 
~~~

```bash
awk -v id=t5-notes '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-5-night-tracker.md | git apply --whitespace=nowarn
```

- [ ] **Step 3: Check and commit**

Run: `git diff --stat`
Expected: the 2 specs and 6 notes files, and nothing else.

```bash
git add docs vault
git commit -m "Notes: Plan 5 built (the shared night), the spec's As built list, the /night route"
```

---

### Task 6: 👤 The owner's steps

These run on the owner's Mac, with the owner, after Tasks 1–5 are reviewed. No agent runs them
without the owner's go: they deploy and publish.

- [ ] **Step 1: Redeploy and run the live checks**

```bash
cd worker && npm test && npx wrangler deploy
```

Expected: tests `ℹ fail 0`; the deploy succeeds with no new migration (Plan 5 adds no Durable Object
class). Wait about a minute, because a Durable Object keeps the old code for a while after a deploy.
Then, from the repo root:

```bash
MODE=live BASE=https://date-night.date-night-worker.workers.dev ORIGIN=https://siddharth8232.github.io \
  OWNER="$(cat ~/.dnp-owner-key)" bash worker/test/attack.sh | grep -E '^FAIL|passed'
```

Expected: `== 37 passed, 0 failed`. Each live run uses 2 of the 5 wrong owner keys an IP gets per
hour, so run it at most twice an hour.

- [ ] **Step 2: Publish to GitHub Pages**

The public `main` is one commit per release on top of the `publish` branch, under the project's
neutral author, with the tree of `v2`. First check the tree has no email address or phone number but
the project's own, the commit trailers in Plan 1, the `evil.example` test values and the `+1 555`
test numbers:

```bash
git grep -n -I -E '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}' v2 -- . ':!worker/package-lock.json' | grep -v -E 'noreply@(date-night-planner\.invalid|anthropic\.com)|@evil\.example'
git grep -n -I -E '\+?[0-9]{1,3}[ .-]?\(?[0-9]{3}\)?[ .-][0-9]{3}[ .-][0-9]{4}' v2 -- . ':!worker/package-lock.json' | grep -v -E '555[ .-]'
```

Expected: no output from either. Then:

```bash
export GIT_AUTHOR_NAME="Date Night Planner" GIT_AUTHOR_EMAIL=noreply@date-night-planner.invalid
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
git branch -f publish "$(git commit-tree 'v2^{tree}' -p publish -m 'The shared night: Done, Late, Skip on both phones, private scores, links, On my way, README')"
GH_TOKEN=$(gh auth token --user siddharth8232) git -c credential.helper= \
  -c 'credential.helper=!f() { echo username=x-access-token; echo "password=$GH_TOKEN"; }; f' \
  push https://github.com/siddharth8232/date-night-planner.git publish:main
```

Expected: the push moves `main` forward by one commit. After a minute or two:

```bash
curl -s https://siddharth8232.github.io/date-night-planner/ | grep -c 'Siddharth Gupta'
```

Expected: `3` (the author meta, the footer and the credits).

- [ ] **Step 3: The two-phone walkthrough**

On the live page, with two phones (or one phone and a laptop), in a test plan dated **today**:

1. Start a plan with the owner key; open the guest link on the second phone, say Yes, sign in.
2. Add three stops, one with Rate it on, and approve them on the other phone.
3. The plan header shows 🗺 Route, 📅 Google Calendar, 📅 iPhone Calendar and 📍 On my way. Route
   opens Google Maps with every stop; the `.ics` adds the evening to the phone's calendar.
4. 📍 On my way → **Share live location … on WhatsApp** opens a chat with the other person. Paste a
   Google Maps live link and Save: the other phone shows **Track <name> live →**.
5. Start the reaction on phone A. Expected: phone B switches to the night at its next poll: within 30 s, or 3 s with its chat open.
6. On B, ⏱ Late → +20. Expected: A shows "⏱ Running 20 min behind · <B's name>, <time>", and within
   about 30 s Catalyst posts a suggestion with a card in the chat. Approve it on both phones: the
   later stops' times move.
7. ✓ Done on A, then score it on A. Expected: B shows "<A's name> scored it ✓" but not the score.
   Undo on B and Done again works.
8. ⏭ Skip the next stop on B. Expected: struck through on both, and Catalyst suggests a replacement.
9. Finish the last stop, then End the night. Expected: both phones show the finale with both scores,
   the stop you both loved most, and the end credits (Planned by · Organised by ✨ Catalyst ·
   Designed & built by Siddharth Gupta, with Portfolio · GitHub). No footer under them.
10. Start over → OK. Expected: both phones go back to the plan, with the night cleared.
11. Delete the test plan.

Each step that fails becomes a fix before the real date.

- [ ] **Step 4: Check the live logs**

Cloudflare dashboard → Workers & Pages → `date-night` → Observability → Events, the last hour. Search
for `Bearer`, `Owner ` and the digits of both phone numbers.

Expected: no matches in our `"at":"start"` / `"at":"end"` lines.

---

## After Plan 5

- `npm test` 132/132, `npm run e2e` 37/37, `attack.sh` 70/70 (live 37).
- Phones that used Plan 2's night keep an old `dnp:<plan id>:night` entry in `localStorage`. Nothing
  reads it; it goes when the browser's site data is cleared.
