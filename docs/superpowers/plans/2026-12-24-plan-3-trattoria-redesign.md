# Date Night Planner v2, Plan 3: The Trattoria Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the page the candlelit trattoria look of the owner's earlier invite, one chemistry word
set said romantically, names in the links, and a chat sheet under the itinerary where the two people
talk. The server gets `POST /api/plans/:id/messages` and loses the `theme` field. Everything runs and is
tested locally.

**Architecture:**
- Restyle in place. Every element ID and class the code and tests use stays. `index.html` gets a new
  `<style>`, the scene markup and the chat sheet; `css/scene.css` is the earlier invite's scene. The
  screens' logic in `js/` keeps working; only their words and a few elements change.
- `js/config.js` holds one `WORDS` set. Links carry the display names (`to`, `from`) as page-only
  hints, so the opening and sign-in can greet by name before anyone signs in.
- `js/chat.js` owns the sheet: peek and open, sending one message at a time with a `clientId`, the
  unread dot, and the plan's poll timer (3 s open, 30 s closed, none while hidden). `js/plan.js` hands
  it `{ state, act, send, refresh }`.
- On the server, `worker/src/messages.js` (pure) adds a message once per `clientId` and keeps the last
  500; `PlanDO.post()` saves it and bumps the version.

**Tech Stack:** HTML, CSS, JavaScript ES modules (no build step), Cloudflare Workers + Durable Objects
(`wrangler dev`), `node --test`, `playwright-core` 1.66 with the installed Google Chrome, bash + curl
for `attack.sh`.

**Spec:** `docs/superpowers/specs/2026-12-24-trattoria-redesign-design.md` (all of it). It amends
`docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md`; its §9 lists what it replaces. The
approved mockups are in `docs/superpowers/specs/mockups-2026-12-24/`. Personal project.

---

## Where this plan sits

| Plan | Builds | State |
|---|---|---|
| 1 | Spikes and the Worker API | Local part done; the owner's steps (Cloudflare, Codex, deploy) are left |
| 2 | The page: New plan, ask, sign-in, plan and approvals, Tell, night | Built locally; Task 7 (go live) waits for the deploy and the owner's OK |
| **3 (this file)** | The trattoria look, one word set, names in links, the chat sheet with people chat, `POST /messages`, theme removal | |
| 4 | Catalyst, On my way, route and calendar links, README, two-phone walkthrough | After the Codex login and spikes S1/S3 |

## Before you start

- Work on branch `v2` in `~/Documents/date-night-planner`, at `d5e0a01` or later. `cd worker && npm test`
  passes 71 and `npm run e2e` passes 19.
- `worker/.dev.vars` exists (`cp worker/.dev.vars.example worker/.dev.vars`). The tests read
  `OWNER_KEY` from it.
- Google Chrome is installed in `/Applications`.
- Ports **8000** and **8787** are free (the browser test starts its own servers there and refuses to
  run if something answers), and **8788** is free for `attack.sh`'s Worker.
- Internet access: the page loads Google Fonts and Turnstile.
- **Every code change in this plan is a patch that was tested exactly as written.** Apply it with the
  `awk … | git apply` command its step gives, from the repo root. The command pulls the patch out of
  this file between its `<!-- patch … -->` marker and the closing `~~~`, so nothing is retyped. If a
  patch doesn't apply, stop and report it; don't edit it by hand.
- Nothing is pushed. Commit on `v2` only.

## How the page changes

- **The look** (spec §2–3): the scene (window, Vespa, string lights, the table) fills the opening and
  sign-in. Every other screen adds `body.dim`, which blurs and darkens the same room behind glass
  cards. The plan is a candle timeline. The Now Playing pill is the old mute button (`#mute`).
- **The words** (spec §4): `WORDS` in `js/config.js`. Buttons that change the plan stay plain.
- **Links** (decision D19): guest `#p=<plan>&k=<key>&to=<guest>&from=<host>`, host
  `#p=<plan>&k=<key>&to=<host>&h=1`. Names are cut to 40 characters. Old links with `t=` still open.
- **The chat sheet** (spec §5): `#chat` under the plan and the night. Tapping the peek or the handle
  opens it without the keyboard; focusing the input opens it with the keyboard. Escape, a drag down
  or a tap outside closes it. Enter sends, Shift+Enter adds a line.
- **The server** (spec §6): `POST /api/plans/:id/messages` with `{ text, clientId }` → `{ version }`.
  `text` is 1–1,000 characters with control characters removed and line breaks kept; `clientId` is
  8–40 of `A–Z a–z 0–9 _ -`. The same `clientId` from the same person is stored once. `theme` is gone
  from plan creation; a create that still sends it works and the field is ignored.

## File structure

| Path | Change |
|---|---|
| `worker/src/messages.js` | **New.** Pure: add a message once per sender and `clientId`, keep the last 500, bump the version |
| `worker/src/validate.js` | `theme()` → `message()` |
| `worker/src/plan.js` | `PlanDO.post()` |
| `worker/src/index.js` | The `messages` route; create no longer reads `theme` |
| `worker/test/messages.test.js` | **New.** Unit tests for `messages.js` |
| `worker/test/validate.test.js` | Names without a theme; the message checks |
| `worker/test/attack.sh` | Message checks and a flood check |
| `js/config.js` | `THEMES`/`themeOf` → `WORDS` |
| `js/lib.js` | `parseHash` and `planLinks` carry names; `clientId()`, `unread()` |
| `js/ask.js`, `js/login.js`, `js/newplan.js`, `js/plan.js`, `js/night.js` | The new words; no theme |
| `js/ui.js` | `body.dim`, the Now Playing pill, the sheet shown only on the plan and the night |
| `js/chat.js` | **New.** The chat sheet |
| `css/scene.css` | **New.** The earlier invite's scene |
| `index.html` | The trattoria `<style>`, the scene, the pill, the paired form fields, the chat sheet |
| `worker/test/page.test.js`, `worker/e2e/page.test.mjs` | Follow the words; overlap, dim and chat checks |
| `vault/*.md` | Code Map, Home, call flow, decision D19, gotchas, Refinement Log |

---

### Task 1: The messages endpoint, and no more theme on the server

**Files:**
- Create: `worker/src/messages.js`, `worker/test/messages.test.js`
- Modify: `worker/src/validate.js`, `worker/src/plan.js`, `worker/src/index.js`
- Test: `worker/test/validate.test.js`, `worker/test/attack.sh`

- [ ] **Step 1: Add the failing tests**

This adds `worker/test/messages.test.js`, changes the validation tests, and adds the message and flood
checks to `attack.sh`:

<!-- patch t1-test -->
~~~diff
diff --git a/worker/test/attack.sh b/worker/test/attack.sh
index 4f420b0..31f78aa 100644
--- a/worker/test/attack.sh
+++ b/worker/test/attack.sh
@@ -45,6 +45,7 @@ check() { # check NAME WANT GOT
 field() { python3 -I -c 'import json, sys; d = json.load(open(sys.argv[1])); print(eval(sys.argv[2]))' "$TMP/body" "$1"; }
 rid() { python3 -I -c 'import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(16)).decode().rstrip("="))'; }
 
+# PLAN_BODY still sends the old "theme" field: the server must ignore it.
 PLAN_BODY='{"theme":"chemistry","details":{"title":"Experiment no. 1","date":"2027-01-09","area":"Dupont Circle","about":"She is a chemistry researcher"},"host":{"name":"Host","phone":"+1 202 555 0100"},"guest":{"name":"Guest","phone":"+1 202 555 0111"}}'
 STOP='{"time":"19:00","name":"<img src=x onerror=alert(1)>","address":"1 Trattoria St"}'
 
@@ -80,6 +81,19 @@ check "token with an edited role → 401" 401 "$(call GET "/api/plans/$PLAN" ''
 BIG=$(python3 -I -c 'print("{\"x\":\"" + "a" * 40000 + "\"}")')
 check "body over 32 KB → 413" 413 "$(call POST "/api/plans/$PLAN/actions" "$BIG" "Bearer $HOST")"
 
+echo "== messages"
+MSG='{"text":"<img src=x onerror=alert(1)>","clientId":"attack-msg-1"}'
+check "message with no session → 401" 401 "$(call POST "/api/plans/$PLAN/messages" "$MSG")"
+LONG=$(python3 -I -c 'print("{\"text\":\"" + "x" * 1001 + "\",\"clientId\":\"attack-msg-2\"}")')
+check "message of 1,001 characters → 400" 400 "$(call POST "/api/plans/$PLAN/messages" "$LONG" "Bearer $HOST")"
+check "message without a clientId → 400" 400 "$(call POST "/api/plans/$PLAN/messages" '{"text":"hi"}' "Bearer $HOST")"
+check "host sends a message → 200" 200 "$(call POST "/api/plans/$PLAN/messages" "$MSG" "Bearer $HOST")"
+check "the same message retried → 200" 200 "$(call POST "/api/plans/$PLAN/messages" "$MSG" "Bearer $HOST")"
+call GET "/api/plans/$PLAN" '' "Bearer $HOST" > /dev/null
+check "…stored once" 1 "$(field 'len(d["plan"]["messages"])')"
+check "…as plain text, sent by the host" 'host <img src=x onerror=alert(1)>' "$(field 'd["plan"]["messages"][0]["by"] + " " + d["plan"]["messages"][0]["text"]')"
+check "…and the old theme field was ignored" False "$(field '"theme" in d["plan"]')"
+
 echo "== login"
 if [ "$MODE" = live ]; then
   check "fake Turnstile token → 400" 400 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
@@ -132,5 +146,13 @@ if [ "$MODE" != live ]; then
   check "right owner key after 5 wrong → 429" 429 "$(call POST /api/plans "$PLAN_BODY" "Owner $OWNER")"
 fi
 
+echo "== flood (last: it uses up this IP's 120 requests a minute)"
+got=""
+for i in $(seq 1 130); do
+  got=$(call GET "/api/plans/$(rid)" '' "Bearer $HOST")
+  [ "$got" = 429 ] && break
+done
+check "over 120 requests in a minute → 429" 429 "$got"
+
 echo "== $pass passed, $fail failed"
 [ "$fail" -eq 0 ]
diff --git a/worker/test/messages.test.js b/worker/test/messages.test.js
new file mode 100644
index 0000000..f23a472
--- /dev/null
+++ b/worker/test/messages.test.js
@@ -0,0 +1,32 @@
+import { test } from "node:test";
+import assert from "node:assert/strict";
+import { MAX_MESSAGES, addMessage } from "../src/messages.js";
+
+let n = 0;
+const opts = { now: 1000, newId: () => `m${++n}` };
+const plan = () => ({ version: 1, messages: [] });
+
+test("a message is stored with who sent it, and the version goes up", () => {
+  const p = plan();
+  assert.equal(addMessage(p, "host", { text: "Gelato after?", clientId: "abcdefgh" }, opts), true);
+  assert.deepEqual(p.messages, [{ id: "m1", by: "host", text: "Gelato after?", at: 1000, proposalIds: [], clientId: "abcdefgh" }]);
+  assert.equal(p.version, 2);
+});
+
+test("a retry with the same clientId adds nothing; the other person's same clientId is a new message", () => {
+  const p = plan();
+  addMessage(p, "host", { text: "hi", clientId: "abcdefgh" }, opts);
+  assert.equal(addMessage(p, "host", { text: "hi", clientId: "abcdefgh" }, opts), false);
+  assert.equal(p.messages.length, 1);
+  assert.equal(p.version, 2);
+  assert.equal(addMessage(p, "guest", { text: "hi", clientId: "abcdefgh" }, opts), true);
+  assert.equal(p.messages.length, 2);
+});
+
+test(`only the last ${MAX_MESSAGES} are kept`, () => {
+  const p = plan();
+  for (let i = 0; i <= MAX_MESSAGES; i++) addMessage(p, "guest", { text: `#${i}`, clientId: `client-${i}` }, opts);
+  assert.equal(p.messages.length, MAX_MESSAGES);
+  assert.equal(p.messages[0].text, "#1");
+  assert.equal(p.messages.at(-1).text, `#${MAX_MESSAGES}`);
+});
diff --git a/worker/test/validate.test.js b/worker/test/validate.test.js
index 041d1de..1c97688 100644
--- a/worker/test/validate.test.js
+++ b/worker/test/validate.test.js
@@ -62,12 +62,21 @@ test("details needs a title and a YYYY-MM-DD date", () => {
   assert.throws(() => v.details({ date: "2027-01-09" }), { field: "title" });
 });
 
-test("theme and names", () => {
-  assert.equal(v.theme("chemistry"), "chemistry");
-  assert.throws(() => v.theme("neon"), { field: "theme" });
+test("names", () => {
   assert.throws(() => v.personName("x".repeat(41), "host.name"), { field: "host.name" });
 });
 
+test("a chat message: 1 to 1,000 characters, line breaks kept, and a clientId", () => {
+  const ok = { text: "  Gelato\nafter?\u0007 ", clientId: "Ab3_-xyz" };
+  assert.deepEqual(v.message(ok), { text: "Gelato\nafter?", clientId: "Ab3_-xyz" });
+  assert.deepEqual(Object.keys(v.message({ ...ok, ask: true, by: "host" })), ["text", "clientId"]);
+  for (const text of [undefined, "", "   ", "x".repeat(1001), 42]) assert.throws(() => v.message({ ...ok, text }), { field: "text" });
+  assert.equal(v.message({ ...ok, text: "x".repeat(1000) }).text.length, 1000);
+  for (const clientId of [undefined, "short", "has space!", "x".repeat(41), 12345678]) {
+    assert.throws(() => v.message({ ...ok, clientId }), { field: "clientId" });
+  }
+});
+
 test("action copies only known fields, so a guest can't claim to be the host", () => {
   const a = v.action({ type: "propose", target: "new", kind: "add", by: "host", data: okStop });
   assert.deepEqual(Object.keys(a).sort(), ["data", "kind", "target", "type"]);
~~~

Run from the repo root:

```bash
awk -v id=t1-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm test`
Expected: `ℹ pass 71`, `ℹ fail 2`. The failures are `test/messages.test.js` (it can't import
`src/messages.js`) and `a chat message: 1 to 1,000 characters, line breaks kept, and a clientId`
(`v.message` is not a function).

Then run `attack.sh` against a fresh local Worker:

```bash
cd worker
ST=$(mktemp -d)
npx wrangler dev --port 8788 --persist-to "$ST" > "$ST.log" 2>&1 &
for _ in $(seq 60); do curl -s -o /dev/null http://localhost:8788/ && break; sleep 1; done
BASE=http://localhost:8788 OWNER="$(grep '^OWNER_KEY=' .dev.vars | cut -d= -f2-)" bash test/attack.sh | grep -E '^FAIL|passed'
pkill -f "persist-to $ST"
```

Expected: `== 38 passed, 7 failed`. The 7 are the message checks (the route answers `404`) and
`…and the old theme field was ignored`.

- [ ] **Step 3: Add the endpoint and drop the theme**

<!-- patch t1-src -->
~~~diff
diff --git a/worker/src/index.js b/worker/src/index.js
index fa87962..f21affd 100644
--- a/worker/src/index.js
+++ b/worker/src/index.js
@@ -98,6 +98,7 @@ async function handle(req, env, url, ip, net, log) {
     log.role = role;
     if (sub === "" && req.method === "GET") return out(env, await plan.view(role, since(url)));
     if (sub === "actions" && req.method === "POST") return out(env, await plan.act(role, v.action(body), now));
+    if (sub === "messages" && req.method === "POST") return out(env, await plan.post(role, v.message(body), now));
     if (sub === "me" && req.method === "POST") return out(env, await plan.setMe(role, v.mapsShareUrl(body.mapsShareUrl)));
     return reply(env, 404, { error: "not found" });
   } catch (e) {
@@ -125,7 +126,6 @@ async function createPlan(req, env, body, rate, now, log) {
     id,
     version: 1,
     createdAt: now,
-    theme: v.theme(body.theme),
     details: v.details(body.details),
     detailsPending: null,
     people,
diff --git a/worker/src/messages.js b/worker/src/messages.js
new file mode 100644
index 0000000..c91885a
--- /dev/null
+++ b/worker/src/messages.js
@@ -0,0 +1,11 @@
+// Chat messages (redesign spec §6). Pure: the Durable Object loads the plan, calls this, and saves it.
+export const MAX_MESSAGES = 500;
+
+// Adds one message and bumps the version. A retry of a message that already arrived (same sender,
+// same clientId) adds nothing and returns false.
+export function addMessage(plan, by, { text, clientId }, { now, newId }) {
+  if (plan.messages.some((m) => m.by === by && m.clientId === clientId)) return false;
+  plan.messages = [...plan.messages, { id: newId(), by, text, at: now, proposalIds: [], clientId }].slice(-MAX_MESSAGES);
+  plan.version += 1;
+  return true;
+}
diff --git a/worker/src/plan.js b/worker/src/plan.js
index e682ccf..396a416 100644
--- a/worker/src/plan.js
+++ b/worker/src/plan.js
@@ -1,5 +1,6 @@
 import { DurableObject } from "cloudflare:workers";
 import { apply } from "./rules.js";
+import { addMessage } from "./messages.js";
 import { samePhone } from "./phone.js";
 import { lockedFor, recentFailures } from "./lockout.js";
 import { randomId, sameKey } from "./session.js";
@@ -52,6 +53,13 @@ export class PlanDO extends DurableObject {
     return { version: r.plan.version };
   }
 
+  async post(role, msg, now) {
+    const plan = await this.load();
+    if (!plan) return { status: 404 };
+    if (addMessage(plan, role, msg, { now, newId: () => randomId(8) })) await this.save(plan);
+    return { version: plan.version };
+  }
+
   async setMe(role, mapsShareUrl) {
     const plan = await this.load();
     if (!plan) return { status: 404 };
diff --git a/worker/src/validate.js b/worker/src/validate.js
index 7d8aeb4..ce59467 100644
--- a/worker/src/validate.js
+++ b/worker/src/validate.js
@@ -76,9 +76,14 @@ export function mapsShareUrl(value) {
   return httpsUrl(value, "mapsShareUrl", { prefixes: MAPS_SHARE_PREFIXES });
 }
 
-export function theme(value) {
-  if (value !== "classic" && value !== "chemistry") throw new Bad("theme");
-  return value;
+// A chat message: the text keeps its line breaks; clientId lets a retry be recognised. Other fields
+// (ask, by) are dropped here: the sender is always the session's role.
+const CLIENT_ID = /^[A-Za-z0-9_-]{8,40}$/;
+export function message(m) {
+  const out = { text: text(m.text, "text", 1000, { required: true, newlines: true }) };
+  if (typeof m.clientId !== "string" || !CLIENT_ID.test(m.clientId)) throw new Bad("clientId");
+  out.clientId = m.clientId;
+  return out;
 }
 
 // Copies only known fields: a "by" field sent by the client is dropped here (the role comes from the session).
~~~

```bash
awk -v id=t1-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test`
Expected: `ℹ pass 75`, `ℹ fail 0`.

Run the `attack.sh` block from Step 2 again (it starts a fresh Worker, which `attack.sh` needs).
Expected: `== 45 passed, 0 failed`.

- [ ] **Step 5: Commit**

```bash
git add worker/src worker/test
git commit -m "Messages endpoint with clientId; the server drops theme"
```

---

### Task 2: One word set, and names in the links

**Files:**
- Modify: `js/config.js`, `js/lib.js`, `js/ask.js`, `js/login.js`, `js/newplan.js`, `js/plan.js`,
  `js/night.js`, `index.html`
- Test: `worker/test/page.test.js`, `worker/e2e/page.test.mjs`

- [ ] **Step 1: Change the tests to the new words and links**

<!-- patch t2-test -->
~~~diff
diff --git a/worker/e2e/page.test.mjs b/worker/e2e/page.test.mjs
index ac866fe..bae39c1 100644
--- a/worker/e2e/page.test.mjs
+++ b/worker/e2e/page.test.mjs
@@ -105,8 +105,7 @@ const status = (page, name, text) => card(page, name).locator(".status", { hasTe
 async function fillForm(page, form, values) {
   for (const [name, value] of Object.entries(values)) {
     const input = page.locator(`${form} [name="${name}"]`);
-    if (name === "theme") await input.selectOption(value);
-    else if (typeof value === "boolean") await input.setChecked(value);
+    if (typeof value === "boolean") await input.setChecked(value);
     else await input.fill(value);
   }
 }
@@ -132,7 +131,7 @@ test("the page opens on the New plan form", async () => {
 
 test("a wrong owner key is refused; the right one creates the plan and shows both links once", async () => {
   await fillForm(host, "#newPlanForm", {
-    theme: "chemistry", title: "Pizza <b>night</b>", date: "2027-01-09", area: "West Village",
+    title: "Pizza <b>night</b>", date: "2027-01-09", area: "West Village",
     about: "She's a chemistry researcher", hostName: HOST.name, hostPhone: HOST.phone,
     guestName: GUEST.name, guestPhone: GUEST.phone, owner: "not-the-owner-key",
   });
@@ -144,11 +143,15 @@ test("a wrong owner key is refused; the right one creates the plan and shows bot
   await host.locator("#links").waitFor();
   links.host = await host.textContent("#hostLink");
   links.guest = await host.textContent("#guestLink");
-  assert.match(links.guest, /^http:\/\/localhost:8000\/#p=[\w-]{22}&k=[\w-]{22}&t=chemistry$/);
-  assert.match(links.host, /&t=chemistry&h=1$/);
+  assert.match(links.guest, /^http:\/\/localhost:8000\/#p=[\w-]{22}&k=[\w-]{22}&to=Ana&from=Sam$/);
+  assert.match(links.host, /&to=Sam&h=1$/);
   assert.equal(await host.textContent("#guestLinkLabel"), "Ana's link · send it now");
+  assert.equal(await host.textContent("#linksTitle"), "Pizza <b>night</b>");
   await host.click("#copyHost");
   assert.equal(await host.evaluate(() => window.__shared), undefined); // Copy copies, never the share sheet
+  assert.equal(await host.textContent("#shareGuest"), "Send it to Ana ↗");
+  await host.click("#shareGuest");
+  assert.equal(await host.evaluate(() => window.__shared), `I think we have chemistry. I planned us a night 💌 Open it here: ${links.guest}`);
 });
 
 test("the host opens the plan without the ask, and the key leaves the address bar", async () => {
@@ -221,11 +224,13 @@ test("person and place text is shown as text, never run", async () => {
 test("the guest gets the ask; it gives in and starts the song; a wrong number doesn't sign her in", async () => {
   guest = await open(guestCtx, links.guest);
   await guest.locator("#ask").waitFor();
-  assert.equal(await guest.textContent("#yes"), "Yes, let's react");
+  assert.equal(await guest.textContent("#eyebrow"), "for Ana, from Sam");
+  assert.equal(await guest.textContent("#yes"), "Yes, let's react 🍷");
   for (let i = 0; i < 3; i++) await guest.locator("#no").dispatchEvent("click"); // three dodges, then it gives in
   assert.equal(await guest.textContent("#no"), "fine, ΔG < 0. Yes.");
   await guest.click("#no"); // now "I can't" says yes too
   await guest.locator("#login").waitFor();
+  assert.equal(await guest.textContent("#loginEyebrow"), "One last step, Ana");
   await guest.locator("#mute").waitFor(); // shown once play() has really started
   assert.equal(await guest.evaluate(() => document.getElementById("song").paused), false);
 
@@ -264,7 +269,7 @@ test("an expired session, with no key in the address, says you're signed out", a
 test("the guest sees the new stop waiting for her, and approves it", async () => {
   await guest.reload();
   await status(guest, "Trattoria", "NEW · added by Sam");
-  assert.equal(await guest.textContent("#waiting"), "⏳ 1 change waiting for you");
+  assert.equal(await guest.textContent("#waiting"), "⏳ 1 change waiting for your yes");
   await card(guest, "Trattoria").getByRole("button", { name: "✓ Approve" }).click();
   await status(guest, "Trattoria", "✓ Agreed");
   assert.equal(await guest.isHidden("#waiting"), true);
@@ -360,7 +365,8 @@ test("the night: stops unlock one at a time, it survives a reload, and the final
   await host.click("#startNight");
   await host.locator("#night").waitFor();
   assert.equal(await host.evaluate(() => document.getElementById("song").paused), false);
-  assert.equal(await host.textContent("#journeyTitle"), "2 stops. Here we go.");
+  assert.equal(await host.textContent("#journeyTitle"), "Pizza <b>night</b>");
+  assert.equal(await host.textContent("#journeyStep"), "Tonight · step 1 of 2");
   const stop = (i) => host.locator("#nightStops > li").nth(i);
   assert.match(await stop(0).getAttribute("class"), /is-current/);
   assert.equal(await stop(0).locator("[data-next]").textContent(), "Score it first");
@@ -381,6 +387,7 @@ test("the night: stops unlock one at a time, it survives a reload, and the final
   await stop(1).locator(".rate__btn").nth(4).click();
   await stop(1).locator("[data-next]").click();
   await host.locator("#finale").waitFor();
+  assert.equal(await host.textContent("#journeyStep"), "Tonight · the finale");
   assert.equal(await host.textContent("#winnerLabel"), "The Product");
   assert.equal(await host.textContent("#champ"), "Bookshop");
   assert.equal(await host.textContent("#champSub"), "100%, the best of the night.");
diff --git a/worker/test/page.test.js b/worker/test/page.test.js
index f2fc1e3..da90880 100644
--- a/worker/test/page.test.js
+++ b/worker/test/page.test.js
@@ -4,7 +4,7 @@ import * as lib from "../../js/lib.js";
 import { needsFor } from "../src/rules.js";
 
 globalThis.location ??= { hostname: "" }; // config.js reads it on load
-const { THEMES, themeOf } = await import("../../js/config.js");
+const { WORDS } = await import("../../js/config.js");
 
 const stop = (time, name, extra = {}) => ({ time, name, address: "", mapsUrl: "", bookingUrl: "", notes: [], rate: false, ...extra });
 let ids = 0;
@@ -16,16 +16,21 @@ const names = { host: "Sam", guest: "Ana", catalyst: "Catalyst" };
 test("links: parse the hash, build both sign-in links and the plain Tell link", () => {
   const P = "AbCdEfGhIjKlMnOpQrSt_-";
   const K = "0123456789abcdefghij-_";
-  assert.deepEqual(lib.parseHash(`#p=${P}&k=${K}&t=chemistry&h=1`), { planId: P, key: K, theme: "chemistry", host: true, bad: false });
-  assert.deepEqual(lib.parseHash(""), { planId: "", key: "", theme: "", host: false, bad: false });
+  const none = { planId: "", key: "", to: "", from: "", host: false, bad: false };
+  assert.deepEqual(lib.parseHash(`#p=${P}&k=${K}&to=Sam&h=1`), { ...none, planId: P, key: K, to: "Sam", host: true });
+  assert.deepEqual(lib.parseHash(""), none);
+  assert.deepEqual(lib.parseHash(`#p=${P}&k=${K}&t=chemistry`), { ...none, planId: P, key: K }); // an older link
   // a malformed id is "Plan not found", and a malformed key is no key
-  assert.deepEqual(lib.parseHash(`#p=abc&k=${K}`), { planId: "", key: K, theme: "", host: false, bad: true });
+  assert.deepEqual(lib.parseHash(`#p=abc&k=${K}`), { ...none, key: K, bad: true });
   assert.equal(lib.parseHash(`#p=${P}x`).bad, true);
   assert.equal(lib.parseHash("#p=").bad, true);
-  assert.deepEqual(lib.parseHash(`#p=${P}&k=k<y`), { planId: P, key: "", theme: "", host: false, bad: false });
-  const l = lib.planLinks("https://x.github.io/dnp/", "PLAN", { host: "HK", guest: "GK" }, "classic");
-  assert.equal(l.host, "https://x.github.io/dnp/#p=PLAN&k=HK&t=classic&h=1");
-  assert.equal(l.guest, "https://x.github.io/dnp/#p=PLAN&k=GK&t=classic");
+  assert.deepEqual(lib.parseHash(`#p=${P}&k=k<y`), { ...none, planId: P });
+  assert.equal(lib.parseHash(`#p=${P}&to=${"x".repeat(60)}`).to.length, 40);
+
+  const l = lib.planLinks("https://x.github.io/dnp/", "PLAN", { host: "HK", guest: "GK" }, { host: "Sam", guest: "Ana María & co" });
+  assert.equal(l.host, "https://x.github.io/dnp/#p=PLAN&k=HK&to=Sam&h=1");
+  assert.equal(l.guest, "https://x.github.io/dnp/#p=PLAN&k=GK&to=Ana+Mar%C3%ADa+%26+co&from=Sam");
+  assert.deepEqual(lib.parseHash(new URL(l.guest).hash), { ...none, planId: "", key: "", to: "Ana María & co", from: "Sam", bad: true }); // PLAN isn't a real id
   assert.equal(lib.plainLink("https://x.github.io/dnp/", "PLAN"), "https://x.github.io/dnp/#p=PLAN");
 });
 
@@ -58,9 +63,17 @@ test("changes lists only the fields that differ, as old → new", () => {
     [{ label: "Notes", from: "a / b", to: "a / b" }]);
 });
 
-test("themeOf falls back to classic for any unknown name", () => {
-  assert.equal(themeOf("chemistry"), THEMES.chemistry);
-  for (const name of ["", "nope", "constructor", "__proto__", "toString"]) assert.equal(themeOf(name), THEMES.classic);
+test("the words: names when the link has them, plurals, steps and yields", () => {
+  assert.equal(WORDS.askEyebrow("Ana", "Sam"), "for Ana, from Sam");
+  assert.equal(WORDS.askEyebrow("", ""), "for you");
+  assert.equal(WORDS.loginEyebrow("Ana"), "One last step, Ana");
+  assert.equal(WORDS.loginEyebrow(""), "One last step");
+  assert.equal(WORDS.waiting(1), "⏳ 1 change waiting for your yes");
+  assert.equal(WORDS.waiting(2), "⏳ 2 changes waiting for your yes");
+  assert.equal(WORDS.step(1, 3), "Tonight · step 2 of 3");
+  assert.equal(WORDS.step(3, 3), "Tonight · the finale");
+  assert.deepEqual([1, 5].map(WORDS.score), ["20%", "100%"]);
+  assert.equal(WORDS.excuses.length, 4); // "I can't" and the three dodges
 });
 
 test("statusLine: each state and its words, for each viewer", () => {
~~~

```bash
awk -v id=t2-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm test`
Expected: `ℹ pass 73`, `ℹ fail 2`: `links: parse the hash, build both sign-in links and the plain Tell
link` and `the words: names when the link has them, plurals, steps and yields` (`WORDS` doesn't exist
yet).

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 8`, `ℹ fail 11`. The first is `a wrong owner key is refused; …`: the links still end
in `&t=…`. The guest's flows after it fail too, because the ask now checks the names.

- [ ] **Step 3: Switch the page to `WORDS` and named links**

<!-- patch t2-src -->
~~~diff
diff --git a/index.html b/index.html
index 07ff6aa..eb79e7c 100644
--- a/index.html
+++ b/index.html
@@ -203,11 +203,9 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
   <!-- ============ NEW PLAN (the owner) ============ -->
   <section class="screen" id="newPlan" hidden>
     <p class="eyebrow">New plan</p>
-    <h1 class="display page__title">Plan a date, together.</h1>
-    <p class="lede">You both get your own link. Every change one of you makes waits for the other's yes.</p>
+    <h1 class="display page__title">Design the experiment</h1>
+    <p class="lede">You each get your own link. Every change waits for the other's yes.</p>
     <form id="newPlanForm" class="card">
-      <label class="field" data-field="theme"><span>Theme</span>
-        <select name="theme"><option value="classic">Classic</option><option value="chemistry">Chemistry</option></select><em class="err"></em></label>
       <label class="field" data-field="title"><span>Title</span><input name="title" maxlength="80" required placeholder="Pizza and a bookshop"><em class="err"></em></label>
       <label class="field" data-field="date"><span>Date</span><input name="date" type="date" required><em class="err"></em></label>
       <label class="field" data-field="area"><span>Area · optional</span><input name="area" maxlength="80" placeholder="Neighbourhood or city"><em class="err"></em></label>
@@ -223,7 +221,7 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
 
   <!-- ============ THE TWO LINKS (shown once) ============ -->
   <section class="screen" id="links" hidden>
-    <p class="eyebrow">Plan created</p>
+    <p class="eyebrow">The reaction is set 🥂</p>
     <h1 class="display page__title" id="linksTitle"></h1>
     <p class="lede">Each of you signs in with your own link and your own phone number. These links are shown only now.</p>
     <div class="card">
@@ -262,8 +260,8 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
 
   <!-- ============ SIGN IN ============ -->
   <section class="screen" id="login" hidden>
-    <p class="eyebrow">Sign in</p>
-    <h1 class="display page__title">What's your phone number?</h1>
+    <p class="eyebrow" id="loginEyebrow"></p>
+    <h1 class="display page__title">Let's confirm the bond.</h1>
     <p class="lede">The one this plan was made with. You stay signed in on this phone.</p>
     <form id="loginForm" class="card">
       <label class="field"><span>Your phone number, with country code</span><input name="phone" type="tel" autocomplete="tel" required placeholder="+1 555 123 4567"></label>
@@ -286,11 +284,11 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
     <p class="meta" id="planMeta"></p>
     <p class="waiting" id="waiting" hidden></p>
     <ol class="entries" id="planStops"></ol>
-    <p class="empty" id="noStops" hidden>No stops yet. Add the first one.</p>
+    <p class="empty" id="noStops" hidden>An empty flask. Add the first stop.</p>
     <div class="bar">
       <button class="btn btn--ghost" id="addStop" type="button">+ Add a stop</button>
       <button class="btn btn--ghost" id="tell" type="button">Tell ↗</button>
-      <button class="btn" id="startNight" type="button" disabled>Start the night ▶</button>
+      <button class="btn" id="startNight" type="button" disabled>Start the reaction ▶</button>
     </div>
     <p class="hint" id="startHint"></p>
     <p class="signoff"><span></span><button class="linkish" id="deletePlan" type="button" hidden>Delete plan</button></p>
@@ -298,7 +296,7 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
 
   <!-- ============ THE NIGHT ============ -->
   <section class="journey" id="night" hidden aria-live="polite">
-    <p class="eyebrow">In progress</p>
+    <p class="eyebrow" id="journeyStep"></p>
     <h2 class="display journey__title" id="journeyTitle"></h2>
     <p class="journey__meta" id="journeyMeta"></p>
     <p class="journey__tools">
@@ -317,6 +315,7 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
         <ul class="board" id="board"></ul>
       </div>
       <h2 class="display finale__title" id="finaleTitle"></h2>
+      <p class="finale__sub">Irreversible, I hope. 💛</p>
       <button class="btn btn--ghost btn--small" id="backFinale" type="button">← Go back</button>
     </div>
   </section>
diff --git a/js/ask.js b/js/ask.js
index fdd9c73..067cdbb 100644
--- a/js/ask.js
+++ b/js/ask.js
@@ -1,14 +1,13 @@
-import { themeOf } from "./config.js";
+import { WORDS as t } from "./config.js";
 import { $, playSong, show } from "./ui.js";
 
 // The guest's first visit (spec §3): "I can't" dodges three times while "Yes" grows, then gives in (v1).
 // Yes starts the song and opens the sign-in.
 export function startAsk(link, next) {
-  const t = themeOf(link.theme);
   const yes = $("yes");
   const no = $("no");
-  $("eyebrow").textContent = t.eyebrow;
-  $("headline").innerHTML = t.headline; // theme strings are written in config.js, never by a person
+  $("eyebrow").textContent = t.askEyebrow(link.to, link.from); // names from the link: text only
+  $("headline").innerHTML = t.headline; // written in config.js, never by a person
   $("intro").textContent = t.intro;
   yes.textContent = t.yes;
   no.textContent = t.excuses[0];
diff --git a/js/config.js b/js/config.js
index d4689c6..4a78b64 100644
--- a/js/config.js
+++ b/js/config.js
@@ -4,36 +4,25 @@ const local = location.hostname === "localhost";
 export const API = local ? "http://localhost:8787" : "";
 export const TURNSTILE_SITE_KEY = local ? "1x00000000000000000000AA" : "";
 
-// Words per theme (spec §9). Strings are ours, so the headline may use <em>.
-// Scores are stored as 1–5; `rateValues` and `score` are how a theme shows them.
-export const THEMES = {
-  classic: {
-    eyebrow: "Date night",
-    headline: "Are you free for <em>a date</em>?",
-    intro: "Someone has planned an evening for you.",
-    yes: "Yes",
-    excuses: ["I can't", "...probably can't", "hmm", "alright, yes"],
-    aiName: "Planner",
-    rateLabel: "Rate it · 1 to 5",
-    rateValues: [1, 2, 3, 4, 5],
-    score: (n) => `${n}/5`,
-    winner: "Tonight's winner",
-    board: "Scoreboard",
-    finale: "That's the night.",
-  },
-  chemistry: {
-    eyebrow: "Date night · Chemistry",
-    headline: "We have chemistry. <em>Let's run the experiment.</em>",
-    intro: "An evening has been planned. You're the missing reagent.",
-    yes: "Yes, let's react",
-    excuses: ["I can't", "activation energy too high…", "needs a catalyst…", "fine, ΔG < 0. Yes."],
-    aiName: "Catalyst",
-    rateLabel: "Yield",
-    rateValues: [20, 40, 60, 80, 100],
-    score: (n) => `${n * 20}%`,
-    winner: "The Product",
-    board: "Lab report",
-    finale: "Reaction complete.",
-  },
+// The words (redesign spec §4): one set for every plan, chemistry said romantically. Only the words
+// the code sets are here; the fixed ones are in index.html. Strings are ours, so the headline may use
+// <em>; names go in with textContent. Scores are stored as 1–5; rateValues and score are how they show.
+export const WORDS = {
+  askEyebrow: (to, from) => (to && from ? `for ${to}, from ${from}` : "for you"),
+  headline: "We have chemistry. <em>Let's run the experiment.</em>",
+  intro: "An evening has been planned. You're the missing reagent.",
+  yes: "Yes, let's react 🍷",
+  excuses: ["I can't", "activation energy too high…", "needs a catalyst…", "fine, ΔG < 0. Yes."],
+  loginEyebrow: (to) => (to ? `One last step, ${to}` : "One last step"),
+  invite: (link) => `I think we have chemistry. I planned us a night 💌 Open it here: ${link}`,
+  waiting: (n) => `⏳ ${n} change${n === 1 ? "" : "s"} waiting for your yes`,
+  aiName: "Catalyst",
+  step: (i, n) => (i < n ? `Tonight · step ${i + 1} of ${n}` : "Tonight · the finale"),
+  next: "Unlocks next",
+  rateLabel: "Yield",
+  rateValues: [20, 40, 60, 80, 100],
+  score: (n) => `${n * 20}%`,
+  winner: "The Product",
+  board: "Lab report",
+  finale: "Reaction complete.",
 };
-export const themeOf = (name) => (Object.hasOwn(THEMES, name) ? THEMES[name] : THEMES.classic);
diff --git a/js/lib.js b/js/lib.js
index 9c7ded8..b558b7f 100644
--- a/js/lib.js
+++ b/js/lib.js
@@ -1,20 +1,23 @@
 // Pure helpers for the page: no DOM, no fetch, no storage. Tested by worker/test/page.test.js.
 
-// "#p=<plan id>&k=<key>&t=<theme>&h=1" → { planId, key, theme, host, bad }. Ids and keys are 22
-// base64url characters; anything else is dropped, and bad says a plan id was there but malformed.
+// "#p=<plan id>&k=<key>&to=<name>&from=<name>&h=1" → { planId, key, to, from, host, bad }. Ids and keys
+// are 22 base64url characters; anything else is dropped, and bad says a plan id was there but malformed.
+// to and from are names for the screens before sign-in (cut to 40 characters); older links' t= is ignored.
 const ID = /^[A-Za-z0-9_-]{22}$/;
 export function parseHash(hash) {
   const q = new URLSearchParams(String(hash).replace(/^#/, ""));
   const ok = (v) => (ID.test(v ?? "") ? v : "");
+  const name = (k) => (q.get(k) || "").slice(0, 40);
   const p = q.get("p");
-  return { planId: ok(p), key: ok(q.get("k")), theme: q.get("t") || "", host: q.get("h") === "1", bad: p !== null && !ok(p) };
+  return { planId: ok(p), key: ok(q.get("k")), to: name("to"), from: name("from"), host: q.get("h") === "1", bad: p !== null && !ok(p) };
 }
 
-// The two sign-in links shown once at creation. Both carry the theme for the ask screen, and the
-// host's has h=1 so the host skips the ask. These are page hints only: the key alone decides the role.
-export function planLinks(base, planId, keys, theme) {
-  const link = (key, extra) => `${base}#p=${planId}&k=${key}&t=${theme}${extra}`;
-  return { host: link(keys.host, "&h=1"), guest: link(keys.guest, "") };
+// The two sign-in links shown once at creation. Each names its person ("to"), the guest's also names the
+// host ("from"), and the host's has h=1 so the host skips the ask. Page hints only: the key alone decides
+// the role, and a changed name only changes that phone's own screen.
+export function planLinks(base, planId, keys, names) {
+  const link = (key, extra) => `${base}#${new URLSearchParams({ p: planId, k: key, ...extra })}`;
+  return { host: link(keys.host, { to: names.host, h: "1" }), guest: link(keys.guest, { to: names.guest, from: names.host }) };
 }
 
 // The link in "Tell her": no key, because she is already signed in (spec §7).
diff --git a/js/login.js b/js/login.js
index 8804c49..3dbf5af 100644
--- a/js/login.js
+++ b/js/login.js
@@ -1,5 +1,5 @@
 import { call, session } from "./api.js";
-import { TURNSTILE_SITE_KEY } from "./config.js";
+import { TURNSTILE_SITE_KEY, WORDS } from "./config.js";
 import { errorText } from "./lib.js";
 import { $, message, show } from "./ui.js";
 
@@ -12,6 +12,7 @@ export function startLogin(link, done) {
   let token = "";
   let widget = null;
   let tries = 0;
+  $("loginEyebrow").textContent = WORDS.loginEyebrow(link.to);
   show("login");
 
   const render = () => {
diff --git a/js/newplan.js b/js/newplan.js
index dbd9034..85420c1 100644
--- a/js/newplan.js
+++ b/js/newplan.js
@@ -1,4 +1,5 @@
 import { call, session } from "./api.js";
+import { WORDS } from "./config.js";
 import { errorText, planLinks } from "./lib.js";
 import { $, clearErrors, copy, fieldError, share, show, toast } from "./ui.js";
 
@@ -20,9 +21,7 @@ export function startNewPlan() {
       ownerField.hidden = false;
       return fieldError(form, "owner");
     }
-    const theme = f.theme.value;
     const body = {
-      theme,
       details: { title: f.title.value, date: f.date.value, area: f.area.value, about: f.about.value, walletUrl: "" },
       host: { name: f.hostName.value, phone: f.hostPhone.value },
       guest: { name: f.guestName.value, phone: f.guestPhone.value },
@@ -41,18 +40,19 @@ export function startNewPlan() {
 
     localStorage.setItem(OWNER, owner);
     session.set(r.body.planId, r.body.session);
-    const links = planLinks(location.origin + location.pathname, r.body.planId, r.body.keys, theme);
-    showLinks(links, body.guest.name.trim());
+    const names = { host: body.host.name.trim(), guest: body.guest.name.trim() };
+    showLinks(planLinks(location.origin + location.pathname, r.body.planId, r.body.keys, names), names.guest, body.details.title.trim());
   };
 }
 
 // Both links, shown once (spec §7 screen 1). The host is already signed in on this device.
-function showLinks(links, guestName) {
-  $("linksTitle").textContent = `Send ${guestName} their link`;
+function showLinks(links, guestName, title) {
+  $("linksTitle").textContent = title;
   $("guestLinkLabel").textContent = `${guestName}'s link · send it now`;
+  $("shareGuest").textContent = `Send it to ${guestName} ↗`;
   $("guestLink").textContent = links.guest;
   $("hostLink").textContent = links.host;
-  $("shareGuest").onclick = () => share(`I made us a plan 💌 Open it here: ${links.guest}`);
+  $("shareGuest").onclick = () => share(WORDS.invite(links.guest));
   $("copyHost").onclick = () => copy(links.host); // the host's own link: never the share sheet
   $("openPlan").onclick = () => (location.href = links.host);
   show("links");
diff --git a/js/night.js b/js/night.js
index 2b4e4fa..1308c4b 100644
--- a/js/night.js
+++ b/js/night.js
@@ -1,4 +1,4 @@
-import { themeOf } from "./config.js";
+import { WORDS as t } from "./config.js";
 import { fmtDate, fmtTime, nightStops, results } from "./lib.js";
 import { $, el, show } from "./ui.js";
 
@@ -16,14 +16,13 @@ export const clearNight = (planId) => localStorage.removeItem(key(planId));
 // The night (spec §7 screen 6): v1's journey over the agreed stops. Stops unlock one at a time;
 // progress and scores stay on this phone, keyed by stop id.
 export function startNight(plan, planId, back) {
-  const t = themeOf(plan.theme);
   const stops = nightStops(plan);
   const st = { current: 0, scores: {}, ...load(planId), on: true };
   st.current = Math.min(st.current, stops.length);
   const save = () => localStorage.setItem(key(planId), JSON.stringify(st));
   save();
 
-  $("journeyTitle").textContent = `${stops.length} stop${stops.length === 1 ? "" : "s"}. Here we go.`;
+  $("journeyTitle").textContent = plan.details.title;
   $("journeyMeta").textContent = [fmtDate(plan.details.date), plan.details.area].filter(Boolean).join(" · ");
   const list = $("nightStops");
   list.replaceChildren(...stops.map((s, i) => el("li", { class: "stop is-locked", "data-i": i },
@@ -56,6 +55,7 @@ export function startNight(plan, planId, back) {
       next.disabled = s.rate && !n;
       next.textContent = next.disabled ? "Score it first" : i === stops.length - 1 ? "That's the evening" : "Next stop →";
     });
+    $("journeyStep").textContent = t.step(st.current, stops.length);
     const done = st.current >= stops.length;
     $("finale").hidden = !done;
     if (done) finale();
diff --git a/js/plan.js b/js/plan.js
index e03bf15..ce9c7bd 100644
--- a/js/plan.js
+++ b/js/plan.js
@@ -1,5 +1,5 @@
 import { call, session } from "./api.js";
-import { themeOf } from "./config.js";
+import { WORDS } from "./config.js";
 import { DETAIL_FIELDS, STOP_FIELDS, changes, errorText, fmtDate, fmtTime, mapsLink, parseHash, plainLink, statusLine, tellText } from "./lib.js";
 import { nothingPending, sortStops, waitingFor } from "../worker/src/rules.js";
 import { $, el, message, outLink, playSong, share, show, toast } from "./ui.js";
@@ -86,20 +86,19 @@ async function press(e, action) {
 
 function render() {
   const { plan, me } = state;
-  const t = themeOf(plan.theme);
-  const names = { host: plan.people.host.name, guest: plan.people.guest.name, catalyst: t.aiName };
+  const names = { host: plan.people.host.name, guest: plan.people.guest.name, catalyst: WORDS.aiName };
   $("planTitle").textContent = plan.details.title;
   $("planMeta").textContent = [fmtDate(plan.details.date), plan.details.area].filter(Boolean).join(" · ");
   const n = waitingFor(plan, me);
   $("waiting").hidden = !n;
-  $("waiting").textContent = `⏳ ${n} change${n === 1 ? "" : "s"} waiting for you`;
+  $("waiting").textContent = WORDS.waiting(n);
   const details = { id: "details", agreed: plan.details, pending: plan.detailsPending };
   $("planStops").replaceChildren(detailsCard(details, me, names), ...sortStops(plan.stops).map((s) => stopCard(s, me, names)));
   $("noStops").hidden = plan.stops.length > 0;
   $("tell").textContent = `Tell ${names[me === "host" ? "guest" : "host"]} ↗`;
   const ready = nothingPending(plan) && plan.stops.some((s) => s.agreed);
   $("startNight").disabled = !ready;
-  $("startHint").textContent = ready ? "" : plan.stops.length ? "Start the night once nothing is waiting." : "Add a stop to start.";
+  $("startHint").textContent = ready ? "" : plan.stops.length ? "Start once nothing is waiting for a yes." : "Add a stop to start.";
   $("deletePlan").hidden = me !== "host";
 }
 
~~~

```bash
awk -v id=t2-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test && npm run e2e`
Expected: `npm test` gives `ℹ pass 75`, `ℹ fail 0`; `npm run e2e` gives `ℹ pass 19`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add index.html js worker/test worker/e2e
git commit -m "One chemistry word set; links carry the names"
```

---

### Task 3: The trattoria look

**Files:**
- Create: `css/scene.css`
- Modify: `index.html` (new `<style>`, the scene, the Now Playing pill, paired fields), `js/ui.js`,
  `js/plan.js`, `js/night.js`
- Test: `worker/e2e/page.test.mjs`

- [ ] **Step 1: Add the failing checks**

The opening's two buttons must not overlap, and every screen but the opening and sign-in dims the
room:

<!-- patch t3-test -->
~~~diff
diff --git a/worker/e2e/page.test.mjs b/worker/e2e/page.test.mjs
index bae39c1..7ba4420 100644
--- a/worker/e2e/page.test.mjs
+++ b/worker/e2e/page.test.mjs
@@ -157,6 +157,7 @@ test("a wrong owner key is refused; the right one creates the plan and shows bot
 test("the host opens the plan without the ask, and the key leaves the address bar", async () => {
   await host.click("#openPlan");
   await host.locator("#plan").waitFor();
+  assert.equal(await host.evaluate(() => document.body.classList.contains("dim")), true); // the room, dimmed
   assert.equal(await host.textContent("#planTitle"), "Pizza <b>night</b>"); // literal text, not HTML
   assert.equal(new URL(host.url()).hash.includes("&k="), false);
   assert.equal(await host.textContent("#tell"), "Tell Ana ↗");
@@ -226,6 +227,9 @@ test("the guest gets the ask; it gives in and starts the song; a wrong number do
   await guest.locator("#ask").waitFor();
   assert.equal(await guest.textContent("#eyebrow"), "for Ana, from Sam");
   assert.equal(await guest.textContent("#yes"), "Yes, let's react 🍷");
+  const [y, n] = [await guest.locator("#yes").boundingBox(), await guest.locator("#no").boundingBox()];
+  assert.ok(y.y + y.height <= n.y, "Yes should sit above I can't, with a gap"); // stacked, never overlapping
+  assert.equal(await guest.evaluate(() => document.body.classList.contains("dim")), false); // the full scene
   for (let i = 0; i < 3; i++) await guest.locator("#no").dispatchEvent("click"); // three dodges, then it gives in
   assert.equal(await guest.textContent("#no"), "fine, ΔG < 0. Yes.");
   await guest.click("#no"); // now "I can't" says yes too
~~~

```bash
awk -v id=t3-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 9`, `ℹ fail 11`. The two new checks fail first: `the host opens the plan without the
ask, …` (`body.dim` isn't set) and `the guest gets the ask; …` (Yes and I can't sit side by side, so
`Yes should sit above I can't, with a gap`). The flows after them depend on those two, so they fail
too.

- [ ] **Step 3: Add the look**

`css/scene.css` is the earlier invite's `css/style.css` (scene, lights, Vespa, table, motes, the pill,
reduced motion), with `#now-playing` renamed `#mute` and the `.dim` blur added. `index.html` swaps its
`<style>` for the trattoria palette and keeps every class and ID:

<!-- patch t3-src -->
~~~diff
diff --git a/css/scene.css b/css/scene.css
new file mode 100644
index 0000000..5081008
--- /dev/null
+++ b/css/scene.css
@@ -0,0 +1,258 @@
+/* The trattoria scene, copied from the owner's earlier invite ("our-italian-evening-ok", css/style.css):
+   the room, the window and street, the string lights, the table, the motes and the Now Playing pill
+   (here the #mute button). The invite's own question, celebration and confetti styles are left out.
+   The dim backdrop at the end is the planner's own (redesign spec §2). */
+
+/* ---------- Scene container ---------- */
+#scene { position: fixed; inset: 0; overflow: hidden; }
+
+/* Warm trattoria room: amber light pooling, dark vignette edges */
+.room {
+  position: absolute; inset: 0;
+  background:
+    radial-gradient(120% 90% at 50% 38%, rgba(255,176,92,0.30), rgba(120,45,20,0.0) 55%),
+    radial-gradient(140% 120% at 50% 120%, rgba(40,16,10,0.0), rgba(20,9,6,0.92) 70%),
+    linear-gradient(180deg, #3a1c12 0%, #2a130c 45%, #1c0d08 100%);
+}
+
+/* ---------- Window onto an Italian street at dusk ---------- */
+.window {
+  position: absolute; top: 9%; left: 50%; transform: translateX(-50%);
+  width: min(46vw, 540px); height: min(40vh, 360px);
+  border-radius: 8px 8px 4px 4px;
+  box-shadow: 0 0 0 14px #4a2a1a, 0 22px 60px rgba(0,0,0,0.55);
+  overflow: hidden;
+  will-change: transform;
+}
+.street {
+  position: absolute; inset: 0;
+  background: linear-gradient(180deg, #1b2a4a 0%, #3a3a63 32%, #b5643b 70%, #e0894b 100%);
+}
+.buildings {
+  position: absolute; left: 0; right: 0; bottom: 0; height: 46%;
+  background:
+    linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(20,8,6,0.25) 100%),
+    repeating-linear-gradient(90deg,
+      #6e3a25 0 38px, #7a4029 38px 76px, #5e3120 76px 120px);
+  clip-path: polygon(0 38%, 8% 38%, 8% 20%, 18% 20%, 18% 44%, 30% 44%, 30% 12%, 42% 12%, 42% 40%, 56% 40%, 56% 26%, 70% 26%, 70% 46%, 84% 46%, 84% 18%, 94% 18%, 94% 42%, 100% 42%, 100% 100%, 0 100%);
+}
+/* tiny lit windows on the buildings */
+.buildings::after {
+  content: ""; position: absolute; inset: 0;
+  background-image:
+    radial-gradient(2.5px 3px at 12% 62%, #ffd27a 60%, transparent 62%),
+    radial-gradient(2.5px 3px at 34% 50%, #ffd27a 60%, transparent 62%),
+    radial-gradient(2.5px 3px at 60% 66%, #ffd27a 60%, transparent 62%),
+    radial-gradient(2.5px 3px at 78% 56%, #ffd27a 60%, transparent 62%);
+}
+.window-frame {
+  position: absolute; inset: 0; pointer-events: none;
+  border: 6px solid #4a2a1a;
+  box-shadow: inset 0 0 0 2px rgba(255,220,170,0.12);
+}
+.window-frame::before, .window-frame::after {
+  content: ""; position: absolute; background: #4a2a1a;
+}
+.window-frame::before { left: 50%; top: 0; bottom: 0; width: 6px; transform: translateX(-50%); }
+.window-frame::after { top: 50%; left: 0; right: 0; height: 6px; transform: translateY(-50%); }
+
+/* ---------- Stars ---------- */
+.stars { position: absolute; inset: 0 0 54% 0; }
+.stars::before {
+  content: ""; position: absolute; inset: 0;
+  background-image:
+    radial-gradient(1px 1px at 14% 30%, #fff 50%, transparent 52%),
+    radial-gradient(1px 1px at 28% 18%, #fff 50%, transparent 52%),
+    radial-gradient(1.4px 1.4px at 47% 36%, #fff 50%, transparent 52%),
+    radial-gradient(1px 1px at 63% 22%, #fff 50%, transparent 52%),
+    radial-gradient(1.2px 1.2px at 82% 30%, #fff 50%, transparent 52%),
+    radial-gradient(1px 1px at 92% 14%, #fff 50%, transparent 52%);
+  opacity: 0.85; animation: twinkle 4s ease-in-out infinite;
+}
+@keyframes twinkle { 0%,100% { opacity: 0.4; } 50% { opacity: 0.95; } }
+
+/* ---------- Vespa puttering past the window ---------- */
+.vespa {
+  position: absolute; bottom: 8%; left: -16%;
+  width: 64px; height: 30px;
+  filter: drop-shadow(0 2px 2px rgba(0,0,0,0.5));
+  background:
+    radial-gradient(circle at 16% 86%, #1d1d22 0 8px, transparent 9px),
+    radial-gradient(circle at 82% 86%, #1d1d22 0 8px, transparent 9px),
+    linear-gradient(180deg, #c0392b, #7d2218) ;
+  border-radius: 14px 18px 6px 6px / 16px 18px 6px 6px;
+  animation: vespa-pass 16s linear infinite;
+}
+@keyframes vespa-pass {
+  0% { transform: translateX(0); opacity: 0; }
+  6% { opacity: 1; }
+  60% { opacity: 1; }
+  72% { transform: translateX(120%); opacity: 0; }
+  100% { transform: translateX(120%); opacity: 0; }
+}
+
+/* ---------- String lights draped across the room top ---------- */
+.string-lights {
+  position: absolute; top: 0; left: -2%; right: -2%; height: 120px;
+  pointer-events: none; will-change: transform;
+}
+.string-lights::before {
+  /* the swooping wire */
+  content: ""; position: absolute; left: 0; right: 0; top: 18px; height: 70px;
+  background:
+    radial-gradient(120% 70px at 50% -40px, transparent 69px, rgba(60,30,18,0.9) 70px, rgba(60,30,18,0.9) 72px, transparent 73px);
+}
+.string-lights::after {
+  content: ""; position: absolute; left: 0; right: 0; top: 30px; height: 60px;
+  background-repeat: repeat-x; background-position: 0 0;
+  background-size: 56px 60px;
+  background-image: radial-gradient(6px 6px at 28px 28px, #ffd27a 60%, rgba(255,170,80,0.0) 64%);
+  filter: drop-shadow(0 0 6px rgba(255,180,90,0.9));
+  animation: lights-twinkle 3.2s ease-in-out infinite;
+}
+@keyframes lights-twinkle { 0%,100% { opacity: 0.7; } 50% { opacity: 1; } }
+
+/* ---------- The table ---------- */
+.table {
+  position: absolute; left: 50%; bottom: -4%; transform: translateX(-50%);
+  width: min(78vw, 760px); height: min(34vh, 280px);
+  will-change: transform;
+}
+.table::before { /* tabletop ellipse with red/white checkered cloth */
+  content: ""; position: absolute; left: 0; right: 0; top: 26%; bottom: 0;
+  border-radius: 50% 50% 12px 12px / 36% 36% 12px 12px;
+  background:
+    linear-gradient(180deg, rgba(255,255,255,0.10), rgba(0,0,0,0.18)),
+    repeating-conic-gradient(#a52a2a 0% 25%, #f6efe2 0% 50%) 50% / 46px 46px;
+  box-shadow: 0 -2px 0 rgba(255,255,255,0.18), 0 28px 50px rgba(0,0,0,0.55);
+}
+.table > * { position: absolute; bottom: 16%; }
+
+/* Wine bottles */
+.bottle { width: 30px; height: 104px; border-radius: 10px 10px 5px 5px; }
+.bottle::before { content: ""; position: absolute; top: -22px; left: 50%; transform: translateX(-50%);
+  width: 9px; height: 24px; border-radius: 3px; background: inherit; }
+.bottle::after { content: ""; position: absolute; top: 34px; left: 50%; transform: translateX(-50%);
+  width: 22px; height: 30px; border-radius: 2px; background: rgba(247,234,215,0.9); }
+.bottle.red { left: 30%; background: linear-gradient(180deg, #3e0f12, #6c1d22); }
+.bottle.white { left: 38%; height: 96px; background: linear-gradient(180deg, #5a5320, #8f8336); }
+
+/* Wine glasses (bowl + stem + base) */
+.glass { width: 26px; height: 70px; }
+.glass::before { content: ""; position: absolute; top: 0; left: 50%; transform: translateX(-50%);
+  width: 26px; height: 30px; border-radius: 0 0 14px 14px;
+  background: linear-gradient(180deg, rgba(255,255,255,0.22), rgba(140,30,40,0.55));
+  box-shadow: inset 0 -8px 8px rgba(120,20,30,0.6); }
+.glass::after { content: ""; position: absolute; top: 30px; left: 50%; transform: translateX(-50%);
+  width: 2px; height: 30px; background: rgba(255,255,255,0.35);
+  box-shadow: 0 30px 0 -1px rgba(255,255,255,0.35), 14px 40px 0 -12px rgba(255,255,255,0.0); }
+.glass.left { left: 60%; }
+.glass.right { left: 67%; }
+.glass.right::before { background: linear-gradient(180deg, rgba(255,255,255,0.28), rgba(230,220,150,0.5)); box-shadow: inset 0 -8px 8px rgba(180,170,90,0.5); }
+
+/* A small steaming dish */
+.dish { left: 16%; width: 84px; height: 22px; border-radius: 50%;
+  background: radial-gradient(circle at 50% 30%, #f3e9d6 0 40%, #cdbfa6 70%); box-shadow: 0 8px 14px rgba(0,0,0,0.4); }
+.steam { position: absolute; bottom: 14px; width: 6px; height: 42px; border-radius: 6px;
+  background: linear-gradient(180deg, rgba(255,255,255,0.0), rgba(255,255,255,0.5)); filter: blur(3px); opacity: 0; }
+.steam.s1 { left: 24px; animation: steam 3.4s ease-in infinite; }
+.steam.s2 { left: 40px; animation: steam 3.4s ease-in 1.1s infinite; }
+.steam.s3 { left: 56px; animation: steam 3.4s ease-in 2.2s infinite; }
+@keyframes steam { 0% { transform: translateY(0) scaleX(1); opacity: 0; } 30% { opacity: 0.6; } 100% { transform: translateY(-46px) scaleX(1.8); opacity: 0; } }
+
+/* Erlenmeyer-flask bud vase (chemistry accent) */
+.flask-vase { left: 50%; width: 36px; height: 52px;
+  background: linear-gradient(180deg, rgba(190,230,235,0.35), rgba(140,200,210,0.55));
+  clip-path: polygon(38% 0, 62% 0, 62% 30%, 92% 100%, 8% 100%, 38% 30%);
+  box-shadow: inset 0 -6px 10px rgba(80,150,160,0.5); }
+.flask-vase .flower { position: absolute; top: -14px; left: 50%; transform: translateX(-50%);
+  width: 14px; height: 14px; border-radius: 50%; background: #e8567a; box-shadow: 0 0 0 4px rgba(232,86,122,0.25); }
+
+/* Candle with flickering flame and glow */
+.candle { left: 80%; width: 16px; height: 56px; border-radius: 4px;
+  background: linear-gradient(180deg, #f6efe2, #d8ccb4); }
+.flame { position: absolute; top: -22px; left: 50%; transform: translateX(-50%);
+  width: 12px; height: 22px; border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
+  background: radial-gradient(circle at 50% 70%, #fff3b0 0 20%, #ffb347 50%, #ff7a18 80%);
+  transform-origin: 50% 90%; animation: flicker 220ms ease-in-out infinite alternate; }
+.glow { position: absolute; top: -60px; left: 50%; transform: translateX(-50%);
+  width: 180px; height: 180px; border-radius: 50%; pointer-events: none;
+  background: radial-gradient(circle, rgba(255,180,90,0.35) 0, rgba(255,180,90,0.0) 60%);
+  animation: glow-pulse 220ms ease-in-out infinite alternate; }
+@keyframes flicker { from { transform: translateX(-50%) rotate(-3deg) scaleY(0.96); } to { transform: translateX(-51%) rotate(3deg) scaleY(1.05); } }
+@keyframes glow-pulse { from { opacity: 0.75; } to { opacity: 1; } }
+
+/* ---------- Drifting light motes ---------- */
+.motes { position: absolute; inset: 0; pointer-events: none; will-change: transform; }
+.motes::before, .motes::after {
+  content: ""; position: absolute; inset: 0;
+  background-image:
+    radial-gradient(2px 2px at 20% 70%, rgba(255,210,140,0.8) 50%, transparent 52%),
+    radial-gradient(1.5px 1.5px at 38% 84%, rgba(255,210,140,0.7) 50%, transparent 52%),
+    radial-gradient(2px 2px at 62% 76%, rgba(255,210,140,0.8) 50%, transparent 52%),
+    radial-gradient(1.5px 1.5px at 80% 88%, rgba(255,210,140,0.6) 50%, transparent 52%);
+  animation: motes-rise 12s linear infinite;
+}
+.motes::after { animation-duration: 18s; animation-delay: 4s; opacity: 0.6; }
+@keyframes motes-rise {
+  0% { transform: translateY(0); opacity: 0; }
+  15% { opacity: 1; }
+  100% { transform: translateY(-60vh); opacity: 0; }
+}
+
+/* ---------- Now Playing card ---------- */
+#mute {
+  position: fixed; top: 16px; left: 16px; z-index: 30;
+  display: flex; align-items: center; gap: 10px;
+  padding: 10px 14px 10px 10px; max-width: 70vw;
+  background: rgba(20,10,7,0.55); backdrop-filter: blur(8px);
+  border: 1px solid rgba(255,210,150,0.25); border-radius: 999px;
+  box-shadow: 0 8px 24px rgba(0,0,0,0.4); color: #f7ead7;
+}
+.vinyl { position: relative; width: 34px; height: 34px; border-radius: 50%; flex: 0 0 auto;
+  background: repeating-radial-gradient(#15110f 0 2px, #221813 2px 4px);
+  box-shadow: 0 0 0 2px #2b1d16, inset 0 0 6px rgba(0,0,0,0.8);
+  animation: spin 3.6s linear infinite; }
+.vinyl-hole { position: absolute; top: 50%; left: 50%; width: 8px; height: 8px; margin: -4px 0 0 -4px;
+  border-radius: 50%; background: #e8b15a; box-shadow: 0 0 0 2px #1a120e; }
+@keyframes spin { to { transform: rotate(360deg); } }
+.np-text { display: flex; flex-direction: column; line-height: 1.15; }
+.np-title { font-family: "Playfair Display", serif; font-size: 14px; font-weight: 700; }
+.np-artist { font-size: 12px; opacity: 0.75; }
+.equalizer { display: flex; align-items: flex-end; gap: 2px; height: 18px; margin-left: 2px; }
+.equalizer .bar { width: 3px; height: 6px; background: #ffcf8a; border-radius: 2px; animation: eq 0.9s ease-in-out infinite; }
+.equalizer .bar:nth-child(2) { animation-delay: 0.15s; }
+.equalizer .bar:nth-child(3) { animation-delay: 0.30s; }
+.equalizer .bar:nth-child(4) { animation-delay: 0.45s; }
+.equalizer .bar:nth-child(5) { animation-delay: 0.60s; }
+@keyframes eq { 0%,100% { height: 5px; } 50% { height: 17px; } }
+
+/* Equalizer + vinyl only move while audio is playing */
+.vinyl, .equalizer .bar { animation-play-state: paused; }
+body.playing .vinyl, body.playing .equalizer .bar { animation-play-state: running; }
+
+/* ---------- Reduced motion ---------- */
+@media (prefers-reduced-motion: reduce) {
+  .flame, .glow, .stars::before, .string-lights::after, .vespa,
+  .steam, .vinyl, .equalizer .bar, .motes::before, .motes::after { animation: none !important; }
+}
+
+/* ---------- Mobile ---------- */
+@media (max-width: 560px) {
+  .np-title { font-size: 12px; max-width: 42vw; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
+  .window { width: 86vw; height: 30vh; top: 10%; }
+  .table { width: 96vw; bottom: -2%; }
+}
+
+/* ---------- The dim backdrop: the same room, out of focus, behind every screen but the ask and sign-in ---------- */
+#scene { transition: filter .6s ease, transform .6s ease; }
+.dim #scene { filter: blur(2.5px) brightness(.42) saturate(1.15); transform: scale(1.04); }
+.dim #scene .vespa, .dim #scene .motes { display: none; }
+.lights-top { position: fixed; top: 0; left: -2%; right: -2%; height: 60px; z-index: 2; pointer-events: none; display: none; }
+.dim .lights-top { display: block; }
+.lights-top::before { content: ""; position: absolute; left: 0; right: 0; top: -40px; height: 62px;
+  border-bottom: 1.5px solid rgba(90,50,30,.9); border-radius: 0 0 50% 50%; }
+.lights-top::after { content: ""; position: absolute; left: 0; right: 0; top: 14px; height: 14px;
+  background-image: radial-gradient(4px 4px at 13px 7px, #ffd27a 60%, transparent 66%); background-size: 30px 14px;
+  filter: drop-shadow(0 0 5px rgba(255,180,90,.95)); animation: lights-twinkle 3.2s ease-in-out infinite; }
+@media (prefers-reduced-motion: reduce) { #scene, .lights-top::after { transition: none !important; animation: none !important; } }
diff --git a/index.html b/index.html
index eb79e7c..5d7cf13 100644
--- a/index.html
+++ b/index.html
@@ -8,196 +8,215 @@
 <meta name="description" content="Plan a date together: a shared plan you both approve, then an evening that unlocks one stop at a time.">
 <link rel="preconnect" href="https://fonts.googleapis.com">
 <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
-<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,400..900;1,9..144,400..800&display=swap" rel="stylesheet">
+<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=DM+Sans:wght@400;500;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap" rel="stylesheet">
+<link rel="stylesheet" href="css/scene.css">
 <style>
-/* ---------- tokens (v1): navy field, yellow line ---------- */
+/* ---------- the trattoria (redesign spec §2): cream on candlelight, glass cards ---------- */
 :root{
-  --navy:#0a2544;
-  --surface:#123159;
-  --surface-2:#1d4778;
-  --rail:#2f5f95;
-  --sun:#ffd23f;
-  --sky:#5cc6f5;
-  --steam:#eaf3ff;
-  --muted:#93b6d9;
-  --go:#8ce0b4;
-  --bad:#ff8d8d;
+  --bg:#1a0d0a;
+  --cream:#f7ead7;
+  --amber:#ffd27a;
+  --wine:#9a313a;
+  --wine-2:#5e1a20;
+  --muted:rgba(247,234,215,.68);
+  --line:rgba(247,234,215,.16);
+  --glass:rgba(30,14,9,.58);
+  --go:#a7e3b4;
+  --bad:#ff9b8f;
+  --yes:linear-gradient(180deg,#ffd98a,#f0a94e);
 
-  --display:"Fraunces",Georgia,"Times New Roman",serif;
-  --body:"Archivo","Helvetica Neue",Arial,sans-serif;
-  --r:14px;
-  --pad:clamp(18px,5vw,28px);
+  --display:"Playfair Display",Georgia,serif;
+  --romance:"Cormorant Garamond",Georgia,serif;
+  --body:"DM Sans",system-ui,"Helvetica Neue",Arial,sans-serif;
+  --r:18px;
+  --pad:18px;
 }
 
 *{box-sizing:border-box}
 [hidden]{display:none!important}
 html,body{margin:0;padding:0}
-body{
-  background:var(--navy);
-  color:var(--steam);
-  font-family:var(--body);
-  font-size:16px;line-height:1.55;
-  -webkit-font-smoothing:antialiased;overflow-x:hidden;
-}
-body::before{
-  content:"";position:fixed;inset:0;pointer-events:none;z-index:0;
-  background:
-    radial-gradient(58vw 40vw at 10% -6%, rgba(255,210,63,.16), transparent 62%),
-    radial-gradient(54vw 44vw at 98% 102%, rgba(92,198,245,.16), transparent 62%);
-}
-.wrap{position:relative;z-index:1;max-width:600px;margin:0 auto;padding:0 var(--pad) 72px}
-:focus-visible{outline:3px solid var(--sun);outline-offset:3px;border-radius:6px}
+body{background:var(--bg);color:var(--cream);font-family:var(--body);font-size:15px;line-height:1.5;-webkit-font-smoothing:antialiased;overflow-x:hidden}
+.wrap{position:relative;z-index:3;max-width:520px;margin:0 auto;padding:0 var(--pad) 120px}
+:focus-visible{outline:2px solid var(--amber);outline-offset:3px;border-radius:8px}
 
-.eyebrow{font-size:11px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--sun);margin:0 0 14px}
-.display{font-family:var(--display);font-weight:700;font-variation-settings:"SOFT" 40,"WONK" 1;line-height:1.02;letter-spacing:-.02em;margin:0}
-.screen{padding-top:48px}
-.page__title{font-size:clamp(30px,8vw,44px)}
-.lede{color:var(--muted);font-size:16px;margin:14px 0 26px}
+.eyebrow{font-family:var(--romance);font-style:italic;font-size:17px;color:var(--amber);margin:0 0 4px;text-shadow:0 2px 10px rgba(0,0,0,.8)}
+.eyebrow:empty{display:none}
+.display{font-family:var(--display);font-weight:700;line-height:1.1;margin:0;text-shadow:0 2px 14px rgba(0,0,0,.7)}
+.screen{padding-top:84px}
+.page__title{font-size:clamp(28px,8vw,36px)}
+.lede{color:var(--muted);font-size:14.5px;margin:8px 0 18px}
 
-/* ---------- buttons (v1) ---------- */
+/* ---------- buttons: the Yes gradient, glass ghosts ---------- */
 .btn{
   font-family:var(--body);font-size:15px;font-weight:700;text-decoration:none;display:inline-block;
-  border:0;border-radius:999px;padding:15px 30px;cursor:pointer;
-  background:var(--sun);color:#0a2544;
-  transition:transform .22s cubic-bezier(.2,.9,.3,1.3),box-shadow .2s ease,background .2s ease,color .2s ease;
-  box-shadow:0 8px 26px -12px rgba(255,210,63,.95);transform-origin:center;
+  border:0;border-radius:999px;padding:13px 26px;cursor:pointer;
+  background:var(--yes);color:#2a130c;box-shadow:0 8px 22px rgba(240,169,78,.35);
+  transition:transform .22s cubic-bezier(.2,.9,.3,1.3),box-shadow .2s ease;transform-origin:center;
 }
-.btn:hover{box-shadow:0 14px 32px -12px rgba(255,210,63,1)}
-.btn--ghost{background:transparent;color:var(--sky);border:1.5px solid var(--rail);box-shadow:none;padding:14px 24px;font-weight:600}
-.btn--ghost:hover{color:var(--steam);border-color:var(--sky);box-shadow:none}
-.btn--small{padding:10px 18px;font-size:14px}
-.btn[disabled]{opacity:.38;cursor:not-allowed;box-shadow:none}
-#no{position:relative;transition:transform .3s cubic-bezier(.2,.9,.3,1.3),font-size .3s ease,opacity .3s ease}
-.linkish{background:none;border:0;padding:0;cursor:pointer;font-family:var(--body);font-size:12.5px;color:var(--sky);text-decoration:underline;text-underline-offset:3px}
-.linkish:hover{color:var(--sun)}
+.btn:hover{box-shadow:0 10px 28px rgba(240,169,78,.55)}
+.btn--ghost{background:rgba(247,234,215,.04);color:var(--cream);border:1px solid rgba(247,234,215,.3);box-shadow:none;font-weight:600}
+.btn--ghost:hover{border-color:var(--amber);box-shadow:none}
+.btn--small{padding:8px 15px;font-size:13px}
+.btn[disabled]{opacity:.4;cursor:not-allowed;box-shadow:none}
+.linkish{background:none;border:0;padding:0;cursor:pointer;font-family:var(--body);font-size:13px;color:var(--amber);text-decoration:underline;text-underline-offset:3px}
 
-/* ---------- cards and forms ---------- */
-.card{border:1px solid var(--surface-2);border-radius:var(--r);background:var(--surface);padding:20px;margin-bottom:22px}
-.card__label{font-size:11px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:var(--sky);margin:0 0 14px}
-.field{display:block;margin:0 0 16px}
-.field>span{display:block;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--sky);margin:0 0 6px}
-.field input,.field select,.field textarea{width:100%;font:inherit;color:var(--steam);background:var(--navy);border:1.5px solid var(--rail);border-radius:10px;padding:12px 14px}
-.field textarea{min-height:84px;resize:vertical}
-.field input:focus,.field select:focus,.field textarea:focus{outline:none;border-color:var(--sun)}
+/* ---------- glass cards and forms ---------- */
+.card,.entry,.stop__body,.verdict,dialog{background:var(--glass);border:1px solid var(--line);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
+.card{border-radius:var(--r);padding:16px;margin-bottom:16px}
+.card__label,.field>span{display:block;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,210,122,.88);margin:0 0 6px 2px}
+.field{display:block;margin:0 0 12px}
+.field input,.field select,.field textarea{width:100%;font:inherit;font-size:15px;color:var(--cream);background:rgba(247,234,215,.08);border:1px solid rgba(247,234,215,.2);border-radius:12px;padding:11px 13px}
+.field input::placeholder,.field textarea::placeholder{color:rgba(247,234,215,.38)}
+.field input[type=date],.field input[type=time]{color-scheme:dark}
+.field textarea{min-height:76px;resize:vertical}
+.field input:focus,.field select:focus,.field textarea:focus{outline:none;border-color:var(--amber)}
 .err{display:block;color:var(--bad);font-size:13px;font-style:normal;font-weight:600;margin-top:6px}
 .err:empty{display:none}
-.check{display:flex;gap:10px;align-items:center;margin:0 0 18px;color:var(--muted)}
-.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
-.error{color:var(--bad);font-weight:600;margin:14px 0 0}
+.check{display:flex;gap:10px;align-items:center;margin:0 0 16px;color:var(--muted)}
+.check input{accent-color:#f0a94e;width:18px;height:18px}
+.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
+.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}
+.pair>.field{min-width:0}
+.hint.pair__hint{margin:-4px 0 14px}
+.error{color:var(--bad);font-weight:600;margin:12px 0 0}
 .error:empty{display:none}
-.hint{color:var(--muted);font-size:13px;margin:-8px 0 0}
-.linkbox{word-break:break-all;font-size:13.5px;background:var(--navy);border:1px dashed var(--rail);border-radius:10px;padding:12px;color:var(--muted);margin:0 0 14px}
-#turnstile{margin:0 0 16px;min-height:0}
+.hint{color:var(--muted);font-size:13px;margin:-4px 0 0}
+.linkbox{word-break:break-all;font-family:ui-monospace,Menlo,monospace;font-size:12px;background:rgba(0,0,0,.3);border-radius:10px;padding:10px 12px;color:var(--muted);margin:0 0 10px}
+#turnstile{margin:0 0 12px;min-height:0}
 
-/* ---------- 1. the ask (v1) ---------- */
-.ask{min-height:100svh;display:flex;flex-direction:column;justify-content:center;padding:52px 0}
-.mark{width:92px;height:92px;margin:0 0 24px;display:block}
-.wisp{transform-origin:center;animation:rise 3.4s ease-in-out infinite}
-.wisp:nth-child(2){animation-delay:.5s}
-.wisp:nth-child(3){animation-delay:1s}
-@keyframes rise{0%{opacity:0;transform:translateY(4px) scaleY(.8)}35%{opacity:.85}100%{opacity:0;transform:translateY(-13px) scaleY(1.25)}}
-.ask__title{font-size:clamp(36px,10vw,58px)}
-.ask__title em{font-style:italic;color:var(--sun);font-variation-settings:"SOFT" 60,"WONK" 1}
-.ask__body{color:var(--muted);font-size:17px;max-width:36ch;margin:22px 0 0}
-.ask__buttons{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:34px;min-height:66px}
+/* ---------- 1. the ask and sign-in, on the full scene ---------- */
+.ask{min-height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;text-align:center;padding:90px 4px 27svh}
+.ask .eyebrow{font-size:19px}
+.ask__title{font-size:clamp(30px,8.6vw,46px);line-height:1.18}
+.ask__title em{font-style:italic;color:#ffd9a8}
+.ask__body{font-family:var(--romance);font-size:clamp(19px,5vw,22px);line-height:1.35;max-width:30ch;margin:10px 0 0;text-shadow:0 2px 12px rgba(0,0,0,.9)}
+.ask__buttons{display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:22px;min-height:120px}
+#yes,#no{font-family:var(--romance);font-size:22px;font-weight:600;padding:9px 34px;border:2px solid rgba(255,220,170,.6)}
+#no{position:relative;color:#fff3e6;background:linear-gradient(180deg,var(--wine),var(--wine-2));box-shadow:0 10px 26px rgba(0,0,0,.5);transition:transform .3s cubic-bezier(.2,.9,.3,1.3),font-size .3s ease,opacity .3s ease}
+#login{min-height:100svh;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:90px 0 22svh}
+#login .page__title{font-size:clamp(28px,8vw,40px)}
+#login .lede{color:var(--cream);font-family:var(--romance);font-size:19px;text-shadow:0 2px 12px rgba(0,0,0,.9)}
+#login .card{text-align:left}
 
-/* ---------- the plan ---------- */
-.meta{color:var(--muted);font-size:12.5px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;margin:12px 0 0}
-.waiting{display:inline-block;margin:16px 0 0;padding:7px 14px;border-radius:999px;background:rgba(255,210,63,.14);color:var(--sun);font-weight:700;font-size:14px}
-.entries{list-style:none;margin:26px 0 0;padding:0}
-.entry{border:1px solid var(--surface-2);border-radius:var(--r);background:var(--surface);padding:18px;margin:0 0 14px}
-.entry--pending{border-color:var(--sun)}
-.entry__time{font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--sky);margin:0}
-.entry__name{font-family:var(--display);font-weight:600;font-size:21px;line-height:1.2;margin:4px 0 0}
-.entry__where{font-size:13.5px;color:var(--muted);margin:4px 0 0}
-.entry__about{font-size:14.5px;color:#d5e6f7;margin:8px 0 0;white-space:pre-line}
-.entry__notes{margin:10px 0 0;padding-left:18px;color:#d5e6f7;font-size:14.5px}
-.entry__links{display:flex;gap:16px;flex-wrap:wrap;margin:10px 0 0;font-size:13px}
-.out{color:var(--sky);text-underline-offset:3px}
-.status{margin:12px 0 0;font-size:13.5px;font-weight:700;color:var(--go)}
-.status--mine,.status--theirs,.status--approved{color:var(--sun)}
-.diff{margin:6px 0 0;padding-left:18px;font-size:13.5px;color:var(--muted)}
-.diff b{color:var(--steam);font-weight:600}
-.entry__actions{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0 0}
-.empty{color:var(--muted);margin:18px 0}
-.bar{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0 14px}
+/* ---------- the plan: a candle timeline ---------- */
+.meta{color:var(--muted);font-size:13px;margin:6px 0 0}
+.waiting{display:inline-block;margin:10px 0 0;padding:5px 12px;border-radius:999px;background:rgba(255,210,122,.16);color:var(--amber);font-weight:700;font-size:13px}
+.entries{list-style:none;margin:18px 0 0;padding:0}
+.entry{position:relative;border-radius:var(--r);padding:12px 14px;margin:0 0 12px 24px}
+.entry::before{content:"";position:absolute;left:-24px;top:15px;width:11px;height:11px;border-radius:50%;background:var(--amber);box-shadow:0 0 10px 3px rgba(255,190,100,.7)}
+.entry::after{content:"";position:absolute;left:-19px;top:30px;bottom:-14px;width:1.5px;background:linear-gradient(rgba(255,210,122,.7),rgba(255,210,122,.15))}
+.entry:last-child::after{display:none}
+.entry--pending{border-color:rgba(255,210,122,.65)}
+.entry--pending::before{background:var(--bg);border:2px solid var(--amber);box-shadow:none}
+.entry[data-stop="details"]{margin-left:0;margin-bottom:18px}
+.entry[data-stop="details"]::before,.entry[data-stop="details"]::after{display:none}
+.entry__time{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--amber);margin:0}
+.entry__name{font-family:var(--display);font-weight:600;font-size:18px;line-height:1.25;margin:2px 0 0}
+.entry__where{font-size:12.5px;color:var(--muted);margin:2px 0 0}
+.entry__about{font-family:var(--romance);font-style:italic;font-size:16px;margin:6px 0 0;white-space:pre-line}
+.entry__notes{margin:6px 0 0;padding-left:0;list-style:none;font-family:var(--romance);font-style:italic;font-size:16px;line-height:1.35}
+.entry__links{display:flex;gap:14px;flex-wrap:wrap;margin:6px 0 0;font-size:12.5px}
+.out{color:var(--muted);text-underline-offset:3px}
+.status{display:inline-block;margin:8px 0 0;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;color:var(--go);background:rgba(167,227,180,.1)}
+.status--mine,.status--theirs,.status--approved{color:var(--amber);background:rgba(255,210,122,.16)}
+.diff{margin:6px 0 0;padding-left:16px;font-size:12.5px;color:var(--muted)}
+.diff b{color:var(--cream);font-weight:600}
+.entry__actions{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0 0}
+.entry__actions .btn--small{padding:6px 12px;font-size:12px}
+.empty{font-family:var(--romance);font-style:italic;font-size:18px;color:var(--muted);margin:14px 0 14px 24px}
+.bar{display:flex;gap:10px;flex-wrap:wrap;margin:20px 0 12px}
 
-dialog{background:var(--surface);color:var(--steam);border:1px solid var(--rail);border-radius:var(--r);padding:22px;width:min(560px,calc(100vw - 24px));max-height:calc(100svh - 24px)}
-dialog::backdrop{background:rgba(5,15,30,.72)}
-.dialog__title{font-size:26px;margin:0 0 20px}
+/* ---------- forms: sheets that slide up from the bottom ---------- */
+dialog{color:var(--cream);background:rgba(28,12,8,.95);border-radius:24px 24px 0 0;border-bottom:0;padding:22px 18px 26px;margin:auto auto 0;width:min(560px,100vw);max-width:100vw;max-height:88svh;overflow:auto}
+dialog[open]{animation:sheet-up .32s cubic-bezier(.2,.7,.3,1)}
+dialog::backdrop{background:rgba(10,4,2,.6)}
+@keyframes sheet-up{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}
+.dialog__title{font-size:22px;margin:0 0 16px}
 
-#toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:10;margin:0;pointer-events:none;background:var(--steam);color:var(--navy);font-weight:700;padding:12px 20px;border-radius:999px;max-width:calc(100vw - 32px);box-shadow:0 10px 30px -10px rgba(0,0,0,.6)}
+#toast{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:40;margin:0;pointer-events:none;background:var(--cream);color:#2a130c;font-weight:700;font-size:14px;padding:11px 18px;border-radius:999px;max-width:calc(100vw - 32px);box-shadow:0 10px 30px -10px rgba(0,0,0,.6)}
 #toast:empty{padding:0;box-shadow:none}
-#mute{position:fixed;right:14px;top:14px;z-index:10;width:44px;height:44px;border-radius:50%;border:1.5px solid var(--rail);background:var(--surface);font-size:18px;cursor:pointer}
 
-/* ---------- the night (v1's line) ---------- */
-.journey{padding-top:48px}
-.journey__title{font-size:clamp(27px,7vw,38px);margin-bottom:10px}
-.journey__meta{color:var(--muted);font-size:12.5px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;margin:0 0 10px}
-.journey__tools{margin:0 0 34px;display:flex;gap:18px;flex-wrap:wrap}
+/* ---------- the song: the Now Playing pill is the mute button ---------- */
+#mute{font:inherit;color:var(--cream);text-align:left;cursor:pointer;max-width:calc(100vw - 32px)}
+#mute .np-icon{margin-left:4px;font-size:15px}
+
+/* ---------- the night: the same timeline, as a tracker ---------- */
+.journey{padding-top:84px}
+.journey__title{font-size:clamp(26px,7vw,34px);margin-bottom:4px}
+.journey__meta{color:var(--muted);font-size:13px;margin:0 0 8px}
+.journey__tools{margin:0 0 22px;display:flex;gap:18px;flex-wrap:wrap}
 
 .stops{list-style:none;margin:0;padding:0}
-.stop{position:relative;padding:0 0 30px 54px;border-radius:12px}
-.stop::before{content:"";position:absolute;left:15px;top:8px;bottom:-2px;width:4px;background:var(--rail);border-radius:2px;transition:background .5s ease}
-.stop:last-child::before{bottom:auto;height:22px}
-.stop.is-done::before{background:var(--sun)}
-.stop.is-current::before{background:linear-gradient(var(--sun) 22px,var(--rail) 22px)}
-.stop__dot{
-  position:absolute;left:6px;top:8px;width:22px;height:22px;border-radius:50%;
-  border:4px solid var(--rail);background:var(--navy);
-  transition:border-color .4s ease,background .4s ease,transform .4s ease;
-  display:grid;place-items:center
-}
-.stop.is-done .stop__dot{border-color:var(--sun);background:var(--sun)}
-.stop.is-done .stop__dot::after{content:"";width:5px;height:9px;margin-top:-2px;border:solid #0a2544;border-width:0 2.5px 2.5px 0;transform:rotate(43deg)}
-.stop.is-current .stop__dot{border-color:var(--sun);transform:scale(1.2);animation:pulse 2.2s ease-out infinite}
-@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(255,210,63,.55)}70%{box-shadow:0 0 0 13px rgba(255,210,63,0)}100%{box-shadow:0 0 0 0 rgba(255,210,63,0)}}
-.stop__time{font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--sky);display:block;margin-bottom:5px}
-.stop.is-current .stop__time{color:var(--sun)}
-.stop__name{font-family:var(--display);font-weight:600;font-variation-settings:"SOFT" 30,"WONK" 1;font-size:23px;line-height:1.2;letter-spacing:-.01em;margin:0}
-.stop__where{font-size:13px;color:var(--muted);margin:5px 0 0}
-.stop.is-locked{opacity:.3}
+.stop{position:relative;padding:0 0 22px 30px;border-radius:12px}
+.stop::before{content:"";position:absolute;left:8px;top:14px;bottom:-4px;width:1.5px;background:rgba(255,210,122,.18)}
+.stop:last-child::before{display:none}
+.stop.is-done::before{background:rgba(255,210,122,.75)}
+.stop__dot{position:absolute;left:3px;top:4px;width:12px;height:12px;border-radius:50%;background:var(--bg);border:2px solid rgba(255,210,122,.6);transition:all .4s ease}
+.stop.is-done .stop__dot{background:var(--amber);border-color:var(--amber);box-shadow:0 0 10px 3px rgba(255,190,100,.7)}
+.stop.is-current .stop__dot{left:1px;top:2px;width:16px;height:16px;background:var(--amber);border-color:var(--amber);animation:candle 2.4s ease-in-out infinite}
+@keyframes candle{0%,100%{box-shadow:0 0 12px 5px rgba(255,190,100,.8)}50%{box-shadow:0 0 18px 8px rgba(255,170,80,.95)}}
+.stop__time{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--amber);display:block;margin-bottom:2px}
+.stop__name{font-family:var(--display);font-weight:600;font-size:19px;line-height:1.25;margin:0}
+.stop__where{font-size:12.5px;color:var(--muted);margin:2px 0 0}
+.stop.is-locked{opacity:.5}
 .stop.is-locked .stop__body,.stop.is-done .stop__body{display:none}
+.stop__next{display:none;font-size:12px;color:var(--muted);margin:2px 0 0}
+.stop.is-current + .stop.is-locked .stop__next{display:block}
 .stop.is-done{cursor:pointer}
-.stop.is-done:hover,.stop.is-done:focus-visible{background:rgba(92,198,245,.07)}
-.stop__revisit{display:none;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--sky);margin:8px 0 0}
+.stop.is-done:hover,.stop.is-done:focus-visible{background:rgba(255,210,122,.05)}
+.stop__revisit{display:none;font-size:11px;color:var(--muted);margin:4px 0 0}
 .stop.is-done .stop__revisit{display:block}
-.stop__body{margin-top:16px;background:var(--surface);border:1px solid var(--surface-2);border-radius:var(--r);padding:20px;animation:slide .5s cubic-bezier(.2,.7,.3,1) both}
+.stop__body{margin-top:10px;border-radius:var(--r);border-color:var(--amber);box-shadow:0 0 0 1px rgba(255,210,122,.35),0 10px 30px rgba(255,170,80,.2);padding:14px;animation:slide .5s cubic-bezier(.2,.7,.3,1) both}
 @keyframes slide{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
-.stop__note{margin:0;font-size:15.5px;color:#d5e6f7}
-.stop__note + .stop__note{margin-top:12px}
-.stop__foot{margin-top:20px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
-.stop__score{display:none;margin-top:8px;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--sun)}
+.stop__note{margin:0;font-family:var(--romance);font-style:italic;font-size:17px;line-height:1.35}
+.stop__note + .stop__note{margin-top:8px}
+.stop__foot{margin-top:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
+.stop__score{display:none;margin-top:2px;font-size:12px;color:var(--muted)}
 .stop.is-done .stop__score:not(:empty){display:block}
 
-.rate{margin-top:20px;padding-top:18px;border-top:1px solid var(--surface-2)}
-.rate__label{font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--sky);margin:0 0 12px}
-.rate__row{display:flex;gap:10px}
-.rate__btn{width:44px;height:44px;border-radius:50%;cursor:pointer;padding:0;border:2px solid var(--rail);background:transparent;font-family:var(--body);font-size:13px;font-weight:700;color:var(--muted);transition:all .18s ease}
-.rate__btn:hover{border-color:var(--sun);color:var(--sun);transform:translateY(-2px)}
-.rate__btn.is-on{background:var(--sun);border-color:var(--sun);color:#0a2544}
+.rate{margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
+.rate__label{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--amber);margin:0 0 8px}
+.rate__row{display:flex;gap:6px}
+.rate__btn{flex:1;height:36px;border-radius:12px;cursor:pointer;padding:0;border:1px solid rgba(255,210,122,.38);background:transparent;font-family:var(--body);font-size:12.5px;font-weight:700;color:var(--amber);transition:all .18s ease}
+.rate__btn:hover{border-color:var(--amber)}
+.rate__btn.is-on{background:linear-gradient(135deg,#ffd27a,#e0894b);border-color:transparent;color:#2a130c}
 
 .finale:not([hidden]){animation:slide .6s cubic-bezier(.2,.7,.3,1) both}
-.verdict{border:1px solid var(--rail);border-radius:var(--r);padding:22px;background:linear-gradient(160deg,rgba(255,210,63,.16),rgba(92,198,245,.10));margin-bottom:26px}
-.verdict__label{font-size:11px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:var(--sun);margin:0 0 8px}
-.verdict__name{font-family:var(--display);font-weight:700;font-size:27px;line-height:1.15;margin:0}
-.verdict__sub{color:var(--muted);font-size:14px;margin:8px 0 0}
+.verdict{border-radius:var(--r);padding:18px;border-color:rgba(255,210,122,.55);margin-bottom:16px;box-shadow:0 10px 30px rgba(255,170,80,.18)}
+.verdict__label{font-family:var(--romance);font-style:italic;font-size:17px;color:var(--amber);margin:0 0 2px}
+.verdict__name{font-family:var(--display);font-weight:700;font-size:26px;line-height:1.15;margin:0}
+.verdict__sub{color:var(--muted);font-size:13.5px;margin:6px 0 0}
 .board{list-style:none;margin:0;padding:0}
-.board li{display:flex;justify-content:space-between;gap:14px;padding:9px 0;border-bottom:1px solid var(--surface-2);font-size:15px}
+.board li{display:flex;justify-content:space-between;gap:14px;padding:8px 0;border-bottom:1px solid var(--line);font-size:14.5px}
 .board li:last-child{border-bottom:0}
-.board b{font-weight:500;color:#d5e6f7}
-.board span{font-weight:700;color:var(--sun);font-variant-numeric:tabular-nums}
-.finale__title{font-size:clamp(29px,8vw,42px);margin-bottom:16px}
-.signoff{margin-top:38px;padding-top:20px;border-top:1px solid var(--surface-2);color:var(--muted);font-size:13px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center}
+.board b{font-weight:500}
+.board span{font-weight:700;color:var(--amber);font-variant-numeric:tabular-nums}
+.finale__title{font-size:clamp(28px,8vw,38px);margin:10px 0 2px}
+.finale__sub{font-family:var(--romance);font-style:italic;font-size:20px;margin:0 0 18px}
+.signoff{margin-top:30px;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:13px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;align-items:center}
 
-.foot{position:relative;z-index:1;text-align:center;padding:0 var(--pad) 32px;font-size:12.5px;color:var(--muted)}
-.foot a{color:var(--sky);text-underline-offset:3px}
-.foot a:hover{color:var(--sun)}
+.foot{position:relative;z-index:3;text-align:center;padding:0 var(--pad) 32px;font-size:12px;color:var(--muted)}
+.foot a{color:var(--muted);text-underline-offset:3px}
 
 @media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
 </style>
 </head>
 <body>
+<!-- The trattoria (css/scene.css): the full scene on the ask and sign-in, dimmed behind everything else. -->
+<div id="scene" aria-hidden="true">
+  <div class="room"></div>
+  <div class="window"><div class="street"><div class="stars"></div><div class="buildings"></div><div class="vespa"></div></div><div class="window-frame"></div></div>
+  <div class="string-lights"></div>
+  <div class="table">
+    <div class="dish"><span class="steam s1"></span><span class="steam s2"></span><span class="steam s3"></span></div>
+    <div class="bottle red"></div><div class="bottle white"></div>
+    <div class="glass left"></div><div class="glass right"></div>
+    <div class="flask-vase"><span class="flower"></span></div>
+    <div class="candle"><span class="flame"></span><span class="glow"></span></div>
+  </div>
+  <div class="motes"></div>
+</div>
+<div class="lights-top" aria-hidden="true"></div>
 <div class="wrap">
 
   <!-- ============ NEW PLAN (the owner) ============ -->
@@ -207,13 +226,20 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
     <p class="lede">You each get your own link. Every change waits for the other's yes.</p>
     <form id="newPlanForm" class="card">
       <label class="field" data-field="title"><span>Title</span><input name="title" maxlength="80" required placeholder="Pizza and a bookshop"><em class="err"></em></label>
-      <label class="field" data-field="date"><span>Date</span><input name="date" type="date" required><em class="err"></em></label>
-      <label class="field" data-field="area"><span>Area · optional</span><input name="area" maxlength="80" placeholder="Neighbourhood or city"><em class="err"></em></label>
+      <div class="pair">
+        <label class="field" data-field="date"><span>Date</span><input name="date" type="date" required><em class="err"></em></label>
+        <label class="field" data-field="area"><span>Area · optional</span><input name="area" maxlength="80" placeholder="West Village"><em class="err"></em></label>
+      </div>
       <label class="field" data-field="about"><span>About us · optional</span><textarea name="about" maxlength="500" placeholder="She's a chemistry researcher, loves coffee and bookshops"></textarea><em class="err"></em></label>
-      <label class="field" data-field="host.name"><span>Your name</span><input name="hostName" maxlength="40" required autocomplete="given-name"><em class="err"></em></label>
-      <label class="field" data-field="host.phone"><span>Your phone, with country code</span><input name="hostPhone" type="tel" required autocomplete="tel" placeholder="+1 555 123 4567"><em class="err"></em></label>
-      <label class="field" data-field="guest.name"><span>Their name</span><input name="guestName" maxlength="40" required><em class="err"></em></label>
-      <label class="field" data-field="guest.phone"><span>Their phone, with country code</span><input name="guestPhone" type="tel" required placeholder="+1 555 765 4321"><em class="err"></em></label>
+      <div class="pair">
+        <label class="field" data-field="host.name"><span>Your name</span><input name="hostName" maxlength="40" required autocomplete="given-name"><em class="err"></em></label>
+        <label class="field" data-field="guest.name"><span>Their name</span><input name="guestName" maxlength="40" required><em class="err"></em></label>
+      </div>
+      <div class="pair">
+        <label class="field" data-field="host.phone"><span>Your phone</span><input name="hostPhone" type="tel" required autocomplete="tel" placeholder="+1 555 123 4567"><em class="err"></em></label>
+        <label class="field" data-field="guest.phone"><span>Their phone</span><input name="guestPhone" type="tel" required placeholder="+1 555 765 4321"><em class="err"></em></label>
+      </div>
+      <p class="hint pair__hint">Phone numbers with their country code. Each of you signs in with your own.</p>
       <label class="field" data-field="owner"><span>Owner key · asked once</span><input name="owner" type="password" autocomplete="off"><em class="err"></em></label>
       <button class="btn" type="submit">Create the plan</button>
     </form>
@@ -239,16 +265,6 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
 
   <!-- ============ THE ASK (guest, first visit) ============ -->
   <section class="ask" id="ask" hidden>
-    <svg class="mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
-      <g stroke="#ffd23f" stroke-width="2.2" stroke-linecap="round" opacity=".95">
-        <path class="wisp" d="M22 17c3-3.2 0-6.4 2.6-9.6"/>
-        <path class="wisp" d="M32 14c3-3.2 0-6.4 2.6-9.6"/>
-        <path class="wisp" d="M42 17c3-3.2 0-6.4 2.6-9.6"/>
-      </g>
-      <path d="M8 44c0-12.7 10.7-23 24-23s24 10.3 24 23" fill="#eaf3ff"/>
-      <path d="M4 44h56c0 5.5-4.5 10-10 10H14C8.5 54 4 49.5 4 44z" fill="#c9dcf0"/>
-      <path d="M24 25.5c2.6 4.6 2.6 9.2 0 13.8M32 22.6v18M40 25.5c-2.6 4.6-2.6 9.2 0 13.8" stroke="#a9c3dd" stroke-width="1.6" stroke-linecap="round"/>
-    </svg>
     <p class="eyebrow" id="eyebrow"></p>
     <h1 class="display ask__title" id="headline"></h1>
     <p class="ask__body" id="intro"></p>
@@ -262,7 +278,7 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
   <section class="screen" id="login" hidden>
     <p class="eyebrow" id="loginEyebrow"></p>
     <h1 class="display page__title">Let's confirm the bond.</h1>
-    <p class="lede">The one this plan was made with. You stay signed in on this phone.</p>
+    <p class="lede">The number this plan was made with. You stay signed in on this phone.</p>
     <form id="loginForm" class="card">
       <label class="field"><span>Your phone number, with country code</span><input name="phone" type="tel" autocomplete="tel" required placeholder="+1 555 123 4567"></label>
       <div id="turnstile"></div>
@@ -356,7 +372,12 @@ dialog::backdrop{background:rgba(5,15,30,.72)}
 </dialog>
 
 <p id="toast" role="status"></p>
-<button id="mute" type="button" aria-label="Mute the song" hidden>🔊</button>
+<button id="mute" type="button" aria-label="Mute the song" hidden>
+  <span class="vinyl" aria-hidden="true"><span class="vinyl-hole"></span></span>
+  <span class="np-text" aria-hidden="true"><span class="np-title">Scenes from an Italian Restaurant</span><span class="np-artist">Billy Joel · 1977</span></span>
+  <span class="equalizer" aria-hidden="true"><span class="bar"></span><span class="bar"></span><span class="bar"></span><span class="bar"></span><span class="bar"></span></span>
+  <span class="np-icon" aria-hidden="true">🔊</span>
+</button>
 <audio id="song" src="assets/song.mp3" loop preload="metadata"></audio>
 
 <footer class="foot">
diff --git a/js/night.js b/js/night.js
index 1308c4b..9f9f645 100644
--- a/js/night.js
+++ b/js/night.js
@@ -30,6 +30,7 @@ export function startNight(plan, planId, back) {
     el("span", { class: "stop__time" }, fmtTime(s.time)),
     el("h3", { class: "stop__name" }, s.name),
     s.address && el("p", { class: "stop__where" }, s.address),
+    el("p", { class: "stop__next" }, t.next),
     el("p", { class: "stop__score", "data-score": true }),
     el("p", { class: "stop__revisit" }, "Tap to revisit ↩"),
     el("div", { class: "stop__body" },
diff --git a/js/plan.js b/js/plan.js
index ce9c7bd..a9317aa 100644
--- a/js/plan.js
+++ b/js/plan.js
@@ -174,7 +174,7 @@ function openNight() {
   if ($("song").paused) {
     // A reload reopens the night without a tap, and iPhone plays audio only from one: offer the song.
     const mute = $("mute");
-    mute.textContent = "🔇";
+    mute.querySelector(".np-icon").textContent = "🔇";
     mute.setAttribute("aria-label", "Play the song");
     mute.onclick = playSong;
     mute.hidden = false;
diff --git a/js/ui.js b/js/ui.js
index e657ebf..726faef 100644
--- a/js/ui.js
+++ b/js/ui.js
@@ -16,8 +16,10 @@ export function el(tag, attrs = {}, ...kids) {
 }
 
 const SCREENS = ["newPlan", "links", "ask", "login", "message", "plan", "night"];
+// The scene is in full view on the ask and sign-in, and dimmed behind every other screen (redesign §2).
 export function show(id) {
   for (const s of SCREENS) $(s).hidden = s !== id;
+  document.body.classList.toggle("dim", id !== "ask" && id !== "login");
   window.scrollTo({ top: 0 });
 }
 
@@ -81,13 +83,16 @@ export async function share(text) {
 }
 
 // The song (spec §9). play() must run inside the tap handler, before any await, or iPhone blocks it.
+// The Now Playing pill is the mute button; its vinyl and equalizer move only while the song is heard.
 export function playSong() {
   const song = $("song");
   const mute = $("mute");
   const label = () => {
-    mute.textContent = song.muted ? "🔇" : "🔊";
+    mute.querySelector(".np-icon").textContent = song.muted ? "🔇" : "🔊";
     mute.setAttribute("aria-label", song.muted ? "Unmute the song" : "Mute the song");
   };
+  song.onplaying = song.onpause = song.onvolumechange = () =>
+    document.body.classList.toggle("playing", !song.paused && !song.muted);
   song.muted = false;
   label();
   song.play().then(() => (mute.hidden = false)).catch(() => {});
~~~

```bash
awk -v id=t3-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test && npm run e2e`
Expected: `npm test` gives `ℹ pass 75`, `ℹ fail 0`; `npm run e2e` gives `ℹ pass 20`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add index.html css js worker/e2e
git commit -m "The trattoria look: the scene, the dim room, the candle timeline"
```

---

### Task 4: The chat sheet

**Files:**
- Create: `js/chat.js`
- Modify: `js/plan.js` (the poll moves to `chat.js`; `send()`), `js/lib.js` (`clientId()`, `unread()`),
  `js/config.js` (`messageTo`, `noMessages`), `js/ui.js`, `index.html` (the sheet and its CSS)
- Test: `worker/test/page.test.js`, `worker/e2e/page.test.mjs`

- [ ] **Step 1: Add the failing tests**

Four browser tests: a message reaches the other phone and the unread dot clears when the sheet opens;
markup arrives as text within one 3 s poll; an offline send keeps the text and posts once; Enter
while a message is still sending does nothing. Plus a unit test for `clientId()` and `unread()`:

<!-- patch t4-test -->
~~~diff
diff --git a/worker/e2e/page.test.mjs b/worker/e2e/page.test.mjs
index 7ba4420..172c2ce 100644
--- a/worker/e2e/page.test.mjs
+++ b/worker/e2e/page.test.mjs
@@ -350,6 +350,86 @@ test("the details change like a stop, and the header follows once agreed", async
   await host.locator("#planMeta", { hasText: "Greenwich Village" }).waitFor();
 });
 
+// Makes a page re-read the plan now, as when the phone wakes, instead of waiting for the 30 s poll.
+const wake = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
+
+test("chat: his message reaches her, the unread dot shows until she opens the sheet, Escape closes it", async () => {
+  assert.equal(await host.isVisible("#chat"), true);
+  assert.equal(await host.isVisible("#thread"), false); // closed: only the peek
+  assert.equal(await host.textContent("#chatPeek"), "No messages yet.");
+  assert.equal(await host.getAttribute("#chatInput", "placeholder"), "Message Ana…");
+  await host.click("#chatInput"); // focusing the input opens the sheet
+  await host.locator("#chat.open #thread").waitFor();
+  await host.keyboard.type("Gelato after? 🍨");
+  await host.keyboard.press("Shift+Enter"); // a line break, not a send
+  await host.keyboard.type("My treat");
+  await host.keyboard.press("Enter");
+  await host.locator("#thread .msg--me", { hasText: "My treat" }).waitFor();
+  assert.equal(await host.locator("#thread .msg--me .msg__text").textContent(), "Gelato after? 🍨\nMy treat");
+  assert.equal(await host.inputValue("#chatInput"), "");
+
+  await wake(guest);
+  await guest.locator("#chatGrab.unread").waitFor();
+  assert.equal(await guest.textContent("#chatPeek"), "Sam: Gelato after? 🍨\nMy treat");
+  await guest.click("#chatPeek");
+  await guest.locator("#chat.open").waitFor();
+  await guest.locator("#chatGrab:not(.unread)").waitFor();
+  assert.equal(await guest.locator("#thread .msg--them .msg__who").textContent(), "Sam");
+  await guest.keyboard.press("Escape");
+  await guest.locator("#chat:not(.open)").waitFor();
+});
+
+test("chat: her markup arrives as text, and his open sheet picks it up within one 3 s poll", async () => {
+  const xss = '<img src=x onerror="window.__xss=1">';
+  await guest.fill("#chatInput", xss);
+  await guest.press("#chatInput", "Enter");
+  await guest.locator("#thread .msg--me", { hasText: "<img" }).waitFor();
+  await host.locator("#thread .msg--them", { hasText: "<img" }).waitFor({ timeout: 6000 }); // no wake: the poll
+  assert.equal(await host.locator("#thread .msg--them .msg__text").textContent(), xss);
+  assert.equal(await host.locator("#thread img").count(), 0);
+  assert.equal(await host.evaluate(() => window.__xss), undefined);
+  assert.equal(await host.isVisible("#chatGrab.unread"), false); // he's looking at it
+});
+
+test("chat: an offline send keeps the text to send again, and it posts once", async () => {
+  await guestCtx.setOffline(true);
+  try {
+    await guest.fill("#chatInput", "See you at 7 💛");
+    await guest.press("#chatInput", "Enter");
+    await guest.locator("#toast", { hasText: "Couldn't save, check your connection" }).waitFor();
+    assert.equal(await guest.inputValue("#chatInput"), "See you at 7 💛");
+  } finally {
+    await guestCtx.setOffline(false);
+  }
+  await guest.press("#chatInput", "Enter");
+  await guest.locator("#thread .msg--me", { hasText: "See you at 7" }).waitFor();
+  assert.equal(await guest.locator("#thread .msg", { hasText: "See you at 7" }).count(), 1);
+  await guest.keyboard.press("Escape");
+  await host.keyboard.press("Escape");
+  await host.locator("#chat:not(.open)").waitFor();
+});
+
+test("chat: Enter while a message is still sending does nothing, and what was typed meanwhile stays", async () => {
+  await guest.route("**/messages", async (route) => {
+    await sleep(600); // a slow network
+    await route.continue();
+  });
+  try {
+    await guest.fill("#chatInput", "one");
+    await guest.press("#chatInput", "Enter");
+    await guest.type("#chatInput", " two");
+    await guest.press("#chatInput", "Enter"); // still sending "one": ignored
+    await guest.locator("#thread .msg--me", { hasText: /^one$/ }).waitFor();
+    await sleep(800);
+    assert.equal(await guest.inputValue("#chatInput"), "one two");
+    assert.equal(await guest.locator("#thread .msg--me", { hasText: /^one$/ }).count(), 1);
+  } finally {
+    await guest.unroute("**/messages");
+  }
+  await guest.fill("#chatInput", "");
+  await guest.keyboard.press("Escape");
+});
+
 test("Start the night waits until nothing is pending; Tell shares the plain link", async () => {
   await host.click("#addStop");
   await saveStop(host, { time: "21:00", name: "Bookshop", notes: "Find each other a book under $15", rate: true });
@@ -368,6 +448,7 @@ test("Start the night waits until nothing is pending; Tell shares the plain link
 test("the night: stops unlock one at a time, it survives a reload, and the finale names the winner", async () => {
   await host.click("#startNight");
   await host.locator("#night").waitFor();
+  assert.equal(await host.isVisible("#chat"), true); // the chat stays one pull away on the night
   assert.equal(await host.evaluate(() => document.getElementById("song").paused), false);
   assert.equal(await host.textContent("#journeyTitle"), "Pizza <b>night</b>");
   assert.equal(await host.textContent("#journeyStep"), "Tonight · step 1 of 2");
@@ -406,6 +487,7 @@ test("only the host can delete the plan; then it's gone for both", async () => {
   host.once("dialog", (d) => d.accept());
   await host.click("#deletePlan");
   await host.locator("#messageTitle", { hasText: "Plan deleted" }).waitFor();
+  assert.equal(await host.isHidden("#chat"), true);
   await guest.reload();
   await guest.locator("#messageTitle", { hasText: "Plan not found" }).waitFor();
 });
diff --git a/worker/test/page.test.js b/worker/test/page.test.js
index da90880..9bbbb98 100644
--- a/worker/test/page.test.js
+++ b/worker/test/page.test.js
@@ -63,6 +63,21 @@ test("changes lists only the fields that differ, as old → new", () => {
     [{ label: "Notes", from: "a / b", to: "a / b" }]);
 });
 
+test("chat: clientIds are 16 URL-safe characters, and the unread dot ignores your own messages", () => {
+  const ids = new Set(Array.from({ length: 50 }, lib.clientId));
+  assert.equal(ids.size, 50);
+  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]{16}$/);
+  const m = (id, by) => ({ id, by, text: id });
+  const list = [m("a", "guest"), m("b", "host"), m("c", "guest")];
+  assert.equal(lib.unread([], "", "host"), false);
+  assert.equal(lib.unread(list, "", "host"), true); // never opened
+  assert.equal(lib.unread(list, "b", "host"), true); // her "c" came after
+  assert.equal(lib.unread(list, "c", "host"), false);
+  assert.equal(lib.unread([m("a", "host"), m("b", "guest")], "a", "guest"), false); // only her own after what she saw
+  assert.equal(lib.unread(list, "gone", "guest"), true); // the seen one was pushed out
+  assert.equal(lib.errorText(400, { field: "text" }), "A message can be up to 1,000 characters");
+});
+
 test("the words: names when the link has them, plurals, steps and yields", () => {
   assert.equal(WORDS.askEyebrow("Ana", "Sam"), "for Ana, from Sam");
   assert.equal(WORDS.askEyebrow("", ""), "for you");
~~~

```bash
awk -v id=t4-test '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd worker && npm test`
Expected: `ℹ pass 75`, `ℹ fail 1`: `chat: clientIds are 16 URL-safe characters, and the unread dot
ignores your own messages` (`js/lib.js` has no `clientId` yet).

Run: `cd worker && npm run e2e`
Expected: `ℹ pass 18`, `ℹ fail 6`: the four `chat:` tests (there is no `#chat` yet), plus
`the night: …` and `only the host can delete the plan; …`, which now check that the sheet shows on
the night and is hidden after the delete.

- [ ] **Step 3: Add the sheet**

<!-- patch t4-src -->
~~~diff
diff --git a/index.html b/index.html
index 5d7cf13..19cfd40 100644
--- a/index.html
+++ b/index.html
@@ -126,6 +126,29 @@ body{background:var(--bg);color:var(--cream);font-family:var(--body);font-size:1
 .empty{font-family:var(--romance);font-style:italic;font-size:18px;color:var(--muted);margin:14px 0 14px 24px}
 .bar{display:flex;gap:10px;flex-wrap:wrap;margin:20px 0 12px}
 
+/* ---------- the chat sheet: peeks at the bottom, pulls up over the timeline ---------- */
+.sheet{position:fixed;z-index:20;left:0;right:0;bottom:0;margin:0 auto;max-width:560px;display:flex;flex-direction:column;padding:4px 14px calc(12px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;background:rgba(28,12,8,.94);border:1px solid var(--line);border-bottom:0;box-shadow:0 -12px 30px rgba(0,0,0,.55);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);transition:top .3s cubic-bezier(.2,.7,.3,1)}
+.sheet.open{top:76px}
+.sheet__grab{position:relative;align-self:center;width:100%;height:20px;padding:0;border:0;background:none;cursor:pointer;touch-action:none}
+.sheet__grab span{display:block;width:38px;height:4px;margin:0 auto;border-radius:4px;background:rgba(247,234,215,.3)}
+.sheet__grab.unread::after{content:"";position:absolute;top:3px;left:calc(50% + 26px);width:9px;height:9px;border-radius:50%;background:var(--amber);box-shadow:0 0 8px 2px rgba(255,190,100,.8)}
+.sheet__peek{margin:0 4px 8px;font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
+.sheet.open .sheet__peek{display:none}
+.thread{display:none;list-style:none;margin:0;padding:6px 2px 10px;overflow-y:auto;overscroll-behavior:contain}
+.sheet.open .thread{display:flex;flex-direction:column;gap:6px;flex:1}
+.msg{max-width:84%;padding:8px 12px;border-radius:16px;font-size:14px;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere}
+.msg__who{display:block;font-size:11px;color:var(--muted);margin-bottom:1px}
+.msg--me{align-self:flex-end;background:var(--cream);color:#2a130c;border-bottom-right-radius:5px}
+.msg--them{align-self:flex-start;background:rgba(247,234,215,.1);border-bottom-left-radius:5px}
+.msg--ai{align-self:flex-start;background:linear-gradient(135deg,rgba(255,210,122,.18),rgba(192,57,43,.2));border:1px solid rgba(255,210,122,.32);border-bottom-left-radius:5px}
+.msg--ai .msg__who{color:var(--amber)}
+.msg--system{align-self:center;max-width:92%;background:none;padding:2px 8px;font-size:12px;color:var(--muted);text-align:center}
+.composer{display:flex;align-items:flex-end;gap:8px;padding:6px 6px 6px 14px;border-radius:22px;background:rgba(247,234,215,.08);border:1px solid rgba(247,234,215,.18)}
+.composer textarea{flex:1;min-width:0;resize:none;border:0;background:none;color:var(--cream);font:inherit;font-size:15px;line-height:1.4;padding:6px 0;max-height:120px;outline:none}
+.composer textarea::placeholder{color:rgba(247,234,215,.42)}
+.send{flex:none;width:34px;height:34px;border-radius:50%;border:0;cursor:pointer;background:linear-gradient(135deg,#ffd27a,#e0894b);color:#2a130c;font-size:17px;font-weight:700}
+.send[disabled]{opacity:.5}
+
 /* ---------- forms: sheets that slide up from the bottom ---------- */
 dialog{color:var(--cream);background:rgba(28,12,8,.95);border-radius:24px 24px 0 0;border-bottom:0;padding:22px 18px 26px;margin:auto auto 0;width:min(560px,100vw);max-width:100vw;max-height:88svh;overflow:auto}
 dialog[open]{animation:sheet-up .32s cubic-bezier(.2,.7,.3,1)}
@@ -338,6 +361,17 @@ dialog::backdrop{background:rgba(10,4,2,.6)}
 
 </div>
 
+<!-- ============ THE CHAT SHEET (redesign spec §5): peeks under the plan and the night ============ -->
+<section class="sheet" id="chat" hidden aria-label="Chat">
+  <button class="sheet__grab" id="chatGrab" type="button" aria-label="Open the chat" aria-expanded="false"><span></span></button>
+  <p class="sheet__peek" id="chatPeek"></p>
+  <ol class="thread" id="thread" aria-live="polite"></ol>
+  <form class="composer" id="chatForm">
+    <textarea id="chatInput" name="text" rows="1" maxlength="1000" aria-label="Message" enterkeyhint="send"></textarea>
+    <button class="send" type="submit" aria-label="Send">↑</button>
+  </form>
+</section>
+
 <!-- ============ FORMS ============ -->
 <dialog id="stopDialog">
   <form id="stopForm">
diff --git a/js/chat.js b/js/chat.js
new file mode 100644
index 0000000..18497cb
--- /dev/null
+++ b/js/chat.js
@@ -0,0 +1,130 @@
+import { WORDS } from "./config.js";
+import { clientId, errorText, unread } from "./lib.js";
+import { $, el, toast } from "./ui.js";
+
+// The chat sheet (redesign spec §5): it peeks under the timeline with the latest message and pulls up
+// into the whole thread. It also owns the plan's poll timer: every 3 s while open, 30 s while closed,
+// never while the page is hidden.
+// api = { state: () => ({ plan, me }), refresh: () => Promise, send: (body) => Promise<{ status, body }> }
+const OPEN_MS = 3_000;
+const CLOSED_MS = 30_000;
+let api;
+let planId = "";
+let timer = 0;
+let draft = null; // { text, clientId }: a retry of the same text reuses its clientId, so it can't post twice
+let sending = false; // one send at a time: Enter while one is in flight does nothing
+
+const sheet = () => $("chat");
+const isOpen = () => sheet().classList.contains("open");
+const seenKey = () => `dnp:${planId}:seen`;
+
+export function startChat(id, planApi) {
+  planId = id;
+  api = planApi;
+  const grab = $("chatGrab");
+  const input = $("chatInput");
+  let startY = null;
+  let dragged = false;
+  grab.onpointerdown = (e) => (startY = e.clientY);
+  grab.onpointerup = (e) => {
+    const dy = startY === null ? 0 : e.clientY - startY;
+    startY = null;
+    dragged = Math.abs(dy) > 30;
+    if (dragged) setOpen(dy < 0); // drag up opens, drag down closes
+  };
+  grab.onclick = () => (dragged ? (dragged = false) : setOpen(!isOpen()));
+  $("chatPeek").onclick = () => setOpen(true);
+  input.onfocus = () => setOpen(true);
+  input.oninput = () => grow(input);
+  input.onkeydown = (e) => {
+    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
+      e.preventDefault();
+      $("chatForm").requestSubmit();
+    }
+  };
+  $("chatForm").onsubmit = (e) => {
+    e.preventDefault();
+    send();
+  };
+  document.addEventListener("keydown", (e) => {
+    if (e.key === "Escape" && isOpen() && !document.querySelector("dialog[open]")) setOpen(false);
+  });
+  document.addEventListener("pointerdown", (e) => {
+    if (isOpen() && !sheet().contains(e.target) && !e.target.closest("dialog, #mute")) setOpen(false);
+  });
+  document.addEventListener("visibilitychange", () => {
+    if (!document.hidden) api.refresh();
+  });
+  renderChat();
+  schedule();
+}
+
+// The poll: one timer, restarted whenever the sheet opens or closes.
+function schedule() {
+  clearTimeout(timer);
+  timer = setTimeout(async () => {
+    if (!document.hidden && !sheet().hidden) await api.refresh();
+    schedule();
+  }, isOpen() ? OPEN_MS : CLOSED_MS);
+}
+
+function setOpen(open) {
+  if (open === isOpen()) return;
+  sheet().classList.toggle("open", open);
+  $("chatGrab").setAttribute("aria-expanded", String(open));
+  $("chatGrab").setAttribute("aria-label", open ? "Close the chat" : "Open the chat");
+  if (open) api.refresh();
+  else $("chatInput").blur();
+  renderChat();
+  schedule();
+}
+
+async function send() {
+  const input = $("chatInput");
+  const text = input.value.trim();
+  if (!text || sending) return;
+  if (!draft || draft.text !== text) draft = { text, clientId: clientId() };
+  const button = $("chatForm").querySelector('button[type="submit"]');
+  sending = button.disabled = true;
+  const r = await api.send({ text: draft.text, clientId: draft.clientId });
+  sending = button.disabled = false;
+  if (r.status === 200) {
+    draft = null;
+    if (input.value.trim() === text) input.value = ""; // anything typed while it was sending stays
+    grow(input);
+  } else if (r.status === 0 || r.status === 400) {
+    toast(errorText(r.status, r.body)); // the text stays in the box, ready to send again
+  }
+}
+
+const grow = (input) => {
+  input.style.height = "auto";
+  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
+};
+
+// Draws the thread, the peek line and the unread dot from the plan. Text only ever goes in as text.
+export function renderChat() {
+  const s = api?.state();
+  if (!s) return;
+  const { plan, me } = s;
+  const other = me === "host" ? "guest" : "host";
+  const names = { [me]: "You", [other]: plan.people[other].name, catalyst: `✨ ${WORDS.aiName}`, system: "" };
+  const list = plan.messages;
+  const last = list.at(-1);
+  $("chatInput").placeholder = WORDS.messageTo(plan.people[other].name);
+  $("chatPeek").textContent = last ? `${names[last.by]}: ${last.text}` : WORDS.noMessages;
+
+  const thread = $("thread");
+  const atBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40;
+  thread.replaceChildren(...list.map((m) => {
+    const kind = m.by === me ? "me" : m.by === "catalyst" ? "ai" : m.by === "system" ? "system" : "them";
+    return el("li", { class: `msg msg--${kind}` },
+      kind !== "me" && kind !== "system" && el("span", { class: "msg__who" }, names[m.by]),
+      el("span", { class: "msg__text" }, m.text));
+  }));
+  if (isOpen() && last) {
+    localStorage.setItem(seenKey(), last.id);
+    if (atBottom || last.by === me) thread.scrollTop = thread.scrollHeight;
+  }
+  $("chatGrab").classList.toggle("unread", unread(list, localStorage.getItem(seenKey()), me));
+}
diff --git a/js/config.js b/js/config.js
index 4a78b64..96e38ab 100644
--- a/js/config.js
+++ b/js/config.js
@@ -17,6 +17,8 @@ export const WORDS = {
   invite: (link) => `I think we have chemistry. I planned us a night 💌 Open it here: ${link}`,
   waiting: (n) => `⏳ ${n} change${n === 1 ? "" : "s"} waiting for your yes`,
   aiName: "Catalyst",
+  messageTo: (name) => `Message ${name}…`,
+  noMessages: "No messages yet.",
   step: (i, n) => (i < n ? `Tonight · step ${i + 1} of ${n}` : "Tonight · the finale"),
   next: "Unlocks next",
   rateLabel: "Yield",
diff --git a/js/lib.js b/js/lib.js
index b558b7f..61dbca4 100644
--- a/js/lib.js
+++ b/js/lib.js
@@ -126,6 +126,19 @@ export function tellText(plan, me, link) {
   return `I changed ${mine} thing${mine > 1 ? "s" : ""} in our plan, take a look: ${link}`;
 }
 
+// A chat message's clientId: 16 random URL-safe characters (redesign spec §5).
+export function clientId() {
+  const bytes = crypto.getRandomValues(new Uint8Array(12));
+  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
+}
+
+// The chat's unread dot: is there a message from someone else after the newest one seen here?
+// With nothing seen yet (or the seen one pushed out of the last 500), every message counts.
+export function unread(messages, seenId, me) {
+  const from = messages.findIndex((m) => m.id === seenId) + 1;
+  return messages.slice(from).some((m) => m.by !== me);
+}
+
 // The night is built from agreed stops only, in time order (before 05:00 counts as after midnight).
 export function nightStops(plan) {
   const minutes = (t) => {
@@ -154,6 +167,7 @@ const FIELD_TEXT = {
   time: "Pick a time",
   notes: "Up to 4 lines, 300 characters each",
   owner: "Only this site's owner can create plans. Fork the repo to run your own.",
+  text: "A message can be up to 1,000 characters",
 };
 export const fieldText = (field) => FIELD_TEXT[field] || "Check this";
 
diff --git a/js/plan.js b/js/plan.js
index a9317aa..e7ad991 100644
--- a/js/plan.js
+++ b/js/plan.js
@@ -4,14 +4,14 @@ import { DETAIL_FIELDS, STOP_FIELDS, changes, errorText, fmtDate, fmtTime, mapsL
 import { nothingPending, sortStops, waitingFor } from "../worker/src/rules.js";
 import { $, el, message, outLink, playSong, share, show, toast } from "./ui.js";
 import { openDetailsForm, openStopForm } from "./forms.js";
+import { renderChat, startChat } from "./chat.js";
 import { clearNight, nightOn, startNight } from "./night.js";
 
-const POLL_MS = 30_000; // spec §7: every 30 s while the Plan tab is visible
 let planId = "";
 let token = "";
 let state = null; // { version, plan, me } from GET /api/plans/:id
 let gone = false; // the plan was deleted: stop asking for it
-const api = { state: () => state, act };
+const api = { state: () => state, act, send, refresh };
 
 export async function startPlan(id) {
   planId = id;
@@ -21,12 +21,7 @@ export async function startPlan(id) {
   history.replaceState(null, "", `#p=${id}`); // signed in: the key isn't needed any more
   if (nightOn(planId)) openNight();
   else show("plan");
-  setInterval(() => {
-    if (!document.hidden && !$("plan").hidden) refresh();
-  }, POLL_MS);
-  document.addEventListener("visibilitychange", () => {
-    if (!document.hidden) refresh();
-  });
+  startChat(planId, api); // the chat sheet, and the poll timer behind it
 }
 
 // GET ?since=<version>: 204 means nothing changed.
@@ -75,6 +70,14 @@ async function act(action) {
   return r;
 }
 
+// A chat message. 0 and 400 are shown by the chat, which keeps the text to send again.
+async function send(body) {
+  const r = await call("POST", `/api/plans/${planId}/messages`, { body, token });
+  if (r.status === 200) await refresh();
+  else if (r.status !== 0 && r.status !== 400) fail(r);
+  return r;
+}
+
 // A button that sends one action: disabled while it's in flight, so a double tap can't send it twice.
 async function press(e, action) {
   const button = e.currentTarget;
@@ -100,6 +103,7 @@ function render() {
   $("startNight").disabled = !ready;
   $("startHint").textContent = ready ? "" : plan.stops.length ? "Start once nothing is waiting for a yes." : "Add a stop to start.";
   $("deletePlan").hidden = me !== "host";
+  renderChat();
 }
 
 function stopCard(s, me, names) {
diff --git a/js/ui.js b/js/ui.js
index 726faef..f05fe87 100644
--- a/js/ui.js
+++ b/js/ui.js
@@ -20,6 +20,7 @@ const SCREENS = ["newPlan", "links", "ask", "login", "message", "plan", "night"]
 export function show(id) {
   for (const s of SCREENS) $(s).hidden = s !== id;
   document.body.classList.toggle("dim", id !== "ask" && id !== "login");
+  $("chat").hidden = id !== "plan" && id !== "night"; // the chat sheet peeks under the plan and the night
   window.scrollTo({ top: 0 });
 }
 
~~~

```bash
awk -v id=t4-src '$0=="<!-- patch " id " -->"{f=1;next} f&&/^~~~diff$/{g=1;next} g&&/^~~~$/{exit} g' docs/superpowers/plans/2026-12-24-plan-3-trattoria-redesign.md | git apply --whitespace=nowarn
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `cd worker && npm test && npm run e2e`
Expected: `npm test` gives `ℹ pass 76`, `ℹ fail 0`; `npm run e2e` gives `ℹ pass 24`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add index.html js worker/test worker/e2e
git commit -m "The chat sheet: people chat under the itinerary"
```

---

### Task 5: The notes

**Files:**
- Modify: `vault/Code Map.md`, `vault/Home.md`, `vault/Architecture and Call Flow.md`,
  `vault/Decisions.md`, `vault/Gotchas and Lessons.md`, `vault/Refinement Log.md`

- [ ] **Step 1: Update the notes**

Save this as a script outside the repo (for example `$(mktemp -d)/notes.py`) and run it from the repo
root with `python3 -I <path>`. Each replacement must match exactly once, or it stops with an
`AssertionError`:

```python
import pathlib
def sub(path, old, new):
    p = pathlib.Path("vault") / path; s = p.read_text()
    assert s.count(old) == 1, (path, old[:50]); p.write_text(s.replace(old, new))

sub("Code Map.md", "| `index.html` | markup + CSS, every screen's section, the dialogs, the CSP `<meta>` |",
    "| `index.html` | markup + the trattoria CSS, the scene, every screen's section, the chat sheet, the dialogs, the CSP `<meta>` |\n"
    "| `css/scene.css` | the earlier invite's scene (window, Vespa, lights, table), the Now Playing pill, `body.dim` |")
sub("Code Map.md", "| `js/config.js` | the `API` URL, the Turnstile site key, `THEMES` (one `WORDS` set after Plan 3) |",
    "| `js/config.js` | the `API` URL, the Turnstile site key, `WORDS` (the one chemistry word set) |")
sub("Code Map.md", "| `js/plan.js`, `forms.js` | the plan screen, polling, approvals; the stop and details forms |",
    "| `js/plan.js`, `forms.js` | the plan screen (candle timeline), approvals; the stop and details forms |\n"
    "| `js/chat.js` | the chat sheet: peek and open, send (one at a time, `clientId`), unread dot, the poll timer |")
sub("Code Map.md", "| `worker/src/rules.js` | pure proposal and approval logic |",
    "| `worker/src/rules.js` | pure proposal and approval logic |\n"
    "| `worker/src/messages.js` | pure: add a chat message once per `clientId`, keep the last 500 |")

sub("Home.md", "  itinerary with a chat sheet. Spec: `docs/superpowers/specs/2026-12-24-trattoria-redesign-design.md`. Next: Plan 3 builds it.",
    "  itinerary with a chat sheet. Spec: `docs/superpowers/specs/2026-12-24-trattoria-redesign-design.md`.\n"
    "- **Plan 3, the redesign, built locally:** the trattoria look, one chemistry word set, and the chat\n"
    "  sheet with chat between the two of you. `npm test` gives 76/76, `npm run e2e` 24/24 and\n"
    "  `attack.sh` 45/45. Next: Plan 4 (Catalyst, On my way, links, README).")

sub("Architecture and Call Flow.md",
    "- **Sync:** the page polls `GET ?since=` every 3 s on the Chat tab, every 30 s on the Plan tab, and not\n  at all while hidden.",
    "- **Chat:** a message → `POST /api/plans/:id/messages` with a `clientId` → stored once (a retry with\n"
    "  the same `clientId` is a no-op), the version goes up → the other phone's next poll shows it.\n"
    "- **Sync:** the chat sheet (`js/chat.js`) polls `GET ?since=` every 3 s while open, every 30 s while\n"
    "  closed, and not at all while the page is hidden.")

sub("Decisions.md", "Codex login and spikes S1/S3.",
    "Codex login and spikes S1/S3.\n\n"
    "## D19. Links carry the display names (Plan 3)\n"
    "The opening and sign-in show names before anyone has signed in, so the links carry them as page-only\n"
    "hints: the guest's link adds `to=<guest>&from=<host>`, the host's `to=<host>&h=1`. Names are cut to 40\n"
    "characters, cleaned like the server's names, and shown as text. The server ignores them, as it\n"
    "ignores `h`; old links with `t=` still work. Accepted: anyone can craft a link that shows about 80\n"
    "characters of their own text on the opening; sign-in still goes to the real server, which refuses an\n"
    "unknown plan.")

sub("Gotchas and Lessons.md", "- **Turnstile's test keys accept anything.** Only in local `.dev.vars`, never deployed.",
    "- **Turnstile's test keys accept anything.** Only in local `.dev.vars`, never deployed.\n"
    "- **`form.requestSubmit()` from Enter ignores a disabled Send button**, so disabling the button\n"
    "  doesn't stop a second send. `js/chat.js` keeps a `sending` flag; without it a second message merged\n"
    "  with text typed meanwhile (found by the Plan 3 draft, covered by an e2e test).\n"
    "- **Playwright's `hasText` is a case-insensitive substring match**: `hasText: \"one\"` also matches\n"
    "  \"onerror\". Use a regex like `/^one$/` to count exact messages.")

sub("Refinement Log.md", "Newest first.\n",
    "Newest first.\n\n"
    "## 2026-12-24: Plan 3, the redesign, built\n"
    "- Drafted and tested in a scratch copy first, then written up as Plan 3 and built from it.\n"
    "- The trattoria look (`css/scene.css` from the earlier invite), one chemistry word set, names in the\n"
    "  links (D19), and the chat sheet with people chat (`POST /messages`, `clientId`).\n"
    "- `npm test` 76/76, `npm run e2e` 24/24, `attack.sh` 45/45 (new: messages, a flood check, and a\n"
    "  crafted-link check: names in a link show as text and are cleaned like the server's).\n"
    "- Found by the draft: Enter while a message was sending posted a second, merged message (see\n"
    "  [[Gotchas and Lessons]]).\n")
sub("Refinement Log.md", "- [ ] Plan 3: the redesign, people chat, the messages endpoint (with `clientId`), theme removal",
    "- [x] Plan 3: the redesign, people chat, the messages endpoint (with `clientId`), theme removal")
print("notes updated")
```

Expected: `notes updated`.

- [ ] **Step 2: Check and commit**

Run: `git diff --stat`
Expected: the 6 notes files, and nothing else.

```bash
git add vault
git commit -m "Notes: Plan 3 built (code map, call flow, D19, gotchas, log)"
```

---

### Task 6: Looks check (no commit)

Spec §7 "Looks": screenshots of every screen at an iPhone's size, compared with the approved mockups.

- [ ] **Step 1: Start the local servers**

From the repo root, in two background shells:

```bash
cd worker && npx wrangler dev --port 8787 --persist-to "$(mktemp -d)"
```

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

- [ ] **Step 2: Take the screenshots**

Create `worker/zz-shots.mjs` (it must sit in `worker/` to find `playwright-core`; don't commit it):

```js
// Phone-size screenshots of every screen (draft helper, not part of the repo).
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const OUT = process.argv[2];
const OWNER = readFileSync(".dev.vars", "utf8").match(/^OWNER_KEY=(.+)$/m)[1].trim();
const b = await chromium.launch({ channel: "chrome" });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const hc = await b.newContext(phone), gc = await b.newContext(phone);
const host = await hc.newPage(), guest = await gc.newPage();
const shot = async (p, n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${n}.png` }); };
await host.goto("http://localhost:8000/");
await host.fill('[name="title"]', "Pizza and a bookshop"); await host.fill('[name="date"]', "2027-01-09");
await host.fill('[name="area"]', "West Village"); await host.fill('[name="about"]', "She's a chemistry researcher, loves old bookshops");
await host.fill('[name="hostName"]', "Sam"); await host.fill('[name="hostPhone"]', "+1 555 000 0001");
await host.fill('[name="guestName"]', "Ana"); await host.fill('[name="guestPhone"]', "+1 555 000 0002");
await host.fill('[name="owner"]', OWNER);
await shot(host, "1-newplan");
await host.click('#newPlanForm button[type="submit"]'); await host.locator("#links").waitFor();
await shot(host, "2-links");
const guestLink = await host.textContent("#guestLink");
await host.click("#openPlan"); await host.locator("#plan").waitFor();
await shot(host, "3-plan-empty");
const add = async (time, name, extra = {}) => {
  await host.click("#addStop"); await host.locator("#stopDialog").waitFor();
  await host.fill('#stopForm [name="time"]', time); await host.fill('#stopForm [name="name"]', name);
  if (extra.notes) await host.fill('#stopForm [name="notes"]', extra.notes);
  if (extra.address) await host.fill('#stopForm [name="address"]', extra.address);
  if (extra.rate) await host.setChecked('#stopForm [name="rate"]', true);
  if (extra.shot) await shot(host, extra.shot);
  await host.click('#stopDialog button[type="submit"]'); await host.locator("#stopDialog").waitFor({ state: "hidden" });
};
await add("19:00", "Trattoria", { address: "1 Bleecker St", notes: "Order the pizza: the Maillard reaction does the work.", rate: true, shot: "4-stop-sheet" });
await add("21:00", "Bookshop", { notes: "Find each other a book under $15", rate: true });
await guest.goto(guestLink); await guest.locator("#ask").waitFor();
await shot(guest, "5-ask");
await guest.click("#yes"); await guest.locator("#login").waitFor();
await guest.fill('#loginForm [name="phone"]', "+1 555 000 0002");
await guest.locator('#loginForm button[type="submit"]:not([disabled])').waitFor();
await shot(guest, "6-login");
await guest.click('#loginForm button[type="submit"]'); await guest.locator("#plan").waitFor();
await shot(guest, "7-plan-waiting");
for (const n of ["Trattoria", "Bookshop"]) await guest.locator(".entry", { hasText: n }).getByRole("button", { name: "✓ Approve" }).click();
await guest.locator(".entry", { hasText: "Bookshop" }).locator(".status", { hasText: "Agreed" }).waitFor();
await shot(guest, "8-plan-agreed");
await guest.click("#chatInput"); await guest.keyboard.type("Something sweet after the bookshop? 🍨"); await guest.keyboard.press("Enter");
await host.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
await host.locator("#chatGrab.unread").waitFor();
await shot(host, "11-chat-peek-unread");
await host.click("#chatPeek"); await host.locator("#chat.open").waitFor();
await host.click("#chatInput"); await host.keyboard.type("Yes!! the rose-shaped cone 🌹"); await host.keyboard.press("Shift+Enter"); await host.keyboard.type("my treat"); await host.keyboard.press("Enter");
await host.locator("#thread .msg--me").waitFor();
await shot(host, "12-chat-open");
await host.keyboard.press("Escape");
await guest.keyboard.press("Escape");
await guest.locator("#startNight:not([disabled])").waitFor(); await guest.click("#startNight"); await guest.locator("#night").waitFor();
await guest.locator("#nightStops > li").nth(0).locator(".rate__btn").nth(3).click();
await shot(guest, "9-night");
await guest.locator("#nightStops > li").nth(0).locator("[data-next]").click();
await guest.locator("#nightStops > li").nth(1).locator(".rate__btn").nth(4).click();
await guest.locator("#nightStops > li").nth(1).locator("[data-next]").click(); await guest.locator("#finale").waitFor();
await shot(guest, "10-finale");
await b.close();
```

Run: `cd worker && mkdir -p /tmp/dnp-shots && node zz-shots.mjs /tmp/dnp-shots`
Expected: 12 PNGs, `1-newplan.png` to `12-chat-open.png`.

- [ ] **Step 3: Compare and clean up**

Open each PNG next to the matching mockup in `docs/superpowers/specs/mockups-2026-12-24/` (open its
`.html` files in a browser). Check: the scene shows on the ask and sign-in; every other screen sits on
the dimmed room; Yes and I can't don't overlap; the candles show waiting, agreed and the current stop;
the chat sheet peeks with the latest message and opens to the thread. Report anything that differs.

Then delete `worker/zz-shots.mjs` and stop both servers. `git status --short` must be empty.

- [ ] **Step 4: 👤 The owner's iPhone pass**

The owner opens the page on an iPhone once before go-live (spec §7). That happens with Plan 2 Task 7.

---

## After Plan 3

- `npm test` 76/76, `npm run e2e` 26/26, `attack.sh` 46/46 (the final review added a check).
- **Not in this plan:** Catalyst and everything AI (the input says "Message Ana…" and no AI part
  shows), On my way, route and calendar links, the README: all Plan 4. Going live is still Plan 2
  Task 7.
