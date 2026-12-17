import { useMemo, useState } from "react";
import { CirclePause, Clock4, MapPin, ShieldCheck } from "lucide-react";
import { portalApi, statusColor, statusLabel, timeAgo } from "@/portal/api";
import type { MemberRow, SectorId, Status } from "@/portal/types";
import type { StudioPageProps } from "./StudioApp";
import { Empty, Hint, LoadGate, Meter, PageHeading, SectorChip, num, useLoad } from "./ui";

const QUALITY_HINT = "Data quality (0–100%) mixes two things: how many readings have a real wear measurement (60%) and how recently the member uploaded (40%). Low quality means the member's data helps the shared model less.";
const STATUSES: Status[] = ["critical", "replace_soon", "watch", "healthy", "no_data"];

export function MembersPage({ meta, version }: StudioPageProps) {
  const load = useLoad(() => portalApi.overview(), [version]);
  const [sector, setSector] = useState<SectorId | "all">("all");
  return <>
    <PageHeading title="Member companies"
      lede="Every company sharing in the federation, what sector they are in, how much data they hold and when they next share model updates." />
    <p className="st-privacy"><ShieldCheck size={16} /> Studio never sees a member's raw readings — only these counts.</p>
    <LoadGate load={load} label="members">{(data) => {
      const sectors = [...new Set(data.members.map((m) => m.sector))];
      const shown = data.members.filter((m) => sector === "all" || m.sector === sector);
      return <>
        {sectors.length > 1 && <div className="st-filter" role="group" aria-label="Filter by sector">
          <button type="button" aria-pressed={sector === "all"} onClick={() => setSector("all")}>All ({data.members.length})</button>
          {sectors.map((id) => <button type="button" key={id} aria-pressed={sector === id} onClick={() => setSector(id)}>
            {meta?.sectors[id]?.label ?? data.sectors[id]?.label ?? id}
          </button>)}
        </div>}
        {shown.length === 0 ? <Empty>No members yet. Companies join from the client portal on their own laptop.</Empty> :
          <ul className="st-members">{shown.map((member) => <MemberCard key={member.id} member={member} schedules={meta?.schedules} />)}</ul>}
      </>;
    }}</LoadGate>
  </>;
}

function MemberCard({ member, schedules }: { member: MemberRow; schedules?: Record<string, string> }) {
  const counts = useMemo(() => STATUSES.filter((s) => member.status_counts[s] > 0), [member.status_counts]);
  return <li className={`st-member${member.paused ? " is-paused" : ""}`}>
    <div className="st-member-id">
      <h2>{member.name}</h2>
      <div className="st-member-tags">
        <SectorChip sector={member.sector} />
        {member.site && <span className="st-muted"><MapPin size={13} /> {member.site}</span>}
      </div>
      {member.paused && <p className="st-flag st-flag-paused"><CirclePause size={14} /> Sharing paused by member — skipped in training rounds</p>}
      {member.overdue && !member.paused && <p className="st-flag st-flag-late"><Clock4 size={14} /> Sync overdue — the scheduled share did not happen</p>}
    </div>

    <dl className="st-member-stats">
      <div><dt>Machines</dt><dd>{member.machines}</dd></div>
      <div><dt>Readings in vault</dt><dd>{num(member.readings)}</dd></div>
      <div><dt>Measured</dt><dd>{num(member.labelled)}</dd></div>
      <div><dt>Ready for next round</dt><dd>{member.queued} {member.queued === 1 ? "batch" : "batches"}</dd></div>
    </dl>

    <dl className="st-member-sync">
      <div><dt>Shares</dt><dd>{schedules?.[member.schedule] ?? member.schedule}</dd></div>
      <div><dt>Last shared</dt><dd>{timeAgo(member.last_sync_at)}</dd></div>
      <div><dt>Next share</dt><dd>{member.schedule === "manual" ? "when they press Sync" : timeAgo(member.next_sync_at)}</dd></div>
      <div><dt>Data quality <Hint text={QUALITY_HINT} label="What is data quality?" /></dt><dd><Meter value={member.quality} label={`Data quality for ${member.name}`} /></dd></div>
    </dl>

    <div className="st-member-health" aria-label="Machine health">
      {counts.length === 0 ? <span className="st-muted">No machines yet</span> : counts.map((s) =>
        <span key={s} className="st-status" style={{ ["--status" as string]: statusColor[s] }}>{member.status_counts[s]} {statusLabel[s].toLowerCase()}</span>)}
    </div>
  </li>;
}
