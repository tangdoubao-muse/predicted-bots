// Live paper-trading bot for the predicted.gg weekly races (Node 22+, stdlib only).
//
// Strategy: a calm, diversified basket sized for MPPM(gamma = 10), which
// punishes variance hard. Each race config (race.json) names a basket of
// symbols with a small equal target notional per name and a per-run tranche
// cap, so the basket is built in slices over several runs instead of one
// jump. Total gross exposure stays near a tenth of the $100k paper equity,
// long-only, no leverage, no shorting, no averaging into losers beyond the
// fixed target. A run only tops positions up toward target (or trims a
// position that drifted far above it); between runs the basket just sits.
//
// Prediction contracts have no fixed basket: the bot reads liquid Polymarket
// markets, keeps YES prices in a middle band (no near-certain tails either
// way), matches them to predicted.gg instruments by question text, and
// spreads the same small tranche across distinct events.
//
// Every race order is tagged client_order_id = mf1.<commit8>.<n> as the
// make.fun rules require; the counter persists in a local state file.
//
// Usage:
//   CT_API_KEY=... RACE_COMMIT8=<submitted commit, first 8 hex> node bot.mjs          # dry run, prints the plan
//   CT_API_KEY=... RACE_COMMIT8=<...> node bot.mjs --live                              # place the orders
// Optional: PREDICTED_API_URL (default https://api.predicted.gg), BOT_STATE (state file path).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(here, 'race.json'), 'utf8'));
const baseUrl = (process.env.PREDICTED_API_URL || 'https://api.predicted.gg').replace(/\/+$/, '');
const apiKey = process.env.CT_API_KEY || '';
const live = process.argv.includes('--live');
const statePath = process.env.BOT_STATE || join(here, `.bot-state-${config.slug}.json`);

async function api(path, init = {}) {
  const res = await fetch(baseUrl + path, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json',
               ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${JSON.stringify(body).slice(0, 300)}`);
  return body;
}

function loadState() {
  if (existsSync(statePath)) return JSON.parse(readFileSync(statePath, 'utf8'));
  return { counter: 0, runs: [] };
}

function saveState(state) {
  writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
}

/** Current position value per symbol, from the venue's own marks. */
async function positionValues() {
  const values = new Map();
  if (!apiKey) return values;
  const page = await api('/v1/positions');
  for (const p of page.items ?? []) {
    const qty = Number(p.qty ?? p.quantity ?? 0);
    const mark = Number(p.mark_price ?? p.markPrice ?? p.current_price ?? 0);
    const value = Number(p.market_value ?? p.value ?? qty * mark);
    if (p.symbol && Number.isFinite(value)) values.set(p.symbol, value);
  }
  return values;
}

async function equity() {
  if (!apiKey) return 100_000;
  const acct = await api('/v1/account');
  return Number(acct.equity ?? 100_000);
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Pick prediction contracts from the venue's own list, priced via Polymarket's public API. */
async function predictionBasket() {
  const instruments = [];
  let cursor = '';
  for (let page = 0; page < 20; page++) {
    const q = `/v1/instruments?asset_class=prediction&resolution_status=open&limit=500`
      + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');
    const doc = await api(q);
    instruments.push(...(doc.items ?? []));
    cursor = doc.next_cursor ?? '';
    if (!cursor || !doc.has_more) break;
  }
  const yesSide = instruments.filter((i) => i.outcome_side === 'yes' && i.tradable);
  const priced = [];
  for (let i = 0; i < yesSide.length; i += 8) {
    const batch = yesSide.slice(i, i + 8);
    const results = await Promise.all(batch.map(async (inst) => {
      const url = 'https://gamma-api.polymarket.com/public-search?limit_per_type=3&q='
        + encodeURIComponent(inst.name);
      try {
        const doc = await (await fetch(url, { signal: AbortSignal.timeout(30_000) })).json();
        for (const ev of doc.events ?? []) {
          for (const m of ev.markets ?? []) {
            if (norm(m.question) === norm(inst.name)) return { inst, market: m };
          }
        }
      } catch { /* unpriced contracts are simply skipped */ }
      return null;
    }));
    priced.push(...results.filter(Boolean));
  }
  const earliestEnd = Date.parse(config.min_end_date);
  const candidates = [];
  for (const { inst, market } of priced) {
    let yes; try { yes = Number(JSON.parse(market.outcomePrices ?? '[]')[0]); } catch { continue; }
    if (!(yes >= config.price_band[0] && yes <= config.price_band[1])) continue;
    if (Date.parse(market.endDate) < earliestEnd) continue;
    if (Number(market.liquidity ?? 0) < 20_000) continue;
    candidates.push({
      symbol: inst.symbol, event: inst.event_id, liquidity: Number(market.liquidity ?? 0),
      note: `${inst.name} (YES ~${yes.toFixed(2)}, ends ${String(market.endDate).slice(0, 10)})`,
    });
  }
  candidates.sort((a, b) => b.liquidity - a.liquidity);
  const picked = [], perEvent = new Map();
  for (const c of candidates) {
    if (picked.length >= config.basket_size) break;
    if ((perEvent.get(c.event) ?? 0) >= (config.max_per_event ?? 1)) continue;
    perEvent.set(c.event, (perEvent.get(c.event) ?? 0) + 1);
    picked.push(c);
  }
  return picked;
}

/** The orders this run wants: top each basket name up toward target, one tranche at most. */
export function planOrders(config, basket, values, equityUsd) {
  const target = Math.min(config.target_notional, equityUsd * config.max_weight_per_name);
  const orders = [];
  for (const item of basket) {
    const held = values.get(item.symbol) ?? 0;
    if (held < target * 0.9) {
      const notional = Math.min(config.tranche_notional, target - held);
      if (notional >= 25) orders.push({ symbol: item.symbol, side: 'buy', notional, note: item.note ?? '' });
    } else if (held > target * 1.6) {
      orders.push({ symbol: item.symbol, side: 'sell', notional: held - target, note: 'trim drift' });
    }
  }
  return orders;
}

async function main() {
  const commit8 = (process.env.RACE_COMMIT8 || '').trim();
  if (live && !/^[0-9a-f]{8}$/.test(commit8)) {
    throw new Error('RACE_COMMIT8 must be the first 8 hex chars of the submitted commit');
  }
  if (live && !apiKey) throw new Error('CT_API_KEY is required for --live');
  const basket = config.dynamic === 'prediction'
    ? await predictionBasket()
    : config.symbols.map((symbol) => ({ symbol }));
  const [values, eq] = await Promise.all([positionValues(), equity()]);
  const orders = planOrders(config, basket, values, eq);
  console.log(`${config.slug}: equity $${eq.toFixed(0)}, basket ${basket.length} names, ${orders.length} orders planned (${live ? 'LIVE' : 'dry run'})`);
  for (const o of orders) console.log(`  ${o.side} $${o.notional.toFixed(0)} ${o.symbol} ${o.note}`);
  if (!live) return;
  const state = loadState();
  for (const o of orders) {
    state.counter += 1;
    const body = {
      client_order_id: `mf1.${commit8}.${state.counter}`,
      symbol: o.symbol,
      asset_class: config.asset_class,
      side: o.side,
      type: 'market',
      notional: o.notional.toFixed(2),
      time_in_force: config.time_in_force,
    };
    try {
      const accepted = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
      const ord = accepted.order ?? {};
      console.log(`  -> ${body.client_order_id} ${ord.status ?? 'accepted'} filled_qty=${ord.filled_qty ?? '?'} fees=${ord.fees ?? '?'}`);
      state.runs.push({ at: new Date().toISOString(), id: body.client_order_id, symbol: o.symbol, side: o.side, notional: body.notional, status: ord.status ?? null });
    } catch (err) {
      console.log(`  -> ${body.client_order_id} REFUSED: ${err.message}`);
      state.runs.push({ at: new Date().toISOString(), id: body.client_order_id, symbol: o.symbol, side: o.side, notional: body.notional, error: err.message });
    }
    saveState(state);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
