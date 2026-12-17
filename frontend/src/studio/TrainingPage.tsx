import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, BrainCircuit, CheckCircle2, CircleSlash, LoaderCircle, ShieldAlert, XCircle } from "lucide-react";
import { portalApi, timeAgo } from "@/portal/api";
import type { LedgerEvent, MemberRow, Round } from "@/portal/types";
import type { StudioPageProps } from "./StudioApp";
import { Empty, ErrorBox, Hint, LoadGate, PageHeading, Panel, algorithmLabel, dateTime, friendlyError, improvement, kb, mm, num, useLoad } from "./ui";

export function TrainingPage({ version, changed }: StudioPageProps) {
  const overview = useLoad(() => portalApi.overview(), [version]);
  const rounds = useLoad(() => portalApi.rounds(), [version]);
  const ledger = useLoad(() => portalApi.ledger(400), [version]);
  const [selected, setSelected] = useState<number | null>(null);
  const [fresh, setFresh] = useState<Round | null>(null);
  const names = useMemo(() => Object.fromEntries((overview.data?.members ?? []).map((m) => [m.id, m.name])), [overview.data]);
  const list = rounds.data ?? [];
  const shown = fresh ?? list.find((round) => round.id === selected) ?? list[0] ?? null;

  return <>
    <PageHeading title="Training rounds"
      lede="Start a new round of shared learning. Each member trains a copy of the model on its own machines, sends back only what changed, and the hub combines everyone's changes into one better model." />
    <div className="st-grid-train">
      <LoadGate load={overview} label="members">{(data) =>
        <Launcher members={data.members} onDone={(round) => { setFresh(round); setSelected(round.id); changed(); }} />}
      </LoadGate>
      {shown ? <RoundCard round={shown} names={names} events={ledger.data ?? []} isNew={fresh?.id === shown.id} />
        : <Panel title="Round result" lede="The result of a round appears here: how much the model improved and what travelled over the network.">
          <Empty>Run a round, or pick one from the history below.</Empty>
        </Panel>}
    </div>
    <Panel title="Model accuracy over time" lede="Average error of each new model on the public test machine (NUAA W9) that no member owns. The line should go down: lower error = better tool-wear estimates for everyone.">
      <LoadGate load={rounds} label="round history">{(data) => <AccuracyChart rounds={data} />}</LoadGate>
    </Panel>
    <Panel title="Round history" lede="Every round ever run, newest first. Choose one to see its details above.">
      <LoadGate load={rounds} label="round history">{(data) => data.length === 0 ? <Empty>No rounds have been run yet.</Empty> :
        <div className="table-scroll"><table>
          <thead><tr><th scope="col">Round</th><th scope="col">When</th><th scope="col">Method</th><th scope="col">Members</th><th scope="col">Error before → after</th><th scope="col">Outcome</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead>
          <tbody>{data.map((round) => <tr key={round.id} className={shown?.id === round.id ? "is-selected" : ""}>
            <th scope="row">#{round.id}{round.trigger !== "studio" && <span className="tag">{round.trigger === "bootstrap" ? "setup" : round.trigger}</span>}</th>
            <td>{timeAgo(round.finished_at ?? round.started_at)}</td>
            <td>{algorithmLabel(round.algorithm)}</td>
            <td>{round.participants.length}</td>
            <td>{round.status === "complete" ? `${mm(round.benchmark_mae_before)} → ${mm(round.benchmark_mae_after)}` : "—"}</td>
            <td>{round.status === "failed" ? <span className="st-warn-text">Failed</span> : round.status === "running" ? "Running" :
              round.deployed ? <span className="st-ok-text">v{round.new_version} deployed</span> : `v${round.new_version} kept aside`}</td>
            <td><button type="button" className="button button-ghost button-sm" aria-pressed={shown?.id === round.id}
              onClick={() => { setFresh(null); setSelected(round.id); }}>Details</button></td>
          </tr>)}</tbody>
        </table></div>}
      </LoadGate>
    </Panel>
  </>;
}

/* ------------------------------------------------------------------ launcher */

function Launcher({ members, onDone }: { members: MemberRow[]; onDone: (round: Round) => void }) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(members.filter((m) => !m.paused).map((m) => m.id)));
  const [algorithm, setAlgorithm] = useState<"fedavg" | "fedprox">("fedavg");
  const [mu, setMu] = useState(0.01);
  const [epochs, setEpochs] = useState(2);
  const [steps, setSteps] = useState(3);
  const [autoDeploy, setAutoDeploy] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  const active = members.filter((m) => picked.has(m.id) && !m.paused);
  const tooFew = active.length < 2;
  const toggle = (id: string) => setPicked((old) => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (tooFew) return;
    setBusy(true); setError(null);
    try {
      onDone(await portalApi.startRound({ participants: active.map((m) => m.id), algorithm, mu: algorithm === "fedprox" ? mu : 0,
        local_epochs: epochs, num_rounds: steps, auto_deploy: autoDeploy }));
    } catch (reason) { setError(friendlyError(reason)); }
    finally { setBusy(false); }
  };
  const phase = elapsed < 3 ? "Contacting members…" : elapsed < 8 ? "Members are training on their own data…" : "Hub is combining updates and testing the new model…";

  return <Panel title="Start a round" lede="Defaults work well. Change them only if you want to experiment.">
    <form className="st-form" onSubmit={submit}>
      <fieldset>
        <legend>Who takes part <Hint text="At least 2 members are needed, so no model can ever be traced back to one company's data. Members who paused sharing are never contacted." /></legend>
        {members.length === 0 && <Empty>No members yet.</Empty>}
        {members.map((member) => <label key={member.id} className={`st-check${member.paused ? " is-disabled" : ""}`}>
          <input type="checkbox" checked={picked.has(member.id) && !member.paused} disabled={member.paused || busy} onChange={() => toggle(member.id)} />
          <span>{member.name}<small>{member.paused ? "sharing paused by member" : `${num(member.labelled)} measured readings`}</small></span>
        </label>)}
      </fieldset>

      <fieldset>
        <legend>How updates are combined</legend>
        <div className="segmented" role="group" aria-label="Combining method">
          <button type="button" aria-pressed={algorithm === "fedavg"} onClick={() => setAlgorithm("fedavg")} disabled={busy}>FedAvg</button>
          <button type="button" aria-pressed={algorithm === "fedprox"} onClick={() => setAlgorithm("fedprox")} disabled={busy}>FedProx</button>
        </div>
        <p className="st-field-help">{algorithm === "fedavg"
          ? "FedAvg: the hub averages everyone's model changes, giving bigger members a bigger say. Best when members' machines are similar."
          : "FedProx: like FedAvg, but each member is gently held close to the shared model, so one very different shop cannot pull it off course."}</p>
        {algorithm === "fedprox" && <label className="st-field">
          <span>Hold-back strength (μ) <Hint text="0.001 = almost no hold-back; 0.1 = strong. 0.01 is a good start." /></span>
          <input type="number" min={0.001} max={1} step={0.001} value={mu} disabled={busy} onChange={(e) => setMu(Math.max(0.001, Number(e.target.value) || 0.01))} />
        </label>}
      </fieldset>

      <div className="st-form-row">
        <label className="st-field"><span>Local practice passes <Hint text="How many times each member goes over its own data before sending changes. More = slower, can over-fit to one shop." /></span>
          <input type="number" min={1} max={5} value={epochs} disabled={busy} onChange={(e) => setEpochs(clamp(e.target.value, 1, 5))} /></label>
        <label className="st-field"><span>Back-and-forth exchanges <Hint text="How many times updates travel member → hub → member in this round." /></span>
          <input type="number" min={1} max={6} value={steps} disabled={busy} onChange={(e) => setSteps(clamp(e.target.value, 1, 6))} /></label>
      </div>

      <label className="st-check st-toggle">
        <input type="checkbox" checked={autoDeploy} disabled={busy} onChange={(e) => setAutoDeploy(e.target.checked)} />
        <span>Deploy automatically if better<small>The new model only goes out if its error is lower than the one in service. Otherwise it is kept aside.</small></span>
      </label>

      {tooFew && <p className="st-field-help st-warn-text" role="status">Pick at least 2 members who are sharing.</p>}
      {error && <ErrorBox message={error} />}
      <button type="submit" className="button button-primary" disabled={busy || tooFew}>
        {busy ? <LoaderCircle className="spin" size={16} /> : <BrainCircuit size={16} />}
        {busy ? `${phase} ${elapsed}s` : `Train with ${active.length} ${active.length === 1 ? "member" : "members"}`}
      </button>
      {busy && <p className="st-field-help" role="status">This usually takes 5–20 seconds. Please keep this page open.</p>}
    </form>
  </Panel>;
}

const clamp = (raw: string, low: number, high: number) => Math.min(high, Math.max(low, Math.round(Number(raw) || low)));

/* ------------------------------------------------------------------ result */

function RoundCard({ round, names, events, isNew }: { round: Round; names: Record<string, string>; events: LedgerEvent[]; isNew: boolean }) {
  const own = events.filter((event) => (event.data as { round_id?: number }).round_id === round.id);
  const skipped = own.filter((event) => event.stage === "member_skipped");
  const rejected = own.filter((event) => event.stage === "update_rejected");
  const gain = improvement(round.benchmark_mae_before, round.benchmark_mae_after);
  const name = (id: string | null) => (id && names[id]) || id || "Unknown member";
  const rawEstimate = (round.samples ?? 0) * 4 * 8; // 3 sensor values + wear, 8 bytes each

  if (round.status === "failed") return <Panel title={`Round #${round.id} failed`} lede="Nothing was changed: the model in service stays as it was.">
    <ErrorBox message={round.error ?? "Unknown error"} />
  </Panel>;

  return <Panel title={`${isNew ? "Just finished: " : ""}Round #${round.id} → model v${round.new_version}`}
    lede={`${algorithmLabel(round.algorithm)}${round.algorithm === "fedprox" ? ` (μ ${round.mu})` : ""} · ${round.participants.length} members · ${round.num_rounds} exchanges · ${dateTime(round.finished_at)}`}>
    <div className="st-result-grid">
      <div className="st-big">
        <span>Average error on the test machine</span>
        <strong>{round.benchmark_mae_before === null ? mm(round.benchmark_mae_after) : <>{mm(round.benchmark_mae_before)} → {mm(round.benchmark_mae_after)}</>}</strong>
        {gain !== null && <small className={gain >= 0 ? "st-ok-text" : "st-warn-text"}>
          {gain >= 0 ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />} {Math.abs(gain * 100).toFixed(1)}% {gain >= 0 ? "more accurate" : "less accurate"}
        </small>}
        {gain === null && <small className="st-muted">First model: nothing to compare against.</small>}
      </div>
      <div className="st-big">
        <span>What travelled</span>
        <strong>{kb(round.bytes_up)} up · {kb(round.bytes_down)} down</strong>
        <small className="st-muted">Only model changes. {num(round.samples)} measured rows (≈ {kb(rawEstimate)}) never left the member sites.</small>
      </div>
      <div className="st-big">
        <span>Deployment</span>
        <strong className={round.deployed ? "st-ok-text" : ""}>{round.deployed ? <><CheckCircle2 size={18} /> In service</> : <><CircleSlash size={18} /> Kept aside</>}</strong>
        <small className="st-muted">{round.deployed ? "Every member now scores its machines with this model." :
          gain !== null && gain < 0 ? "It did not beat the model in service, so members keep the old one." : "Auto-deploy was off. Deploy it from Model versions if you want."}</small>
      </div>
    </div>

    {(skipped.length > 0 || rejected.length > 0) && <ul className="st-notes">
      {skipped.map((event) => <li key={event.id}><XCircle size={15} /> <strong>{name(event.org_id)}</strong> skipped: {event.message.toLowerCase()}</li>)}
      {rejected.map((event) => <li key={event.id} className="st-warn-text"><ShieldAlert size={15} /> <strong>{name(event.org_id)}</strong>: {event.message}</li>)}
    </ul>}

    <h3 className="st-subhead">Per member: error on their own held-back readings</h3>
    <div className="table-scroll"><table>
      <thead><tr><th scope="col">Member</th><th scope="col">Rows trained</th><th scope="col">Before</th><th scope="col">After</th><th scope="col">Change</th></tr></thead>
      <tbody>{Object.entries(round.member_metrics).map(([id, metric]) => {
        const change = improvement(metric.mae_before, metric.mae_after);
        return <tr key={id}>
          <th scope="row">{name(id)}</th>
          <td>{num(metric.train_rows)}</td>
          <td>{mm(metric.mae_before)}</td>
          <td>{mm(metric.mae_after)}</td>
          <td className={change !== null && change >= 0 ? "st-ok-text" : "st-warn-text"}>{change === null ? "—" : `${change >= 0 ? "−" : "+"}${Math.abs(change * 100).toFixed(0)}% error`}</td>
        </tr>;
      })}</tbody>
    </table></div>
  </Panel>;
}

/* ------------------------------------------------------------------ chart */

function AccuracyChart({ rounds }: { rounds: Round[] }) {
  const points = rounds.filter((r) => r.status === "complete" && r.benchmark_mae_after !== null).sort((a, b) => a.id - b.id);
  if (points.length === 0) return <Empty>The chart appears after the first finished round.</Empty>;
  const W = 640, H = 220, L = 54, R = 18, T = 16, B = 36;
  const values = points.map((p) => p.benchmark_mae_after as number);
  const max = Math.max(...values) * 1.15, min = 0;
  const x = (i: number) => points.length === 1 ? (L + W - R) / 2 : L + (i / (points.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - min) / (max - min || 1)) * (H - T - B);
  const ticks = [0, max / 2, max];
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.benchmark_mae_after as number).toFixed(1)}`).join(" ");
  return <figure className="st-chart">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Average error by model version: ${points.map((p) => `v${p.new_version} ${mm(p.benchmark_mae_after)}`).join(", ")}`}>
      {ticks.map((t) => <g key={t}>
        <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="st-chart-grid" />
        <text x={L - 8} y={y(t) + 4} textAnchor="end" className="st-chart-axis">{t.toFixed(2)}</text>
      </g>)}
      <text x={12} y={T + 4} className="st-chart-axis" transform={`rotate(-90 12 ${T + 4})`} textAnchor="end">mm</text>
      <path d={path} className="st-chart-line" />
      {points.map((p, i) => <g key={p.id}>
        <circle cx={x(i)} cy={y(p.benchmark_mae_after as number)} r={p.deployed ? 6 : 4.5} className={p.deployed ? "st-chart-dot is-deployed" : "st-chart-dot"}>
          <title>{`v${p.new_version}: ${mm(p.benchmark_mae_after)}${p.deployed ? " (was deployed)" : " (kept aside)"}`}</title>
        </circle>
        <text x={x(i)} y={H - 12} textAnchor="middle" className="st-chart-axis">v{p.new_version}</text>
      </g>)}
    </svg>
    <figcaption className="st-chart-legend"><span><i className="is-deployed" /> deployed to members</span><span><i /> kept aside</span></figcaption>
  </figure>;
}
