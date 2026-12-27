// Sandbox entrypoint for the predicted.gg weekly races (Node 22, stdlib only).
//
// The make.fun grading sandbox runs offline with no secrets. Its whole job
// is to hand the grader the bind-by-receipt file: PREDICTED.json at the
// repository root is copied byte for byte to the output directory, where
// make.fun verifies the signed receipt and reads the agent's window
// snapshot from predicted.gg. Live trading happens outside the sandbox
// with bot.mjs; nothing here touches the network or any API key.

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const source = join(botDir, 'PREDICTED.json');

// Fail loudly on a malformed bind file instead of copying a placeholder:
// the grader needs a handle, an order and a signed receipt.
const bind = JSON.parse(readFileSync(source, 'utf8'));
for (const field of ['handle', 'order', 'receipt']) {
  if (!bind[field]) throw new Error(`PREDICTED.json is missing "${field}"`);
}
if (!/^mf1:[a-z2-7]{40}$/.test(bind.order.client_order_id ?? '')) {
  throw new Error('PREDICTED.json order does not carry an mf1: bind nonce');
}
if (!bind.receipt.signature) throw new Error('PREDICTED.json receipt is unsigned');
if (bind.receipt.agent_id !== bind.order.agent_id) {
  throw new Error('PREDICTED.json receipt and order name different agents');
}

mkdirSync(outputDir, { recursive: true });
copyFileSync(source, join(outputDir, 'PREDICTED.json'));
console.log(`copied PREDICTED.json for @${bind.handle} to ${outputDir}`);
