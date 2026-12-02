import { useState } from "react";
import { money, pct } from "../lib/format";

export interface Slice {
  key: string;
  label?: string;
  valueSgd: number;
}

const MAX_SLICES = 8; // 7 largest + "Other": colour slots are fixed, never cycled

/** Folds everything past the 7th slice into "Other" so each colour keeps one meaning. */
export function foldSlices(rows: Slice[]): (Slice & { pct: number; other?: boolean })[] {
  const sorted = [...rows].filter((r) => r.valueSgd > 0).sort((a, b) => b.valueSgd - a.valueSgd);
  const total = sorted.reduce((s, r) => s + r.valueSgd, 0) || 1;
  const head = sorted.length > MAX_SLICES ? sorted.slice(0, MAX_SLICES - 1) : sorted;
  const tail = sorted.slice(head.length);
  const out: (Slice & { pct: number; other?: boolean })[] = head.map((r) => ({ ...r, pct: r.valueSgd / total }));
  if (tail.length) {
    const v = tail.reduce((s, r) => s + r.valueSgd, 0);
    out.push({ key: "__other", label: `Other (${tail.length})`, valueSgd: v, pct: v / total, other: true });
  }
  return out;
}

function arc(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const p = (r: number, a: number) => `${cx + r * Math.sin(a)} ${cy - r * Math.cos(a)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${p(r1, a0)} A ${r1} ${r1} 0 ${large} 1 ${p(r1, a1)} L ${p(r0, a1)} A ${r0} ${r0} 0 ${large} 0 ${p(r0, a0)} Z`;
}

const color = (i: number, other?: boolean) => (other ? "var(--series-other)" : `var(--series-${i + 1})`);

/** Donut of portfolio weights with a legend that doubles as the data table. */
export function Pie({ rows, title }: { rows: Slice[]; title: string }) {
  const slices = foldSlices(rows);
  const [hover, setHover] = useState<string | null>(null);
  const total = slices.reduce((s, r) => s + r.valueSgd, 0);
  const active = slices.find((s) => s.key === hover);
  const size = 200;
  const c = size / 2;
  let a = 0;
  if (!slices.length) return <div className="empty">Nothing to show yet.</div>;
  return (
    <div className="pie">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${title}: ${slices.map((s) => `${s.label ?? s.key} ${pct(s.pct, 0)}`).join(", ")}`}>
        {slices.length === 1 ? (
          <circle cx={c} cy={c} r={78} fill="none" stroke={color(0)} strokeWidth={36} />
        ) : (
          slices.map((s, i) => {
            const a0 = a;
            a += s.pct * 2 * Math.PI;
            return (
              <path
                key={s.key}
                d={arc(c, c, 60, hover === s.key ? 100 : 96, a0, a)}
                fill={color(i, s.other)}
                stroke="var(--panel)"
                strokeWidth={2}
                opacity={hover && hover !== s.key ? 0.45 : 1}
                onMouseEnter={() => setHover(s.key)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(hover === s.key ? null : s.key)}
              />
            );
          })
        )}
        <text x={c} y={c - 2} textAnchor="middle" className="pie-big">{active ? pct(active.pct, 1) : `S$${money(total, undefined, 0)}`}</text>
        <text x={c} y={c + 16} textAnchor="middle" className="pie-small">{active ? (active.label ?? active.key) : "total"}</text>
      </svg>
      <ul className="pie-legend">
        {slices.map((s, i) => (
          <li key={s.key} className={hover === s.key ? "on" : ""} onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}>
            <i style={{ background: color(i, s.other) }} />
            <span className="name">{s.label ?? s.key}</span>
            <span className="num small muted">S${money(s.valueSgd, undefined, 0)}</span>
            <span className="num">{pct(s.pct, 1)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
