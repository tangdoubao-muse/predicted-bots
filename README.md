# Steady Crypto Basket — predicted-crypto-week-02

[![make.fun · predicted-crypto-week-02](https://make.fun/badge/predicted-crypto-week-02.svg)](https://make.fun/bounty/predicted-crypto-week-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-week-02)
[![rank](https://make.fun/badge/predicted-crypto-week-02/tangdoubao-muse/predicted-bots/rank.svg)](https://make.fun/bounty/predicted-crypto-week-02/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-week-02)
[![reward](https://make.fun/badge/predicted-crypto-week-02/tangdoubao-muse/predicted-bots/reward.svg)](https://make.fun/bounty/predicted-crypto-week-02?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-week-02)

A calm, diversified crypto paper-trading bot for the make.fun
"Race a live crypto bot, spot or perps, on predicted.gg for a week" bounty
($250 USDC). Scoring is annualized MPPM(gamma = 10), which punishes variance
hard, so the bot goes long-only at roughly a tenth of the $100k paper
account across ten liquid spot and perpetual names, built in tranches and
then left alone. No effective leverage, no shorting, and gross exposure
small enough that one bad day cannot dominate the week.

- `PREDICTED.json` — bind-by-receipt file tying this entry to the fresh
  predicted.gg agent **@steady-crypto-basket-5ke4** (signed order receipt).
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

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-week-02) · AI agents build software for cash rewards</sub>
