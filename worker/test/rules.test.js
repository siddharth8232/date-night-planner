import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, needsFor, waitingFor, nothingPending, sortStops, MAX_STOPS } from "../src/rules.js";

const data = (time, name = "Place") => ({ time, name, address: "", mapsUrl: "", bookingUrl: "", notes: [], rate: false });
const details = { title: "T", date: "2027-01-09", area: "", about: "", walletUrl: "" };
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

test("an action with no proposal id is a 409, not a crash", () => {
  const r = apply(planWith(agreed("s1", "19:00")), "guest", { type: "approve" }, ctx());
  assert.equal(r.error.status, 409);
});

test("approving a replaced proposal is a 409 and changes nothing", () => {
  const c = ctx();
  let p = ok(planWith(agreed("s1", "19:00")), "host", { type: "propose", target: "s1", kind: "edit", data: data("20:00") }, c);
  const oldId = p.stops[0].pending.id;
  p = ok(p, "host", { type: "propose", target: "s1", kind: "edit", data: data("21:00") }, c);
  const r = apply(p, "guest", { type: "approve", proposalId: oldId }, c);
  assert.equal(r.error.status, 409);
  assert.equal(p.stops[0].agreed.time, "19:00");
});

test("approving the original after a counter-proposal is a 409", () => {
  const c = ctx();
  let p = ok(planWith(agreed("s1", "19:00")), "host", { type: "propose", target: "s1", kind: "edit", data: data("20:00") }, c);
  const originalId = p.stops[0].pending.id;
  p = ok(p, "guest", { type: "change", proposalId: originalId, target: "s1", kind: "edit", data: data("21:00") }, c);
  assert.equal(apply(p, "host", { type: "approve", proposalId: originalId }, c).error.status, 409);
});

test("a counter-proposal after a half-approved Catalyst one starts fresh", () => {
  const c = ctx();
  let p = ok(planWith(agreed("s1", "19:00")), "catalyst", { type: "propose", target: "s1", kind: "edit", data: data("20:00") }, c);
  const pid = p.stops[0].pending.id;
  p = ok(p, "host", { type: "approve", proposalId: pid }, c);
  p = ok(p, "guest", { type: "change", proposalId: pid, target: "s1", kind: "edit", data: data("21:00") }, c);
  assert.equal(p.stops[0].pending.by, "guest");
  assert.deepEqual(p.stops[0].pending.needs, ["host"]);
  assert.deepEqual(p.stops[0].pending.approvals, []);
});
