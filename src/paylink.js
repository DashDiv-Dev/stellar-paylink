import { isValidStellarAddress } from "./strkey.js";
export { isValidStellarAddress, validateStrKey, encodeStrKey } from "./strkey.js";

/**
 * stellar-paylink: build and parse SEP-0007 `web+stellar:pay` URIs.
 *
 * A pay URI is a payment link a seller can share anywhere — WhatsApp, a QR
 * code on a shop counter, an invoice page. Any SEP-0007-aware Stellar wallet
 * opening it pre-fills destination, amount, asset and memo for the payer to
 * review and sign. The link itself moves no money and holds no keys.
 *
 * Spec: https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0007.md
 */

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/**
 * Validate a Stellar amount decimal string: positive, at most 7 decimal
 * places (Stellar's precision), no exponent, no sign, no thousands separators.
 * Returns the normalized string (trailing zeros trimmed).
 */
export function validateAmount(amount) {
  assert(typeof amount === "string", "amount must be a decimal string, not a number");
  assert(/^(0|[1-9]\d*)(\.\d{1,7})?$/.test(amount), `invalid Stellar amount: ${amount}`);
  const [whole, frac = ""] = amount.split(".");
  assert(!(whole === "0" && /^0*$/.test(frac)), "amount must be greater than zero");
  const trimmed = frac.replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
}

const MEMO_TYPES = ["MEMO_TEXT", "MEMO_ID", "MEMO_HASH", "MEMO_RETURN"];

export function validateMemo(memo, memoType) {
  assert(MEMO_TYPES.includes(memoType), `memoType must be one of ${MEMO_TYPES.join(", ")}`);
  assert(typeof memo === "string" && memo.length > 0, "memo must be a non-empty string");
  if (memoType === "MEMO_TEXT") {
    assert(Buffer.byteLength(memo, "utf8") <= 28, "MEMO_TEXT must be at most 28 bytes");
  } else if (memoType === "MEMO_ID") {
    assert(/^\d+$/.test(memo), "MEMO_ID must be an unsigned 64-bit integer string");
    assert(BigInt(memo) <= 18446744073709551615n, "MEMO_ID exceeds uint64");
  } else {
    // MEMO_HASH / MEMO_RETURN: base64-encoded 32 bytes
    assert(Buffer.from(memo, "base64").length === 32, `${memoType} must be base64 for 32 bytes`);
  }
  return memo;
}

/**
 * Build a SEP-0007 pay URI.
 * Required: destination (G... address, checksum-validated).
 * Optional: amount, assetCode + assetIssuer (omit both for native XLM),
 * memo + memoType, msg (shown to payer, max 300 chars), originDomain,
 * callback (url: endpoint the signed XDR is POSTed to), signature.
 *
 * `signature` is passed through untouched: SEP-0007 URI signing requires the
 * origin domain's signing key and is out of scope for this toolkit. Wallets
 * warn on unsigned URIs with an origin_domain — see README security notes.
 */
export function buildPayUri({
  destination,
  amount,
  assetCode,
  assetIssuer,
  memo,
  memoType = "MEMO_TEXT",
  msg,
  originDomain,
  callback,
  signature,
} = {}) {
  assert(isValidStellarAddress(destination), `invalid destination address: ${destination}`);
  const params = new URLSearchParams();
  params.set("destination", destination);
  if (amount !== undefined) params.set("amount", validateAmount(amount));
  if (assetCode !== undefined || assetIssuer !== undefined) {
    assert(
      typeof assetCode === "string" && /^[A-Za-z0-9]{1,12}$/.test(assetCode),
      "assetCode must be 1-12 alphanumeric characters"
    );
    assert(isValidStellarAddress(assetIssuer), `invalid asset issuer: ${assetIssuer}`);
    params.set("asset_code", assetCode);
    params.set("asset_issuer", assetIssuer);
  }
  if (memo !== undefined) {
    params.set("memo", validateMemo(memo, memoType));
    params.set("memo_type", memoType);
  }
  if (msg !== undefined) {
    assert(typeof msg === "string" && msg.length <= 300, "msg must be at most 300 characters");
    params.set("msg", msg);
  }
  if (originDomain !== undefined) {
    assert(
      typeof originDomain === "string" && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(originDomain),
      `invalid originDomain: ${originDomain}`
    );
    params.set("origin_domain", originDomain);
  }
  if (callback !== undefined) {
    assert(
      typeof callback === "string" && callback.startsWith("url:"),
      "callback must start with url: per SEP-0007"
    );
    params.set("callback", callback);
  }
  if (signature !== undefined) params.set("signature", signature);
  return `web+stellar:pay?${params.toString()}`;
}

/** Parse and validate a SEP-0007 pay URI. Throws with a reason on invalid input. */
export function parsePayUri(uri) {
  assert(typeof uri === "string", "uri must be a string");
  const prefix = "web+stellar:pay?";
  assert(uri.startsWith(prefix), "not a SEP-0007 pay URI (must start with web+stellar:pay?)");
  const params = new URLSearchParams(uri.slice(prefix.length));
  const destination = params.get("destination");
  assert(destination, "pay URI is missing destination");
  assert(isValidStellarAddress(destination), `invalid destination address: ${destination}`);
  const out = { destination };
  if (params.has("amount")) out.amount = validateAmount(params.get("amount"));
  if (params.has("asset_code") || params.has("asset_issuer")) {
    const code = params.get("asset_code");
    const issuer = params.get("asset_issuer");
    assert(code && /^[A-Za-z0-9]{1,12}$/.test(code), "invalid asset_code in URI");
    assert(isValidStellarAddress(issuer), `invalid asset_issuer in URI: ${issuer}`);
    out.assetCode = code;
    out.assetIssuer = issuer;
  }
  if (params.has("memo")) {
    const memoType = params.get("memo_type") ?? "MEMO_TEXT";
    out.memo = validateMemo(params.get("memo"), memoType);
    out.memoType = memoType;
  }
  if (params.has("msg")) out.msg = params.get("msg");
  if (params.has("origin_domain")) out.originDomain = params.get("origin_domain");
  if (params.has("callback")) out.callback = params.get("callback");
  if (params.has("signature")) out.signature = params.get("signature");
  return out;
}

/** The QR payload is simply the URI string — render it with any QR library. */
export function qrPayload(uri) {
  parsePayUri(uri); // validate before it goes on a shop counter
  return uri;
}
