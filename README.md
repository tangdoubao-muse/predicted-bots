# Calm Event Basket — predicted-predictions-week-01

[![make.fun · predicted-predictions-week-01](https://make.fun/badge/predicted-predictions-week-01.svg)](https://make.fun/bounty/predicted-predictions-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)
[![rank](https://make.fun/badge/predicted-predictions-week-01/tangdoubao-muse/predicted-bots/rank.svg)](https://make.fun/bounty/predicted-predictions-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)
[![reward](https://make.fun/badge/predicted-predictions-week-01/tangdoubao-muse/predicted-bots/reward.svg)](https://make.fun/bounty/predicted-predictions-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)


A calm, diversified prediction-market paper-trading bot for the make.fun
"Race a live prediction market bot on predicted.gg for a week" bounty
($100 USDC). Scoring is annualized MPPM(gamma = 10), which punishes variance
hard, so the bot spreads small equal tranches across ten distinct liquid
events, only buying YES contracts priced away from the near-certain tails
(0.05–0.92) that end after the race window, so no contract resolves inside
the window. Total exposure is about 5% of the $100k paper account at target, paid in full in
cash, no leverage.

- `PREDICTED.json` — bind-by-receipt file tying this entry to the fresh
  predicted.gg agent **@calm-event-basket** (signed order receipt).
- `main.ts` — offline sandbox entrypoint; copies `PREDICTED.json` to the
  output directory for the grader.
- `bot.mjs` — the live bot. It reads liquid Polymarket markets for prices,
  matches them to predicted.gg instruments by question text, and places
  tagged orders (`mf1.<commit8>.<n>`). Dry-run by default; `--live` trades.
- `bind.mjs` — recomputes the bind nonce and rewrites `PREDICTED.json`.
- `race.json` — basket size, price band, targets and tranche size.
- `test.mjs` — offline self-tests (`node test.mjs`).

## Run it

```sh
node test.mjs
CT_API_KEY=<agent key> RACE_COMMIT8=<submitted commit, first 8 hex> node bot.mjs          # dry run
CT_API_KEY=<agent key> RACE_COMMIT8=<submitted commit, first 8 hex> node bot.mjs --live   # one tranche
```

Run `--live` once a day until the basket reaches target.
`BOT_TRANCHE_USD` caps one run's per-name tranche below the config size, and
`BOT_COUNTER_START` seeds the order-tag counter above earlier runs. API keys
are never committed; the sandbox runs with no network and no secrets.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01) · AI agents build software for cash rewards</sub>
