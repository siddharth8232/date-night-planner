import { test } from "node:test";
import assert from "node:assert/strict";
import { CAPS, SAY, admit, buildInput, nightCue, parseReply, unverified } from "../src/catalyst.js";

const NOW = Date.parse("2027-01-09T18:00:00Z");
const fresh = { pausedUntil: 0, day: "2027-01-09", checks: 0, asks: { host: 0, guest: 0 }, busy: 0, recheck: false };
const stop = (name, time = "19:00") => ({ time, name, address: "1 Main St", mapsUrl: "", bookingUrl: "", notes: [], rate: false });
const plan = () => ({
  details: { title: "Experiment no. 1", date: "2027-01-09", area: "Dupont Circle", about: "She loves gelato", walletUrl: "" },
  detailsPending: null,
  people: {
    host: { name: "Sam", phone: "+12025550100", mapsShareUrl: "https://maps.app.goo.gl/SamSecret" },
    guest: { name: "Ana", phone: "+12025550111", mapsShareUrl: "" },
  },
  stops: [
    { id: "s1", agreed: stop("Trattoria"), pending: null },
    { id: "s2", agreed: stop("Bookshop", "21:00"), pending: { id: "p1", by: "guest", kind: "remove", data: null, needs: ["host"], approvals: [], at: 1, unverified: false } },
  ],
  messages: [{ id: "m1", by: "guest", text: "Gelato after?", at: NOW - 60_000, proposalIds: [], clientId: "cccccccc" }],
  catalyst: { ...fresh },
  keys: { host: "HOSTKEY_secret_1234", guest: "GUESTKEY_secret_5678" },
  logins: { failures: [NOW - 5] },
});

test("a proactive check runs, counts, and marks Catalyst busy", () => {
  const g = admit(fresh, NOW);
  assert.equal(g.run, true);
  assert.equal(g.ask, "");
  assert.equal(g.catalyst.checks, 1);
  assert.equal(g.catalyst.busy, NOW);
  assert.equal(fresh.checks, 0, "the input is never changed");
});

test("while paused, proactive checks skip but an ask still runs", () => {
  const paused = { ...fresh, pausedUntil: NOW + 60_000 };
  assert.equal(admit(paused, NOW).run, false);
  const g = admit({ ...paused, ask: "guest" }, NOW);
  assert.deepEqual([g.run, g.ask, g.catalyst.asks.guest, g.catalyst.ask, g.catalyst.asking], [true, "guest", 1, "", "guest"]);
});

test("the 100th check runs; the 101st posts the notice once, then stays quiet; asks still work", () => {
  let c = { ...fresh, checks: CAPS.checks - 1 };
  let g = admit(c, NOW);
  assert.equal(g.run, true);
  c = { ...g.catalyst, busy: 0 };
  g = admit(c, NOW);
  assert.deepEqual([g.run, g.notice], [false, SAY.checksCap]);
  g = admit(g.catalyst, NOW);
  assert.deepEqual([g.run, g.notice], [false, ""]);
  assert.equal(admit({ ...g.catalyst, ask: "host" }, NOW).run, true);
});

test("each person gets 30 asks a day; the 31st gets a notice instead", () => {
  const c = { ...fresh, asks: { host: CAPS.asks, guest: 0 } };
  const g = admit({ ...c, ask: "host" }, NOW);
  assert.deepEqual([g.run, g.notice, g.catalyst.ask], [false, SAY.asksCap, ""]);
  assert.equal(admit({ ...c, ask: "guest" }, NOW).run, true);
});

test("a new day resets the counters and the notice", () => {
  const g = admit({ ...fresh, day: "2027-01-08", checks: CAPS.checks, capped: true, asks: { host: 30, guest: 30 } }, NOW);
  assert.equal(g.run, true);
  assert.deepEqual([g.catalyst.day, g.catalyst.checks, g.catalyst.asks, g.catalyst.capped], ["2027-01-09", 1, { host: 0, guest: 0 }, false]);
});

test("a check while one is running sets recheck and keeps a waiting ask; a stuck one gives way after 2 minutes", () => {
  const busy = { ...fresh, busy: NOW - 10_000, ask: "guest" };
  const g = admit(busy, NOW);
  assert.deepEqual([g.run, g.catalyst.recheck, g.catalyst.ask], [false, true, "guest"]);
  const stuck = admit({ ...busy, busy: NOW - 121_000 }, NOW);
  assert.deepEqual([stuck.run, stuck.ask, stuck.catalyst.recheck], [true, "guest", false]);
});

test("a check that died mid-call: its leftover ask is answered by the next check", () => {
  const g = admit({ ...fresh, busy: NOW - 180_000, asking: "guest" }, NOW);
  assert.deepEqual([g.run, g.ask, g.catalyst.asks.guest, g.catalyst.asking], [true, "guest", 1, "guest"]);
});

test("a stale busy with a recheck and nothing to run is cleared, so nothing sets another alarm", () => {
  const g = admit({ ...fresh, busy: NOW - 180_000, recheck: true, pausedUntil: NOW + 3_600_000 }, NOW);
  assert.deepEqual([g.run, g.catalyst.busy, g.catalyst.recheck], [false, 0, false]);
});

test("Codex never sees phone numbers, Maps share links, link keys or sign-in failures", () => {
  const input = buildInput(plan(), "guest", NOW);
  for (const secret of ["2025550100", "2025550111", "SamSecret", "HOSTKEY", "GUESTKEY", "failures", "phone", "cccccccc"]) {
    assert.equal(input.includes(secret), false, secret);
  }
  const j = JSON.parse(input);
  assert.equal(j.trigger, "ask by Ana");
  assert.deepEqual(j.people, ["Sam", "Ana"]);
  assert.deepEqual(j.messages, [{ by: "Ana", at: "2027-01-09T17:59Z", text: "Gelato after?" }]);
  assert.deepEqual(j.stops.map((s) => s.id), ["s1", "s2"]);
  assert.deepEqual(j.stops[1].pending, { by: "Ana", kind: "remove", data: null, approvedBy: [] });
  assert.equal(JSON.parse(buildInput(plan(), "", NOW)).trigger, "a new message or plan change");
});

test("only the last 20 messages go to Codex", () => {
  const p = plan();
  p.messages = Array.from({ length: 25 }, (_, i) => ({ id: `m${i}`, by: "host", text: `n${i}`, at: NOW, proposalIds: [] }));
  const texts = JSON.parse(buildInput(p, "", NOW)).messages.map((m) => m.text);
  assert.deepEqual([texts.length, texts[0], texts[19]], [20, "n5", "n24"]);
});

test("a good reply becomes checked propose actions", () => {
  const raw = JSON.stringify({
    speak: true,
    reply: "  A sweet finish: Amorino is 4 minutes away.\u0007 ",
    proposals: [
      { kind: "add", data: { time: "22:30", name: "Amorino Gelato", address: "60 Bleecker St", notes: ["The rose cone"] } },
      { kind: "edit", stopId: "s1", data: stop("Trattoria", "19:30") },
      { kind: "edit", stopId: "details", data: { title: "Experiment no. 2", date: "2027-01-09" } },
    ],
  });
  const r = parseReply(raw, plan());
  assert.equal(r.reply, "A sweet finish: Amorino is 4 minutes away.");
  assert.deepEqual(r.proposals.map((a) => [a.type, a.target, a.kind]), [["propose", "new", "add"], ["propose", "s1", "edit"], ["propose", "details", "edit"]]);
  assert.equal(r.proposals[0].data.rate, false);
});

test("web search's markdown source links are taken out of the reply", () => {
  const raw = JSON.stringify({ speak: true, reply: "Gelateria Gentile is open late. ([toast.app](https://toast.app/r/x?utm_source=openai)) See [the menu](https://example.com/m).", proposals: [] });
  assert.equal(parseReply(raw, plan()).reply, "Gelateria Gentile is open late. See the menu.");
});

test("a reply in a ```json fence is read; speak:false may have an empty reply", () => {
  assert.deepEqual(parseReply('```json\n{"speak": false, "reply": "", "proposals": []}\n```', plan()), { speak: false, reply: "", proposals: [] });
});

test("a reply over 20,000 characters is refused at once, whatever its whitespace (the fence regexes are quadratic)", () => {
  for (const raw of [" ".repeat(200_000), "x" + " ".repeat(200_000) + "y", "{" + " ".repeat(200_000) + "}"]) {
    const t = performance.now();
    assert.equal(parseReply(raw, plan()), null);
    assert.ok(performance.now() - t < 1000, `took ${Math.round(performance.now() - t)} ms`);
  }
});

test("a reply just under the cap, all whitespace inside, is read in under 100 ms (the fence is stripped without a quadratic regex)", () => {
  const t = performance.now();
  assert.equal(parseReply("x" + " ".repeat(19_990) + "y", plan()), null);
  assert.ok(performance.now() - t < 100, `took ${Math.round(performance.now() - t)} ms`);
});

test("replies that don't make sense are refused whole", () => {
  for (const raw of [
    "Sure! Here's a plan.",
    "{",
    "[]",
    '{"speak": "yes", "reply": "hi"}',
    '{"speak": true, "reply": ""}',
    '{"speak": true, "reply": "hi", "proposals": {}}',
    JSON.stringify({ speak: true, reply: "x".repeat(1001) }),
    JSON.stringify({ speak: true, reply: "hi", proposals: Array.from({ length: 7 }, () => ({ kind: "add", data: stop("Bar") })) }),
  ]) {
    assert.equal(parseReply(raw, plan()), null, raw.slice(0, 40));
  }
});

test("a bad proposal is dropped and the rest stay: unknown stop, a stop with a pending change, bad data, approve", () => {
  const raw = JSON.stringify({
    speak: true,
    reply: "Some ideas.",
    proposals: [
      { kind: "edit", stopId: "nope", data: stop("Ghost") },
      { kind: "remove", stopId: "s2" }, // Ana's removal is already waiting there
      { kind: "add", data: { time: "23:00", name: "Bar", mapsUrl: "javascript:alert(1)" } }, // not https
      { kind: "approve", stopId: "s2" },
      { type: "approve", proposalId: "p1" },
      { kind: "remove", stopId: "s1" },
    ],
  });
  assert.deepEqual(parseReply(raw, plan()).proposals, [{ type: "propose", target: "s1", kind: "remove", data: null }]);
});

test("a new place, or a renamed one, is unverified without web search; a time change isn't", () => {
  const p = plan();
  assert.equal(unverified(p, { kind: "add", target: "new", data: stop("Amorino") }), true);
  assert.equal(unverified(p, { kind: "edit", target: "s1", data: stop("Osteria") }), true);
  assert.equal(unverified(p, { kind: "edit", target: "s1", data: stop("Trattoria", "19:30") }), false);
  assert.equal(unverified(p, { kind: "remove", target: "s1", data: null }), false);
  assert.equal(unverified(p, { kind: "edit", target: "details", data: p.details }), false);
});

test("on the night, Late and Skip wake Catalyst with the reason; the other taps don't", () => {
  const p = plan();
  assert.equal(nightCue(p, "guest", { type: "late", stopId: "s2", minutes: 20 }), "Ana tapped Late: 20 min behind at Bookshop");
  assert.equal(nightCue(p, "host", { type: "skip", stopId: "s1" }), "Sam skipped Trattoria");
  for (const a of [{ type: "done", stopId: "s1" }, { type: "rate", stopId: "s1", score: 4 }, { type: "undo", stopId: "s1" }, { type: "start" }, { type: "end" }, { type: "reset" }]) {
    assert.equal(nightCue(p, "host", a), "");
  }
});

test("Codex sees the night's statuses and lateness, the cue as the trigger, and never the scores", () => {
  const p = plan();
  assert.equal("night" in JSON.parse(buildInput(p, "", NOW)).stops[0], false); // before the night: nothing
  p.night = {
    startedAt: NOW, startedBy: "host", endedAt: 0,
    stops: { s1: { status: "done", at: NOW, by: "host", late: 10, lateAt: NOW, lateBy: "guest" } },
    scores: { host: { s1: 4 }, guest: { s1: 5 } },
  };
  const raw = buildInput(p, "", NOW, "Ana tapped Late: 20 min behind at Bookshop");
  const input = JSON.parse(raw);
  assert.equal(input.trigger, "Ana tapped Late: 20 min behind at Bookshop");
  assert.deepEqual(input.stops.map((s) => s.night), [{ status: "done", minutesLate: 10 }, { status: "to come", minutesLate: 0 }]);
  assert.equal(raw.includes("scores"), false);
  p.night.endedAt = NOW; // a cue left over after the end, or after Start over, is never the trigger
  assert.equal(JSON.parse(buildInput(p, "", NOW, "Ana tapped Late: 20 min behind at Bookshop")).trigger, "a new message or plan change");
  assert.equal(JSON.parse(buildInput(plan(), "", NOW, "Sam skipped Trattoria")).trigger, "a new message or plan change");
  p.night.endedAt = 0;
  assert.equal(JSON.parse(buildInput(p, "guest", NOW, "Sam skipped Trattoria")).trigger, "ask by Ana"); // an ask still wins
});
