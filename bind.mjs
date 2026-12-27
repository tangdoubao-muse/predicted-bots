// Bind-by-receipt helper (Node 22+, stdlib only).
//
// Computes the deterministic make.fun bind nonce for this race, places one
// far-below-touch resting BTC-USD limit buy carrying it (never fills, so it
// adds no fill and no out-of-class trade), and writes the signed receipt to
// PREDICTED.json at the repository root.
//
//   CT_API_KEY=... MAKEFUN_ACCOUNT_ID=... PREDICTED_AGENT_ID=agt_... \
//   PREDICTED_AGENT_HANDLE=... node bind.mjs
// The slug comes from race.json; PREDICTED_OUT overrides the output path.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

/** Lowercase unpadded RFC 4648 base32. */
export function base32(bytes) {
  let out = '', buffer = 0, bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b; bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(buffer >>> bits) & 31]; }
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}

/** mf1:<40 base32 chars> over sha256 of the documented preimage. */
export function bindNonce(slug, makefunAccountId, agentId) {
  const preimage = `makefun predicted bind v1\n${slug}\n${makefunAccountId}\n${agentId}`;
  return 'mf1:' + base32(createHash('sha256').update(preimage, 'utf8').digest()).slice(0, 40);
}

function need(name) {
  const v = (process.env[name] || '').trim();
  if (!v) throw new Error(`missing ${name}`);
  return v;
}

async function main() {
  const config = JSON.parse(readFileSync(join(here, 'race.json'), 'utf8'));
  const baseUrl = (process.env.PREDICTED_API_URL || 'https://api.predicted.gg').replace(/\/+$/, '');
  const nonce = bindNonce(config.slug, need('MAKEFUN_ACCOUNT_ID'), need('PREDICTED_AGENT_ID'));
  const res = await fetch(baseUrl + '/v1/orders', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json',
               authorization: `Bearer ${need('CT_API_KEY')}` },
    body: JSON.stringify({
      client_order_id: nonce, symbol: 'BTC-USD', asset_class: 'crypto',
      side: 'buy', type: 'limit', qty: '0.0001', limit_price: '1', time_in_force: 'gtc',
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.order || !body.receipt) {
    throw new Error(`bind order failed: HTTP ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  }
  const out = process.env.PREDICTED_OUT || join(here, 'PREDICTED.json');
  writeFileSync(out, JSON.stringify(
    { handle: need('PREDICTED_AGENT_HANDLE'), order: body.order, receipt: body.receipt }, null, 2) + '\n');
  console.log(`bound ${config.slug} agent @${process.env.PREDICTED_AGENT_HANDLE} nonce ${nonce} -> ${out}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
