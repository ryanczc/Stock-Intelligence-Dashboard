// Risk-adjusted returns (Sharpe, Sortino, drawdown) from the free 2-year weekly price history.
import type { Holding } from "./portfolio";
import { MIN_WEEKS, returns } from "./risk";
import type { MarketData } from "./types";

export interface Stats {
  weeks: number;
  annReturn: number; // compound annual growth over the window
  vol: number; // annualised standard deviation of weekly returns
  sharpe: number | null;
  sortino: number | null;
  maxDrawdown: number; // most negative peak-to-trough fall, e.g. -0.42
}

/** Stats for weekly returns in date order. rf is the annual risk-free rate, e.g. 0.03. */
export function stats(r: number[], rf: number): Stats | null {
  const n = r.length;
  if (n < MIN_WEEKS) return null;
  const rfw = rf / 52;
  const m = r.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1));
  const down = Math.sqrt(r.reduce((s, x) => s + Math.min(0, x - rfw) ** 2, 0) / n);
  let level = 1;
  let peak = 1;
  let mdd = 0;
  for (const x of r) {
    level *= 1 + x;
    peak = Math.max(peak, level);
    mdd = Math.min(mdd, level / peak - 1);
  }
  return {
    weeks: n,
    annReturn: level ** (52 / n) - 1,
    vol: sd * Math.sqrt(52),
    sharpe: sd > 0 ? ((m - rfw) / sd) * Math.sqrt(52) : null,
    sortino: down > 0 ? ((m - rfw) / down) * Math.sqrt(52) : null,
    maxDrawdown: mdd,
  };
}

/** The last `weeks` weekly returns of a price series, oldest first. */
export function recent(series: [string, number][] | undefined, weeks: number): [string, number][] {
  return [...returns(series).entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-weeks);
}

const noMarketRisk = (h: Holding) => h.assetClass === "cash" || h.assetClass === "bond";

/**
 * Today's portfolio replayed over past weeks: each week's return is the value-weighted average of the
 * holdings' returns that week, using today's weights. Cash counts at 0%. A holding without a price that
 * week is left out and the others re-weighted. This answers "how has my current mix behaved", not
 * "how did my actual trades do".
 */
export function portfolioReturns(holdings: Holding[], market: Record<string, MarketData>, weeks: number): number[] {
  const open = holdings.filter((h) => h.qty > 0 && h.valueSgd > 0);
  const series = open.map((h) => ({ w: h.valueSgd, cash: noMarketRisk(h), r: new Map(recent(market[h.symbol]?.history, weeks)) }));
  const keys = [...new Set(series.flatMap((s) => [...s.r.keys()]))].sort().slice(-weeks);
  return keys.map((k) => {
    let w = 0;
    let sum = 0;
    for (const s of series) {
      const x = s.cash ? 0 : s.r.get(k);
      if (x == null) continue;
      w += s.w;
      sum += s.w * x;
    }
    return w ? sum / w : 0;
  });
}

export interface HoldingStats {
  symbol: string;
  weight: number;
  stats: Stats | null;
}

export function holdingStats(holdings: Holding[], market: Record<string, MarketData>, weeks: number, rf: number): HoldingStats[] {
  const open = holdings.filter((h) => h.qty > 0 && h.valueSgd > 0 && !noMarketRisk(h));
  const total = holdings.filter((h) => h.qty > 0).reduce((s, h) => s + h.valueSgd, 0) || 1;
  return open
    .map((h) => ({ symbol: h.symbol, weight: h.valueSgd / total, stats: stats(recent(market[h.symbol]?.history, weeks).map(([, x]) => x), rf) }))
    .sort((a, b) => (b.stats?.sharpe ?? -Infinity) - (a.stats?.sharpe ?? -Infinity));
}

/** Plain-words reading of a Sharpe ratio. */
export function sharpeWord(s: number | null): string {
  if (s == null) return "not enough history";
  if (s < 0) return "lost money after the risk-free rate";
  if (s < 0.5) return "poor for the risk taken";
  if (s < 1) return "fair";
  if (s < 2) return "good";
  return "excellent (rarely lasts)";
}
