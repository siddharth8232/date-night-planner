import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_MESSAGES, addMessage } from "../src/messages.js";

let n = 0;
const opts = { now: 1000, newId: () => `m${++n}` };
const plan = () => ({ version: 1, messages: [] });

test("a message is stored with who sent it, and the version goes up", () => {
  const p = plan();
  assert.equal(addMessage(p, "host", { text: "Gelato after?", clientId: "abcdefgh" }, opts), true);
  assert.deepEqual(p.messages, [{ id: "m1", by: "host", text: "Gelato after?", at: 1000, proposalIds: [], clientId: "abcdefgh" }]);
  assert.equal(p.version, 2);
});

test("a retry with the same clientId adds nothing; the other person's same clientId is a new message", () => {
  const p = plan();
  addMessage(p, "host", { text: "hi", clientId: "abcdefgh" }, opts);
  assert.equal(addMessage(p, "host", { text: "hi", clientId: "abcdefgh" }, opts), false);
  assert.equal(p.messages.length, 1);
  assert.equal(p.version, 2);
  assert.equal(addMessage(p, "guest", { text: "hi", clientId: "abcdefgh" }, opts), true);
  assert.equal(p.messages.length, 2);
});

test(`only the last ${MAX_MESSAGES} are kept`, () => {
  const p = plan();
  for (let i = 0; i <= MAX_MESSAGES; i++) addMessage(p, "guest", { text: `#${i}`, clientId: `client-${i}` }, opts);
  assert.equal(p.messages.length, MAX_MESSAGES);
  assert.equal(p.messages[0].text, "#1");
  assert.equal(p.messages.at(-1).text, `#${MAX_MESSAGES}`);
});

test("Catalyst's message keeps its proposal ids; the system's can carry the fallback flag", () => {
  const p = plan();
  addMessage(p, "catalyst", { text: "Try this", clientId: "rand0001" }, opts, { proposalIds: ["p9"] });
  addMessage(p, "system", { text: "Unavailable", clientId: "rand0002" }, opts, { fallback: true });
  assert.deepEqual(p.messages.map((m) => [m.by, m.proposalIds, m.fallback]), [["catalyst", ["p9"], undefined], ["system", [], true]]);
});
