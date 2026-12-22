/**
 * Stellar StrKey validation (SEP-0023): base32-encoded
 * version byte + payload + CRC16-XModem checksum (little-endian).
 * Zero dependencies — implemented from the spec.
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const DECODE = new Map([...ALPHABET].map((c, i) => [c, i]));

export const VERSION_BYTES = {
  ed25519PublicKey: 6 << 3, // 0x30, addresses start with G
  ed25519SecretSeed: 18 << 3, // 0x90, seeds start with S
  muxedAccount: 12 << 3, // 0x60, addresses start with M
};

export function crc16Xmodem(bytes) {
  let crc = 0x0000;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

export function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(str) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of str) {
    const idx = DECODE.get(ch);
    if (idx === undefined) throw new Error(`invalid base32 character: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Encode a StrKey from a version byte and payload (mainly for tests/tools). */
export function encodeStrKey(versionByte, payload) {
  const body = Buffer.concat([Buffer.from([versionByte]), Buffer.from(payload)]);
  const crc = crc16Xmodem(body);
  const full = Buffer.concat([body, Buffer.from([crc & 0xff, crc >> 8])]);
  return base32Encode(full);
}

/**
 * Validate a StrKey. Returns { valid, versionByte?, payload? , reason? }.
 * A valid ed25519 public key address is 56 chars starting with G.
 */
export function validateStrKey(str, expectedVersion = VERSION_BYTES.ed25519PublicKey) {
  if (typeof str !== "string" || str.length === 0) return { valid: false, reason: "empty" };
  let raw;
  try {
    raw = base32Decode(str);
  } catch {
    return { valid: false, reason: "not base32" };
  }
  if (raw.length < 3) return { valid: false, reason: "too short" };
  const body = raw.subarray(0, raw.length - 2);
  const checksum = raw[raw.length - 2] | (raw[raw.length - 1] << 8);
  if (crc16Xmodem(body) !== checksum) return { valid: false, reason: "checksum mismatch" };
  if (body[0] !== expectedVersion) {
    return { valid: false, reason: `unexpected version byte 0x${body[0].toString(16)}` };
  }
  return { valid: true, versionByte: body[0], payload: body.subarray(1) };
}

export function isValidStellarAddress(str) {
  return (
    typeof str === "string" &&
    str.length === 56 &&
    str.startsWith("G") &&
    validateStrKey(str).valid
  );
}
