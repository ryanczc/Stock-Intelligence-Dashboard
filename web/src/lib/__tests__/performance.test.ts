import { describe, expect, it } from "vitest";
import { portfolioReturns, stats } from "../performance";
import { foldSlices } from "../../components/Pie";
import type { Holding } from "../portfolio";

const weeks = (n: number, f: (i: number) => number): [string, number][] =>
  Array.from({ length: n }, (_, i) => [new Date(Date.UTC(2025, 0, 3 + 7 * i)).toISOString().slice(0, 10), f(i)]);

describe("sharpe and friends", () => {
  it("matches a hand calculation", () => {
    const r = Array.from({ length: 52 }, (_, i) => (i % 2 ? 0.03 : -0.01)); // mean 1%, sd ~2.02%
    const s = stats(r, 0.052)!; // 0.1% a week risk-free
    const sd = Math.sqrt(r.reduce((a, x) => a + (x - 0.01) ** 2, 0) / 51);
    expect(s.sharpe).toBeCloseTo(((0.01 - 0.001) / sd) * Math.sqrt(52), 6);
    expect(s.maxDrawdown).toBeCloseTo(-0.01, 6);
    expect(stats(r.slice(0, 10), 0.03)).toBeNull();
  });
  it("portfolio replays today's weights, cash at 0%", () => {
    const h = (symbol: string, valueSgd: number, assetClass = "stock") => ({ symbol, valueSgd, qty: 1, assetClass }) as Holding;
    const up = weeks(30, (i) => 100 * 1.02 ** i);
    const r = portfolioReturns([h("A", 75), h("CASH-SGD", 25, "cash")], { A: { history: up } } as never, 52);
    expect(r.length).toBe(29);
    expect(r[0]).toBeCloseTo(0.015, 6);
  });
});

describe("pie", () => {
  it("folds past 7 slices into Other and keeps percentages summing to 1", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ key: `S${i}`, valueSgd: 10 - i }));
    const s = foldSlices(rows);
    expect(s.length).toBe(8);
    expect(s[7].other).toBe(true);
    expect(s.reduce((a, x) => a + x.pct, 0)).toBeCloseTo(1, 9);
  });
});
