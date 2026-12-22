# stellar-paylink

[![CI](https://github.com/DashDiv-Dev/stellar-paylink/actions/workflows/ci.yml/badge.svg)](https://github.com/DashDiv-Dev/stellar-paylink/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[SEP-0007](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0007.md)
Stellar payment URI builder/parser with StrKey validation — payment links
sellers can share anywhere: WhatsApp, a printed QR code, an invoice page.

A pay link looks like:

```
web+stellar:pay?destination=GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7&amount=25.5&memo=invoice-1042&memo_type=MEMO_TEXT
```

Any SEP-0007-aware Stellar wallet opening it pre-fills the payment for the
payer to review and sign. The link moves no money and holds no keys.

## Why

A Nigerian seller who wants to be paid in XLM or a Stellar stablecoin today
has to send a 56-character address and hope the buyer copies it correctly,
types the right amount, and adds the right memo. One wrong character and the
payment is lost or unidentifiable. A paylink carries destination + amount +
asset + memo in one tappable, QR-printable string — and this toolkit
validates the address checksum before the link is ever shared.

## Quickstart

Node.js 20+, zero dependencies.

```js
import { buildPayUri, parsePayUri, qrPayload } from "stellar-paylink";

const uri = buildPayUri({
  destination: "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7",
  amount: "25.50",            // decimal string, max 7dp (Stellar precision)
  memo: "invoice-1042",       // MEMO_TEXT by default, max 28 bytes
  msg: "Pay Amina Fabrics for invoice 1042",
});

console.log(uri);            // web+stellar:pay?destination=...&amount=25.5&...
console.log(parsePayUri(uri)); // validated fields back out
console.log(qrPayload(uri));   // same string — render with any QR library
```

Non-native assets:

```js
buildPayUri({
  destination, amount: "5000",
  assetCode: "NGNT", assetIssuer: "G...", // issuer checksum-validated too
});
```

CLI:

```bash
npm run demo
node bin/paylink.js build <destination> [amount] [memo]
node bin/paylink.js parse 'web+stellar:pay?destination=...'
npm test
```

## What's validated

- **Destination & issuer**: full StrKey validation (SEP-0023) — base32,
  version byte, CRC16-XModem checksum. A mistyped address is rejected before
  it reaches a customer. Secret seeds (`S...`) are refused as destinations.
- **Amount**: decimal string only (numbers are rejected — float risk),
  positive, at most 7 decimal places.
- **Memo**: `MEMO_TEXT` ≤ 28 bytes, `MEMO_ID` uint64, `MEMO_HASH` /
  `MEMO_RETURN` base64 for exactly 32 bytes.
- **Asset code**: 1–12 alphanumeric characters, always paired with a valid
  issuer.
- **msg** ≤ 300 chars; **origin_domain** shape; **callback** must use the
  SEP-0007 `url:` prefix.

## Security notes — read this

- A paylink is only as trustworthy as where you got it. **Payers should
  verify the destination** in their wallet before signing, especially for
  links received over chat.
- SEP-0007 URI **signing** (proving a link came from `origin_domain`) needs
  the domain's signing key and is out of scope here: `signature` is passed
  through untouched if you supply one. Wallets warn on unsigned URIs that
  claim an origin domain.
- This toolkit never asks for or handles secret seeds. Anything that does is
  not this project.

## Roadmap

- [ ] `web+stellar:tx` URI support (XDR passthrough + validation)
- [ ] SEP-0007 URI signing/verification helpers
- [ ] Muxed account (`M...`) destinations
- [ ] Short-link / redirect page generator for WhatsApp sharing
- [ ] Hausa/Pidgin seller guide with printable QR template

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues labeled
[`good first issue`](https://github.com/DashDiv-Dev/stellar-paylink/labels/good%20first%20issue)
are scoped with acceptance criteria.

## License

[MIT](LICENSE) — built by [Naajih Siraj](https://github.com/Naajih09), Kaduna,
Nigeria, under [DashDiv-Dev](https://github.com/DashDiv-Dev).
