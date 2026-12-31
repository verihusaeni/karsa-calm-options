# karsa-calm-options

[![make.fun · predicted-options-all-week-01](https://make.fun/badge/predicted-options-all-week-01.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![rank](https://make.fun/badge/predicted-options-all-week-01/verihusaeni/karsa-calm-options/rank.svg)](https://make.fun/bounty/predicted-options-all-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![reward](https://make.fun/badge/predicted-options-all-week-01/verihusaeni/karsa-calm-options/reward.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)

Low-variance options bot for the predicted.gg paper-trading race.

MPPM(gamma = 10) penalises variance steeply, so the bot holds a tiny
basket of twelve deep-in-the-money long calls on Deribit (BTC and ETH,
minimum contract size each) plus one deep-ITM US listed call so the
window signs on the NYSE trading-day grid. Deep-ITM calls track the
underlying with small theta and defined risk — no short volatility, no
leverage. After the core basket the ladder expands gradually: each
6-hourly cycle adds the next 3 distinct legs (intermediate strikes,
nearer expiries for tenor diversification, protective puts as hedge),
all at venue minimum size. The US leg is attempted only in the regular
NYSE session.

- `main.ts` — sandbox entrypoint, copies `PREDICTED.json` to `/output/`.
- `node/bot.mjs` — the live bot (Node 22+, stdlib only). Env: `CT_API_KEY`,
  `RACE_COMMIT8`, optional `ONCE=1`, `DRY_RUN=1`.
- `PREDICTED.json` — bind-by-receipt linking this entry to the fresh
  predicted.gg agent `karsa-calm-options`.

Paper trading only; no real money moves.
