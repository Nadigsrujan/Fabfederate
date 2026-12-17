import { createContext, useContext, useId, type ReactNode } from "react";
import { statusColor } from "@/portal/api";

/* Shared pieces of the "engineering drawing sheet" look: a title block and a wear dimension. */

export type TitleRow = { label: string; value: ReactNode };
const TitleCtx = createContext<TitleRow[] | null>(null);
export const TitleBlockProvider = ({ rows, children }: { rows: TitleRow[]; children: ReactNode }) =>
  <TitleCtx.Provider value={rows}>{children}</TitleCtx.Provider>;

/** Drawing title block: small labelled fields in a ruled grid. Renders the rows from the nearest provider. */
export function TitleBlock({ rows }: { rows?: TitleRow[] }) {
  const context = useContext(TitleCtx);
  const items = rows ?? context;
  if (!items?.length) return null;
  return <dl className="title-block">
    {items.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
  </dl>;
}

/**
 * Tool wear drawn as a dimensioned callout: arrows from zero to the current wear,
 * a filled stock bar, and an extension line at the sector's wear limit.
 */
export function WearDimension({ wear, limit, status }: { wear: number | null; limit: number; status: string }) {
  const marker = `dim${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const x0 = 10, span = 300;
  const max = Math.max(limit, wear ?? 0) * 1.12 || 1;
  const at = (value: number) => x0 + span * Math.min(value, max) / max;
  const xw = wear == null ? null : at(wear);
  const xl = at(limit);
  const tone = statusColor[status] ?? "var(--foreground)";
  const label = wear == null ? `No wear reading yet. Limit ${limit} mm` : `Wear ${wear.toFixed(3)} mm of a ${limit} mm limit`;
  return <svg className="wear-dim" viewBox="0 0 320 62" role="img" aria-label={label}>
    <defs>
      <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 1.5 10 5 0 8.5Z" fill="var(--foreground)" />
      </marker>
    </defs>
    <rect x={x0} y="46" width={span} height="9" fill="var(--muted)" />
    {xw != null && <rect x={x0} y="46" width={Math.max(0, xw - x0)} height="9" fill={tone} />}
    <line className="wear-dim-ext" x1={x0} y1="20" x2={x0} y2="58" />
    {xw != null && <line className="wear-dim-ext" x1={xw} y1="20" x2={xw} y2="58" />}
    <line className="wear-dim-limit" x1={xl} y1="2" x2={xl} y2="60" />
    <text className="wear-dim-limit-text" x={xl - 4} y="11" textAnchor="end">limit {limit} mm</text>
    {xw != null && xw - x0 > 14 && <line className="wear-dim-line" x1={x0 + 1} y1="30" x2={xw - 1} y2="30" markerStart={`url(#${marker})`} markerEnd={`url(#${marker})`} />}
    <text className="wear-dim-text" x={xw == null ? x0 + 4 : Math.max(x0 + 30, (x0 + xw) / 2)} y="25" textAnchor={xw == null ? "start" : "middle"}>
      {wear == null ? "no reading yet" : `${wear.toFixed(3)} mm`}
    </text>
  </svg>;
}
