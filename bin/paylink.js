#!/usr/bin/env node
import { buildPayUri, parsePayUri } from "../src/paylink.js";

const [cmd, ...rest] = process.argv.slice(2);
// A well-known Stellar test address from the SEP-0007 examples.
const DEMO_DESTINATION = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";

if (cmd === "demo" || cmd === undefined) {
  const uri = buildPayUri({
    destination: DEMO_DESTINATION,
    amount: "25.50",
    memo: "invoice-1042",
    msg: "Pay Amina Fabrics for invoice 1042",
  });
  console.log("Payment link (share on WhatsApp / print as QR):");
  console.log(uri);
  console.log("\nParsed back:", JSON.stringify(parsePayUri(uri), null, 2));
} else if (cmd === "parse" && rest[0]) {
  console.log(JSON.stringify(parsePayUri(rest[0]), null, 2));
} else if (cmd === "build" && rest[0]) {
  const [destination, amount, memo] = rest;
  console.log(buildPayUri({ destination, amount, memo }));
} else {
  console.error("Usage: stellar-paylink [demo | build <destination> [amount] [memo] | parse <uri>]");
  process.exit(1);
}
