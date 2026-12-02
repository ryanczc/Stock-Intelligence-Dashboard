import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../data/AppContext";
import { Kpi } from "../components/common";
import { holdingStats, portfolioReturns, recent, sharpeWord, stats, type Stats } from "../lib/performance";
import { num, pct, tone } from "../lib/format";

const RF_KEY = "perf.rf";
const readRf = () => {
  try {
    const v = Number(localStorage.getItem(RF_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0.03;
  } catch {
    return 0.03;
  }
};

function Row({ label, s, weight, link }: { label: string; s: Stats | null; weight?: number; link?: string }) {
  return (
    <tr>
      <td>{link ? <Link to={link}><b>{label}</b></Link> : <b>{label}</b>}</td>
      <td className="num">{weight != null ? pct(weight, 1) : ""}</td>
      <td className={`num ${tone(s?.annReturn)}`}>{pct(s?.annReturn, 1, true)}</td>
      <td className="num">{pct(s?.vol, 0)}</td>
      <td className={`num ${tone(s?.sharpe)}`}><b>{num(s?.sharpe, 2)}</b></td>
      <td className="small muted">{sharpeWord(s?.sharpe ?? null)}</td>
      <td className={`num ${tone(s?.sortino)}`}>{num(s?.sortino, 2)}</td>
      <td className="num neg">{pct(s?.maxDrawdown, 0)}</td>
    </tr>
  );
}

export default function Performance() {
  const { data, holdings } = useApp();
  const d = data!;
  const [years, setYears] = useState<1 | 2>(1);
  const [rf, setRf] = useState(readRf);
  const weeks = years * 52;
  const port = useMemo(() => stats(portfolioReturns(holdings, d.market, weeks), rf), [holdings, d, weeks, rf]);
  const rows = useMemo(() => holdingStats(holdings, d.market, weeks, rf), [holdings, d, weeks, rf]);
  const bench = (s?: [string, number][]) => stats(recent(s, weeks).map(([, x]) => x), rf);
  const ndx = bench(d.benchmarks.NDX ?? d.market["QQQ"]?.history);
  const btc = bench(d.benchmarks.BTC ?? d.market["BTC-USD"]?.history);
  const short = rows.filter((r) => !r.stats);

  if (!holdings.some((h) => h.qty > 0)) return <div className="card empty">Add holdings to see Sharpe ratios.</div>;

  const saveRf = (v: number) => {
    setRf(v);
    try {
      localStorage.setItem(RF_KEY, String(v));
    } catch {
      /* private mode: keep it for this visit only */
    }
  };

  return (
    <div className="stack">
      <div className="card row between">
        <h2>Sharpe dashboard</h2>
        <div className="row small">
          <div className="seg">
            {([1, 2] as const).map((y) => (
              <button key={y} className={years === y ? "active" : ""} onClick={() => setYears(y)}>Last {y} year{y > 1 ? "s" : ""}</button>
            ))}
          </div>
          <label className="row">
            Risk-free rate
            <input
              type="number"
              step="0.1"
              defaultValue={(rf * 100).toFixed(1)}
              style={{ width: 70 }}
              onBlur={(e) => {
                const v = Number(e.target.value) / 100;
                if (Number.isFinite(v) && v >= 0 && v < 0.2) saveRf(v);
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              aria-label="Risk-free rate in percent"
            />
            %
          </label>
        </div>
      </div>

      <div className="grid kpis">
        <Kpi label="Portfolio Sharpe" value={num(port?.sharpe, 2)} sub={sharpeWord(port?.sharpe ?? null)} subTone={port?.sharpe} />
        <Kpi label="Return per year" value={pct(port?.annReturn, 1, true)} sub={`volatility ${pct(port?.vol, 0)} a year`} subTone={port?.annReturn} />
        <Kpi label="Sortino" value={num(port?.sortino, 2)} sub="like Sharpe, but only counts falls" />
        <Kpi label="Worst fall" value={pct(port?.maxDrawdown, 0)} sub="biggest peak-to-bottom drop" subTone={port?.maxDrawdown} />
      </div>

      <div className="card">
        <h2>By holding, ranked by Sharpe</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Holding</th><th className="num">Weight</th><th className="num">Return / yr</th><th className="num">Volatility</th>
                <th className="num">Sharpe</th><th>Reading</th><th className="num">Sortino</th><th className="num">Worst fall</th>
              </tr>
            </thead>
            <tbody>
              <Row label="Your portfolio (today's mix)" s={port} weight={1} />
              <Row label="Nasdaq 100" s={ndx} />
              <Row label="Bitcoin" s={btc} />
              {rows.filter((r) => r.stats).map((r) => (
                <Row key={r.symbol} label={r.symbol.replace(/-USD$/, "")} s={r.stats} weight={r.weight} link={`/s/${encodeURIComponent(r.symbol)}`} />
              ))}
            </tbody>
          </table>
        </div>
        {short.length > 0 && <p className="small muted">Not enough price history yet (needs 20 weeks): {short.map((r) => r.symbol.replace(/-USD$/, "")).join(", ")}.</p>}
      </div>

      <div className="card small muted stack">
        <p>
          <b>What Sharpe means:</b> return earned above a risk-free deposit, divided by how much the price swings. It answers "was the ride worth it?" Above 1 is good,
          above 2 is excellent and rarely lasts, below 0 means you'd have done better in T-bills.
        </p>
        <p>
          <b>How it's worked out:</b> weekly closing prices over the last {years} year{years > 1 ? "s" : ""} from the free data refresh, in each holding's own currency.
          The portfolio line replays today's mix of holdings back over that period with cash earning 0%, so it shows how your current portfolio would have behaved,
          not how your actual trades did. Single-week moves bigger than 35% are capped so one spike doesn't dominate.
        </p>
        <p>
          <b>Risk-free rate:</b> set to {pct(rf, 1)} by default, roughly a Singapore 6-month T-bill. Change it above; it's remembered on this device.
        </p>
      </div>
    </div>
  );
}
