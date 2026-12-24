import { test } from "node:test";
import assert from "node:assert/strict";
import * as lib from "../../js/lib.js";
import { needsFor } from "../src/rules.js";

globalThis.location ??= { hostname: "" }; // config.js reads it on load
const { WORDS } = await import("../../js/config.js");

const stop = (time, name, extra = {}) => ({ time, name, address: "", mapsUrl: "", bookingUrl: "", notes: [], rate: false, ...extra });
let ids = 0;
const proposal = (by, kind, data, extra = {}) => ({
  id: `p${++ids}`, by, kind, data, needs: needsFor(by), approvals: [], at: 0, unverified: false, ...extra,
});
const names = { host: "Sam", guest: "Ana", catalyst: "Catalyst" };

test("links: parse the hash, build both sign-in links and the plain Tell link", () => {
  const P = "AbCdEfGhIjKlMnOpQrSt_-";
  const K = "0123456789abcdefghij-_";
  const none = { planId: "", key: "", to: "", from: "", host: false, bad: false };
  assert.deepEqual(lib.parseHash(`#p=${P}&k=${K}&to=Sam&h=1`), { ...none, planId: P, key: K, to: "Sam", host: true });
  assert.deepEqual(lib.parseHash(""), none);
  assert.deepEqual(lib.parseHash(`#p=${P}&k=${K}&t=chemistry`), { ...none, planId: P, key: K }); // an older link
  // a malformed id is "Plan not found", and a malformed key is no key
  assert.deepEqual(lib.parseHash(`#p=abc&k=${K}`), { ...none, key: K, bad: true });
  assert.equal(lib.parseHash(`#p=${P}x`).bad, true);
  assert.equal(lib.parseHash("#p=").bad, true);
  assert.deepEqual(lib.parseHash(`#p=${P}&k=k<y`), { ...none, planId: P });
  assert.equal(lib.parseHash(`#p=${P}&to=${"x".repeat(60)}`).to.length, 40);
  assert.equal(lib.parseHash(`#p=${P}&from=%E2%80%AESam%07`).from, "Sam"); // direction overrides and control characters go
  assert.equal(lib.parseHash(`#p=${P}&to=a${"😀".repeat(45)}`).to, `a${"😀".repeat(39)}`); // cut by character, never mid-emoji

  const K2 = "zyxwvutsrqponmlkjihgf_";
  const l = lib.planLinks("https://x.github.io/dnp/", P, { host: K, guest: K2 }, { host: "Sam", guest: "Ana María & co" });
  assert.equal(l.host, `https://x.github.io/dnp/#p=${P}&k=${K}&to=Sam&h=1`);
  assert.equal(l.guest, `https://x.github.io/dnp/#p=${P}&k=${K2}&to=Ana+Mar%C3%ADa+%26+co&from=Sam`);
  assert.deepEqual(lib.parseHash(new URL(l.guest).hash), { ...none, planId: P, key: K2, to: "Ana María & co", from: "Sam" });
  assert.equal(lib.plainLink("https://x.github.io/dnp/", "PLAN"), "https://x.github.io/dnp/#p=PLAN");
});

test("formatting: times, dates, link hostnames and the Maps link", () => {
  assert.equal(lib.fmtTime("19:05"), "7:05 PM");
  assert.equal(lib.fmtTime("00:30"), "12:30 AM");
  assert.equal(lib.fmtTime("12:00"), "12:00 PM");
  assert.equal(lib.fmtDate("2027-01-09"), "Saturday, January 9");
  assert.equal(lib.hostOf("https://www.opentable.com/r/x"), "opentable.com");
  assert.equal(lib.hostOf("not a url"), "");
  assert.equal(lib.hostOf("http://opentable.com/r/x"), ""); // https only
  assert.equal(lib.hostOf("javascript:alert(1)"), "");
  assert.equal(lib.mapsLink(stop("19:00", "Tr & Co", { address: "1 Main St" })),
    "https://www.google.com/maps/search/?api=1&query=Tr%20%26%20Co%2C%201%20Main%20St");
  assert.equal(lib.mapsLink(stop("19:00", "X", { mapsUrl: "https://maps.app.goo.gl/a" })), "https://maps.app.goo.gl/a");
  assert.equal(lib.mapsLink(stop("19:00", "X", { mapsUrl: "javascript:alert(1)" })),
    "https://www.google.com/maps/search/?api=1&query=X");
});

test("changes lists only the fields that differ, as old → new", () => {
  const before = stop("19:00", "Cafe", { notes: ["a"] });
  const after = stop("19:30", "Cafe", { notes: ["a", "b"], rate: true });
  assert.deepEqual(lib.changes(before, after, lib.STOP_FIELDS), [
    { label: "Time", from: "7:00 PM", to: "7:30 PM" },
    { label: "Notes", from: "a", to: "a / b" },
    { label: "Rating", from: "off", to: "on" },
  ]);
  // two values that look the same are still a change
  assert.deepEqual(lib.changes(stop("19:00", "Cafe", { notes: ["a / b"] }), stop("19:00", "Cafe", { notes: ["a", "b"] }), lib.STOP_FIELDS),
    [{ label: "Notes", from: "a / b", to: "a / b" }]);
});

test("chat: clientIds are 16 URL-safe characters, and the unread dot ignores your own messages", () => {
  const ids = new Set(Array.from({ length: 50 }, lib.clientId));
  assert.equal(ids.size, 50);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]{16}$/);
  const m = (id, by) => ({ id, by, text: id });
  const list = [m("a", "guest"), m("b", "host"), m("c", "guest")];
  assert.equal(lib.unread([], "", "host"), false);
  assert.equal(lib.unread(list, "", "host"), true); // never opened
  assert.equal(lib.unread(list, "b", "host"), true); // her "c" came after
  assert.equal(lib.unread(list, "c", "host"), false);
  assert.equal(lib.unread([m("a", "host"), m("b", "guest")], "a", "guest"), false); // only her own after what she saw
  assert.equal(lib.unread(list, "gone", "guest"), true); // the seen one was pushed out
  assert.equal(lib.errorText(400, { field: "text" }), "A message can be up to 1,000 characters");
});

test("the words: names when the link has them, plurals, steps and yields", () => {
  assert.equal(WORDS.askEyebrow("Ana", "Sam"), "for Ana, from Sam");
  assert.equal(WORDS.askEyebrow("", ""), "for you");
  assert.equal(WORDS.loginEyebrow("Ana"), "One last step, Ana");
  assert.equal(WORDS.loginEyebrow(""), "One last step");
  assert.equal(WORDS.waiting(1), "⏳ 1 change waiting for your yes");
  assert.equal(WORDS.waiting(2), "⏳ 2 changes waiting for your yes");
  assert.equal(WORDS.step(1, 3), "Tonight · step 2 of 3");
  assert.equal(WORDS.step(3, 3), "Tonight · the finale");
  assert.deepEqual([1, 5].map(WORDS.score), ["20%", "100%"]);
  assert.equal(WORDS.excuses.length, 4); // "I can't" and the three dodges
});

test("statusLine: each state and its words, for each viewer", () => {
  const agreed = stop("19:00", "Cafe");
  assert.deepEqual(lib.statusLine({ agreed, pending: null }, "host", names), { state: "agreed", text: "✓ Agreed" });
  const add = { agreed: null, pending: proposal("host", "add", agreed) };
  assert.deepEqual(lib.statusLine(add, "host", names), { state: "mine", text: "You added this · waiting for Ana" });
  assert.deepEqual(lib.statusLine(add, "guest", names), { state: "theirs", text: "NEW · added by Sam" });
  const remove = { agreed, pending: proposal("guest", "remove", null) };
  assert.equal(lib.statusLine(remove, "host", names).text, "Remove? · Ana asked");
  const hostEdit = { agreed, pending: proposal("host", "edit", agreed) };
  assert.deepEqual(lib.statusLine(hostEdit, "guest", names), { state: "theirs", text: "Sam changed this" });
  assert.deepEqual(lib.statusLine(hostEdit, "host", names), { state: "mine", text: "You changed this · waiting for Ana" });
  const aiAdd = { agreed: null, pending: proposal("catalyst", "add", agreed) };
  assert.deepEqual(lib.statusLine(aiAdd, "host", names), { state: "theirs", text: "NEW · Catalyst suggests this" });
  assert.deepEqual(lib.statusLine(aiAdd, "guest", names), { state: "theirs", text: "NEW · Catalyst suggests this" });
  const ai = { agreed, pending: proposal("catalyst", "edit", agreed) };
  assert.deepEqual(lib.statusLine(ai, "guest", names), { state: "theirs", text: "Catalyst suggests a change" });
  const half = { agreed, pending: proposal("catalyst", "edit", agreed, { approvals: ["guest"] }) };
  assert.deepEqual(lib.statusLine(half, "guest", names), { state: "approved", text: "You approved · waiting for Sam" });
  assert.equal(lib.statusLine(half, "host", names).state, "theirs");
});

test("stopAction and detailsAction counter someone else's pending change instead of failing", () => {
  const data = stop("20:00", "Bar");
  const p2 = proposal("guest", "edit", data);
  const p3 = proposal("host", "add", data);
  const plan = {
    detailsPending: null,
    stops: [
      { id: "s1", agreed: stop("19:00", "Cafe"), pending: null },
      { id: "s2", agreed: stop("21:00", "Club"), pending: p2 },
      { id: "s3", agreed: null, pending: p3 },
    ],
  };
  assert.deepEqual(lib.stopAction(plan, "host", null, data), { type: "propose", target: "new", kind: "add", data });
  assert.deepEqual(lib.stopAction(plan, "host", "s1", data), { type: "propose", target: "s1", kind: "edit", data });
  assert.deepEqual(lib.stopAction(plan, "host", "s2", data), { type: "change", proposalId: p2.id, target: "s2", kind: "edit", data });
  assert.deepEqual(lib.stopAction(plan, "host", "s3", data), { type: "propose", target: "s3", kind: "add", data });
  assert.deepEqual(lib.stopAction(plan, "guest", "s3", data), { type: "change", proposalId: p3.id, target: "s3", kind: "add", data });
  assert.equal(lib.stopAction(plan, "host", "gone", data), null);
  const details = { title: "T", date: "2027-01-09", area: "", about: "", walletUrl: "" };
  assert.deepEqual(lib.detailsAction(plan, "guest", details), { type: "propose", target: "details", kind: "edit", data: details });
  plan.detailsPending = proposal("host", "edit", details);
  assert.deepEqual(lib.detailsAction(plan, "guest", details),
    { type: "change", proposalId: plan.detailsPending.id, target: "details", kind: "edit", data: details });
  assert.equal(lib.detailsAction(plan, "host", details).type, "propose");
});

test("tellText counts the teller's own pending changes", () => {
  const plan = { detailsPending: null, stops: [{ id: "s1", agreed: null, pending: proposal("host", "add", stop("19:00", "A")) }] };
  assert.equal(lib.tellText(plan, "host", "L"), "I changed 1 thing in our plan, take a look: L");
  assert.equal(lib.tellText(plan, "guest", "L"), "Take a look at our plan: L");
  plan.detailsPending = proposal("host", "edit", {});
  assert.equal(lib.tellText(plan, "host", "L"), "I changed 2 things in our plan, take a look: L");
});

test("the night uses agreed stops in time order, and the finale finds the winner or a tie", () => {
  const plan = { stops: [
    { id: "b", agreed: stop("00:30", "Late", { rate: true }), pending: null },
    { id: "a", agreed: stop("19:00", "Early", { rate: true }), pending: null },
    { id: "c", agreed: null, pending: proposal("host", "add", stop("20:00", "New")) },
    { id: "d", agreed: stop("21:00", "Walk"), pending: null },
  ] };
  const night = lib.nightStops(plan);
  assert.deepEqual(night.map((s) => s.id), ["a", "d", "b"]);
  assert.deepEqual(lib.results(night, { a: 3, b: 5 }).winners, [{ name: "Late", n: 5 }]);
  assert.equal(lib.results(night, { a: 4, b: 4 }).winners.length, 2);
  assert.deepEqual(lib.results([night[1]], {}), { rated: [], winners: [] });
  // a rated stop with no score (it was skipped) is not on the board and can't win at 0
  assert.deepEqual(lib.results(night, { b: 5 }), { rated: [{ name: "Late", n: 5 }], winners: [{ name: "Late", n: 5 }] });
  assert.deepEqual(lib.results(night, {}), { rated: [], winners: [] });
});

test("errorText covers every status the page can get", () => {
  assert.equal(lib.errorText(0), "Couldn't save, check your connection");
  assert.equal(lib.errorText(400, { error: "turnstile" }), "Couldn't check you're human, try again");
  assert.match(lib.errorText(400, { error: "invalid", field: "host.phone" }), /country code/);
  assert.equal(lib.errorText(400, { error: "stops" }), "A plan can have up to 30 stops");
  assert.equal(lib.errorText(401, { error: "owner" }), "Only this site's owner can create plans. Fork the repo to run your own.");
  assert.equal(lib.errorText(401, { error: "login" }), "That number doesn't match this link");
  assert.equal(lib.errorText(403, { error: "host only" }), "Only the host can delete the plan");
  assert.equal(lib.errorText(403, { error: "not yours" }), "Not allowed for you");
  assert.equal(lib.errorText(404), "This plan doesn't exist or was deleted");
  assert.equal(lib.errorText(409), "That just changed, here's the latest");
  assert.equal(lib.errorText(413), "That's too long");
  assert.equal(lib.errorText(429, { retryAfter: 3000 }), "Too many tries, try again in 50 min");
  assert.equal(lib.errorText(429, { retryAfter: 5 }), "Too many tries, try again in 1 min");
  assert.equal(lib.errorText(500), "Something went wrong, try again");
});

test("Ask in ChatGPT: the plan and the latest messages, never a phone number or a Maps share link", () => {
  const plan = {
    details: { title: "Experiment no. 1", date: "2027-01-09", area: "Dupont Circle", about: "She loves gelato", walletUrl: "" },
    people: {
      host: { name: "Sam", phone: "+12025550100", mapsShareUrl: "https://maps.app.goo.gl/SamSecret" },
      guest: { name: "Ana", phone: "+12025550111", mapsShareUrl: "" },
    },
    stops: [
      { id: "s2", agreed: stop("21:00", "Bookshop", { address: "2 Book St" }), pending: null },
      { id: "s1", agreed: null, pending: proposal("catalyst", "add", stop("19:00", "Trattoria")) },
    ],
    messages: [
      { id: "m1", by: "guest", text: "Gelato after?" },
      { id: "m2", by: "system", text: "✨ Catalyst is unavailable right now." },
    ],
  };
  const url = lib.chatgptLink(plan);
  assert.ok(url.startsWith("https://chatgpt.com/?q="));
  const q = decodeURIComponent(url.slice("https://chatgpt.com/?q=".length));
  assert.match(q, /^Help Sam and Ana plan their date night, "Experiment no\. 1", on 2027-01-09 in Dupont Circle\./);
  assert.ok(q.includes("- 19:00 Trattoria (suggested)\n- 21:00 Bookshop, 2 Book St"));
  assert.ok(q.includes("Ana: Gelato after?"));
  for (const no of ["2025550100", "2025550111", "SamSecret", "unavailable"]) assert.equal(q.includes(no), false, no);
  plan.messages = Array.from({ length: 40 }, (_, i) => ({ id: `m${i}`, by: "host", text: "x".repeat(900) }));
  assert.ok(decodeURIComponent(lib.chatgptLink(plan).slice(23)).length <= 3000);
});

const CLOSING = "Suggest real places and times that fit, and check the timing works.";
const askPlan = (messages, about = "") => ({
  details: { title: "T", date: "2027-01-09", area: "", about },
  people: { host: { name: "Sam" }, guest: { name: "Ana" } },
  stops: [],
  messages,
});
const askText = (plan) => decodeURIComponent(lib.chatgptLink(plan).slice("https://chatgpt.com/?q=".length));

test("Ask in ChatGPT keeps the closing line and the newest messages, within 3,000 characters", () => {
  const old = (text) => ({ by: "host", text: text + "x".repeat(900) });
  const q = askText(askPlan([old("OLDEST "), old("a "), old("b "), old("c "), old("d "), { by: "guest", text: "NEWEST " + "🌹".repeat(1000) }]));
  assert.ok(Array.from(q).length <= 3000);
  assert.ok(q.endsWith(CLOSING));
  assert.ok(q.includes("Ana: NEWEST " + "🌹".repeat(1000)));
  assert.ok(q.includes("Our latest messages:"));
  assert.equal(q.includes("OLDEST"), false);
  // The limit is exact: 3,000 characters fit, one more doesn't.
  const room = 3000 - Array.from(askText(askPlan([]))).length - "Our latest messages:".length - 2 - "Sam: ".length;
  assert.equal(Array.from(askText(askPlan([{ by: "host", text: "y".repeat(room) }]))).length, 3000);
  assert.equal(askText(askPlan([{ by: "host", text: "y".repeat(room + 1) }])).includes("yyy"), false);
  // Not even the newest fits: no messages, no heading, and the closing line is still there.
  const none = askText(askPlan([{ by: "host", text: "🌹".repeat(3000) }]));
  assert.ok(Array.from(none).length <= 3000 && none.endsWith(CLOSING));
  assert.equal(none.includes("Our latest messages:"), false);
  // A head that is too long is cut by characters, never by half an emoji.
  const huge = askText(askPlan([], "🌹".repeat(5000)));
  assert.ok(Array.from(huge).length <= 3000 && huge.endsWith(CLOSING));
});

test("Ask in ChatGPT never throws: not on a cut inside an emoji, not on a lone surrogate", () => {
  for (const n of [1499, 1500, 1501]) assert.doesNotThrow(() => lib.chatgptLink(askPlan([{ by: "host", text: "🌹".repeat(n) }])), String(n));
  const q = askText(askPlan([{ by: "host", text: "a\ud800b" }]));
  assert.ok(q.includes("Sam: a\ufffdb"));
});

test("the chat's placeholder names Catalyst only when it's on", () => {
  assert.equal(WORDS.messageTo("Ana", false), "Message Ana…");
  assert.equal(WORDS.messageTo("Ana", true), "Message Ana or ask Catalyst…");
});
