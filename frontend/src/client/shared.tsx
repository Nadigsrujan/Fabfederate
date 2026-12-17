import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { statusColor, statusLabel } from "@/portal/api";
import type { MachineInsight, PortalMeta, SectorId, Status, Upload } from "@/portal/types";

export const ORG_KEY = "ff.client.org";
export const rememberOrg = (id: string | null) => { try { if (id) localStorage.setItem(ORG_KEY, id); else localStorage.removeItem(ORG_KEY); } catch { /* private mode */ } };
export const storedOrg = () => { try { return localStorage.getItem(ORG_KEY); } catch { return null; } };
export const go = (hash: string) => { window.location.hash = hash; };
export const orgHref = (orgId: string, ...rest: string[]) => `#/client/${[orgId, ...rest].map(encodeURIComponent).join("/")}`;

export const URGENCY: Record<Status, number> = { critical: 0, replace_soon: 1, watch: 2, no_data: 3, healthy: 4 };
export const byUrgency = (a: MachineInsight, b: MachineInsight) =>
  URGENCY[a.status] - URGENCY[b.status] || (a.minutes_to_limit ?? Infinity) - (b.minutes_to_limit ?? Infinity);
export const needsAction = (status: Status) => status === "critical" || status === "replace_soon";

const num = (v: number) => String(v < 10 ? Math.round(v * 10) / 10 : Math.round(v));
/** Plain-language "time left": cutting minutes, then hours, then shifts. */
export function timeLeft(minutes: number | null | undefined, shiftHours = 8): string {
  if (minutes == null || !Number.isFinite(minutes)) return "Not known yet";
  if (minutes <= 0) return "Limit reached";
  if (minutes < 60) return `about ${Math.max(1, Math.round(minutes))} cutting min`;
  const hours = minutes / 60;
  if (hours < shiftHours) return `about ${num(hours)} cutting hours`;
  const shifts = hours / shiftHours;
  return `about ${num(shifts)} shifts`;
}

export const mm = (value: number | null | undefined, digits = 3) => value == null ? "—" : `${value.toFixed(digits)} mm`;
export const pct = (value: number | null | undefined) => value == null ? "—" : `${Math.round(value * 100)}%`;
export const dateTime = (iso: string | null | undefined) => !iso ? "—" :
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;

export function uploadStatus(upload: Upload): string {
  if (upload.status === "contributed") return upload.round_id ? `Used in training round ${upload.round_id}` : "Used in training";
  if (upload.status === "queued") return "Queued for next training";
  return "In your vault";
}
export const sourceLabel = (source: string) => source === "csv" ? "CSV upload" : source === "sensor_stream" ? "Live sensor feed" : source;

/** Turn a local datetime-local value into ISO, and back. */
export const toLocalInput = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};
export const roundUp15 = (date: Date) => { const d = new Date(date); d.setSeconds(0, 0); d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15); return d; };

/** Suggested time for a tool change: before the tool reaches its limit (cutting minutes treated as clock minutes = cautious). */
export function suggestedChange(insight: MachineInsight): Date {
  const minutes = insight.status === "critical" ? 15 : Math.min(Math.max((insight.minutes_to_limit ?? 60) * 0.8, 15), 24 * 60);
  return roundUp15(new Date(Date.now() + minutes * 60000));
}

export function SectorChip({ sector, meta, small }: { sector: SectorId; meta?: PortalMeta | null; small?: boolean }) {
  const info = meta?.sectors[sector];
  return <span className={`c-chip${small ? " small" : ""}`} style={{ "--chip": info?.color ?? "var(--sage)" } as CSSProperties}>
    <i aria-hidden="true" />{info?.label ?? sector.replace("_", " ")}
  </span>;
}

export function StatusPill({ status }: { status: Status }) {
  return <span className="c-status" style={{ "--tone": statusColor[status] } as CSSProperties}><i aria-hidden="true" />{statusLabel[status]}</span>;
}

/** Ring showing remaining tool health (1 = fresh insert). */
export function HealthRing({ health, status, size = 64 }: { health: number | null; status: Status; size?: number }) {
  const r = 26; const c = 2 * Math.PI * r; const value = health == null ? 0 : Math.max(0, Math.min(1, health));
  return <svg className="c-ring" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={health == null ? "Tool health not known yet" : `Tool health ${Math.round(value * 100)} percent`}>
    <circle cx="32" cy="32" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
    <circle cx="32" cy="32" r={r} fill="none" stroke={statusColor[status]} strokeWidth="6" strokeLinecap="butt"
      strokeDasharray={`${c * value} ${c}`} transform="rotate(-90 32 32)" />
    <text x="32" y="36" textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--foreground)">{health == null ? "–" : `${Math.round(value * 100)}%`}</text>
  </svg>;
}

/** Wear vs limit bar. */
export function WearBar({ wear, limit, status }: { wear: number | null; limit: number; status: Status }) {
  const share = wear == null ? 0 : Math.min(1, wear / limit);
  return <div className="c-wearbar" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={wear ?? 0} aria-label="Wear compared with your limit">
    <span style={{ width: `${share * 100}%`, background: statusColor[status] }} />
  </div>;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="c-state" role="status"><Loader2 className="c-spin" size={20} /> {label}</div>;
}

export function ErrorState({ message, onRetry, children }: { message: string; onRetry?: () => void; children?: ReactNode }) {
  const offline = /fetch|network|Failed|502|503|504/i.test(message);
  return <div className="c-state error" role="alert">
    <AlertTriangle size={22} />
    <div>
      <strong>{offline ? "Can't reach the FabFederate hub" : "Something went wrong"}</strong>
      <p>{offline ? "Check that the hub computer is on and that this device is on the same Wi-Fi, then try again." : message}</p>
      <div className="c-row">{onRetry && <button type="button" className="c-btn" onClick={onRetry}><RefreshCw size={15} /> Try again</button>}{children}</div>
    </div>
  </div>;
}

/** Inline result message for buttons; announced to screen readers. */
export type Note = { tone: "ok" | "error"; text: string } | null;
export function NoteLine({ note }: { note: Note }) {
  return <p className={`c-note ${note?.tone ?? ""}`} role="status" aria-live="polite">{note?.text ?? ""}</p>;
}

/** Run an async action with busy + note state. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const run = useCallback(async (key: string, action: () => Promise<string | void>) => {
    setBusy(key); setNote(null);
    try { const text = await action(); if (text) setNote({ tone: "ok", text }); return true; }
    catch (reason) { setNote({ tone: "error", text: reason instanceof Error ? reason.message : String(reason) }); return false; }
    finally { setBusy(null); }
  }, []);
  return { busy, note, setNote, run };
}

/** Fetch with refresh every `interval` ms, paused while the tab is hidden. */
export function usePolling<T>(load: () => Promise<T>, deps: unknown[], interval = 15000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const loader = useRef(load); loader.current = load;
  const live = useRef(0);
  const reload = useCallback(async () => {
    const ticket = live.current;
    try { const value = await loader.current(); if (ticket === live.current) { setData(value); setError(""); } }
    catch (reason) { if (ticket === live.current) setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { if (ticket === live.current) setLoading(false); }
  }, []);
  useEffect(() => {
    live.current += 1; setData(null); setLoading(true); setError("");
    void reload();
    let timer = 0;
    const start = () => { window.clearInterval(timer); timer = window.setInterval(() => { if (!document.hidden) void reload(); }, interval); };
    const onVisible = () => { if (!document.hidden) { void reload(); start(); } else window.clearInterval(timer); };
    start(); document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, loading, reload };
}

export function PageIntro({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return <header className="c-intro">
    <div><h1>{title}</h1><p>{children}</p></div>
    {actions && <div className="c-intro-actions">{actions}</div>}
  </header>;
}
