#!/usr/bin/env node
import crypto from "node:crypto";

/**
 * CLI helper script to generate webhook authentication headers.
 * Usage:
 *   node scripts/sign-webhook.js <integrationId> <secret> '<jsonPayload>'
 */

const [,, integrationId, secret, rawPayload] = process.argv;

if (!integrationId || !secret || !rawPayload) {
  console.log("Usage: node scripts/sign-webhook.js <integrationId> <secret> '<jsonPayload>'");
  console.log("Example:");
  console.log(`  node scripts/sign-webhook.js 11111111-1111-1111-1111-111111111111 hl_sec_abc123 '{"eventId":"evt-1","externalAccountId":"acc-1","eventType":"activity.completed"}'`);
  process.exit(1);
}

const timestamp = Math.floor(Date.now() / 1000).toString();
const rawBodyBuffer = Buffer.from(rawPayload);

const hmac = crypto.createHmac("sha256", secret);
hmac.update(`${timestamp}.`);
hmac.update(rawBodyBuffer);
const signature = hmac.digest("hex");

console.log("\nGenerated Webhook Headers:");
console.log("-----------------------------------------");
console.log(`x-habitloop-integration-id: ${integrationId}`);
console.log(`x-habitloop-timestamp:      ${timestamp}`);
console.log(`x-habitloop-signature:      ${signature}`);
console.log("Content-Type:               application/json");
console.log("-----------------------------------------\n");

console.log("Sample cURL command:");
console.log(`curl -X POST http://localhost:3000/api/v1/integrations/webhooks/mock \\
  -H "Content-Type: application/json" \\
  -H "x-habitloop-integration-id: ${integrationId}" \\
  -H "x-habitloop-timestamp: ${timestamp}" \\
  -H "x-habitloop-signature: ${signature}" \\
  -d '${rawPayload}'
`);
