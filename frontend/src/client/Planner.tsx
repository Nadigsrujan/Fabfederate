import { useState, type FormEvent } from "react";
import { CalendarCheck, CalendarClock, CheckCircle2, Sparkles } from "lucide-react";
import { portalApi, timeAgo } from "@/portal/api";
import { useClient } from "./ClientApp";
import { NoteLine, PageIntro, StatusPill, byUrgency, dateTime, needsAction, orgHref, roundUp15, suggestedChange, timeLeft, toLocalInput, useAction } from "./shared";

export function Planner() {
  const { orgId, summary, reload } = useClient();
  const { busy, note, run } = useAction();
  const names = Object.fromEntries(summary.machines.map((m) => [m.machine_id, m.machine_name]));
  const planned = summary.maintenance.filter((p) => p.status === "planned").sort((a, b) => a.planned_for.localeCompare(b.planned_for));
  const done = summary.maintenance.filter((p) => p.status === "done").sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? "")).slice(0, 8);
  const plannedIds = new Set(planned.map((p) => p.machine_id));
  const suggestions = summary.machines.filter((m) => needsAction(m.status) && !plannedIds.has(m.machine_id)).sort(byUrgency);

  return <>
    <PageIntro title="Maintenance plan">Tool changes your team has planned, plus ones we suggest from the wear readings. Marking one done restarts that machine's wear curve.</PageIntro>

    {suggestions.length > 0 && <section className="c-card c-suggest" aria-label="Suggested tool changes">
      <h2 className="c-h2"><Sparkles size={18} /> Suggested</h2>
      <ul className="c-plan-list">{suggestions.map((m) => { const when = suggestedChange(m); return <li key={m.machine_id}>
        <span><a href={orgHref(orgId, "machine", m.machine_id)}><strong>{m.machine_name}</strong></a> <StatusPill status={m.status} /><br />
          <small className="c-muted">{timeLeft(m.minutes_to_limit, m.machine.shift_hours)} left · suggest {dateTime(when.toISOString())}</small></span>
        <button type="button" className="c-btn primary small" disabled={!!busy} onClick={() => run(m.machine_id, async () => {
          await portalApi.planMaintenance(orgId, { machine_id: m.machine_id, planned_for: when.toISOString(), note: "Suggested from wear readings" }); await reload();
          return `Planned: ${m.machine_name}, ${dateTime(when.toISOString())}.`; })}>{busy === m.machine_id ? "Planning…" : "Plan it"}</button>
      </li>; })}</ul>
    </section>}

    <div className="c-two">
      <section className="c-card">
        <h2 className="c-h2"><CalendarClock size={18} /> Planned</h2>
        {planned.length === 0 ? <p className="c-empty">Nothing planned. {suggestions.length ? "Use a suggestion above, or add one below." : "All tools look fine for now."}</p>
          : <ul className="c-plan-list">{planned.map((p) => { const late = new Date(p.planned_for).getTime() < Date.now(); return <li key={p.id} className={late ? "late" : ""}>
            <span><strong>{names[p.machine_id] ?? p.machine_id}</strong><br />
              <small className="c-muted">{dateTime(p.planned_for)} ({late ? `was due ${timeAgo(p.planned_for)}` : timeAgo(p.planned_for)}){p.note ? ` · ${p.note}` : ""}</small></span>
            <button type="button" className="c-btn small" disabled={!!busy} onClick={() => run(`done-${p.id}`, async () => {
              await portalApi.maintenanceDone(orgId, p.id); await reload(); return `Done. ${names[p.machine_id] ?? "Machine"} now starts from a fresh tool.`; })}>
              <CheckCircle2 size={15} /> {busy === `done-${p.id}` ? "Saving…" : "Mark done"}</button>
          </li>; })}</ul>}
        <NoteLine note={note} />
        <AddPlan onSaved={reload} />
      </section>
      <section className="c-card">
        <h2 className="c-h2"><CalendarCheck size={18} /> Recently done</h2>
        {done.length === 0 ? <p className="c-empty">No completed tool changes yet.</p>
          : <ul className="c-plan-list">{done.map((p) => <li key={p.id}><span><strong>{names[p.machine_id] ?? p.machine_id}</strong><br /><small className="c-muted">Done {timeAgo(p.done_at)}{p.note ? ` · ${p.note}` : ""}</small></span></li>)}</ul>}
      </section>
    </div>
  </>;
}

function AddPlan({ onSaved }: { onSaved: () => Promise<void> }) {
  const { orgId, summary } = useClient();
  const machines = [...summary.machines].sort(byUrgency);
  const [machineId, setMachineId] = useState("");
  const [when, setWhen] = useState(toLocalInput(roundUp15(new Date(Date.now() + 3600000))));
  const [text, setText] = useState("");
  const { busy, note, run } = useAction();
  if (!machines.length) return null;
  const submit = (e: FormEvent) => { e.preventDefault(); void run("add", async () => {
    const date = new Date(when); if (Number.isNaN(date.getTime())) throw new Error("Pick a date and time.");
    await portalApi.planMaintenance(orgId, { machine_id: machineId || machines[0].machine_id, planned_for: date.toISOString(), note: text.trim() || undefined });
    setText(""); await onSaved(); return "Added to the plan.";
  }); };
  return <form className="c-plan-form" onSubmit={submit} aria-label="Plan a tool change">
    <h3>Plan a tool change</h3>
    <label>Machine<select value={machineId || machines[0].machine_id} onChange={(e) => setMachineId(e.target.value)}>
      {machines.map((m) => <option key={m.machine_id} value={m.machine_id}>{m.machine_name}</option>)}</select></label>
    <label>When<input type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} /></label>
    <label>Note <span className="c-opt">optional</span><input maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>
    <button type="submit" className="c-btn" disabled={!!busy}>{busy ? "Saving…" : "Add to plan"}</button>
    <NoteLine note={note} />
  </form>;
}
