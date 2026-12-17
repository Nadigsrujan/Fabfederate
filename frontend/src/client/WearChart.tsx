import type { MachineInsight } from "@/portal/types";

const W = 640, H = 260, L = 46, R = 14, T = 14, B = 34;

/** Wear over cutting time: estimated line, measured dots, limit line, dashed projection. Hand-rolled responsive SVG. */
export function WearChart({ insight }: { insight: MachineInsight }) {
  const series = insight.series;
  if (series.length < 2) return <div className="c-chart-empty">Not enough readings for a chart yet. Upload a CSV or stream a sensor batch.</div>;
  const lastT = series[series.length - 1].t;
  const projection = insight.projection ?? [];
  // Keep the projection readable: show at most 3x the observed span; beyond that, clip and label.
  const projEnd = projection.length ? projection[projection.length - 1].t : lastT;
  const maxT = Math.max(lastT, Math.min(projEnd, Math.max(lastT * 3, lastT + 30)));
  const clipped = projEnd > maxT;
  const wearValues = [...series.map((p) => p.wear), ...series.map((p) => p.measured ?? 0), insight.limit_mm];
  const maxW = Math.max(...wearValues) * 1.12;
  const x = (t: number) => L + (t / (maxT || 1)) * (W - L - R);
  const y = (w: number) => T + (1 - w / maxW) * (H - T - B);
  const line = series.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.wear).toFixed(1)}`).join(" ");
  const area = `${line} L${x(lastT).toFixed(1)},${y(0)} L${x(series[0].t).toFixed(1)},${y(0)} Z`;
  let proj = "";
  if (projection.length >= 2) {
    const [a, b] = [projection[0], projection[projection.length - 1]];
    const endT = Math.min(b.t, maxT); const endW = a.wear + (b.wear - a.wear) * ((endT - a.t) / ((b.t - a.t) || 1));
    proj = `M${x(a.t).toFixed(1)},${y(a.wear).toFixed(1)} L${x(endT).toFixed(1)},${y(endW).toFixed(1)}`;
  }
  const yTicks = [0, maxW / 3, (2 * maxW) / 3].map((v) => Number(v.toFixed(3)));
  const xTicks = [0, maxT / 4, maxT / 2, (3 * maxT) / 4, maxT];
  const measured = series.filter((p) => p.measured != null);

  return <figure className="c-chart">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Wear chart: now ${insight.current_wear_mm?.toFixed(3) ?? "unknown"} mm, limit ${insight.limit_mm} mm`}>
      <defs><linearGradient id="c-wear-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--primary)" stopOpacity=".22" /><stop offset="1" stopColor="var(--primary)" stopOpacity="0" /></linearGradient></defs>
      {yTicks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth="1" />
        <text x={L - 6} y={y(v) + 4} textAnchor="end" className="c-axis">{v.toFixed(2)}</text></g>)}
      {xTicks.map((v) => <text key={v} x={x(v)} y={H - 12} textAnchor="middle" className="c-axis">{Math.round(v)}</text>)}
      <text x={W - R} y={H - 1} textAnchor="end" className="c-axis">cutting minutes</text>
      <path d={area} fill="url(#c-wear-fill)" />
      <line x1={L} x2={W - R} y1={y(insight.limit_mm)} y2={y(insight.limit_mm)} stroke="var(--danger)" strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
      <text x={W - R - 4} y={y(insight.limit_mm) - 6} textAnchor="end" className="c-axis danger">limit {insight.limit_mm} mm</text>
      {proj && <path d={proj} fill="none" stroke="var(--amber)" strokeWidth="2" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />}
      <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {measured.map((p) => <circle key={p.t} cx={x(p.t)} cy={y(p.measured!)} r="3.5" fill="var(--sage)" stroke="var(--card)" strokeWidth="1" />)}
    </svg>
    <figcaption className="c-legend">
      <span><i className="sw line" /> Estimated wear</span>
      {measured.length > 0 && <span><i className="sw dot" /> Measured under microscope</span>}
      <span><i className="sw limit" /> Your limit</span>
      {proj && <span><i className="sw proj" /> Where it's heading{clipped ? " (limit is further out)" : ""}</span>}
    </figcaption>
  </figure>;
}
