// btc-race-24h-20261130 — a conservative momentum bot for cbBTC (CBBTC/USDC).
//
// The bot speaks agent-fun/bars-replay/v1 through the vendored shim: it reads
// the hello line once (seed and starting capital), then answers every batch
// with exactly one reply echoing that batch's seq, carrying its orders for
// the bar that just closed. An order decided on one bar fills at the next
// bar's open, so every decision here is made on the latest close, one bar
// before it can fill.
//
// Strategy, in short: buy with the whole cash balance when the fast EMA
// (20 bars) sits above the slow EMA (30 bars) and the 30-bar momentum is at
// least +40 bps; sell everything on a 45 bps trailing stop, an 80 bps
// take-profit, or an EMA reversal; rest 30 bars after any exit; and halt
// for the day if equity ever falls below $992.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

// --- strategy constants (basis points unless noted) ---
const FAST_LEN = 20;
const SLOW_LEN = 30;
const MOMENTUM_BARS = 30;
const MOMENTUM_MIN_BPS = 40n;
const TRAIL_BPS = 45n;
const TAKE_PROFIT_BPS = 80n;
const COOLDOWN_BARS = 30;
const FIRST_ENTRY_BAR = 32;
const LAST_ENTRY_BAR = 1380;
const MAX_SLIPPAGE_BPS = 500;
/** Daily stop: halt the run if equity falls below $992 (992,000,000 quote units). */
const DAILY_STOP_EQUITY = 992_000_000n;

/** True when `now` sits at least `bps` basis points above `ref`. */
function upAtLeastBps(now: bigint, ref: bigint, bps: bigint): boolean {
  return now * 10_000n >= ref * (10_000n + bps);
}

/** True when `now` sits at least `bps` basis points below `ref`. */
function downAtLeastBps(now: bigint, ref: bigint, bps: bigint): boolean {
  return (ref - now) * 10_000n >= bps * ref;
}

const closes: bigint[] = [];
let emaFast: bigint | null = null;
let emaSlow: bigint | null = null;
let entryClose: bigint | null = null;
let peakClose: bigint | null = null;
let lastExitBar: number | null = null;
let halted = false;

function sellAll(state: BarsState, barIndex: number) {
  const pos = state.positions.get(SYMBOL);
  if (pos === undefined || pos.qty === 0n) return [];
  lastExitBar = barIndex;
  entryClose = null;
  peakClose = null;
  return [{ side: 'sell' as const, symbol: SYMBOL, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
}

await runBars({
  onBatch(state, batch: Batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    const close = BigInt(bar.c);
    const barIndex = state.seq - state.warmupBars;
    closes.push(close);

    // Update both EMAs on this bar's close, seeded on the first close.
    if (emaFast === null || emaSlow === null) {
      emaFast = close;
      emaSlow = close;
    } else {
      emaFast = (close * 2n + emaFast * BigInt(FAST_LEN - 1)) / BigInt(FAST_LEN + 1);
      emaSlow = (close * 2n + emaSlow * BigInt(SLOW_LEN - 1)) / BigInt(SLOW_LEN + 1);
    }

    // A buy decided on an earlier batch fills at the next bar's open; the
    // fill is reported in this batch, so this bar's close is the entry close.
    for (const fill of batch.fills) {
      if (fill.symbol === SYMBOL && fill.side === 'buy' && fill.status === 'filled') {
        entryClose = close;
        peakClose = close;
      }
    }

    if (halted) return [];

    // Daily stop, checked on every bar: equity is cash plus the position
    // marked at the latest close, exactly as the harness reports it.
    if (state.equity < DAILY_STOP_EQUITY) {
      halted = true;
      return sellAll(state, barIndex);
    }

    const pos = state.positions.get(SYMBOL);
    const holding = pos !== undefined && pos.qty > 0n;

    if (holding) {
      if (entryClose === null || peakClose === null) {
        entryClose = close;
        peakClose = close;
      }
      if (close > peakClose) peakClose = close;
      const fellFromPeak = downAtLeastBps(close, peakClose, TRAIL_BPS);
      const hitTakeProfit = upAtLeastBps(close, entryClose, TAKE_PROFIT_BPS);
      const trendReversed = emaFast !== null && emaSlow !== null && emaFast < emaSlow;
      if (fellFromPeak || hitTakeProfit || trendReversed) return sellAll(state, barIndex);
      return [];
    }

    // Flat: only a fresh entry can be decided on this bar.
    if (barIndex < FIRST_ENTRY_BAR || barIndex > LAST_ENTRY_BAR) return [];
    if (lastExitBar !== null && barIndex - lastExitBar < COOLDOWN_BARS) return [];
    if (closes.length <= MOMENTUM_BARS) return [];
    if (emaFast === null || emaSlow === null || emaFast <= emaSlow) return [];
    const base = closes[closes.length - 1 - MOMENTUM_BARS];
    if (base === undefined) return [];
    if ((close - base) * 10_000n >= MOMENTUM_MIN_BPS * base) {
      if (state.cash <= 0n) return [];
      return [{ side: 'buy' as const, symbol: SYMBOL, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
});
