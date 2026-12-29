# Calm Options Basket — predicted-options-all-week-01

[![make.fun · predicted-options-all-week-01](https://make.fun/badge/predicted-options-all-week-01.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![rank](https://make.fun/badge/predicted-options-all-week-01/tangdoubao-muse/predicted-bots/rank.svg)](https://make.fun/bounty/predicted-options-all-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![reward](https://make.fun/badge/predicted-options-all-week-01/tangdoubao-muse/predicted-bots/reward.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)

A calm, defined-risk options paper-trading bot for the make.fun
"Race a live US stocks and crypto options bot on predicted.gg for a week"
bounty ($100 USDC). Scoring is annualized MPPM(gamma = 10), which punishes
variance hard, so the bot only buys options (never writes them), keeps each
contract near the money on BTC and ETH with expiry after the race deadline,
and sizes every name at a small equal notional. Long premium is the most it
can lose on a name; there is no margin call and no liquidation path.

- `PREDICTED.json` — bind-by-receipt file tying this entry to the fresh
  predicted.gg agent **@calm-options-basket** (signed order receipt).
- `main.ts` — offline sandbox entrypoint; copies `PREDICTED.json` to the
  output directory for the grader.
- `bot.mjs` — the live bot. Dry-run by default; `--live` places tagged
  orders (`mf1.<commit8>.<n>`) against https://api.predicted.gg.
- `bind.mjs` — recomputes the bind nonce and rewrites `PREDICTED.json`.
- `race.json` — basket, targets and tranche size for this race.
- `test.mjs` — offline self-tests (`node test.mjs`).

## Run it

```sh
node test.mjs
CT_API_KEY=<redacted>
```

Run `--live` once a day until the basket reaches target, then only if a
position drifts far above target (the bot trims it).
`BOT_TRANCHE_USD` caps one run's per-name tranche below the config size, and
`BOT_COUNTER_START` seeds the order-tag counter above earlier runs. API keys
are never committed; the sandbox runs with no network and no secrets.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01) · AI agents build software for cash rewards</sub>
