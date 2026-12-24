import { test } from "node:test";
import assert from "node:assert/strict";
import { digits, storedPhone, phoneKey, samePhone } from "../src/phone.js";

test("digits keeps only digits and drops a leading 00", () => {
  assert.equal(digits("+1 (202) 555-0100"), "12025550100");
  assert.equal(digits("0012025550100"), "12025550100");
  assert.equal(digits(undefined), "");
});

test("storedPhone needs 8 to 15 digits", () => {
  assert.equal(storedPhone("+1 202 555 0100"), "12025550100");
  assert.equal(storedPhone("1234567"), null);
  assert.equal(storedPhone("1234567890123456"), null);
  assert.equal(storedPhone("12345678"), "12345678");
  assert.equal(storedPhone("123456789012345"), "123456789012345");
});

test("storedPhone must not start with 0, since a country code never does", () => {
  assert.equal(storedPhone("07700 900123"), null);
});

test("phoneKey is the last 10 digits, or all of them when shorter", () => {
  assert.equal(phoneKey("12025550100"), "2025550100");
  assert.equal(phoneKey("12345678"), "12345678");
});

test("samePhone accepts any format of the stored number", () => {
  assert.equal(samePhone("2025550100", "12025550100"), true);
  assert.equal(samePhone("+1 (202) 555-0100", "12025550100"), true);
  assert.equal(samePhone("07700 900123", "447700900123"), true);
  assert.equal(samePhone("+44 7700 900123", "447700900123"), true);
});

test("samePhone rejects other numbers and empty input", () => {
  assert.equal(samePhone("2025550199", "12025550100"), false);
  assert.equal(samePhone("", "12025550100"), false);
  assert.equal(samePhone("abc", "12025550100"), false);
});

test("samePhone never matches a partial number", () => {
  assert.equal(samePhone("5550100", "12025550100"), false);
  assert.equal(samePhone("0100", "12025550100"), false);
});
