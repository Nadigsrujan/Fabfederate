import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CircleHelp, LoaderCircle, RotateCcw } from "lucide-react";
import { TitleBlock } from "@/portal/drawing";
import type { PortalMeta, SectorId } from "@/portal/types";

/* ---------------------------------------------------------------- data loading */

export interface Load<T> { data: T | null; error: string | null; loading: boolean; reload: () => void }

/** Runs `fetcher` on mount and whenever `deps` change; keeps old data visible while reloading. */
export function useLoad<T>(fetcher: () => Promise<T>, deps: unknown[] = []): Load<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const latest = useRef(fetcher);
  latest.current = fetcher;
  useEffect(() => {
    let live = true;
    setLoading(true);
    latest.current()
      .then((value) => { if (live) { setData(value); setError(null); } })
      .catch((reason: unknown) => { if (live) setError(friendlyError(reason)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);
  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { data, error, loading, reload };
}

export function friendlyError(reason: unknown): string {
  const text = reason instanceof Error ? reason.message : String(reason);
  if (/failed to fetch|networkerror|load failed|request failed \(50[234]\)/i.test(text))
    return "The FabFederate hub is not answering. Check that the hub is running, then try again.";
  return text;
}

/** Shows a spinner, a friendly error with retry, or the children once data exists. */
export function LoadGate<T>({ load, label, children }: { load: Load<T>; label: string; children: (data: T) => ReactNode }) {
  if (load.data !== null) return <>{children(load.data)}</>;
  if (load.error) return <ErrorBox message={load.error} onRetry={load.reload} />;
  return <div className="st-loading" role="status"><LoaderCircle className="spin" size={18} /> Loading {label}…</div>;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="st-error" role="alert">
    <AlertTriangle size={18} />
    <div><strong>Something went wrong</strong><p>{message}</p></div>
    {onRetry && <button type="button" className="button button-outline button-sm" onClick={onRetry}><RotateCcw size={14} /> Try again</button>}
  </div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="st-empty">{children}</p>;
}

/* ---------------------------------------------------------------- layout */

export function PageHeading({ title, lede, actions }: { title: string; lede: string; actions?: ReactNode }) {
  return <header className="st-page-heading">
    <div className="st-page-text"><h1>{title}</h1><p>{lede}</p>{actions && <div className="st-page-actions">{actions}</div>}</div>
    <TitleBlock />
  </header>;
}

export function Panel({ title, lede, children, aside, className = "" }: { title: string; lede?: string; children: ReactNode; aside?: ReactNode; className?: string }) {
  const id = useId();
  return <section className={`st-panel ${className}`} aria-labelledby={id}>
    <div className="st-panel-head">
      <div><h2 id={id}>{title}</h2>{lede && <p>{lede}</p>}</div>
      {aside}
    </div>
    {children}
  </section>;
}

/** Small "?" button that reveals a plain-language explanation on hover or keyboard focus. */
export function Hint({ text, label = "What does this mean?" }: { text: string; label?: string }) {
  const id = useId();
  return <span className="st-hint">
    <button type="button" aria-label={label} aria-describedby={id}><CircleHelp size={14} /></button>
    <span role="tooltip" id={id}>{text}</span>
  </span>;
}

/** Two-step button: first click asks, second click acts. No modal needed. */
export function ConfirmButton({ children, confirmText, onConfirm, className = "button button-outline button-sm", disabled }: {
  children: ReactNode; confirmText: string; onConfirm: () => void; className?: string; disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={className} disabled={disabled} onClick={() => setAsking(true)}>{children}</button>;
  return <span className="st-confirm" role="group" aria-label={confirmText}>
    <span>{confirmText}</span>
    <button type="button" className="button button-primary button-sm" onClick={() => { setAsking(false); onConfirm(); }}>Yes</button>
    <button type="button" className="button button-ghost button-sm" onClick={() => setAsking(false)}>Cancel</button>
  </span>;
}

/* ---------------------------------------------------------------- domain bits */

export const sectorFallback: Record<SectorId, { label: string; color: string }> = {
  medical: { label: "Medical devices", color: "#3a4350" }, aerospace: { label: "Aerospace", color: "#3a4350" },
  automotive: { label: "Automotive", color: "#3a4350" }, mould_die: { label: "Mould and die", color: "#3a4350" },
  energy: { label: "Energy and heavy equipment", color: "#3a4350" }, industrial: { label: "General industrial", color: "#3a4350" },
};

export function SectorChip({ sector, meta }: { sector: SectorId; meta?: PortalMeta | null }) {
  const info = meta?.sectors[sector] ?? sectorFallback[sector] ?? { label: sector, color: "var(--neutral-trace)" };
  return <span className="st-sector" style={{ ["--sector" as string]: info.color }}>
    <i aria-hidden="true" />{info.label}
  </span>;
}

export function Meter({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const tone = pct >= 75 ? "var(--sage)" : pct >= 45 ? "var(--amber)" : "var(--amber)";
  return <span className="st-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
    <span className="st-meter-track"><span style={{ width: `${pct}%`, background: tone }} /></span>
    <b>{pct}%</b>
  </span>;
}

export const mm = (value: number | null | undefined, digits = 3) =>
  value === null || value === undefined || Number.isNaN(value) ? "—" : `${value.toFixed(digits)} mm`;
export const num = (value: number | null | undefined) => (value ?? 0).toLocaleString("en-IN");
export const kb = (bytes: number | null | undefined) =>
  !bytes ? "0 KB" : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
export const dateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export const algorithmLabel = (algorithm: string) => algorithm === "fedprox" ? "FedProx" : "FedAvg";

/** Percent change from before to after, positive = better (error went down). */
export function improvement(before: number | null | undefined, after: number | null | undefined): number | null {
  if (before === null || before === undefined || after === null || after === undefined || before <= 0) return null;
  return (before - after) / before;
}
