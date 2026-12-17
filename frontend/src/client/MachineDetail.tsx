import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { AlertTriangle, ArrowLeft, CalendarPlus, Download, FileUp, Radio, Wrench } from "lucide-react";
import { portalApi, timeAgo } from "@/portal/api";
import { useClient } from "./ClientApp";
import { WearChart } from "./WearChart";
import { TitleBlock } from "@/portal/drawing";
import { ErrorState, HealthRing, Loading, NoteLine, StatusPill, WearBar, dateTime, mm, orgHref, sourceLabel, suggestedChange, timeLeft, toLocalInput, uploadStatus, useAction, usePolling } from "./shared";

const MAX_BYTES = 5_000_000;

export function MachineDetail({ machineId }: { machineId: string }) {
  const { orgId, summary, reload: reloadFleet } = useClient();
  const { data: m, error, loading, reload } = usePolling(() => portalApi.machine(orgId, machineId, 200), [orgId, machineId]);
  const { busy, note, setNote, run } = useAction();
  const [planOpen, setPlanOpen] = useState(false);
  const [confirmChange, setConfirmChange] = useState(false);
  const refreshAll = async () => { await Promise.all([reload(), reloadFleet()]); };

  const back = <a className="c-back" href={orgHref(orgId)}><ArrowLeft size={16} /> All machines</a>;
  if (loading && !m) return <>{back}<Loading label="Loading machine…" /></>;
  if (!m) return <>{back}<ErrorState message={/not found/i.test(error) ? "This machine no longer exists." : error} onRetry={reload} /></>;

  const remaining = m.machine.demo_remaining ?? 0;
  const planned = summary.maintenance.filter((p) => p.machine_id === machineId && p.status === "planned");
  const sectorNote = m.machine.sector ? " (set for this machine)" : "";

  return <>
    {back}
    <header className="c-detail-head">
      <div><h1>{m.machine_name}</h1><p className="c-muted">{[m.machine.machine_type, m.machine.material, m.machine.tool].filter(Boolean).join(" · ") || "Machine details not set"}</p></div>
      <div className="c-detail-side"><StatusPill status={m.status} /><TitleBlock /></div>
    </header>
    <p className="c-lede">See how worn the cutting tool is, where it is heading, and what to do next.</p>

    <section className="c-card c-reco" aria-label="Recommendation">
      <HealthRing health={m.health} status={m.status} size={84} />
      <div>
        <h2>{m.headline}</h2>
        <p>{m.recommendation}</p>
        {planned.length > 0 && <p className="c-muted">Tool change planned for {dateTime(planned[0].planned_for)}.</p>}
        <WearBar wear={m.current_wear_mm} limit={m.limit_mm} status={m.status} />
      </div>
    </section>

    {m.signals.length > 0 && <ul className="c-signals" aria-label="Warnings">{m.signals.map((s, i) => <li key={i}><AlertTriangle size={16} /> {s.message}</li>)}</ul>}

    <dl className="c-stats">
      <div><dt>Wear now</dt><dd>{mm(m.current_wear_mm)}</dd></div>
      <div><dt>Your limit{sectorNote}</dt><dd>{m.limit_mm} mm</dd></div>
      <div><dt>Wear speed</dt><dd>{m.wear_rate_mm_per_hour == null ? "—" : `${m.wear_rate_mm_per_hour.toFixed(3)} mm per cutting hour`}</dd></div>
      <div><dt>Time to limit</dt><dd>{timeLeft(m.minutes_to_limit, m.machine.shift_hours)}</dd></div>
      <div><dt>Readings</dt><dd>{m.readings.toLocaleString()}</dd><small className="c-muted">{m.measured_points} measured · last {timeAgo(m.last_reading_at)}</small></div>
    </dl>

    <section className="c-card"><h2 className="c-h2">Wear over time</h2><WearChart insight={m} /></section>

    <section className="c-card" aria-label="Actions">
      <h2 className="c-h2">Send readings and record work</h2>
      <div className="c-actions">
        <div className="c-action">
          <button type="button" className="c-btn primary" disabled={!!busy || !m.machine.demo_source || remaining <= 0}
            onClick={() => run("stream", async () => { const u = await portalApi.streamBatch(orgId, machineId); await refreshAll(); return `${u.rows} new readings saved in your vault and checked.`; })}>
            <Radio size={16} /> {busy === "stream" ? "Receiving…" : "Stream next sensor batch"}</button>
          <small className="c-muted">{!m.machine.demo_source ? "No live sensor connected to this machine — use CSV upload." : remaining <= 0 ? "The demo sensor feed has no more readings." : `Live sensor feed (demo): ${remaining.toLocaleString()} readings left.`}</small>
        </div>
        <div className="c-action">
          <button type="button" className="c-btn" onClick={() => { setPlanOpen(!planOpen); setConfirmChange(false); }} aria-expanded={planOpen}><CalendarPlus size={16} /> Plan tool change</button>
          <small className="c-muted">Pick a time; it shows up in the Plan tab for the shift team.</small>
        </div>
        <div className="c-action">
          {confirmChange ? <div className="c-confirm" role="group" aria-label="Confirm tool change">
            <span>New insert fitted? This restarts the wear curve.</span>
            <button type="button" className="c-btn primary small" disabled={!!busy} onClick={() => run("change", async () => { await portalApi.toolChange(orgId, machineId); setConfirmChange(false); await refreshAll(); return "Recorded. Wear restarted from a fresh insert."; })}>Yes, tool changed</button>
            <button type="button" className="c-btn small" onClick={() => setConfirmChange(false)}>Cancel</button>
          </div> : <button type="button" className="c-btn" onClick={() => { setConfirmChange(true); setPlanOpen(false); }}><Wrench size={16} /> Tool changed</button>}
          <small className="c-muted">Press after fitting a new insert.</small>
        </div>
      </div>
      {planOpen && <PlanForm machineId={machineId} suggested={suggestedChange(m)} onDone={async (text) => { setPlanOpen(false); await refreshAll(); setNote({ tone: "ok", text }); }} />}
      <NoteLine note={note} />
      <CsvUpload machineId={machineId} onUploaded={refreshAll} />
    </section>

    <section className="c-card">
      <h2 className="c-h2">Upload history</h2>
      <p className="c-muted">Every batch stays in your vault. Only what the model learned from it is sent for training.</p>
      {!m.uploads?.length ? <p className="c-empty">No readings yet.</p> : <ul className="c-uploads">
        {m.uploads.map((u) => <li key={u.id}>
          <span><strong>{u.rows.toLocaleString()} readings</strong> · {sourceLabel(u.source)}{u.note ? ` · ${u.note}` : ""}<br /><small className="c-muted">{dateTime(u.created_at)} · {u.labelled} measured</small></span>
          <span className={`c-tag ${u.status}`}>{uploadStatus(u)}</span>
        </li>)}
      </ul>}
    </section>
  </>;
}

function PlanForm({ machineId, suggested, onDone }: { machineId: string; suggested: Date; onDone: (text: string) => void }) {
  const { orgId } = useClient();
  const [when, setWhen] = useState(toLocalInput(suggested));
  const [noteText, setNoteText] = useState("");
  const { busy, note, run } = useAction();
  const submit = (e: FormEvent) => { e.preventDefault(); void run("plan", async () => {
    const date = new Date(when); if (Number.isNaN(date.getTime())) throw new Error("Pick a date and time.");
    await portalApi.planMaintenance(orgId, { machine_id: machineId, planned_for: date.toISOString(), note: noteText.trim() || undefined });
    onDone(`Tool change planned for ${dateTime(date.toISOString())}.`);
  }); };
  return <form className="c-plan-form" onSubmit={submit}>
    <label>When<input type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} /></label>
    <label>Note for the shift <span className="c-opt">optional</span><input maxLength={300} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="e.g. Use spare insert from rack B" /></label>
    <button type="submit" className="c-btn primary" disabled={!!busy}>{busy ? "Saving…" : "Save plan"}</button>
    <NoteLine note={note} />
  </form>;
}

function CsvUpload({ machineId, onUploaded }: { machineId: string; onUploaded: () => Promise<void> }) {
  const { orgId } = useClient();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const { busy, note, run } = useAction();
  const send = (file: File | undefined) => { if (!file) return; void run("csv", async () => {
    if (!/\.(csv|txt)$/i.test(file.name)) throw new Error("Please choose a .csv file (Excel: File → Save As → CSV).");
    if (file.size > MAX_BYTES) throw new Error("File is larger than 5 MB. Split it into smaller files, e.g. one per week.");
    const text = await file.text();
    if (!text.trim()) throw new Error("This file is empty.");
    const upload = await portalApi.uploadCsv(orgId, machineId, text, file.name);
    await onUploaded();
    return `${file.name}: ${upload.rows.toLocaleString()} readings saved in your vault (${upload.labelled} with measured wear).`;
  }).finally(() => { if (input.current) input.current.value = ""; }); };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); send(e.dataTransfer.files[0]); };
  return <div className={`c-drop${drag ? " drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
    <FileUp size={22} aria-hidden="true" />
    <div>
      <strong>Upload a CSV of sensor readings</strong>
      <p className="c-muted">Drag a file here or choose one. Columns: force_z, vibration_x, vibration_y, and optionally measured wear in mm.</p>
      <div className="c-row">
        <label className="c-btn primary c-file">{busy ? "Uploading…" : "Choose CSV file"}
          <input ref={input} type="file" accept=".csv,text/csv" disabled={!!busy} onChange={(e) => send(e.target.files?.[0])} /></label>
        <a className="c-btn" href={portalApi.templateUrl} download><Download size={16} /> Template</a>
      </div>
      <NoteLine note={note} />
    </div>
  </div>;
}
