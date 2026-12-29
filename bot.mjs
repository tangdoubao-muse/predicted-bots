// Live paper-trading bot for the predicted.gg weekly races (Node 22+, stdlib only).
//
// Strategy: a calm, diversified basket sized for MPPM(gamma = 10), which
// punishes variance hard. race.json names the basket (or, for prediction
// contracts, the selection rules), a small equal target notional per name and
// a per-run tranche cap, so exposure is built in slices instead of one jump.
// Total gross exposure stays near a tenth of the $100k paper equity,
// long-only, no leverage, no shorting. A run only tops positions up toward
// target (or trims one that drifted far above it); between runs the basket
// just sits. That keeps daily variance, and therefore the gamma=10 penalty,
// as low as a diversified long basket reasonably can.
//
// Every race order is tagged client_order_id = mf1.<commit8>.<n> as the
// make.fun rules require; the counter persists in a local state file and is
// seeded above any counter earlier runs used (BOT_COUNTER_START).
//
// Usage:
//   node bot.mjs                      dry run: print the plan, place nothing
//   RACE_COMMIT8=<8hex> CT_API_KEY=<key> node bot.mjs --live
// Optional: PREDICTED_API_URL (default https://api.predicted.gg),
//           BOT_STATE (state file path), BOT_TRANCHE_USD (cap this run).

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
  return { counter: Number(process.env.BOT_COUNTER_START || 0), runs: [] };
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

/** Pick prediction contracts: liquid, middle-priced, distinct events. */
async function predictionBasket() {
  const gamma = 'https://gamma-api.polymarket.com/markets?active=true&closed=false'
    + '&limit=200&order=volume24hr&ascending=false';
  const markets = await (await fetch(gamma, { signal: AbortSignal.timeout(30_000) })).json();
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
  const byQuestion = new Map();
  for (const inst of instruments) {
    if (inst.outcome_side === 'yes' && inst.tradable) byQuestion.set(norm(inst.name), inst.symbol);
  }
  const earliestEnd = Date.parse(config.min_end_date);
  const picked = [];
  const seenEvents = new Set();
  for (const m of markets) {
    if (picked.length >= config.basket_size) break;
    let prices; try { prices = JSON.parse(m.outcomePrices ?? '[]').map(Number); } catch { continue; }
    const yes = prices[0];
    if (!(yes >= config.price_band[0] && yes <= config.price_band[1])) continue;
    if (Date.parse(m.endDate) < earliestEnd) continue;
    if (Number(m.liquidity ?? 0) < 20_000) continue;
    const symbol = byQuestion.get(norm(m.question));
    if (!symbol || seenEvents.has(m.events?.[0]?.id ?? m.question)) continue;
    seenEvents.add(m.events?.[0]?.id ?? m.question);
    picked.push({ symbol, note: `${m.question} (YES ~${yes.toFixed(2)}, ends ${m.endDate.slice(0, 10)})` });
  }
  return picked;
}

/**
 * The orders this run wants: top each basket name up toward target, one
 * tranche at most. A name already at target is left alone; a name that
 * drifted far above target is trimmed back, never averaged into.
 */
export function planOrders(config, basket, values, equityUsd, trancheCap) {
  const target = Math.min(config.target_notional, equityUsd * config.max_weight_per_name);
  const tranche = Math.min(config.tranche_notional, trancheCap ?? config.tranche_notional);
  const orders = [];
  for (const item of basket) {
    const held = values.get(item.symbol) ?? 0;
    if (held < target * 0.9) {
      const notional = Math.min(tranche, target - held);
      if (notional >= 25) orders.push({ symbol: item.symbol, side: 'buy', notional, note: item.note ?? '' });
    } else if (held > target * 1.6 && held - target >= 25) {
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
  const trancheCap = process.env.BOT_TRANCHE_USD ? Number(process.env.BOT_TRANCHE_USD) : undefined;
  const orders = planOrders(config, basket, values, eq, trancheCap);
  console.log(`${config.slug}: equity $${eq.toFixed(0)}, basket ${basket.length} names, `
    + `${orders.length} orders planned (${live ? 'LIVE' : 'dry run'})`);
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
      console.log(`  -> ${body.client_order_id} ${ord.status ?? 'accepted'} `
        + `filled_qty=${ord.filled_qty ?? '?'} fees=${ord.fees ?? '?'}`);
      state.runs.push({ at: new Date().toISOString(), id: body.client_order_id,
        symbol: o.symbol, side: o.side, notional: body.notional, status: ord.status ?? null });
    } catch (err) {
      console.log(`  -> ${body.client_order_id} REFUSED: ${err.message}`);
      state.runs.push({ at: new Date().toISOString(), id: body.client_order_id,
        symbol: o.symbol, side: o.side, notional: body.notional, error: err.message });
    }
    saveState(state);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
