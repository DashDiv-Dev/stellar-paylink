import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPayUri,
  parsePayUri,
  validateAmount,
  validateMemo,
  qrPayload,
  isValidStellarAddress,
  validateStrKey,
  encodeStrKey,
} from "../src/paylink.js";

// Example address from the SEP-0007 specification.
const DEST = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
const ISSUER = encodeStrKey(0x30, Buffer.alloc(32, 7));

test("spec example address passes StrKey checksum validation", () => {
  assert.equal(isValidStellarAddress(DEST), true);
  assert.equal(DEST.length, 56);
});

test("corrupted address fails checksum", () => {
  const bad = DEST.slice(0, -1) + (DEST.endsWith("A") ? "B" : "A");
  assert.equal(isValidStellarAddress(bad), false);
  assert.equal(validateStrKey(bad).reason, "checksum mismatch");
});

test("secret seed is not accepted as a destination", () => {
  const seed = encodeStrKey(0x90, Buffer.alloc(32, 1));
  assert.ok(seed.startsWith("S"));
  assert.equal(isValidStellarAddress(seed), false);
  assert.throws(() => buildPayUri({ destination: seed }));
});

test("encode/validate round-trips a generated address", () => {
  const addr = encodeStrKey(0x30, Buffer.from("0123456789abcdef0123456789abcdef"));
  assert.equal(isValidStellarAddress(addr), true);
  assert.equal(validateStrKey(addr).payload.length, 32);
});

test("builds a minimal pay URI", () => {
  assert.equal(buildPayUri({ destination: DEST }), `web+stellar:pay?destination=${DEST}`);
});

test("builds full URI and parses it back identically", () => {
  const uri = buildPayUri({
    destination: DEST,
    amount: "25.50",
    assetCode: "NGNT",
    assetIssuer: ISSUER,
    memo: "invoice-1042",
    msg: "Pay for invoice 1042",
    originDomain: "example.com",
  });
  const parsed = parsePayUri(uri);
  assert.equal(parsed.destination, DEST);
  assert.equal(parsed.amount, "25.5"); // normalized
  assert.equal(parsed.assetCode, "NGNT");
  assert.equal(parsed.assetIssuer, ISSUER);
  assert.equal(parsed.memo, "invoice-1042");
  assert.equal(parsed.memoType, "MEMO_TEXT");
  assert.equal(parsed.msg, "Pay for invoice 1042");
  assert.equal(parsed.originDomain, "example.com");
});

test("amount validation enforces Stellar 7dp precision", () => {
  assert.equal(validateAmount("1.1234567"), "1.1234567");
  assert.equal(validateAmount("10.0000000"), "10");
  assert.throws(() => validateAmount("1.12345678")); // 8dp
  assert.throws(() => validateAmount("-5"));
  assert.throws(() => validateAmount("0"));
  assert.throws(() => validateAmount("0.0000000"));
  assert.throws(() => validateAmount("1e3"));
  assert.throws(() => validateAmount(5)); // numbers rejected: float risk
  assert.throws(() => validateAmount("1,000"));
});

test("asset code without valid issuer is rejected", () => {
  assert.throws(() => buildPayUri({ destination: DEST, assetCode: "NGNT" }));
  assert.throws(() => buildPayUri({ destination: DEST, assetCode: "TOOLONGASSETCODE", assetIssuer: ISSUER }));
  assert.throws(() => buildPayUri({ destination: DEST, assetCode: "NGNT", assetIssuer: "GINVALID" }));
});

test("memo validation per type", () => {
  assert.equal(validateMemo("hello", "MEMO_TEXT"), "hello");
  assert.throws(() => validateMemo("x".repeat(29), "MEMO_TEXT"));
  assert.equal(validateMemo("18446744073709551615", "MEMO_ID"), "18446744073709551615");
  assert.throws(() => validateMemo("18446744073709551616", "MEMO_ID"));
  const hashB64 = Buffer.alloc(32, 9).toString("base64");
  assert.equal(validateMemo(hashB64, "MEMO_HASH"), hashB64);
  assert.throws(() => validateMemo(Buffer.alloc(16).toString("base64"), "MEMO_HASH"));
  assert.throws(() => validateMemo("x", "MEMO_BOGUS"));
});

test("msg length and origin domain are validated", () => {
  assert.throws(() => buildPayUri({ destination: DEST, msg: "x".repeat(301) }));
  assert.throws(() => buildPayUri({ destination: DEST, originDomain: "not a domain" }));
});

test("parse rejects non-pay URIs and missing destination", () => {
  assert.throws(() => parsePayUri("https://example.com/pay"));
  assert.throws(() => parsePayUri("web+stellar:tx?xdr=abc"));
  assert.throws(() => parsePayUri("web+stellar:pay?amount=5"));
  assert.throws(() => parsePayUri(`web+stellar:pay?destination=${DEST}&amount=-1`));
});

test("special characters in memo/msg are URL-encoded and round-trip", () => {
  const uri = buildPayUri({ destination: DEST, memo: "a&b=c", msg: "Rice & beans #4" });
  const parsed = parsePayUri(uri);
  assert.equal(parsed.memo, "a&b=c");
  assert.equal(parsed.msg, "Rice & beans #4");
});

test("qrPayload validates then returns the URI string", () => {
  const uri = buildPayUri({ destination: DEST, amount: "3" });
  assert.equal(qrPayload(uri), uri);
  assert.throws(() => qrPayload("web+stellar:pay?destination=BAD"));
});
