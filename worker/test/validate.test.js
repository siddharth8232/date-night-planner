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

test("text rejects lone surrogates and strips C1 controls, separators and bidi overrides", () => {
  assert.throws(() => v.text("a\ud800", "name", 80), { field: "name" });
  assert.equal(v.text("a\u0085b", "name", 80), "ab");
  assert.equal(v.text("a\u202eb", "name", 80), "ab");
  assert.equal(v.text("a\u2028b\u2029c", "about", 500, { newlines: true }), "abc");
});

test("httpsUrl accepts https only", () => {
  assert.equal(v.httpsUrl("https://opentable.com/r/x", "bookingUrl"), "https://opentable.com/r/x");
  assert.equal(v.httpsUrl("", "bookingUrl"), "");
  for (const bad of ["http://opentable.com", "javascript:alert(1)", "data:text/html,hi", "not a url"]) {
    assert.throws(() => v.httpsUrl(bad, "bookingUrl"), { field: "bookingUrl" });
  }
});

test("Maps share links must be Google Maps", () => {
  assert.equal(v.mapsShareUrl("https://maps.app.goo.gl/AbC123"), "https://maps.app.goo.gl/AbC123");
  assert.throws(() => v.mapsShareUrl("https://maps.app.goo.gl.evil.example/x"), { field: "mapsShareUrl" });
});

test("a URL is checked as it is stored: no dot-segment tricks, userinfo or growth past 500", () => {
  assert.throws(() => v.mapsShareUrl("https://www.google.com/maps/../amp/s/evil.example/x"), { field: "mapsShareUrl" });
  assert.throws(() => v.httpsUrl("https://opentable.com@evil.example/", "bookingUrl"), { field: "bookingUrl" });
  assert.throws(() => v.httpsUrl("https://opentable.com/" + "é".repeat(480), "bookingUrl"), { field: "bookingUrl" });
  // Short enough to pass the raw 500 check, but percent-encoding grows it past 500.
  assert.throws(() => v.httpsUrl("https://opentable.com/" + "é".repeat(100), "bookingUrl"), { field: "bookingUrl" });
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
  for (const date of ["2027-13-45", "2027-02-30"]) assert.throws(() => v.details({ title: "T", date }), { field: "date" });
  assert.throws(() => v.details({ date: "2027-01-09" }), { field: "title" });
});

test("names", () => {
  assert.throws(() => v.personName("x".repeat(41), "host.name"), { field: "host.name" });
});

test("a chat message: 1 to 1,000 characters, line breaks kept, and a clientId", () => {
  const ok = { text: "  Gelato\nafter?\u0007 ", clientId: "Ab3_-xyz" };
  assert.deepEqual(v.message(ok), { text: "Gelato\nafter?", clientId: "Ab3_-xyz", ask: false });
  assert.deepEqual(Object.keys(v.message({ ...ok, ask: true, by: "host" })), ["text", "clientId", "ask"]);
  for (const text of [undefined, "", "   ", "x".repeat(1001), 42]) assert.throws(() => v.message({ ...ok, text }), { field: "text" });
  assert.equal(v.message({ ...ok, text: "x".repeat(1000) }).text.length, 1000);
  for (const clientId of [undefined, "short", "has space!", "x".repeat(41), 12345678]) {
    assert.throws(() => v.message({ ...ok, clientId }), { field: "clientId" });
  }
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

test("an ask is the ✨ button (ask: true) or text starting with @Catalyst, in any case", () => {
  const m = (text, ask) => v.message({ text, clientId: "Ab3_-xyz", ask }).ask;
  assert.equal(m("Where next?", true), true);
  assert.equal(m("@Catalyst where next?"), true);
  assert.equal(m("@catalyst, help"), true);
  assert.equal(m("  @CATALYST hi"), true); // the text is trimmed first
  assert.equal(m("Where next?", "yes"), false); // only a real true counts
  assert.equal(m("Hey @Catalyst"), false);
  assert.equal(m("@Catalysts are great"), false);
});

test("pauseMinutes: a whole number from 0 (resume) to 1,440 (a day)", () => {
  for (const ok of [0, 60, 1440]) assert.equal(v.pauseMinutes(ok), ok);
  for (const bad of [-1, 1441, 1.5, "60", null, undefined]) assert.throws(() => v.pauseMinutes(bad), { field: "pauseMinutes" });
});

test("codexLogin keeps the three token fields, from a body or a codex auth.json", () => {
  const tokens = { access_token: "aaa.bbb.ccc", refresh_token: "rt_123", account_id: "acc-1", id_token: "x.y.z" };
  const want = { access_token: "aaa.bbb.ccc", refresh_token: "rt_123", account_id: "acc-1" };
  assert.deepEqual(v.codexLogin(tokens), want);
  assert.deepEqual(v.codexLogin({ OPENAI_API_KEY: null, tokens, last_refresh: "2026-12-24" }), want);
  assert.throws(() => v.codexLogin({ ...tokens, refresh_token: "" }), { field: "refresh_token" });
  assert.throws(() => v.codexLogin({ ...tokens, account_id: "has space" }), { field: "account_id" });
  assert.throws(() => v.codexLogin({ ...tokens, access_token: "x".repeat(8001) }), { field: "access_token" });
  assert.throws(() => v.codexLogin({}), { field: "access_token" });
});

test("night: the known taps, each with only its own checked fields", () => {
  assert.deepEqual(v.night({ type: "start", stopId: "s1", by: "host" }), { type: "start" });
  assert.deepEqual(v.night({ type: "done", stopId: "s1", score: 5 }), { type: "done", stopId: "s1" });
  assert.deepEqual(v.night({ type: "late", stopId: "s1", minutes: 20 }), { type: "late", stopId: "s1", minutes: 20 });
  assert.deepEqual(v.night({ type: "rate", stopId: "s1", score: 5 }), { type: "rate", stopId: "s1", score: 5 });
  for (const type of ["skip", "undo"]) assert.deepEqual(v.night({ type, stopId: "s1" }), { type, stopId: "s1" });
  for (const type of ["end", "reset"]) assert.deepEqual(v.night({ type }), { type });
  assert.throws(() => v.night({ type: "approve" }), { field: "type" });
  assert.throws(() => v.night(null), { field: "type" });
  assert.throws(() => v.night({ type: "done" }), { field: "stopId" });
  assert.throws(() => v.night({ type: "done", stopId: "a b" }), { field: "stopId" });
  for (const minutes of [15, 0, "20", 20.5]) assert.throws(() => v.night({ type: "late", stopId: "s1", minutes }), { field: "minutes" });
  for (const score of [0, 6, 2.5, "4"]) assert.throws(() => v.night({ type: "rate", stopId: "s1", score }), { field: "score" });
});
