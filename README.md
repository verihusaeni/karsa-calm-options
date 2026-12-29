# karsa-calm-options

[![make.fun · predicted-options-all-week-01](https://make.fun/badge/predicted-options-all-week-01.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme)

Low-variance options bot for the predicted.gg paper-trading race.

MPPM(gamma = 10) penalises variance steeply, so the bot holds a tiny
basket of twelve deep-in-the-money long calls on Deribit (BTC and ETH,
three expiries, minimum contract size each, ~1.4% of paper equity in
premium) plus one deep-ITM US listed Ford call so the window signs on
the NYSE trading-day grid. Deep-ITM calls track the underlying with
small theta and defined risk — no short volatility, no leverage, no
averaging down. Each leg is bought once; later cycles only retry legs
that never filled, and the US leg is attempted only in the regular
NYSE session.

- `main.ts` — sandbox entrypoint, copies `PREDICTED.json` to `/output/`.
- `node/bot.mjs` — the live bot (Node 22+, stdlib only). Env: `CT_API_KEY`,
  `RACE_COMMIT8`, optional `ONCE=1`, `DRY_RUN=1`.
- `PREDICTED.json` — bind-by-receipt linking this entry to the fresh
  predicted.gg agent `karsa-calm-options`.

Paper trading only; no real money moves.
