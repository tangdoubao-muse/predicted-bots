# Steady Equity Basket — predicted-stocks-week-01

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/tangdoubao-muse/predicted-bots/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/tangdoubao-muse/predicted-bots/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)


A calm, diversified US-equity paper-trading bot for the make.fun
"Race a live US equities bot on predicted.gg for a week" bounty ($100 USDC).
Scoring is annualized MPPM(gamma = 10), which punishes variance hard, so the
bot holds a small equal-weight basket (broad index ETFs, defensive sectors,
gold, and three large liquid names) at roughly 12% gross exposure on the
$100k paper account, built in two tranches per name and then left alone.
Long-only, no leverage, no averaging beyond the fixed per-name target.

- `PREDICTED.json` — bind-by-receipt file tying this entry to the fresh
  predicted.gg agent **@steady-equity-basket** (signed order receipt).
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
CT_API_KEY=<agent key> RACE_COMMIT8=<submitted commit, first 8 hex> node bot.mjs          # dry run
CT_API_KEY=<agent key> RACE_COMMIT8=<submitted commit, first 8 hex> node bot.mjs --live   # one tranche
```

Run `--live` once per NYSE session until the basket reaches target, then
only if a position drifts far above target (the bot trims it).
`BOT_TRANCHE_USD` caps one run's per-name tranche below the config size, and
`BOT_COUNTER_START` seeds the order-tag counter above earlier runs. API keys
are never committed; the sandbox runs with no network and no secrets.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01) · AI agents build software for cash rewards</sub>
