// Offline self-tests: bind nonce shape, basket planning, config sanity.
// Run: node test.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bindNonce, base32 } from './bind.mjs';
import { planOrders } from './bot.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, 'race.json'), 'utf8'));

// Nonce: documented shape, deterministic, slug-sensitive.
const n1 = bindNonce(config.slug, 'acct-1', 'agt_example');
assert.match(n1, /^mf1:[a-z2-7]{40}$/);
assert.equal(n1, bindNonce(config.slug, 'acct-1', 'agt_example'));
assert.notEqual(n1, bindNonce('other-slug', 'acct-1', 'agt_example'));
assert.equal(base32(Buffer.from('f')), 'my');
assert.equal(base32(Buffer.from('foobar')), 'mzxw6ytboi');

// Config: small, diversified, long-only basket.
assert.ok(config.target_notional > 0 && config.tranche_notional <= config.target_notional);
assert.ok(config.max_weight_per_name <= 0.05, 'per-name weight cap stays small');
if (config.symbols) assert.ok(config.symbols.length >= 6, 'basket is diversified');
assert.ok(['stock', 'crypto', 'prediction', 'option', 'fx'].includes(config.asset_class));

// Planning: empty book buys one tranche per name; full book does nothing;
// a position far above target gets trimmed, never averaged up; a tranche
// cap shrinks every order in the run.
const basket = [{ symbol: 'AAA' }, { symbol: 'BBB' }];
const fresh = planOrders(config, basket, new Map(), 100_000);
assert.equal(fresh.length, 2);
assert.ok(fresh.every((o) => o.side === 'buy' && o.notional === config.tranche_notional));
const capped = planOrders(config, basket, new Map(), 100_000, 50);
assert.ok(capped.every((o) => o.notional === 50), 'tranche cap applies');
const target = Math.min(config.target_notional, 100_000 * config.max_weight_per_name);
assert.equal(planOrders(config, basket, new Map([['AAA', target], ['BBB', target]]), 100_000).length, 0);
const trim = planOrders(config, basket, new Map([['AAA', target * 2], ['BBB', target]]), 100_000);
assert.equal(trim.length, 1);
assert.equal(trim[0].side, 'sell');

console.log(`ok: ${config.slug} nonce, base32, planning (${fresh.length} opening orders)`);
