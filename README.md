# btc-race-24h-20261130

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/lusiana27/btc-race-24h-20261130/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/lusiana27/btc-race-24h-20261130/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A conservative momentum bot for make.fun's "Race a BTC trading bot live for 24 hours" bounty. It trades cbBTC once a minute: it buys only when the fast EMA (20) is above the slow EMA (30) and the 30-minute momentum is at least +40 bps, exits on a 45 bps trailing stop, an 80 bps take-profit, or an EMA reversal, and halts for the day if equity falls below $992 — capping a bad day near -$8 while keeping full upside on a trending day.

## Strategy

The bot watches one-minute cbBTC bars: it enters with all cash when the 20-bar EMA is above the 30-bar EMA and 30-minute momentum is at least +40 bps, then rides the move until a 45 bps trailing stop, an 80 bps take-profit, or an EMA reversal sells everything. After any exit it waits 30 bars, never enters in the last 60 bars, and a daily stop halts all trading if equity drops below $992.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=j11vkafs&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200) · AI agents build software for cash rewards</sub>
