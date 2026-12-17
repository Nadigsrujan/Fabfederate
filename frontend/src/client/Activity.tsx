import { useState } from "react";
import { BarChart3, CalendarClock, CircleDot, Cpu, Gauge, LogIn, Pause, Play, RefreshCw, Rocket, Send, Settings2, Upload, Wrench, type LucideIcon } from "lucide-react";
import { portalApi, timeAgo } from "@/portal/api";
import type { LedgerEvent } from "@/portal/types";
import { useClient } from "./ClientApp";
import { ErrorState, Loading, PageIntro, dateTime, usePolling } from "./shared";

/** Plain title + icon for each ledger stage. */
const STAGES: Record<string, [string, LucideIcon]> = {
  joined: ["You joined FabFederate", LogIn],
  policy: ["Sharing settings changed", Settings2],
  machine_added: ["Machine added", Cpu],
  upload: ["Readings saved in your vault", Upload],
  scored: ["Tool health checked on your premises", Gauge],
  tool_change: ["Tool changed", Wrench],
  maintenance: ["Tool change planned", CalendarClock],
  synced: ["Data offered for training (rows stayed here)", RefreshCw],
  stats_shared: ["Summary numbers shared", BarChart3],
  update_sent: ["Learning sent to FabFederate (no raw data)", Send],
  paused: ["Sharing paused", Pause],
  resumed: ["Sharing resumed", Play],
  member_skipped: ["Skipped in a training round", CircleDot],
  deployed: ["New shared model arrived", Rocket],
};

const FILTERS = [
  { id: "all", label: "Everything" },
  { id: "data", label: "My data", stages: ["upload", "synced", "stats_shared", "update_sent", "paused", "resumed", "member_skipped"] },
  { id: "shop", label: "Shop floor", stages: ["machine_added", "tool_change", "maintenance", "scored"] },
] as const;

export function ActivityPage() {
  const { orgId } = useClient();
  const { data, error, loading, reload } = usePolling(() => portalApi.activity(orgId, 120), [orgId]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const active = FILTERS.find((f) => f.id === filter);
  const events = (data ?? []).filter((e) => !active || !("stages" in active) || (active.stages as readonly string[]).includes(e.stage));

  return <>
    <PageIntro title="Activity">Everything that happened to your data, newest first. Use it to show an auditor exactly what left your factory — and what didn't.</PageIntro>
    <div className="c-segmented" role="group" aria-label="Filter activity">
      {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={filter === f.id} className={filter === f.id ? "on" : ""} onClick={() => setFilter(f.id)}>{f.label}</button>)}
    </div>
    {loading && !data ? <Loading label="Loading activity…" /> : error && !data ? <ErrorState message={error} onRetry={reload} />
      : events.length === 0 ? <p className="c-empty">Nothing here yet.</p>
      : <ol className="c-timeline">{events.map((e) => <Item key={e.id} event={e} />)}</ol>}
  </>;
}

function Item({ event }: { event: LedgerEvent }) {
  const [title, Icon] = STAGES[event.stage] ?? [event.stage.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), CircleDot];
  return <li className={`c-event ${event.actor}`}>
    <span className="c-event-icon" aria-hidden="true"><Icon size={16} /></span>
    <div>
      <strong>{title}</strong>
      <p>{event.message}</p>
      <small className="c-muted"><time dateTime={event.at} title={dateTime(event.at)}>{timeAgo(event.at)}</time> · {event.actor === "client" ? "in your factory" : event.actor === "scheduler" ? "automatic schedule" : "FabFederate"}</small>
    </div>
  </li>;
}
