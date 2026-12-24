import { test } from "node:test";
import assert from "node:assert/strict";
import { applyNight, currentStop, entryOf, nightFor, nightStops } from "../src/night.js";

const NOW = 1_000_000;
const data = (time, name, rate = false) => ({ time, name, address: "", mapsUrl: "", bookingUrl: "", notes: [], rate });
const agreed = (id, time, name, rate) => ({ id, agreed: data(time, name, rate), pending: null });
const plan = (night = null) => ({
  details: { title: "T", date: "2027-01-09", area: "", about: "", walletUrl: "" },
  detailsPending: null,
  // Out of order on purpose: the night goes by time, and 00:30 is after midnight.
  stops: [agreed("s2", "21:00", "Bookshop", true), agreed("s1", "19:00", "Trattoria", true), agreed("s3", "00:30", "Nightcap")],
  night,
});

// Runs a tap and fails the test if it's refused.
function ok(p, role, a, now = NOW) {
  const r = applyNight(p, role, a, now);
  assert.equal(r.error, undefined, JSON.stringify(r.error));
  return r.plan;
}
const refused = (p, role, a) => assert.deepEqual(applyNight(p, role, a, NOW).error, { status: 409, reason: "changed" });
const started = () => ok(plan(), "host", { type: "start" });

test("the night's stops are the agreed ones in time order, after midnight last", () => {
  const p = plan();
  p.stops.push({ id: "s4", agreed: null, pending: { id: "p1" } }); // only proposed: not on the night
  assert.deepEqual(nightStops(p).map((s) => s.id), ["s1", "s2", "s3"]);
  assert.equal(nightStops(p)[0].name, "Trattoria");
});

test("start: either person, once, only with nothing pending and an agreed stop", () => {
  const p = ok(plan(), "guest", { type: "start" }, 5);
  assert.deepEqual(p.night, { startedAt: 5, startedBy: "guest", endedAt: 0, stops: {}, scores: { host: {}, guest: {} } });
  refused(p, "host", { type: "start" }); // already on
  const waiting = plan();
  waiting.stops[0].pending = { id: "p1" };
  refused(waiting, "host", { type: "start" });
  refused({ ...plan(), stops: [] }, "host", { type: "start" });
});

test("done and skip move the current stop; either person taps, and who and when are kept", () => {
  let p = started();
  assert.equal(currentStop(p).id, "s1");
  p = ok(p, "host", { type: "done", stopId: "s1" }, 7);
  assert.deepEqual(entryOf(p.night, "s1"), { status: "done", at: 7, by: "host", late: 0, lateAt: 0, lateBy: "" });
  assert.equal(currentStop(p).id, "s2");
  p = ok(p, "guest", { type: "skip", stopId: "s2" });
  assert.equal(entryOf(p.night, "s2").status, "skipped");
  assert.equal(currentStop(p).id, "s3");
  p = ok(p, "guest", { type: "done", stopId: "s3" });
  assert.equal(currentStop(p), null);
});

test("the second tap on the same stop is refused, so a double tap or two phones at once count once", () => {
  const p = ok(started(), "host", { type: "done", stopId: "s1" });
  refused(p, "guest", { type: "done", stopId: "s1" });
  refused(p, "guest", { type: "skip", stopId: "s1" });
  refused(p, "guest", { type: "late", stopId: "s1", minutes: 10 });
});

test("late belongs to its stop, a new tap replaces it, and done keeps it", () => {
  let p = ok(started(), "guest", { type: "late", stopId: "s1", minutes: 10 }, 8);
  p = ok(p, "host", { type: "late", stopId: "s1", minutes: 20 }, 9);
  assert.deepEqual(entryOf(p.night, "s1"), { status: "", at: 0, by: "", late: 20, lateAt: 9, lateBy: "host" });
  assert.equal(currentStop(p).id, "s1"); // late isn't done
  p = ok(p, "guest", { type: "done", stopId: "s1" });
  assert.equal(entryOf(p.night, "s1").late, 20);
});

test("undo clears a done or skipped stop, and only those", () => {
  let p = ok(started(), "guest", { type: "late", stopId: "s1", minutes: 10 });
  p = ok(p, "host", { type: "done", stopId: "s1" });
  p = ok(p, "guest", { type: "undo", stopId: "s1" });
  assert.equal(entryOf(p.night, "s1").status, "");
  assert.equal(entryOf(p.night, "s1").late, 10); // undo keeps late
  assert.equal(currentStop(p).id, "s1");
  refused(p, "guest", { type: "undo", stopId: "s1" });
  p = ok(p, "host", { type: "skip", stopId: "s1" });
  p = ok(p, "host", { type: "undo", stopId: "s1" });
  assert.equal(entryOf(p.night, "s1").status, "");
});

test("rate: only a done stop marked for rating, each person's own score, and a new tap replaces it", () => {
  let p = started();
  refused(p, "host", { type: "rate", stopId: "s1", score: 4 }); // not done yet
  p = ok(p, "host", { type: "done", stopId: "s1" });
  p = ok(p, "host", { type: "rate", stopId: "s1", score: 4 });
  p = ok(p, "guest", { type: "rate", stopId: "s1", score: 5 });
  p = ok(p, "host", { type: "rate", stopId: "s1", score: 3 });
  assert.deepEqual(p.night.scores, { host: { s1: 3 }, guest: { s1: 5 } });
  p = ok(p, "host", { type: "skip", stopId: "s2" });
  refused(p, "host", { type: "rate", stopId: "s2", score: 4 }); // skipped
  p = ok(p, "host", { type: "done", stopId: "s3" });
  refused(p, "host", { type: "rate", stopId: "s3", score: 4 }); // not marked for rating
});

test("a stop that isn't agreed, or isn't there, is refused", () => {
  const p = started();
  refused(p, "host", { type: "done", stopId: "nope" });
  p.stops[0].agreed = null;
  refused(p, "host", { type: "done", stopId: "s2" });
});

test("before the start, and after the end, only the right taps work; reset clears it for both", () => {
  refused(plan(), "host", { type: "done", stopId: "s1" });
  refused(plan(), "host", { type: "end" });
  refused(plan(), "host", { type: "reset" });
  assert.equal(ok(ok(started(), "host", { type: "done", stopId: "s1" }), "guest", { type: "reset" }).night, null); // Start over mid-night too
  let p = ok(started(), "guest", { type: "end" }, 11);
  assert.equal(p.night.endedAt, 11);
  for (const a of [{ type: "end" }, { type: "done", stopId: "s1" }, { type: "skip", stopId: "s1" }, { type: "late", stopId: "s1", minutes: 10 }, { type: "undo", stopId: "s1" }, { type: "rate", stopId: "s1", score: 4 }]) {
    refused(p, "host", a);
  }
  p = ok(p, "host", { type: "reset" });
  assert.equal(p.night, null);
  p = ok(p, "host", { type: "start" }); // and it can start again
  assert.deepEqual(p.night.scores, { host: {}, guest: {} });
});

test("the input is never changed", () => {
  const p = started();
  const before = structuredClone(p);
  applyNight(p, "host", { type: "done", stopId: "s1" }, NOW);
  assert.deepEqual(p, before);
});

test("each person is sent only their own scores until the end, then both", () => {
  assert.equal(nightFor(null, "host"), null);
  assert.equal(nightFor(undefined, "host"), null); // a plan made before Plan 5
  const night = { startedAt: 1, startedBy: "host", endedAt: 0, stops: {}, scores: { host: { s1: 4 }, guest: { s1: 5, s2: 2 } } };
  assert.deepEqual(nightFor(night, "host").scores, { host: { s1: 4 } });
  assert.deepEqual(nightFor(night, "host").othersRated, ["s1", "s2"]);
  assert.deepEqual(nightFor(night, "guest").scores, { guest: { s1: 5, s2: 2 } });
  assert.equal(JSON.stringify(nightFor(night, "guest").scores).includes("host"), false);
  const ended = { ...night, endedAt: 9 };
  assert.deepEqual(nightFor(ended, "guest").scores, night.scores);
});
