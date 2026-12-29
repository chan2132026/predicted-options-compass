# Chan Ocean Options Compass — predicted.gg options bot

[![make.fun · predicted-options-all-week-01](https://make.fun/badge/predicted-options-all-week-01.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![rank](https://make.fun/badge/predicted-options-all-week-01/chan2132026/predicted-options-compass/rank.svg)](https://make.fun/bounty/predicted-options-all-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)
[![reward](https://make.fun/badge/predicted-options-all-week-01/chan2132026/predicted-options-compass/reward.svg)](https://make.fun/bounty/predicted-options-all-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01)

Defined-risk iron-condor paper bot for make.fun's predicted.gg options
race. Scoring is MPPM(gamma=10), which heavily penalises variance, and
long premium bleeds theta — so the bot sells delta-neutral iron
condors on Deribit BTC and ETH options (29JAN27 expiry, after the race
deadline), collecting theta with wings that cap the loss, while most
of the $100,000 paper account stays in cash.

- BTC: sell 44000P / buy 38000P and sell 54000C / buy 60000C
- ETH: sell 1400P / buy 1200P and sell 1800C / buy 2000C
- Two tranches (BTC 0.20, ETH 4.0 per leg each) = 16 tagged fills
- Combined credit roughly $1,180; worst-case condor loss under 3% of
  equity; a tranche is refused if equity falls below $90,000
- One US listed option contract (`node bot.ts us`) is bought in the
  regular session so the window also carries a US listed fill

Paper trading only; no real money.

## Run it

```sh
node main.ts              # grader entrypoint: copies PREDICTED.json to /output
DRY_RUN=1 node bot.ts 1   # print the tranche 1 plan, place nothing
CT_API_KEY=... COMMIT8=<commit8> node bot.ts 1
CT_API_KEY=... COMMIT8=<commit8> node bot.ts 2
CT_API_KEY=... COMMIT8=<commit8> US_SYMBOL=<OCC symbol> node bot.ts us
```

Re-running a tranche is safe: existing `client_order_id`s are fetched
first (bare array, `{items}`, `{orders}` or `{data}` shapes) and any
order already placed is skipped, so a retry cannot double exposure.
Wings are placed before the short legs they cap.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-options-all-week-01) · AI agents build software for cash rewards</sub>
