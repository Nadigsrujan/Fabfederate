import { useState, type CSSProperties, type FormEvent } from "react";
import { AlertOctagon, BellOff, ChevronRight, Cpu, Plus, RefreshCw, X } from "lucide-react";
import { portalApi, statusColor, timeAgo } from "@/portal/api";
import type { MachineInsight, SectorId } from "@/portal/types";
import { useClient } from "./ClientApp";
import { HealthRing, NoteLine, PageIntro, StatusPill, WearBar, byUrgency, dateTime, mm, needsAction, orgHref, timeLeft, useAction } from "./shared";

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export function FleetHome() {
  const { summary, orgId } = useClient();
  const [adding, setAdding] = useState(false);
  const machines = [...summary.machines].sort(byUrgency);
  const urgent = machines.filter((m) => needsAction(m.status));
  const watch = summary.status_counts.watch ?? 0;
  const sentence = machines.length === 0 ? "You haven't added any machines yet."
    : urgent.length === 0 ? `All ${machines.length} machine${machines.length === 1 ? "" : "s"} are fine${watch ? `, ${watch} to keep an eye on` : ""}.`
    : `${urgent.length} of ${machines.length} machine${machines.length === 1 ? "" : "s"} need${urgent.length === 1 ? "s" : ""} attention.`;

  return <>
    <PageIntro title={`${greeting()}, ${summary.org.name.split(" ")[0]}`} actions={<button type="button" className="c-btn" onClick={() => setAdding(true)}><Plus size={16} /> Add machine</button>}>
      {sentence} Tool health updates automatically every 15 seconds.
    </PageIntro>
    {urgent.length > 0 && <AlertBanner machines={urgent} />}
    <div className="c-fleet-layout">
      <section aria-label="Machines">
        {machines.length === 0 ? <div className="c-card c-empty-card">
          <Cpu size={28} /><h2>Add your first machine</h2>
          <p>Register a machine, then upload a CSV of its sensor readings or connect its live feed. We'll tell you how worn the tool is.</p>
          <button type="button" className="c-btn primary" onClick={() => setAdding(true)}><Plus size={16} /> Add machine</button>
        </div> : <ul className="c-machines">{machines.map((m) => <li key={m.machine_id}><MachineCard insight={m} orgId={orgId} /></li>)}</ul>}
      </section>
      <aside className="c-fleet-side">
        <SyncCard />
        <div className="c-card c-model-card">
          <h2 className="c-h2">Shared model in use</h2>
          <strong>{summary.deployed_version ? `Version ${summary.deployed_version}` : "Not released yet"}</strong>
          <p className="c-muted">Built by FabFederate from {summary.contributions.length ? `${summary.contributions.length} training round${summary.contributions.length === 1 ? "" : "s"} you joined` : "other members' learning"} — your raw readings never left.</p>
        </div>
      </aside>
    </div>
    {adding && <AddMachine onClose={() => setAdding(false)} />}
  </>;
}

function MachineCard({ insight: m, orgId }: { insight: MachineInsight; orgId: string }) {
  return <a className="c-machine" href={orgHref(orgId, "machine", m.machine_id)} style={{ "--tone": statusColor[m.status] } as CSSProperties}>
    <div className="c-machine-head">
      <div><h2>{m.machine_name}</h2><p className="c-muted">{m.machine.machine_type ?? "Machine"}{m.machine.material ? ` · ${m.machine.material}` : ""}</p></div>
      <StatusPill status={m.status} />
    </div>
    <div className="c-machine-body">
      <HealthRing health={m.health} status={m.status} />
      <div className="c-machine-facts">
        <p className="c-headline">{m.headline}</p>
        <WearBar wear={m.current_wear_mm} limit={m.limit_mm} status={m.status} />
        <dl>
          <div><dt>Wear</dt><dd>{mm(m.current_wear_mm)} <span className="c-muted">/ {m.limit_mm} mm</span></dd></div>
          <div><dt>Time to limit</dt><dd>{timeLeft(m.minutes_to_limit, m.machine.shift_hours)}</dd></div>
        </dl>
      </div>
    </div>
    <p className="c-machine-foot"><span>{m.readings ? `Last reading ${timeAgo(m.last_reading_at)}` : "No readings yet — open to upload"}</span><ChevronRight size={18} aria-hidden="true" /></p>
  </a>;
}

function AlertBanner({ machines }: { machines: MachineInsight[] }) {
  const { orgId, reload } = useClient();
  const { busy, note, run } = useAction();
  const open = machines.filter((m) => !m.acknowledged);
  return <section className={`c-alert${open.length ? "" : " quiet"}`} aria-label="Alerts">
    <AlertOctagon size={22} aria-hidden="true" />
    <div className="c-alert-body">
      <h2>{open.length ? `Change the tool ${open.some((m) => m.status === "critical") ? "now" : "soon"} on ${open.length} machine${open.length === 1 ? "" : "s"}` : "All alerts acknowledged"}</h2>
      <ul>{machines.map((m) => <li key={m.machine_id}>
        <a href={orgHref(orgId, "machine", m.machine_id)}><strong>{m.machine_name}</strong> — {m.headline.toLowerCase()}{(m.minutes_to_limit ?? 0) > 0 ? ` (${timeLeft(m.minutes_to_limit, m.machine.shift_hours)})` : ""}</a>
        {m.acknowledged ? <span className="c-acked"><BellOff size={14} /> Seen — we'll alert again if it gets worse</span>
          : <button type="button" className="c-btn small" disabled={busy === m.machine_id}
              onClick={() => run(m.machine_id, async () => { await portalApi.acknowledge(orgId, m.machine_id, m.status); await reload(); return `Alert for ${m.machine_name} marked as seen.`; })}>
              {busy === m.machine_id ? "Saving…" : "Acknowledge"}</button>}
      </li>)}</ul>
      <NoteLine note={note} />
    </div>
  </section>;
}

/** Sync status: schedule in words, last/next, pending batches, Sync now. */
export function SyncCard() {
  const { summary, orgId, meta, reload } = useClient();
  const { busy, note, run } = useAction();
  const { sync, org } = summary;
  return <div className={`c-card c-sync${sync.overdue ? " overdue" : ""}`}>
    <h2 className="c-h2">Data sync</h2>
    <strong>{org.paused ? "Sharing paused" : meta?.schedules[sync.schedule] ?? sync.schedule}</strong>
    <dl className="c-kv">
      <div><dt>Last sync</dt><dd>{timeAgo(sync.last_sync_at)}</dd></div>
      <div><dt>Next sync</dt><dd>{org.paused ? "Paused" : sync.next_sync_at ? dateTime(sync.next_sync_at) : "When you press Sync now"}</dd></div>
      <div><dt>Waiting to send</dt><dd>{sync.pending_uploads} batch{sync.pending_uploads === 1 ? "" : "es"} ({sync.pending_labelled} measured rows)</dd></div>
    </dl>
    {sync.overdue && <p className="c-warn">Sync is overdue. Press Sync now, or check that this hub stays switched on.</p>}
    {org.paused && <p className="c-muted">Your data will not be used in training until you resume (Data tab).</p>}
    <button type="button" className="c-btn primary" disabled={!!busy || org.paused}
      onClick={() => run("sync", async () => {
        const result = await portalApi.sync(orgId); await reload();
        return result.queued_batches ? `${result.queued_batches} batch${result.queued_batches === 1 ? "" : "es"} queued for the next training round. Raw rows stay here.` : "Nothing new to send — you're up to date.";
      })}><RefreshCw size={16} className={busy ? "c-spin" : ""} /> {busy ? "Syncing…" : "Sync now"}</button>
    <NoteLine note={note} />
  </div>;
}

function AddMachine({ onClose }: { onClose: () => void }) {
  const { orgId, meta, summary, reload } = useClient();
  const [form, setForm] = useState({ name: "", machine_type: "", sector: "" as SectorId | "", material: "", tool: "", shift_hours: 8 });
  const { busy, note, run } = useAction();
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: key === "shift_hours" ? Number(e.target.value) : e.target.value });
  const submit = (event: FormEvent) => { event.preventDefault(); void run("add", async () => {
    await portalApi.addMachine(orgId, { name: form.name.trim(), machine_type: form.machine_type || undefined, sector: form.sector || null,
      material: form.material.trim() || undefined, tool: form.tool.trim() || undefined, shift_hours: form.shift_hours });
    await reload(); onClose();
  }); };
  const companySector = meta?.sectors[summary.org.sector];
  return <div className="c-sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="add-title" onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()}>
    <form className="c-sheet" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
      <div className="c-sheet-head"><h2 id="add-title">Add a machine</h2><button type="button" className="c-icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button></div>
      <label>Machine name<input required minLength={2} maxLength={80} autoFocus value={form.name} onChange={set("name")} placeholder="e.g. VMC bay 2" /></label>
      <label>Machine type<select value={form.machine_type} onChange={set("machine_type")}><option value="">Choose…</option>{meta?.machine_types.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label>Wear limit / sector<select value={form.sector} onChange={set("sector")}>
        <option value="">Same as company ({companySector ? `${companySector.label}, ${companySector.limit_mm} mm` : summary.org.sector})</option>
        {meta && Object.entries(meta.sectors).map(([id, s]) => <option key={id} value={id}>{s.label} — {s.limit_mm} mm</option>)}</select>
        <small className="c-muted">Use this if this machine makes parts for a different industry, e.g. one medical cell in a general job shop.</small></label>
      <div className="c-grid2">
        <label>Material <span className="c-opt">optional</span><input maxLength={60} value={form.material} onChange={set("material")} placeholder="e.g. Ti-6Al-4V" /></label>
        <label>Tool <span className="c-opt">optional</span><input maxLength={60} value={form.tool} onChange={set("tool")} placeholder="e.g. Carbide insert" /></label>
      </div>
      <label>Hours per shift<input type="number" min={1} max={24} step={0.5} value={form.shift_hours} onChange={set("shift_hours")} /></label>
      <NoteLine note={note} />
      <div className="c-row end"><button type="button" className="c-btn" onClick={onClose}>Cancel</button><button type="submit" className="c-btn primary" disabled={!!busy}>{busy ? "Adding…" : "Add machine"}</button></div>
    </form>
  </div>;
}
