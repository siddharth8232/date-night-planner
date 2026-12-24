# Date Night Planner v2, Plan 1: Spikes and API Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove the risky parts first (S0–S3), then build and deploy the tested Worker API. The API
covers plans, phone login, sessions, proposals and approvals, and every security measure in spec §6.

**Architecture:**
- A Cloudflare Worker (`worker/src/index.js`) runs every request through a fixed sequence: log line → IP
  block → per-IP rate limit → exact Origin → body checks → auth → handler.
- Plan state lives in one Durable Object per plan (`PlanDO`). Per-IP counters live in `RateDO`.
- All decision logic (phone matching, lockout, limits, validation, the proposal rules, sessions,
  Turnstile) is in pure modules with `node --test` unit tests. The Durable Objects and routes are thin
  wrappers, checked end to end by `worker/test/attack.sh`.

**Tech Stack:** JavaScript (ES modules, no build step), Cloudflare Workers + SQLite-backed Durable
Objects (free plan), `wrangler` 4.x, Node 26 (`node --test`), WebCrypto, curl and bash for the API
checks.

**Spec:** `docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md`, plus the security review
in the same folder. Personal project.

---

## The plan series

The spec's build order (§12) is split into four plans. Each produces working, tested software, and
each later plan is written **after** the previous one has run, because the spike results decide its
details.

| Plan | Builds | Depends on |
|---|---|---|
| **1 (this file)** | Spikes S0–S3; the Worker API: create plan, phone login with Turnstile, sessions, actions (propose/approve/change/decline/undo), the "me" setting, delete; the full request pipeline; deploy | none |
| 2 | Page core: `index.html` + `app.js`: New plan, the ask, login with the Turnstile widget, Plan tab with approvals, polling, error handling, Tell her, Night mode (port of v1). Creates the `siddharth8232/date-night-planner` repo and Pages. | Plan 1 API, Turnstile site key |
| 3 | Chat and Catalyst: messages, Catalyst triggers and alarm, KeeperDO, Codex call, reply checks, caps, Pause, ChatGPT fallback, `seed-codex.sh`, message `clientId` de-duplication | S1/S3 results |
| 4 | Themes, song, links, On my way, CSP, README, the two-phone walkthrough, the live attacker run | none |

## Owner steps

Steps marked **👤** need the owner: a browser login, an account setting, or an iPhone. Everything else
can be run by an agent.

## File structure (this plan)

| Path | Responsibility |
|---|---|
| `worker/package.json` | Scripts (`test`, `dev`, `deploy`), the `wrangler` dev dependency |
| `worker/wrangler.toml` | Worker name, Durable Object bindings, migrations, `[vars]`, observability |
| `worker/.dev.vars.example` | Local test values (the real `.dev.vars` is git-ignored) |
| `worker/src/phone.js` | Pure: normalise, store and match phone numbers |
| `worker/src/lockout.js` | Pure: per-plan login lockout (5 failures per rolling hour) |
| `worker/src/limits.js` | Pure: fixed-window per-IP counters |
| `worker/src/validate.js` | Pure: field checks, control-character removal, URL rules, action shape |
| `worker/src/rules.js` | Pure: proposal and approval rules (spec §5), sorting, waiting counts |
| `worker/src/session.js` | Pure (WebCrypto): signed sessions, constant-time secret compare, random IDs |
| `worker/src/turnstile.js` | Turnstile `siteverify` call, failing closed |
| `worker/src/rate.js` | `RateDO`: holds `limits.js` state per IP |
| `worker/src/plan.js` | `PlanDO`: stores one plan, runs login, view, act, setMe, destroy |
| `worker/src/index.js` | Request pipeline and routes |
| `worker/test/*.test.js` | Unit tests for the pure modules |
| `worker/test/attack.sh` | Legitimate and attacker API checks against `wrangler dev` or the live Worker |
| `spikes/s0/`, `spikes/codex/` | Spikes S0, S1+S3 (kept for reference) |

---

### Task 1: Worker package

**Files:**
- Create: `worker/package.json`
- Create: `worker/.dev.vars.example`
- Modify: `.gitignore`

- [ ] **Step 1: Create `worker/package.json`**

```json
{
  "name": "date-night-worker",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test",
    "dev": "wrangler dev",
    "deploy": "wrangler deploy"
  },
  "devDependencies": {
    "wrangler": "^4.177.0"
  }
}
```

- [ ] **Step 2: Create `worker/.dev.vars.example`**

```
# Copy to .dev.vars (git-ignored) for `wrangler dev`. Test values only: never use these when deployed.
OWNER_KEY=dev-owner-key-change-me-0123456789abcdef
SESSION_SECRET=dev-session-secret-change-me-0123456789abcdef
# Turnstile's documented always-pass test secret. Local only.
TURNSTILE_SECRET=1x0000000000000000000000000000000AA
ALLOWED_ORIGIN=http://localhost:8000
```

- [ ] **Step 3: Add log files to `.gitignore`**

Append one line to `/Users/sst/Documents/date-night-planner/.gitignore`:

```
*.log
```

- [ ] **Step 4: Install and check**

```bash
cd ~/Documents/date-night-planner/worker
npm install
cp .dev.vars.example .dev.vars
npx wrangler --version
```

Expected: `npm install` finishes without errors, and the last command prints a version starting with
`4.`.

- [ ] **Step 5: Commit**

```bash
cd ~/Documents/date-night-planner
git add .gitignore worker/package.json worker/package-lock.json worker/.dev.vars.example
git commit -m "chore: add the Worker package" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Spike S0, Durable Objects on the free plan

Checks that a SQLite-backed Durable Object deploys and keeps state on the owner's free Cloudflare
account. (This plan uses `RateDO` for rate limits, which works on every plan, so the rate-limiting
binding question from the spec no longer needs answering.)

**Files:**
- Create: `spikes/s0/wrangler.toml`
- Create: `spikes/s0/worker.js`

- [ ] **Step 1: Create `spikes/s0/wrangler.toml`**

```toml
name = "dnp-spike-s0"
main = "worker.js"
compatibility_date = "2026-12-01"

[[durable_objects.bindings]]
name = "COUNTER"
class_name = "Counter"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["Counter"]
```

- [ ] **Step 2: Create `spikes/s0/worker.js`**

```js
import { DurableObject } from "cloudflare:workers";

// Spike S0: does a SQLite-backed Durable Object keep state on the free plan?
export class Counter extends DurableObject {
  async inc() {
    const n = ((await this.ctx.storage.get("n")) ?? 0) + 1;
    await this.ctx.storage.put("n", n);
    return n;
  }
}

export default {
  async fetch(req, env) {
    const n = await env.COUNTER.get(env.COUNTER.idFromName("x")).inc();
    return new Response(`count ${n}\n`);
  },
};
```

- [ ] **Step 3: 👤 Log in to the owner's personal Cloudflare account**

Use a personal account, not a work one, with two-factor sign-in turned on
(dashboard → My Profile → Authentication).

```bash
cd ~/Documents/date-night-planner/worker
npx wrangler login
npx wrangler whoami
```

Expected: `whoami` shows the owner's personal account email.

- [ ] **Step 4: Deploy and call it twice**

```bash
cd ~/Documents/date-night-planner/worker
npx wrangler deploy --config ../spikes/s0/wrangler.toml
```

The first deploy may ask you to choose a `workers.dev` subdomain: pick one and note it down. The deploy
prints `https://dnp-spike-s0.<subdomain>.workers.dev`.

```bash
curl -s https://dnp-spike-s0.<subdomain>.workers.dev/
curl -s https://dnp-spike-s0.<subdomain>.workers.dev/
```

Expected: `count 1`, then `count 2`. If the deploy fails with a message that Durable Objects need a
paid plan, stop and tell the owner: the plan needs Workers Paid ($5/month).

- [ ] **Step 5: Delete the spike Worker**

```bash
npx wrangler delete --config ../spikes/s0/wrangler.toml
```

Confirm when asked.

- [ ] **Step 6: Commit**

```bash
cd ~/Documents/date-night-planner
git add spikes/s0
git commit -m "spike: S0 Durable Object on the free plan" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Spikes S1 + S3, Codex from a Worker

Checks:
- whether `chatgpt.com/backend-api/codex/responses` answers a Cloudflare Worker;
- which model works;
- whether the `web_search` tool is allowed;
- that reading the stream fits in the free plan's CPU limit;
- that refreshing the token from a Worker rotates it and the new token works.

It uses a request shape already proven against this endpoint elsewhere. The spike **never returns
token values**.

**Files:**
- Create: `spikes/codex/wrangler.toml`
- Create: `spikes/codex/worker.js`
- Create: `spikes/codex/seed.sh`
- Create: `spikes/codex/hit.sh`

- [ ] **Step 1: Create `spikes/codex/wrangler.toml`**

```toml
name = "dnp-spike-codex"
main = "worker.js"
compatibility_date = "2026-12-01"

[observability]
enabled = true

[vars]
CODEX_MODEL = "gpt-5.5"

[[durable_objects.bindings]]
name = "TOKENS"
class_name = "Tokens"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["Tokens"]
```

- [ ] **Step 2: Create `spikes/codex/worker.js`**

```js
import { DurableObject } from "cloudflare:workers";

// Spikes S1 + S3. Never returns token values. Delete this Worker after the spike.
const CODEX = "https://chatgpt.com/backend-api/codex/responses";
const TOKEN_URL = "https://auth.openai.com/oauth/token";

function claims(jwt) {
  const part = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(part));
}

export class Tokens extends DurableObject {
  async seed(t) {
    if (!t?.access_token || !t?.refresh_token || !t?.account_id) return { ok: false };
    await this.ctx.storage.put("t", {
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      account_id: t.account_id,
    });
    return { ok: true, expiresAt: new Date(claims(t.access_token).exp * 1000).toISOString() };
  }

  async refresh() {
    const t = await this.ctx.storage.get("t");
    if (!t) return { status: "no tokens" };
    const r = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "refresh_token",
        refresh_token: t.refresh_token,
        client_id: claims(t.access_token).client_id,
      }),
    });
    const text = await r.text();
    if (!r.ok) return { status: r.status, error: text.slice(0, 200) };
    const d = JSON.parse(text);
    await this.ctx.storage.put("t", {
      ...t,
      access_token: d.access_token,
      refresh_token: d.refresh_token ?? t.refresh_token,
    });
    return {
      status: r.status,
      rotated: Boolean(d.refresh_token && d.refresh_token !== t.refresh_token),
      expiresAt: new Date(claims(d.access_token).exp * 1000).toISOString(),
    };
  }

  async call(model, search) {
    const t = await this.ctx.storage.get("t");
    if (!t) return { status: "no tokens" };
    const started = Date.now();
    const body = {
      model,
      stream: true,
      store: false,
      instructions: "You are a test. Answer in one short sentence.",
      input: [{
        role: "user",
        content: [{
          type: "input_text",
          text: search
            ? "Search the web: name one gelato shop in Washington DC open after 10pm."
            : "Name one Italian dessert.",
        }],
      }],
    };
    if (search) body.tools = [{ type: "web_search" }];
    const r = await fetch(CODEX, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${t.access_token}`,
        "ChatGPT-Account-ID": t.account_id,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "OpenAI-Beta": "responses=experimental",
        originator: "codex_cli_rs",
        "User-Agent": "codex_cli_rs/0.142.3",
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { status: r.status, error: (await r.text()).slice(0, 300) };

    // The endpoint streams Server-Sent Events. Text arrives in response.output_text.delta events;
    // response.completed carries no output, only usage.
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    const types = new Set();
    let buf = "";
    let reply = "";
    let completed = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let cut;
      while ((cut = buf.indexOf("\n\n")) !== -1) {
        const chunk = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        for (const line of chunk.split("\n")) {
          if (!line.startsWith("data:")) continue;
          let e;
          try { e = JSON.parse(line.slice(5).trim()); } catch { continue; }
          types.add(e.type);
          if (e.item?.type) types.add(`item:${e.item.type}`);
          if (e.type === "response.output_text.delta") reply += e.delta;
          if (e.type === "response.completed") completed = true;
        }
      }
    }
    return {
      status: r.status,
      completed,
      sawWebSearch: [...types].some((x) => x.includes("web_search")),
      eventTypes: [...types],
      reply: reply.slice(0, 300),
      ms: Date.now() - started,
    };
  }
}

export default {
  async fetch(req, env) {
    // ponytail: plain compare is fine for a spike that is deleted the same day.
    if (!env.SPIKE_KEY || req.headers.get("X-Spike-Key") !== env.SPIKE_KEY) {
      return new Response("no", { status: 403 });
    }
    const tokens = env.TOKENS.get(env.TOKENS.idFromName("spike"));
    const url = new URL(req.url);
    let out;
    if (req.method === "PUT" && url.pathname === "/seed") {
      out = await tokens.seed(await req.json());
    } else if (req.method === "POST" && url.pathname === "/refresh") {
      out = await tokens.refresh();
    } else if (req.method === "POST" && url.pathname === "/call") {
      out = await tokens.call(
        url.searchParams.get("model") || env.CODEX_MODEL,
        url.searchParams.get("search") === "1",
      );
    } else {
      return new Response("not found", { status: 404 });
    }
    return Response.json(out);
  },
};
```

- [ ] **Step 3: Create `spikes/codex/seed.sh`**

```bash
#!/usr/bin/env bash
# Loads ~/.codex-datenight/auth.json into the spike Worker. Tokens go through a private temp file,
# never the command line, and are never printed.
# Usage: SPIKE_URL=https://dnp-spike-codex.<subdomain>.workers.dev bash spikes/codex/seed.sh
set -euo pipefail
: "${SPIKE_URL:?set SPIKE_URL}"
TMP=$(mktemp -d)
chmod 700 "$TMP"
trap 'rm -rf "$TMP"' EXIT
python3 -I -c '
import json, sys
t = json.load(open(sys.argv[1]))["tokens"]
json.dump({k: t[k] for k in ("access_token", "refresh_token", "account_id")}, open(sys.argv[2], "w"))
' "$HOME/.codex-datenight/auth.json" "$TMP/tokens.json"
printf 'X-Spike-Key: %s\n' "$(cat "$HOME/.dnp-spike-key")" > "$TMP/headers"
curl -sS -X PUT -H @"$TMP/headers" -H 'Content-Type: application/json' \
  --data-binary @"$TMP/tokens.json" "$SPIKE_URL/seed"
echo
```

- [ ] **Step 4: Create `spikes/codex/hit.sh`**

```bash
#!/usr/bin/env bash
# Usage: SPIKE_URL=... bash spikes/codex/hit.sh /call?search=0
set -euo pipefail
: "${SPIKE_URL:?set SPIKE_URL}"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
printf 'X-Spike-Key: %s\n' "$(cat "$HOME/.dnp-spike-key")" > "$TMP/headers"
curl -sS -X POST -H @"$TMP/headers" "$SPIKE_URL$1"
echo
```

- [ ] **Step 5: 👤 Create a separate Codex login chain**

Use the ChatGPT Plus account the owner picked for Catalyst (named only in the owner's private notes,
because this repo goes public). Sign in to it **in its own Codex folder**:
- never the default `~/.codex`;
- never a copy of tokens another app already holds. Two holders of one refresh token break each other
  at the next refresh (`refresh_token_reused`). A second login on the same account starts a separate
  chain and leaves the other app's login alone.

```bash
mkdir -m700 ~/.codex-datenight
CODEX_HOME=~/.codex-datenight codex login
```

Sign in to that account in the browser that opens. Expected: `~/.codex-datenight/auth.json`
exists.

- [ ] **Step 6: Deploy the spike and set its key**

```bash
cd ~/Documents/date-night-planner/worker
(umask 077; openssl rand -base64 24 | tr -d '\n' > ~/.dnp-spike-key)
npx wrangler deploy --config ../spikes/codex/wrangler.toml
npx wrangler secret put SPIKE_KEY --config ../spikes/codex/wrangler.toml < ~/.dnp-spike-key
```

Note the printed URL `https://dnp-spike-codex.<subdomain>.workers.dev`.

- [ ] **Step 7: Run S1 (Codex from a Worker), and S1b (web search)**

```bash
cd ~/Documents/date-night-planner
export SPIKE_URL=https://dnp-spike-codex.<subdomain>.workers.dev
bash spikes/codex/seed.sh
bash spikes/codex/hit.sh '/call?search=0'
bash spikes/codex/hit.sh '/call?search=1'
```

Expected:
- `seed` prints `{"ok":true,...}`.
- `search=0` prints `"status":200,"completed":true` and a short reply.
- If `search=0` returns 400 with a model message, retry with
  `bash spikes/codex/hit.sh '/call?search=0&model=gpt-5.4'` and note which model works.
- If `search=0` returns 403 or an HTML challenge page, Codex is blocking Cloudflare's network. Stop and
  tell the owner: Catalyst would need another host (Plan 3 is re-planned).
- `search=1` shows whether web search is allowed: look at `sawWebSearch` and the reply.

- [ ] **Step 8: Run S3 (refresh from a Worker), then prove the new token works**

```bash
bash spikes/codex/hit.sh /refresh
bash spikes/codex/hit.sh '/call?search=0'
```

Expected: `/refresh` prints `"status":200` and `"rotated":true` (or `false` if the server didn't send a
new refresh token). The second call still prints `"completed":true`.

- [ ] **Step 9: Check the CPU time**

Cloudflare dashboard → Workers & Pages → `dnp-spike-codex` → Observability → open the `/call` events.

Expected: no "exceeded CPU time limit" errors. If a call was cut off for CPU, it would have failed in
Step 7 instead of returning `completed:true`. Write down the CPU time shown.

- [ ] **Step 10: Clean up**

```bash
cd ~/Documents/date-night-planner/worker
npx wrangler delete --config ../spikes/codex/wrangler.toml
rm -rf ~/.codex-datenight ~/.dnp-spike-key
```

The spike's login chain is abandoned on purpose. Plan 3 runs a fresh `codex login` for KeeperDO.

- [ ] **Step 11: Record the results**

Add these lines to `vault/Gotchas and Lessons.md` under a new heading `## Spike results (Plan 1)`,
filled in from what Steps 7–9 printed:

```markdown
## Spike results (Plan 1)
- **S1 Codex from a Worker:** <works / blocked>; model `<gpt-5.5 or the one that worked>`; reply in <ms> ms.
- **S1b web search:** <allowed: sawWebSearch true and a real place / not allowed: error or sawWebSearch false>.
  → Plan 3: `unverified` tagging is <needed / not needed>.
- **S1 CPU:** <N> ms per `/call` on the free plan (<fits / over the limit>).
- **S3 refresh from a Worker:** <works, rotated=true|false / fails with HTTP N>.
```

- [ ] **Step 12: Commit**

```bash
cd ~/Documents/date-night-planner
git add spikes/codex "vault/Gotchas and Lessons.md"
git commit -m "spike: S1+S3 Codex from a Worker" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Dropped (2026-12-23)

The song is no longer YouTube. It's `assets/song.mp3`, copied from the owner's earlier
project and played by `<audio>` on the Yes tap, so spike S2 isn't needed. Plan 4's two-phone
walkthrough checks it plays on the iPhone.

### Task 5: Phone numbers

**Files:**
- Create: `worker/src/phone.js`
- Test: `worker/test/phone.test.js`

- [ ] **Step 1: Write the failing test** `worker/test/phone.test.js`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { digits, storedPhone, phoneKey, matchRole } from "../src/phone.js";

const people = { host: { phone: "12025550100" }, guest: { phone: "447700900123" } };

test("digits keeps only digits and drops a leading 00", () => {
  assert.equal(digits("+1 (202) 555-0100"), "12025550100");
  assert.equal(digits("0012025550100"), "12025550100");
  assert.equal(digits(undefined), "");
});

test("storedPhone needs 8 to 15 digits", () => {
  assert.equal(storedPhone("+1 202 555 0100"), "12025550100");
  assert.equal(storedPhone("1234567"), null);
  assert.equal(storedPhone("1234567890123456"), null);
});

test("phoneKey is the last 10 digits, or all of them when shorter", () => {
  assert.equal(phoneKey("12025550100"), "2025550100");
  assert.equal(phoneKey("12345678"), "12345678");
});

test("matchRole accepts any format of a member's number", () => {
  assert.equal(matchRole("2025550100", people), "host");
  assert.equal(matchRole("+1 (202) 555-0100", people), "host");
  assert.equal(matchRole("07700 900123", people), "guest");
  assert.equal(matchRole("+44 7700 900123", people), "guest");
});

test("matchRole rejects strangers and empty input", () => {
  assert.equal(matchRole("2025550199", people), null);
  assert.equal(matchRole("", people), null);
  assert.equal(matchRole("abc", people), null);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd ~/Documents/date-night-planner/worker && node --test test/phone.test.js`
Expected: FAIL with `Cannot find module` … `src/phone.js`.

- [ ] **Step 3: Write `worker/src/phone.js`**

```js
// Phone numbers (spec §3): stored with the country code (8–15 digits); login compares the last 10 digits.
export function digits(input) {
  let d = String(input ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  return d;
}

export function storedPhone(input) {
  const d = digits(input);
  return d.length >= 8 && d.length <= 15 ? d : null;
}

export function phoneKey(d) {
  return d.length >= 10 ? d.slice(-10) : d;
}

export function matchRole(input, people) {
  const key = phoneKey(digits(input));
  if (!key) return null;
  for (const role of ["host", "guest"]) {
    if (phoneKey(people[role].phone) === key) return role;
  }
  return null;
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `node --test test/phone.test.js`
Expected: `# pass 5`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
cd ~/Documents/date-night-planner
git add worker/src/phone.js worker/test/phone.test.js
git commit -m "feat(worker): phone number matching" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Login lockout

**Files:**
- Create: `worker/src/lockout.js`
- Test: `worker/test/lockout.test.js`

- [ ] **Step 1: Write the failing test** `worker/test/lockout.test.js`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { lockedFor, recentFailures, LOCK_WINDOW_MS } from "../src/lockout.js";

const now = 100_000_000;
const fiveFailures = [now - 600_000, now - 4000, now - 3000, now - 2000, now - 1000];

test("open with fewer than 5 failures in the last hour", () => {
  assert.equal(lockedFor([now - 4000, now - 3000, now - 2000, now - 1000], now), 0);
});

test("the 5th failure locks until the oldest one is an hour old", () => {
  assert.equal(lockedFor(fiveFailures, now), 3000);
});

test("failures an hour old or more don't count", () => {
  const f = [now - LOCK_WINDOW_MS, now - 4000, now - 3000, now - 2000, now - 1000];
  assert.equal(lockedFor(f, now), 0);
  assert.deepEqual(recentFailures(f, now), [now - 4000, now - 3000, now - 2000, now - 1000]);
});

test("the lock ends by itself", () => {
  assert.equal(lockedFor(fiveFailures, now + 3_000_000), 0);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test test/lockout.test.js`
Expected: FAIL with `Cannot find module` … `src/lockout.js`.

- [ ] **Step 3: Write `worker/src/lockout.js`**

```js
// Per-plan login lockout (spec §3): 5 failed tries in a rolling hour.
export const LOCK_WINDOW_MS = 60 * 60 * 1000;
export const LOCK_MAX = 5;

export function recentFailures(failures, now) {
  return failures.filter((t) => now - t < LOCK_WINDOW_MS);
}

// Seconds until the plan accepts logins again; 0 means open.
export function lockedFor(failures, now) {
  const recent = recentFailures(failures, now);
  if (recent.length < LOCK_MAX) return 0;
  return Math.ceil((recent[0] + LOCK_WINDOW_MS - now) / 1000);
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `node --test test/lockout.test.js`
Expected: `# pass 4`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add worker/src/lockout.js worker/test/lockout.test.js
git commit -m "feat(worker): per-plan login lockout" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Per-IP counters

**Files:**
- Create: `worker/src/limits.js`
- Test: `worker/test/limits.test.js`

- [ ] **Step 1: Write the failing test** `worker/test/limits.test.js`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/limits.js";

test("allows up to the limit, then blocks with a retry time", () => {
  let s = {};
  for (let i = 0; i < 3; i++) {
    const r = check(s, "login", 3, 60_000, 1000);
    assert.equal(r.ok, true);
    s = r.state;
  }
  const r = check(s, "login", 3, 60_000, 31_000);
  assert.equal(r.ok, false);
  assert.equal(r.retryAfter, 30);
});

test("a new window starts fresh", () => {
  const s = check({}, "all", 1, 60_000, 0).state;
  assert.equal(check(s, "all", 1, 60_000, 30_000).ok, false);
  assert.equal(check(s, "all", 1, 60_000, 60_000).ok, true);
});

test("peeking doesn't count, and blocks once the limit is used", () => {
  let s = {};
  for (let i = 0; i < 5; i++) s = check(s, "owner", 5, 3_600_000, 0).state;
  const peek = check(s, "owner", 5, 3_600_000, 0, { count: false });
  assert.equal(peek.ok, false);
  assert.equal(peek.state.owner.n, 5);
  assert.equal(check({}, "owner", 5, 3_600_000, 0, { count: false }).ok, true);
});

test("buckets are separate and the input isn't changed", () => {
  const s = Object.freeze({ a: Object.freeze({ start: 0, n: 1 }) });
  const r = check(s, "b", 1, 1000, 0);
  assert.equal(r.ok, true);
  assert.deepEqual(s, { a: { start: 0, n: 1 } });
  assert.equal(r.state.a.n, 1);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test test/limits.test.js`
Expected: FAIL with `Cannot find module` … `src/limits.js`.

- [ ] **Step 3: Write `worker/src/limits.js`**

```js
// Fixed-window counters (spec §6 step 3). state = { [bucket]: { start, n } }. Pure: returns a new state.
// count: false only peeks: ok means "one more attempt is allowed".
export function check(state, bucket, limit, windowMs, now, { count = true } = {}) {
  let w = state[bucket];
  if (!w || now - w.start >= windowMs) w = { start: now, n: 0 };
  const n = count ? w.n + 1 : w.n;
  const over = count ? n > limit : n >= limit;
  return {
    ok: !over,
    retryAfter: over ? Math.ceil((w.start + windowMs - now) / 1000) : 0,
    state: { ...state, [bucket]: { start: w.start, n } },
  };
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `node --test test/limits.test.js`
Expected: `# pass 4`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add worker/src/limits.js worker/test/limits.test.js
git commit -m "feat(worker): per-IP counters" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Field checks

**Files:**
- Create: `worker/src/validate.js`
- Test: `worker/test/validate.test.js`

- [ ] **Step 1: Write the failing test** `worker/test/validate.test.js`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import * as v from "../src/validate.js";

const okStop = { time: "19:30", name: "Trattoria", address: "1 Main St", notes: ["Try the cacio e pepe"], rate: true };

test("text removes control characters and line breaks, and trims", () => {
  assert.equal(v.text(" Tr\r\nATTENDEE:x\u0000 ", "name", 80), "TrATTENDEE:x");
  assert.equal(v.text("line one\nline two\r", "about", 500, { newlines: true }), "line one\nline two");
});

test("text rejects too long, missing required, and non-strings", () => {
  assert.throws(() => v.text("x".repeat(81), "name", 80), { field: "name" });
  assert.throws(() => v.text("  ", "name", 80, { required: true }), { field: "name" });
  assert.throws(() => v.text(42, "name", 80), { field: "name" });
  assert.equal(v.text(undefined, "address", 160), "");
});

test("httpsUrl accepts https only", () => {
  assert.equal(v.httpsUrl("https://opentable.com/r/x", "bookingUrl"), "https://opentable.com/r/x");
  assert.equal(v.httpsUrl("", "bookingUrl"), "");
  for (const bad of ["http://opentable.com", "javascript:alert(1)", "data:text/html,hi", "not a url"]) {
    assert.throws(() => v.httpsUrl(bad, "bookingUrl"), { field: "bookingUrl" });
  }
});

test("song links must be YouTube and Maps share links must be Google Maps", () => {
  assert.ok(v.details({ title: "T", date: "2027-01-09", songUrl: "https://www.youtube.com/watch?v=abc" }).songUrl);
  assert.throws(
    () => v.details({ title: "T", date: "2027-01-09", songUrl: "https://evil.example/watch?v=abc" }),
    { field: "songUrl" },
  );
  assert.equal(v.mapsShareUrl("https://maps.app.goo.gl/AbC123"), "https://maps.app.goo.gl/AbC123");
  assert.throws(() => v.mapsShareUrl("https://maps.app.goo.gl.evil.example/x"), { field: "mapsShareUrl" });
});

test("stop keeps known fields only and checks each", () => {
  assert.deepEqual(v.stop({ ...okStop, by: "host", extra: 1 }), {
    time: "19:30", name: "Trattoria", address: "1 Main St", mapsUrl: "", bookingUrl: "",
    notes: ["Try the cacio e pepe"], rate: true,
  });
  assert.throws(() => v.stop({ ...okStop, time: "24:00" }), { field: "time" });
  assert.throws(() => v.stop({ ...okStop, time: "7:30" }), { field: "time" });
  assert.throws(() => v.stop({ ...okStop, notes: ["a", "b", "c", "d", "e"] }), { field: "notes" });
  assert.throws(() => v.stop({ ...okStop, name: "" }), { field: "name" });
});

test("details needs a title and a YYYY-MM-DD date", () => {
  assert.equal(v.details({ title: "Experiment no. 1", date: "2027-01-09" }).date, "2027-01-09");
  assert.throws(() => v.details({ title: "T", date: "09-01-2027" }), { field: "date" });
  assert.throws(() => v.details({ date: "2027-01-09" }), { field: "title" });
});

test("theme and names", () => {
  assert.equal(v.theme("chemistry"), "chemistry");
  assert.throws(() => v.theme("neon"), { field: "theme" });
  assert.throws(() => v.personName("x".repeat(41), "host.name"), { field: "host.name" });
});

test("action copies only known fields, so a guest can't claim to be the host", () => {
  const a = v.action({ type: "propose", target: "new", kind: "add", by: "host", data: okStop });
  assert.deepEqual(Object.keys(a).sort(), ["data", "kind", "target", "type"]);
  assert.deepEqual(v.action({ type: "approve", proposalId: "abc_123" }), { type: "approve", proposalId: "abc_123" });
  assert.equal(v.action({ type: "change", proposalId: "p1", target: "s1", kind: "remove" }).data, null);
  assert.equal(
    v.action({ type: "propose", target: "details", kind: "edit", data: { title: "T", date: "2027-01-09" } }).data.title,
    "T",
  );
  assert.throws(() => v.action({ type: "hack" }), { field: "type" });
  assert.throws(() => v.action({ type: "approve" }), { field: "proposalId" });
  assert.throws(() => v.action({ type: "propose", target: "../x", kind: "add", data: okStop }), { field: "target" });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test test/validate.test.js`
Expected: FAIL with `Cannot find module` … `src/validate.js`.

- [ ] **Step 3: Write `worker/src/validate.js`**

```js
// Field checks (spec §4 limits, §6 step 5). Each function returns a clean value or throws Bad(field).
export class Bad extends Error {
  constructor(field) {
    super(`bad ${field}`);
    this.field = field;
  }
}

const CONTROL = /[\u0000-\u001f\u007f]/g;
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/g;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const isId = (x) => typeof x === "string" && ID.test(x);
const KINDS = ["add", "edit", "remove"];
const YOUTUBE_HOSTS = ["www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];
const MAPS_SHARE_PREFIXES = ["https://maps.app.goo.gl/", "https://www.google.com/maps/"];
export const ACTION_TYPES = ["propose", "approve", "change", "decline", "undo"];

export function text(value, field, max, { required = false, newlines = false } = {}) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new Bad(field);
  const clean = value.replace(newlines ? CONTROL_EXCEPT_NEWLINE : CONTROL, "").trim();
  if (clean.length > max || (required && !clean)) throw new Bad(field);
  return clean;
}

export function httpsUrl(value, field, { prefixes = null, hosts = null } = {}) {
  const raw = text(value, field, 500);
  if (!raw) return "";
  let u;
  try { u = new URL(raw); } catch { throw new Bad(field); }
  if (u.protocol !== "https:") throw new Bad(field);
  if (prefixes && !prefixes.some((p) => raw.startsWith(p))) throw new Bad(field);
  if (hosts && !hosts.includes(u.hostname)) throw new Bad(field);
  return u.href;
}

export function stop(d) {
  if (!d || typeof d !== "object") throw new Bad("stop");
  if (typeof d.time !== "string" || !TIME.test(d.time)) throw new Bad("time");
  const notes = d.notes ?? [];
  if (!Array.isArray(notes) || notes.length > 4) throw new Bad("notes");
  return {
    time: d.time,
    name: text(d.name, "name", 80, { required: true }),
    address: text(d.address, "address", 160),
    mapsUrl: httpsUrl(d.mapsUrl, "mapsUrl"),
    bookingUrl: httpsUrl(d.bookingUrl, "bookingUrl"),
    notes: notes.map((n) => text(n, "notes", 300)).filter(Boolean),
    rate: d.rate === true,
  };
}

export function details(d) {
  if (!d || typeof d !== "object") throw new Bad("details");
  if (typeof d.date !== "string" || !DATE.test(d.date)) throw new Bad("date");
  return {
    title: text(d.title, "title", 80, { required: true }),
    date: d.date,
    area: text(d.area, "area", 80),
    about: text(d.about, "about", 500, { newlines: true }),
    songUrl: httpsUrl(d.songUrl, "songUrl", { hosts: YOUTUBE_HOSTS }),
    walletUrl: httpsUrl(d.walletUrl, "walletUrl"),
  };
}

export function personName(value, field) {
  return text(value, field, 40, { required: true });
}

export function mapsShareUrl(value) {
  return httpsUrl(value, "mapsShareUrl", { prefixes: MAPS_SHARE_PREFIXES });
}

export function theme(value) {
  if (value !== "classic" && value !== "chemistry") throw new Bad("theme");
  return value;
}

// Copies only known fields: a "by" field sent by the client is dropped here (the role comes from the session).
export function action(a) {
  if (!a || typeof a !== "object" || !ACTION_TYPES.includes(a.type)) throw new Bad("type");
  const out = { type: a.type };
  if (a.type === "propose" || a.type === "change") {
    if (a.target !== "new" && a.target !== "details" && !isId(a.target)) throw new Bad("target");
    if (!KINDS.includes(a.kind)) throw new Bad("kind");
    out.target = a.target;
    out.kind = a.kind;
    out.data = a.kind === "remove" ? null : a.target === "details" ? details(a.data) : stop(a.data);
  }
  if (a.type !== "propose") {
    if (!isId(a.proposalId)) throw new Bad("proposalId");
    out.proposalId = a.proposalId;
  }
  return out;
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `node --test test/validate.test.js`
Expected: `# pass 8`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add worker/src/validate.js worker/test/validate.test.js
git commit -m "feat(worker): field checks and control-character removal" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Proposal and approval rules

The heart of the app (spec §5): **a change needs a yes from every person who didn't propose it.**

**Files:**
- Create: `worker/src/rules.js`
- Test: `worker/test/rules.test.js`

- [ ] **Step 1: Write the failing test** `worker/test/rules.test.js`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, needsFor, waitingFor, nothingPending, sortStops, MAX_STOPS } from "../src/rules.js";

const data = (time, name = "Place") => ({ time, name, address: "", mapsUrl: "", bookingUrl: "", notes: [], rate: false });
const details = { title: "T", date: "2027-01-09", area: "", about: "", songUrl: "", walletUrl: "" };
const ctx = () => { let n = 0; return { now: 1000, newId: () => `id${++n}` }; };
const planWith = (...stops) => ({ version: 1, details, detailsPending: null, stops });
const agreed = (id, time) => ({ id, agreed: data(time), pending: null });

// Runs an action and fails the test if it returns an error.
function ok(plan, role, action, c = ctx()) {
  const r = apply(plan, role, action, c);
  assert.equal(r.error, undefined, JSON.stringify(r.error));
  return r.plan;
}

test("needs: a yes from every person who didn't propose", () => {
  assert.deepEqual(needsFor("host"), ["guest"]);
  assert.deepEqual(needsFor("guest"), ["host"]);
  assert.deepEqual(needsFor("catalyst"), ["host", "guest"]);
});

test("host adds a stop, guest approves, it becomes agreed", () => {
  let p = ok(planWith(), "host", { type: "propose", target: "new", kind: "add", data: data("19:00") });
  const pid = p.stops[0].pending.id;
  assert.deepEqual(p.stops[0].pending.needs, ["guest"]);
  assert.equal(p.stops[0].agreed, null);
  p = ok(p, "guest", { type: "approve", proposalId: pid });
  assert.equal(p.stops[0].pending, null);
  assert.equal(p.stops[0].agreed.time, "19:00");
});

test("declining a new stop removes it; declining a removal keeps the stop", () => {
  let p = ok(planWith(), "host", { type: "propose", target: "new", kind: "add", data: data("19:00") });
  p = ok(p, "guest", { type: "decline", proposalId: p.stops[0].pending.id });
  assert.equal(p.stops.length, 0);

  p = ok(planWith(agreed("s1", "19:00")), "host", { type: "propose", target: "s1", kind: "remove", data: null });
  p = ok(p, "guest", { type: "decline", proposalId: p.stops[0].pending.id });
  assert.equal(p.stops.length, 1);
  assert.equal(p.stops[0].pending, null);
});

test("an approved removal deletes the stop", () => {
  let p = ok(planWith(agreed("s1", "19:00")), "guest", { type: "propose", target: "s1", kind: "remove", data: null });
  p = ok(p, "host", { type: "approve", proposalId: p.stops[0].pending.id });
  assert.equal(p.stops.length, 0);
});

test("only the proposer can undo, and Catalyst can't undo", () => {
  const p = ok(planWith(), "host", { type: "propose", target: "new", kind: "add", data: data("19:00") });
  const pid = p.stops[0].pending.id;
  assert.deepEqual(apply(p, "guest", { type: "undo", proposalId: pid }, ctx()).error, { status: 403, reason: "not yours" });
  assert.equal(ok(p, "host", { type: "undo", proposalId: pid }).stops.length, 0);

  const c = ok(planWith(), "catalyst", { type: "propose", target: "new", kind: "add", data: data("21:00") });
  assert.equal(apply(c, "catalyst", { type: "undo", proposalId: c.stops[0].pending.id }, ctx()).error.status, 403);
});

test("Catalyst's change needs both people; one yes leaves it waiting", () => {
  let p = ok(planWith(agreed("s1", "19:00")), "catalyst", { type: "propose", target: "s1", kind: "edit", data: data("19:30") });
  const pid = p.stops[0].pending.id;
  assert.deepEqual(p.stops[0].pending.needs, ["host", "guest"]);
  p = ok(p, "host", { type: "approve", proposalId: pid });
  assert.deepEqual(p.stops[0].pending.approvals, ["host"]);
  assert.equal(p.stops[0].agreed.time, "19:00");
  assert.equal(waitingFor(p, "host"), 0);
  assert.equal(waitingFor(p, "guest"), 1);
  p = ok(p, "guest", { type: "approve", proposalId: pid });
  assert.equal(p.stops[0].agreed.time, "19:30");
  assert.equal(p.stops[0].pending, null);
});

test("Catalyst never approves, declines or changes", () => {
  const p = ok(planWith(agreed("s1", "19:00")), "host", { type: "propose", target: "s1", kind: "edit", data: data("20:00") });
  const pid = p.stops[0].pending.id;
  for (const type of ["approve", "decline"]) {
    assert.equal(apply(p, "catalyst", { type, proposalId: pid }, ctx()).error.status, 403);
  }
  const change = { type: "change", proposalId: pid, target: "s1", kind: "edit", data: data("21:00") };
  assert.equal(apply(p, "catalyst", change, ctx()).error.status, 403);
});

test("the proposer can't approve their own change", () => {
  const p = ok(planWith(agreed("s1", "19:00")), "host", { type: "propose", target: "s1", kind: "edit", data: data("20:00") });
  assert.equal(apply(p, "host", { type: "approve", proposalId: p.stops[0].pending.id }, ctx()).error.status, 403);
});

test("change is a counter-proposal that goes back the other way", () => {
  let p = ok(planWith(agreed("s1", "19:00")), "host", { type: "propose", target: "s1", kind: "edit", data: data("20:00") });
  const change = { type: "change", proposalId: p.stops[0].pending.id, target: "s1", kind: "edit", data: data("20:30") };
  p = ok(p, "guest", change, { now: 2000, newId: () => "counter" });
  assert.equal(p.stops[0].pending.id, "counter");
  assert.equal(p.stops[0].pending.by, "guest");
  assert.deepEqual(p.stops[0].pending.needs, ["host"]);
  assert.deepEqual(p.stops[0].pending.approvals, []);
  assert.equal(p.stops[0].pending.data.time, "20:30");
});

test("a change on the wrong stop, or a stale proposal, is a 409", () => {
  const p = ok(planWith(agreed("s1", "19:00"), agreed("s2", "21:00")), "host",
    { type: "propose", target: "s1", kind: "edit", data: data("20:00") });
  const pid = p.stops[0].pending.id;
  const wrongStop = { type: "change", proposalId: pid, target: "s2", kind: "edit", data: data("20:30") };
  assert.deepEqual(apply(p, "guest", wrongStop, ctx()).error, { status: 409, reason: "changed" });
  assert.equal(apply(p, "guest", { type: "approve", proposalId: "gone" }, ctx()).error.status, 409);
});

test("one pending change per stop", () => {
  let p = ok(planWith(agreed("s1", "19:00")), "host", { type: "propose", target: "s1", kind: "edit", data: data("20:00") });
  // The other person must use change, not propose.
  assert.equal(apply(p, "guest", { type: "propose", target: "s1", kind: "edit", data: data("20:30") }, ctx()).error.status, 409);
  // Catalyst can't propose on a stop with a pending change.
  assert.equal(apply(p, "catalyst", { type: "propose", target: "s1", kind: "edit", data: data("20:30") }, ctx()).error.status, 409);
  // The proposer replaces their own.
  p = ok(p, "host", { type: "propose", target: "s1", kind: "edit", data: data("20:15") }, { now: 3000, newId: () => "again" });
  assert.equal(p.stops[0].pending.id, "again");
  assert.equal(p.stops[0].pending.data.time, "20:15");
});

test("Catalyst can't replace even its own pending change", () => {
  const p = ok(planWith(agreed("s1", "19:00")), "catalyst", { type: "propose", target: "s1", kind: "edit", data: data("20:00") });
  assert.equal(apply(p, "catalyst", { type: "propose", target: "s1", kind: "edit", data: data("20:30") }, ctx()).error.status, 409);
});

test("approving twice is a 409", () => {
  let p = ok(planWith(agreed("s1", "19:00")), "catalyst", { type: "propose", target: "s1", kind: "edit", data: data("20:00") });
  const pid = p.stops[0].pending.id;
  p = ok(p, "host", { type: "approve", proposalId: pid });
  assert.equal(apply(p, "host", { type: "approve", proposalId: pid }, ctx()).error.status, 409);
});

test("details changes follow the same rules and only allow edit", () => {
  let p = ok(planWith(), "guest", { type: "propose", target: "details", kind: "edit", data: { ...details, area: "Dupont Circle" } });
  p = ok(p, "host", { type: "approve", proposalId: p.detailsPending.id });
  assert.equal(p.details.area, "Dupont Circle");
  assert.equal(p.detailsPending, null);
  assert.equal(apply(planWith(), "host", { type: "propose", target: "details", kind: "remove", data: null }, ctx()).error.status, 400);
});

test("kinds must fit the stop", () => {
  const p = planWith(agreed("s1", "19:00"));
  assert.equal(apply(p, "host", { type: "propose", target: "s1", kind: "add", data: data("20:00") }, ctx()).error.status, 400);
  assert.equal(apply(p, "host", { type: "propose", target: "new", kind: "edit", data: data("20:00") }, ctx()).error.status, 400);
  assert.equal(apply(p, "host", { type: "propose", target: "nope", kind: "edit", data: data("20:00") }, ctx()).error.status, 409);
});

test("at most 30 stops", () => {
  const full = planWith(...Array.from({ length: MAX_STOPS }, (_, i) => agreed(`s${i}`, "19:00")));
  const add = { type: "propose", target: "new", kind: "add", data: data("20:00") };
  assert.deepEqual(apply(full, "host", add, ctx()).error, { status: 400, reason: "stops" });
});

test("apply never changes its input", () => {
  const p = planWith(agreed("s1", "19:00"));
  const before = JSON.stringify(p);
  apply(p, "host", { type: "propose", target: "s1", kind: "edit", data: data("20:00") }, ctx());
  assert.equal(JSON.stringify(p), before);
});

test("stops sort by the time shown, after-midnight last", () => {
  const p = ok(planWith(agreed("late", "00:30"), agreed("dinner", "19:00"), agreed("bar", "23:00")), "host",
    { type: "propose", target: "dinner", kind: "edit", data: data("23:30") });
  assert.deepEqual(sortStops(p.stops).map((s) => s.id), ["bar", "dinner", "late"]);
});

test("nothingPending is true only when nothing waits", () => {
  const p = planWith(agreed("s1", "19:00"));
  assert.equal(nothingPending(p), true);
  assert.equal(nothingPending(ok(p, "host", { type: "propose", target: "s1", kind: "remove", data: null })), false);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test test/rules.test.js`
Expected: FAIL with `Cannot find module` … `src/rules.js`.

- [ ] **Step 3: Write `worker/src/rules.js`**

```js
// Proposal rules (spec §5): a change needs a yes from every person who didn't propose it.
// Pure: no I/O, never changes its input. Also loaded by the page (Plan 2) for sorting and counts.
export const MAX_STOPS = 30;
const CHANGED = { status: 409, reason: "changed" };
const fail = (status, reason) => ({ error: { status, reason } });

export function needsFor(by) {
  if (by === "catalyst") return ["host", "guest"];
  return [by === "host" ? "guest" : "host"];
}

function makeProposal(by, kind, data, ctx) {
  return { id: ctx.newId(), by, kind, data, needs: needsFor(by), approvals: [], at: ctx.now, unverified: false };
}

// stop === null means the plan's details.
function kindError(stop, kind) {
  if (stop === null) return kind === "edit" ? null : fail(400, "kind");
  if (stop.agreed === null) return kind === "add" ? null : fail(400, "kind");
  return kind === "edit" || kind === "remove" ? null : fail(400, "kind");
}

// Where a pending proposal lives: the details (index -1) or a stop.
function locate(plan, proposalId) {
  if (plan.detailsPending?.id === proposalId) return { slot: plan, key: "detailsPending", index: -1 };
  const index = plan.stops.findIndex((s) => s.pending?.id === proposalId);
  return index === -1 ? null : { slot: plan.stops[index], key: "pending", index };
}

function clear(plan, at) {
  if (at.index !== -1 && at.slot.agreed === null) plan.stops.splice(at.index, 1);
  else at.slot[at.key] = null;
}

function commit(plan, at) {
  const p = at.slot[at.key];
  if (at.index === -1) {
    plan.details = { ...plan.details, ...p.data };
    plan.detailsPending = null;
  } else if (p.kind === "remove") {
    plan.stops.splice(at.index, 1);
  } else {
    at.slot.agreed = p.data;
    at.slot.pending = null;
  }
}

function propose(plan, role, a, ctx) {
  if (a.target === "new") {
    if (a.kind !== "add") return fail(400, "kind");
    if (plan.stops.length >= MAX_STOPS) return fail(400, "stops");
    plan.stops.push({ id: ctx.newId(), agreed: null, pending: makeProposal(role, "add", a.data, ctx) });
    return { plan };
  }
  const isDetails = a.target === "details";
  const slot = isDetails ? plan : plan.stops.find((s) => s.id === a.target);
  if (!slot) return { error: CHANGED };
  const bad = kindError(isDetails ? null : slot, a.kind);
  if (bad) return bad;
  const key = isDetails ? "detailsPending" : "pending";
  const current = slot[key];
  // One pending change per stop. A person replaces their own; anyone else uses "change". Catalyst never replaces.
  if (current && (role === "catalyst" || current.by !== role)) return { error: CHANGED };
  slot[key] = makeProposal(role, a.kind, a.data, ctx);
  return { plan };
}

// apply(plan, role, action, { now, newId }) → { plan } or { error: { status, reason } }
export function apply(input, role, action, ctx) {
  const plan = structuredClone(input);
  if (action.type === "propose") return propose(plan, role, action, ctx);
  const at = locate(plan, action.proposalId);
  if (!at) return { error: CHANGED };
  const p = at.slot[at.key];
  if (action.type === "undo") {
    if (role === "catalyst" || p.by !== role) return fail(403, "not yours");
    clear(plan, at);
    return { plan };
  }
  if (!p.needs.includes(role)) return fail(403, "not yours");
  if (action.type === "approve") {
    if (p.approvals.includes(role)) return { error: CHANGED };
    p.approvals.push(role);
    if (p.needs.every((r) => p.approvals.includes(r))) commit(plan, at);
    return { plan };
  }
  if (action.type === "decline") {
    clear(plan, at);
    return { plan };
  }
  if (action.type === "change") {
    const onDetails = at.index === -1;
    if (onDetails ? action.target !== "details" : action.target !== at.slot.id) return { error: CHANGED };
    const bad = kindError(onDetails ? null : at.slot, action.kind);
    if (bad) return bad;
    at.slot[at.key] = makeProposal(role, action.kind, action.data, ctx);
    return { plan };
  }
  return fail(400, "type");
}

export function waitingFor(plan, role) {
  return [plan.detailsPending, ...plan.stops.map((s) => s.pending)]
    .filter((p) => p && p.needs.includes(role) && !p.approvals.includes(role)).length;
}

export function nothingPending(plan) {
  return !plan.detailsPending && plan.stops.every((s) => !s.pending);
}

export function shownTime(stop) {
  const p = stop.pending;
  return p && p.kind !== "remove" ? p.data.time : stop.agreed.time;
}

function minutes(time) {
  const [h, m] = time.split(":").map(Number);
  return (h < 5 ? h + 24 : h) * 60 + m; // before 05:00 counts as after midnight
}

export function sortStops(stops) {
  return [...stops].sort((a, b) => minutes(shownTime(a)) - minutes(shownTime(b)));
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `node --test test/rules.test.js`
Expected: `# pass 19`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add worker/src/rules.js worker/test/rules.test.js
git commit -m "feat(worker): proposal and approval rules" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Sessions, secret compare, random IDs

**Files:**
- Create: `worker/src/session.js`
- Test: `worker/test/session.test.js`

- [ ] **Step 1: Write the failing test** `worker/test/session.test.js`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { signSession, verifySession, sameSecret, randomId, b64u, SESSION_MS } from "../src/session.js";

const S = "test-secret-0123456789abcdef";
const PLAN = "AAAAAAAAAAAAAAAAAAAAAA";
const now = 1_800_000_000_000;

test("a signed session verifies for its plan and role", async () => {
  const t = await signSession(S, PLAN, "guest", now);
  assert.equal(await verifySession(S, t, PLAN, now + 1000), "guest");
});

test("a session for another plan, or signed with another secret, is rejected", async () => {
  const t = await signSession(S, PLAN, "host", now);
  assert.equal(await verifySession(S, t, "BBBBBBBBBBBBBBBBBBBBBB", now), null);
  assert.equal(await verifySession("other-secret-0123456789", t, PLAN, now), null);
});

test("editing the role inside the token breaks it", async () => {
  const t = await signSession(S, PLAN, "guest", now);
  const [payload, sig] = t.split(".");
  const edited = atob(payload.replace(/-/g, "+").replace(/_/g, "/")).replace(".guest.", ".host.");
  const forged = `${b64u(new TextEncoder().encode(edited))}.${sig}`;
  assert.equal(await verifySession(S, forged, PLAN, now), null);
});

test("an expired session is rejected", async () => {
  const t = await signSession(S, PLAN, "host", now);
  assert.equal(await verifySession(S, t, PLAN, now + SESSION_MS + 1), null);
});

test("garbage is rejected without throwing", async () => {
  for (const t of [undefined, "", "abc", "a.b.c", "!!!.???"]) {
    assert.equal(await verifySession(S, t, PLAN, now), null);
  }
});

test("sameSecret compares, and never matches an empty secret", async () => {
  assert.equal(await sameSecret("k".repeat(44), "k".repeat(44)), true);
  assert.equal(await sameSecret("k".repeat(44), "j".repeat(44)), false);
  assert.equal(await sameSecret("", ""), false);
  assert.equal(await sameSecret(undefined, undefined), false);
});

test("randomId(16) is 22 URL-safe characters", () => {
  const id = randomId(16);
  assert.match(id, /^[A-Za-z0-9_-]{22}$/);
  assert.notEqual(randomId(16), id);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test test/session.test.js`
Expected: FAIL with `Cannot find module` … `src/session.js`.

- [ ] **Step 3: Write `worker/src/session.js`**

```js
// Sessions (spec §3): base64url("planId.role.exp") + "." + HMAC-SHA256, valid 90 days.
const enc = new TextEncoder();
const dec = new TextDecoder();
export const SESSION_MS = 90 * 24 * 60 * 60 * 1000;

export function b64u(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64u(s) {
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

const hmacKey = (secret) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export function randomId(bytes) {
  return b64u(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function signSession(secret, planId, role, now) {
  const payload = b64u(enc.encode(`${planId}.${role}.${now + SESSION_MS}`));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(payload));
  return `${payload}.${b64u(sig)}`;
}

// Returns "host" | "guest", or null for anything wrong: bad signature, other plan, expired, garbage.
export async function verifySession(secret, token, planId, now) {
  const [payload, sig, extra] = String(token ?? "").split(".");
  if (!payload || !sig || extra !== undefined) return null;
  let ok = false;
  try {
    ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), unb64u(sig), enc.encode(payload));
  } catch {
    return null;
  }
  if (!ok) return null;
  const [p, role, exp] = dec.decode(unb64u(payload)).split(".");
  if (p !== planId || (role !== "host" && role !== "guest") || !(Number(exp) > now)) return null;
  return role;
}

// Constant-time compare of two secrets (via their SHA-256). An empty secret never matches.
export async function sameSecret(a, b) {
  if (!a || !b) return false;
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(String(s)))));
  const u = new Uint8Array(x);
  const w = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ w[i];
  return diff === 0;
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `node --test test/session.test.js`
Expected: `# pass 7`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add worker/src/session.js worker/test/session.test.js
git commit -m "feat(worker): signed sessions and constant-time secret compare" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Turnstile check

**Files:**
- Create: `worker/src/turnstile.js`
- Test: `worker/test/turnstile.test.js`

- [ ] **Step 1: Write the failing test** `worker/test/turnstile.test.js`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { turnstileOk } from "../src/turnstile.js";

function fakeFetch(response) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, body: init.body });
    if (response instanceof Error) throw response;
    return response;
  };
  fn.calls = calls;
  return fn;
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status });

test("a missing or oversized token fails without calling Turnstile", async () => {
  const f = fakeFetch(json({ success: true }));
  assert.equal(await turnstileOk("s", undefined, "1.2.3.4", f), false);
  assert.equal(await turnstileOk("s", "", "1.2.3.4", f), false);
  assert.equal(await turnstileOk("s", "x".repeat(2049), "1.2.3.4", f), false);
  assert.equal(f.calls.length, 0);
});

test("passes only when Turnstile says success", async () => {
  const f = fakeFetch(json({ success: true }));
  assert.equal(await turnstileOk("secret", "tok", "1.2.3.4", f), true);
  assert.equal(f.calls[0].url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(f.calls[0].body.get("secret"), "secret");
  assert.equal(f.calls[0].body.get("response"), "tok");
  assert.equal(f.calls[0].body.get("remoteip"), "1.2.3.4");
  assert.equal(await turnstileOk("secret", "tok", "1.2.3.4", fakeFetch(json({ success: false }))), false);
});

test("errors and bad responses fail closed", async () => {
  assert.equal(await turnstileOk("s", "tok", "1.2.3.4", fakeFetch(json({}, 500))), false);
  assert.equal(await turnstileOk("s", "tok", "1.2.3.4", fakeFetch(new Error("network"))), false);
  assert.equal(await turnstileOk("s", "tok", "1.2.3.4", fakeFetch(new Response("not json"))), false);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node --test test/turnstile.test.js`
Expected: FAIL with `Cannot find module` … `src/turnstile.js`.

- [ ] **Step 3: Write `worker/src/turnstile.js`**

```js
// Server-side Turnstile check (spec §3). Fails closed: any doubt means false.
export async function turnstileOk(secret, token, ip, fetchFn = fetch) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  body.append("remoteip", ip);
  try {
    const r = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    if (!r.ok) return false;
    const j = await r.json();
    return j.success === true;
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run it, then the whole suite**

Run: `node --test test/turnstile.test.js && npm test`
Expected: turnstile `# pass 3`; the whole suite `# pass 50`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add worker/src/turnstile.js worker/test/turnstile.test.js
git commit -m "feat(worker): server-side Turnstile check" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Durable Objects and `wrangler.toml`

`RateDO` and `PlanDO` are thin wrappers over the tested modules. They import `cloudflare:workers`, so
they're checked end to end in Task 14 rather than unit-tested.

**Files:**
- Create: `worker/src/rate.js`
- Create: `worker/src/plan.js`
- Create: `worker/wrangler.toml`

- [ ] **Step 1: Write `worker/src/rate.js`**

```js
import { DurableObject } from "cloudflare:workers";
import { check } from "./limits.js";

// One object per client IP (spec §6 step 3).
// ponytail: counters live in memory and reset if Cloudflare evicts an idle object. Slow guessing is
// still capped by the stored per-plan lockout and the 32-byte owner key. Store them if that ever matters.
export class RateDO extends DurableObject {
  counters = {};

  hit(bucket, limit, windowMs, count = true) {
    const r = check(this.counters, bucket, limit, windowMs, Date.now(), { count });
    this.counters = r.state;
    return { ok: r.ok, retryAfter: r.retryAfter };
  }
}
```

- [ ] **Step 2: Write `worker/src/plan.js`**

```js
import { DurableObject } from "cloudflare:workers";
import { apply } from "./rules.js";
import { matchRole } from "./phone.js";
import { lockedFor, recentFailures } from "./lockout.js";
import { randomId } from "./session.js";

// One object per plan (spec §2, §4). Each method only awaits storage, so Cloudflare runs it as one
// uninterrupted step: two people saving at once can't interleave.
export class PlanDO extends DurableObject {
  async load() {
    return (await this.ctx.storage.get("plan")) ?? null;
  }

  async save(plan) {
    await this.ctx.storage.put("plan", plan);
  }

  async create(plan) {
    if (await this.load()) return { status: 409 };
    await this.save(plan);
    return { ok: true };
  }

  async login(phone, now) {
    const plan = await this.load();
    if (!plan) return { status: 404 }; // unknown plan: write nothing
    const wait = lockedFor(plan.logins.failures, now);
    if (wait) return { status: 429, retryAfter: wait };
    const role = matchRole(phone, plan.people);
    if (role) return { role };
    plan.logins.failures = [...recentFailures(plan.logins.failures, now), now];
    await this.save(plan);
    return { status: 401 };
  }

  async view(role, since) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    if (since === plan.version) return { status: 204 };
    const { logins, ...shared } = plan;
    return { version: plan.version, plan: shared, me: role };
  }

  async act(role, action, now) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    const r = apply(plan, role, action, { now, newId: () => randomId(8) });
    if (r.error) return r.error;
    r.plan.version += 1;
    await this.save(r.plan);
    return { version: r.plan.version };
  }

  async setMe(role, mapsShareUrl) {
    const plan = await this.load();
    if (!plan) return { status: 404 };
    plan.people[role].mapsShareUrl = mapsShareUrl;
    plan.version += 1;
    await this.save(plan);
    return { version: plan.version };
  }

  async destroy() {
    if (!(await this.load())) return { status: 404 };
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    return { ok: true };
  }
}
```

- [ ] **Step 3: Write `worker/wrangler.toml`**

```toml
name = "date-night"
main = "src/index.js"
compatibility_date = "2026-12-01"
workers_dev = true

# Workers Logs: our own log lines (spec §6 step 1). Cloudflare's invocation log also shows the request
# URL, which includes the plan ID; only the account owner can see it.
[observability]
enabled = true

# Secrets (set with `wrangler secret put`, never here): OWNER_KEY, SESSION_SECRET, TURNSTILE_SECRET.
# Local values come from .dev.vars, which overrides these vars too.
[vars]
ALLOWED_ORIGIN = "https://siddharth8232.github.io"
BLOCKED_IPS = ""

[[durable_objects.bindings]]
name = "PLAN"
class_name = "PlanDO"

[[durable_objects.bindings]]
name = "RATE"
class_name = "RateDO"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["PlanDO", "RateDO"]
```

- [ ] **Step 4: Commit**

```bash
git add worker/src/rate.js worker/src/plan.js worker/wrangler.toml
git commit -m "feat(worker): PlanDO, RateDO and wrangler config" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Request pipeline and routes

**Files:**
- Create: `worker/src/index.js`

- [ ] **Step 1: Write `worker/src/index.js`**

```js
import { PlanDO } from "./plan.js";
import { RateDO } from "./rate.js";
import { signSession, verifySession, sameSecret, randomId } from "./session.js";
import { turnstileOk } from "./turnstile.js";
import { storedPhone, phoneKey } from "./phone.js";
import * as v from "./validate.js";

export { PlanDO, RateDO };

const MAX_BODY = 32 * 1024;
const PLAN_ID = /^[A-Za-z0-9_-]{22}$/;
const LIMITS = { all: [120, 60_000], login: [10, 600_000], owner: [5, 3_600_000] };
const TOO_BIG = Symbol("too big");
const BAD_JSON = Symbol("bad json");

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const ip = req.headers.get("CF-Connecting-IP") || "0.0.0.0";
    const log = {
      id: crypto.randomUUID(),
      t: new Date().toISOString(),
      m: req.method,
      route: url.pathname.replace(/^\/api\/plans\/[^/]+/, "/api/plans/:id"),
      plan: (url.pathname.split("/")[3] || "").slice(0, 6),
      ip,
      country: req.cf?.country || "",
      ua: (req.headers.get("User-Agent") || "").slice(0, 120),
    };
    // Spec §6 step 1: one line before anything runs. Never bodies, phone numbers, tokens or keys.
    console.log(JSON.stringify({ at: "start", ...log }));
    let res;
    try {
      res = await handle(req, env, url, ip, log);
    } catch (e) {
      log.err = String(e?.message || e).slice(0, 200);
      res = reply(env, 500, { error: "server" });
    }
    console.log(JSON.stringify({ at: "end", id: log.id, status: res.status, role: log.role || "", err: log.err || "" }));
    return res;
  },
};

async function handle(req, env, url, ip, log) {
  // Step 2: IP block.
  const blocked = (env.BLOCKED_IPS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (blocked.includes(ip)) return reply(env, 403, { error: "blocked" });

  // Step 3: per-IP rate limit on every request.
  const rate = env.RATE.get(env.RATE.idFromName(ip));
  const all = await rate.hit("all", ...LIMITS.all);
  if (!all.ok) return tooMany(env, all.retryAfter);

  // Step 4: exact Origin. Missing, different, or no allow-list configured → 403.
  if (!env.ALLOWED_ORIGIN || req.headers.get("Origin") !== env.ALLOWED_ORIGIN) {
    return reply(env, 403, { error: "origin" });
  }
  if (req.method === "OPTIONS") {
    return reply(env, 204, undefined, {
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
    });
  }
  if (!env.OWNER_KEY || !env.SESSION_SECRET || !env.TURNSTILE_SECRET) {
    return reply(env, 500, { error: "not configured" });
  }

  // Step 5: body size and JSON. Field checks happen in the handlers (validate.js).
  const body = await readBody(req);
  if (body === TOO_BIG) return reply(env, 413, { error: "too big" });
  if (body === BAD_JSON) return reply(env, 400, { error: "json" });

  // Step 6: auth, then the handler.
  const parts = url.pathname.split("/").filter(Boolean); // ["api", "plans", <id>, <sub>]
  if (parts[0] !== "api" || parts[1] !== "plans" || parts.length > 4) return reply(env, 404, { error: "not found" });
  const now = Date.now();
  try {
    if (parts.length === 2) {
      return req.method === "POST" ? await createPlan(req, env, body, rate, now, log) : reply(env, 404, { error: "not found" });
    }
    const planId = parts[2];
    if (!PLAN_ID.test(planId)) return reply(env, 404, { error: "no plan" });
    const plan = env.PLAN.get(env.PLAN.idFromName(planId));
    const sub = parts[3] || "";
    if (sub === "login" && req.method === "POST") return await login(env, body, plan, planId, rate, ip, now, log);
    if (sub === "" && req.method === "DELETE") return await deletePlan(req, env, plan, planId, rate, now, log);

    const role = await verifySession(env.SESSION_SECRET, bearer(req), planId, now);
    if (!role) return reply(env, 401, { error: "login" });
    log.role = role;
    if (sub === "" && req.method === "GET") return out(env, await plan.view(role, since(url)));
    if (sub === "actions" && req.method === "POST") return out(env, await plan.act(role, v.action(body), now));
    if (sub === "me" && req.method === "POST") return out(env, await plan.setMe(role, v.mapsShareUrl(body.mapsShareUrl)));
    return reply(env, 404, { error: "not found" });
  } catch (e) {
    if (e instanceof v.Bad) return reply(env, 400, { error: "invalid", field: e.field });
    throw e;
  }
}

async function createPlan(req, env, body, rate, now, log) {
  const owner = await ownerOk(req, env, rate);
  if (owner.status === 429) return tooMany(env, owner.retryAfter);
  if (!owner.ok) return reply(env, 401, { error: "owner" });
  log.role = "owner";
  const people = {};
  for (const role of ["host", "guest"]) {
    const p = body[role] || {};
    const phone = storedPhone(p.phone);
    if (!phone) throw new v.Bad(`${role}.phone`);
    people[role] = { name: v.personName(p.name, `${role}.name`), phone, mapsShareUrl: "" };
  }
  if (phoneKey(people.host.phone) === phoneKey(people.guest.phone)) throw new v.Bad("guest.phone");
  const id = randomId(16);
  const plan = {
    id,
    version: 1,
    createdAt: now,
    theme: v.theme(body.theme),
    details: v.details(body.details),
    detailsPending: null,
    people,
    stops: [],
    messages: [],
    catalyst: { pausedUntil: 0, day: "", checks: 0, asks: { host: 0, guest: 0 }, busy: false, recheck: false },
    logins: { failures: [] },
  };
  const created = await env.PLAN.get(env.PLAN.idFromName(id)).create(plan);
  if (created.status) return reply(env, 500, { error: "id clash" });
  return reply(env, 200, { planId: id, session: await signSession(env.SESSION_SECRET, id, "host", now) });
}

async function login(env, body, plan, planId, rate, ip, now, log) {
  const limit = await rate.hit("login", ...LIMITS.login);
  if (!limit.ok) return tooMany(env, limit.retryAfter);
  if (!(await turnstileOk(env.TURNSTILE_SECRET, body.turnstileToken, ip))) {
    return reply(env, 400, { error: "turnstile" });
  }
  const phone = typeof body.phone === "string" ? body.phone.slice(0, 40) : "";
  const r = await plan.login(phone, now);
  if (r.status === 429) return tooMany(env, r.retryAfter);
  if (r.status) return reply(env, r.status, { error: r.status === 404 ? "no plan" : "login" });
  log.role = r.role;
  return reply(env, 200, { session: await signSession(env.SESSION_SECRET, planId, r.role, now), role: r.role });
}

async function deletePlan(req, env, plan, planId, rate, now, log) {
  let allowed = (await verifySession(env.SESSION_SECRET, bearer(req), planId, now)) === "host";
  if (allowed) log.role = "host";
  else if (ownerKey(req)) {
    const owner = await ownerOk(req, env, rate);
    if (owner.status === 429) return tooMany(env, owner.retryAfter);
    allowed = Boolean(owner.ok);
    if (allowed) log.role = "owner";
  }
  if (!allowed) return reply(env, 403, { error: "host only" });
  const r = await plan.destroy();
  return r.status ? reply(env, r.status, { error: "no plan" }) : reply(env, 204);
}

// 5 wrong owner keys per IP per hour, then 429 even for the right key.
async function ownerOk(req, env, rate) {
  const peek = await rate.hit("owner", ...LIMITS.owner, false);
  if (!peek.ok) return { status: 429, retryAfter: peek.retryAfter };
  if (await sameSecret(ownerKey(req), env.OWNER_KEY)) return { ok: true };
  await rate.hit("owner", ...LIMITS.owner, true);
  return { status: 401 };
}

async function readBody(req) {
  if (Number(req.headers.get("Content-Length") || 0) > MAX_BODY) return TOO_BIG;
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) return TOO_BIG;
  if (!raw) return {};
  try {
    const j = JSON.parse(raw);
    return j && typeof j === "object" && !Array.isArray(j) ? j : BAD_JSON;
  } catch {
    return BAD_JSON;
  }
}

function header(req, prefix) {
  const h = req.headers.get("Authorization") || "";
  return h.startsWith(prefix) ? h.slice(prefix.length) : "";
}
const bearer = (req) => header(req, "Bearer ");
const ownerKey = (req) => header(req, "Owner ");

function since(url) {
  const n = Number(url.searchParams.get("since"));
  return Number.isInteger(n) ? n : -1;
}

// Maps a Durable Object result to a response: { status, reason?, retryAfter? } is an error.
function out(env, r) {
  if (r.status === 204) return reply(env, 204);
  if (r.status === 429) return tooMany(env, r.retryAfter);
  if (r.status) return reply(env, r.status, { error: r.reason || String(r.status) });
  return reply(env, 200, r);
}

function tooMany(env, seconds) {
  return reply(env, 429, { error: "slow down", retryAfter: seconds }, { "Retry-After": String(seconds) });
}

function reply(env, status, body, extra = {}) {
  const headers = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "null", Vary: "Origin", ...extra };
  if (body === undefined) return new Response(null, { status, headers });
  headers["Content-Type"] = "application/json";
  return new Response(JSON.stringify(body), { status, headers });
}
```

- [ ] **Step 2: Start it locally**

```bash
cd ~/Documents/date-night-planner/worker
npx wrangler dev 2>&1 | tee dev.log
```

Expected: `Ready on http://localhost:8787`, with no build errors. Leave it running for Task 14.

- [ ] **Step 3: Commit**

```bash
cd ~/Documents/date-night-planner
git add worker/src/index.js
git commit -m "feat(worker): request pipeline and routes" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: API checks, legitimate and attacker

**Files:**
- Create: `worker/test/attack.sh`

- [ ] **Step 1: Write `worker/test/attack.sh`**

```bash
#!/usr/bin/env bash
# API checks from spec §11 and the security review: legitimate cases must pass, attacker cases must fail.
#
# Local (with `npx wrangler dev` running in worker/ and .dev.vars from .dev.vars.example):
#   OWNER=dev-owner-key-change-me-0123456789abcdef bash worker/test/attack.sh
# Live (after deploy):
#   MODE=live BASE=https://date-night.<subdomain>.workers.dev ORIGIN=https://siddharth8232.github.io \
#     OWNER="$(cat ~/.dnp-owner-key)" bash worker/test/attack.sh
#
# Local rate limits live in memory, and this script uses most of them: restart `wrangler dev` before re-running.
set -u
BASE=${BASE:-http://localhost:8787}
ORIGIN=${ORIGIN:-http://localhost:8000}
MODE=${MODE:-local}
OWNER=${OWNER:?set OWNER to the owner key}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
pass=0
fail=0

# call METHOD PATH [BODY] [AUTH] [ORIGIN] → prints the status code; the response body is in $TMP/body.
# Headers and bodies go through files, so keys never show on the command line.
call() {
  local method=$1 path=$2 body=${3:-} auth=${4:-} origin=${5-$ORIGIN}
  local args=(-s -o "$TMP/body" -w '%{http_code}' -X "$method")
  : > "$TMP/headers"
  if [ -n "$origin" ]; then printf 'Origin: %s\n' "$origin" >> "$TMP/headers"; fi
  if [ -n "$auth" ]; then printf 'Authorization: %s\n' "$auth" >> "$TMP/headers"; fi
  args+=(-H @"$TMP/headers")
  if [ -n "$body" ]; then
    printf '%s' "$body" > "$TMP/req"
    args+=(-H 'Content-Type: application/json' --data-binary @"$TMP/req")
  fi
  curl "${args[@]}" "$BASE$path"
}

check() { # check NAME WANT GOT
  if [ "$3" = "$2" ]; then
    pass=$((pass + 1)); echo "ok    $1"
  else
    fail=$((fail + 1)); echo "FAIL  $1: want $2, got $3: $(head -c 200 "$TMP/body")"
  fi
}

field() { python3 -I -c 'import json, sys; d = json.load(open(sys.argv[1])); print(eval(sys.argv[2]))' "$TMP/body" "$1"; }
rid() { python3 -I -c 'import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(16)).decode().rstrip("="))'; }

PLAN_BODY='{"theme":"chemistry","details":{"title":"Experiment no. 1","date":"2027-01-09","area":"Dupont Circle","about":"She is a chemistry researcher"},"host":{"name":"Host","phone":"+1 202 555 0100"},"guest":{"name":"Guest","phone":"+1 202 555 0111"}}'
STOP='{"time":"19:00","name":"<img src=x onerror=alert(1)>","address":"1 Trattoria St"}'

echo "== origin"
check "no Origin → 403" 403 "$(call GET /api/plans/x '' '' '')"
check "foreign Origin → 403" 403 "$(call GET /api/plans/x '' '' https://evil.example)"
check "preflight → 204" 204 "$(call OPTIONS /api/plans)"

echo "== owner key and plan creation"
check "wrong owner key → 401" 401 "$(call POST /api/plans "$PLAN_BODY" 'Owner wrong')"
check "bad date → 400" 400 "$(call POST /api/plans "${PLAN_BODY/2027-01-09/09-01-2027}" "Owner $OWNER")"
check "same phone for both → 400" 400 "$(call POST /api/plans "${PLAN_BODY/555 0111/555 0100}" "Owner $OWNER")"
check "owner creates a plan → 200" 200 "$(call POST /api/plans "$PLAN_BODY" "Owner $OWNER")"
PLAN=$(field 'd["planId"]')
HOST=$(field 'd["session"]')

echo "== sessions"
check "host reads the plan → 200" 200 "$(call GET "/api/plans/$PLAN" '' "Bearer $HOST")"
VERSION=$(field 'd["version"]')
check "unchanged version → 204" 204 "$(call GET "/api/plans/$PLAN?since=$VERSION" '' "Bearer $HOST")"
check "garbage token → 401" 401 "$(call GET "/api/plans/$PLAN" '' 'Bearer nope.nope')"
check "this plan's session on another plan → 401" 401 "$(call GET "/api/plans/$(rid)" '' "Bearer $HOST")"
FORGED=$(python3 -I -c '
import base64, sys
p, s = sys.argv[1].split(".")
raw = base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)).decode().replace(".host.", ".guest.")
print(base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=") + "." + s)
' "$HOST")
check "token with an edited role → 401" 401 "$(call GET "/api/plans/$PLAN" '' "Bearer $FORGED")"
BIG=$(python3 -I -c 'print("{\"x\":\"" + "a" * 40000 + "\"}")')
check "body over 32 KB → 413" 413 "$(call POST "/api/plans/$PLAN/actions" "$BIG" "Bearer $HOST")"

echo "== login"
if [ "$MODE" = live ]; then
  check "fake Turnstile token → 400" 400 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
else
  # Local dev uses Turnstile's always-pass test secret with its dummy token.
  check "login on an unknown plan → 404" 404 "$(call POST "/api/plans/$(rid)/login" '{"phone":"2025550111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
fi
check "no Turnstile token → 400" 400 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550111"}')"

if [ "$MODE" != live ]; then
  check "guest logs in with a formatted number → 200" 200 \
    "$(call POST "/api/plans/$PLAN/login" '{"phone":"(202) 555-0111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
  GUEST=$(field 'd["session"]')

  echo "== actions"
  check "guest proposes a stop while claiming to be host → 200" 200 \
    "$(call POST "/api/plans/$PLAN/actions" "{\"type\":\"propose\",\"target\":\"new\",\"kind\":\"add\",\"by\":\"host\",\"data\":$STOP}" "Bearer $GUEST")"
  call GET "/api/plans/$PLAN" '' "Bearer $HOST" > /dev/null
  check "…recorded as the guest's" guest "$(field 'd["plan"]["stops"][0]["pending"]["by"]')"
  check "…markup stored as plain text" '<img src=x onerror=alert(1)>' "$(field 'd["plan"]["stops"][0]["pending"]["data"]["name"]')"
  PID=$(field 'd["plan"]["stops"][0]["pending"]["id"]')
  check "host approves → 200" 200 "$(call POST "/api/plans/$PLAN/actions" "{\"type\":\"approve\",\"proposalId\":\"$PID\"}" "Bearer $HOST")"
  check "approving it again → 409" 409 "$(call POST "/api/plans/$PLAN/actions" "{\"type\":\"approve\",\"proposalId\":\"$PID\"}" "Bearer $HOST")"
  check "guest deletes the plan → 403" 403 "$(call DELETE "/api/plans/$PLAN" '' "Bearer $GUEST")"

  echo "== lockout"
  for i in 1 2 3 4 5; do
    check "wrong number #$i → 401" 401 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550199","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
  done
  check "right number while locked → 429" 429 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
fi

echo "== delete"
check "host deletes the plan → 204" 204 "$(call DELETE "/api/plans/$PLAN" '' "Bearer $HOST")"
check "deleted plan → 404" 404 "$(call GET "/api/plans/$PLAN" '' "Bearer $HOST")"

if [ "$MODE" != live ]; then
  echo "== owner lockout (local only: live, it would lock your own IP out for an hour)"
  for i in 2 3 4 5; do
    check "wrong owner key #$i → 401" 401 "$(call POST /api/plans "$PLAN_BODY" 'Owner wrong')"
  done
  check "right owner key after 5 wrong → 429" 429 "$(call POST /api/plans "$PLAN_BODY" "Owner $OWNER")"
fi

echo "== $pass passed, $fail failed"
[ "$fail" -eq 0 ]
```

- [ ] **Step 2: Run it against `wrangler dev`**

With `npx wrangler dev 2>&1 | tee dev.log` still running from Task 13 (restart it first if this isn't
the first run), in a second terminal:

```bash
cd ~/Documents/date-night-planner
OWNER=dev-owner-key-change-me-0123456789abcdef bash worker/test/attack.sh
```

Expected: the last line is `== 36 passed, 0 failed`, and the exit code is 0. Fix anything that fails
before going on.

- [ ] **Step 3: Check the IP block by hand**

Stop `wrangler dev`. Find the IP it sees by looking at `"ip":` in `worker/dev.log` (usually `127.0.0.1`
or `::1`). Add it to `worker/.dev.vars` as `BLOCKED_IPS=<that ip>`, start `npx wrangler dev` again, and
run:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -H 'Origin: http://localhost:8000' http://localhost:8787/api/plans/x
```

Expected: `403`. Then remove the `BLOCKED_IPS` line from `.dev.vars` and restart.

- [ ] **Step 4: Check that the logs don't leak**

```bash
cd ~/Documents/date-night-planner/worker
grep -n -E '"at":"(start|end)"' dev.log | grep -E '2025550|555 01|Owner |Bearer |dev-owner-key|turnstileToken|onerror' \
  && echo "LEAK: fix the log line" || echo "logs clean"
```

Expected: `logs clean`. This only looks at our own log lines, not `wrangler dev`'s request lines (those
exist only locally).

- [ ] **Step 5: Commit**

```bash
cd ~/Documents/date-night-planner
git add worker/test/attack.sh
git commit -m "test(worker): legitimate and attacker API checks" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: Deploy and check it live

- [ ] **Step 1: 👤 Create the Turnstile widget**

Cloudflare dashboard → Turnstile → Add widget:
- name: `date-night`;
- hostname: `siddharth8232.github.io`;
- widget mode: **Invisible**.

Copy the **secret key** for Step 3. Save the **site key** in `vault/Setup and Run.md` (Plan 2 puts it
into `app.js`; it isn't secret).

- [ ] **Step 2: Deploy**

```bash
cd ~/Documents/date-night-planner/worker
npm test
npx wrangler deploy
```

Expected: tests `# fail 0`. The deploy prints `https://date-night.<subdomain>.workers.dev`. Until Step 3
is done, the API answers `500 not configured`.

- [ ] **Step 3: Set the secrets**

```bash
cd ~/Documents/date-night-planner/worker
(umask 077; openssl rand -base64 32 | tr -d '\n' > ~/.dnp-owner-key)
npx wrangler secret put OWNER_KEY < ~/.dnp-owner-key
openssl rand -base64 32 | tr -d '\n' | npx wrangler secret put SESSION_SECRET
npx wrangler secret put TURNSTILE_SECRET
```

The last command asks for the value: paste the secret key from Step 1. Keep `~/.dnp-owner-key` in your
password manager too; Plan 2's New plan form asks for it once.

- [ ] **Step 4: Run the live checks**

```bash
cd ~/Documents/date-night-planner
MODE=live BASE=https://date-night.<subdomain>.workers.dev ORIGIN=https://siddharth8232.github.io \
  OWNER="$(cat ~/.dnp-owner-key)" bash worker/test/attack.sh
```

Expected: the last line is `== 18 passed, 0 failed`. Live mode skips the guest, actions and lockout
cases, which need a real Turnstile token from a browser. Plan 4 repeats them by hand on two phones.

- [ ] **Step 5: 👤 Check the live logs**

Cloudflare dashboard → Workers & Pages → `date-night` → Observability → Events, last 15 minutes. Search
for `2025550`, `Bearer` and `Owner `.

Expected: no matches in our `"at":"start"` / `"at":"end"` lines. Each request shows both lines, with
`ip`, `route` and `status`.

- [ ] **Step 6: Record the deployment**

Add to `vault/Setup and Run.md`, under `## v2 (planned…)`:

```markdown
### Live (Plan 1, <date>)
- Worker: `https://date-night.<subdomain>.workers.dev` (personal Cloudflare account <email>)
- Turnstile site key: `<site key>` (public; goes into app.js in Plan 2)
- Owner key: `~/.dnp-owner-key` (+ password manager). Never commit it.
- Live checks: `MODE=live … bash worker/test/attack.sh` → 18/18.
```

- [ ] **Step 7: Commit**

```bash
git add "vault/Setup and Run.md"
git commit -m "docs: record the live Worker" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 16: Update the vault and hand over to Plan 2

**Files:**
- Modify: `vault/Home.md` (the Status section)
- Modify: `vault/Refinement Log.md`
- Modify: `vault/Code Map.md`

- [ ] **Step 1: Update `vault/Home.md`**

Replace the `## Status (2026-12-23)` section with:

```markdown
## Status (<date>)
- **Plan 1 done:** spikes S0–S3 recorded in [[Gotchas and Lessons]]; the Worker API is live and passes
  `worker/test/attack.sh` (local 36/36, live 18/18); unit tests `npm test` in `worker/` pass.
- **No page yet.** Next: write Plan 2 (page core) from the spike results.
```

- [ ] **Step 2: Add the newest entry at the top of `vault/Refinement Log.md`**

Put it under the title, above `## 2026-12-23: v2 designed (brainstorming)`:

```markdown
## <date>: Plan 1, spikes and API core
- Spikes S0 (Durable Objects on the free plan), S1/S3 (Codex from a Worker, web search, CPU, refresh):
  results in [[Gotchas and Lessons]].
- Worker API: phone login with Turnstile, sessions, the proposal rules, the request pipeline (log, IP
  block, per-IP limits, exact Origin, body checks). Deployed to `date-night.<subdomain>.workers.dev`.
- `RateDO` is used instead of the rate-limiting binding (it works on every plan).
```

In the roadmap, tick the "Phase 1" box.

- [ ] **Step 3: Update `vault/Code Map.md`**

Replace the "Planned (v2, spec §12)" table heading with `## Worker (built in Plan 1)`, and add these
rows: `worker/src/lockout.js` (per-plan lockout), `worker/src/limits.js` (per-IP counters),
`worker/src/validate.js` (field checks), `worker/src/session.js` (sessions), `worker/src/turnstile.js`
(the Turnstile check), `worker/src/rate.js` (`RateDO`), `worker/test/attack.sh` (API checks). Keep the
`app.js`, `index.html`, `keeper.js`, `catalyst.js` and `seed-codex.sh` rows under a new
`## Planned (Plans 2–4)` heading.

- [ ] **Step 4: Check the wikilinks and commit**

```bash
cd ~/Documents/date-night-planner/vault
for f in *.md; do grep -o '\[\[[^]]*\]\]' "$f" | tr -d '[]' | sort -u | while read -r l; do [ -f "$l.md" ] || echo "BROKEN in $f: $l"; done; done
cd .. && git add vault && git commit -m "docs: vault after Plan 1" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Expected: no `BROKEN` lines.

---

## Notes for Plans 2–4 (from writing this plan)

- **The page can import `worker/src/rules.js` directly.** GitHub Pages serves the whole repo, and
  `rules.js` is a pure ES module. Use `sortStops`, `waitingFor`, `nothingPending` and `shownTime` from
  it rather than copying them.
- **The API's `409` body is `{ "error": "changed" }`.** On any `409`, the page re-reads the plan.
- **Plan 3, message storage:** keep messages out of the single `plan` storage value (for example under
  `msg:<id>` keys), so the plan value stays small as the chat grows to 500 messages.
- **Plan 3, Codex:** reuse the request shape and stream parsing from `spikes/codex/worker.js`, plus the
  S1/S3 results. KeeperDO gets a fresh login on the same account, in its own Codex folder (Task 3
  Step 5). Catalyst shares that account's usage limits with whatever else uses it, so "✨ Catalyst is
  unavailable" can just mean the 5-hour window is used up.
- **Plan 2, before the first push:** the repo goes public for Pages, so work references and email
  addresses come out of the docs and vault first (done 2026-12-23), and the push is one clean commit
  on top of v1's history.
- **Plan 2, login screen:** say "type your number with its country code". Matching uses the last 10 digits, so local formats in countries with shorter numbers (France, Australia, Singapore) fail and count toward the lockout.
- **Plan 4, .ics:** `details.about` keeps line breaks; the .ics writer must escape `\n` (and `,` `;` `\`) per RFC 5545.
- **Code after review (Plan 1):** the Worker code now differs from this plan's listings in a few hardening fixes (see the Refinement Log). The repo is the source of truth. The song moved from YouTube to `assets/song.mp3` (2026-12-23), so the `songUrl` field and its YouTube check in the listings are gone.
