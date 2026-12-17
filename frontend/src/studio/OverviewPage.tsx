import { useState } from "react";
import { AlarmClock, ArrowRight, BrainCircuit, CalendarClock, LoaderCircle } from "lucide-react";
import { portalApi, statusColor, statusLabel, timeAgo } from "@/portal/api";
import type { SectorId, StudioOverview } from "@/portal/types";
import type { StudioPageProps } from "./StudioApp";
import { Empty, ErrorBox, Hint, LoadGate, PageHeading, Panel, SectorChip, friendlyError, improvement, mm, num, useLoad } from "./ui";

export function OverviewPage({ meta, version, changed }: StudioPageProps) {
  const load = useLoad(() => portalApi.overview(), [version]);
  return <>
    <PageHeading title="Command centre"
      lede="One screen for the whole federation: who is sharing, how healthy their machines are, and how good the shared model is today." />
    <LoadGate load={load} label="the federation overview">{(data) => <>
      <QuickActions onDone={changed} />
      <Kpis data={data} />
      <div className="st-grid-2">
        <Alerts data={data} />
        <Sectors data={data} meta={meta} />
      </div>
      <RecentRounds data={data} />
    </>}</LoadGate>
  </>;
}

function Kpis({ data }: { data: StudioOverview }) {
  const { totals } = data;
  const deployed = data.models.find((model) => model.version === data.deployed_version);
  const attention = data.alerts.length;
  const tiles = [
    { label: "Member companies", value: num(totals.members), note: `${data.members.filter((m) => m.paused).length} paused sharing` },
    { label: "Machines connected", value: num(totals.machines), note: "across all member sites" },
    { label: "Readings in member vaults", value: num(totals.readings), note: "kept on the member's side" },
    { label: "Measured readings", value: num(totals.labelled), note: "with a real wear measurement, usable for training", hint: "A measured reading has the actual tool wear measured with a microscope. Only these can teach the model; the rest are scored for alerts." },
    { label: "Model in service", value: deployed ? `v${deployed.version}` : "None", note: deployed ? `average error ${mm(deployed.benchmark_mae)}` : "run a training round to create one", hint: "Average error = how far the model's wear estimate is from the measured wear on a public test machine (NUAA W9) none of the members own. Lower is better." },
    { label: "Machines needing attention", value: num(attention), note: attention ? "tool change due now or soon" : "all tools within limits", tone: attention ? "warn" : "ok" },
  ];
  return <section className="st-kpis" aria-label="Key numbers">
    {tiles.map((tile) => <div key={tile.label} className={`st-kpi${tile.tone ? ` st-kpi-${tile.tone}` : ""}`}>
      <span className="st-kpi-label">{tile.label}{tile.hint && <Hint text={tile.hint} />}</span>
      <strong>{tile.value}</strong>
      <small>{tile.note}</small>
    </div>)}
  </section>;
}

function Alerts({ data }: { data: StudioOverview }) {
  return <Panel title="Fleet alerts" lede="Machines across all members whose cutting tool is at or close to its sector's wear limit. Members get these on their own dashboard and phone too.">
    {data.alerts.length === 0 ? <Empty>No machine needs a tool change right now.</Empty> :
      <ul className="st-alerts">
        {data.alerts.map((alert) => <li key={alert.machine_id}>
          <span className="st-dot" style={{ background: statusColor[alert.status] }} aria-hidden="true" />
          <div>
            <strong>{alert.machine_name}</strong>
            <span className="st-muted">{alert.org_name}</span>
            <p>{alert.headline}</p>
            <small className="st-muted">Wear {mm(alert.current_wear_mm)} of {mm(alert.limit_mm, 2)} limit</small>
          </div>
          <div className="st-alert-side">
            <span className="st-status" style={{ ["--status" as string]: statusColor[alert.status] }}>{statusLabel[alert.status]}</span>
            <SectorChip sector={alert.sector} />
          </div>
        </li>)}
      </ul>}
  </Panel>;
}

function Sectors({ data, meta }: { data: StudioOverview; meta: StudioPageProps["meta"] }) {
  const entries = Object.entries(data.sectors) as [SectorId, StudioOverview["sectors"][SectorId]][];
  const maxMachines = Math.max(1, ...entries.map(([, sector]) => sector.machines));
  return <Panel title="Members by sector" lede="Each sector has its own quality standard and wear limit, so a medical implant shop is warned earlier than a general job shop.">
    <ul className="st-sectors">
      {entries.map(([id, sector]) => {
        const info = meta?.sectors[id];
        return <li key={id} className={sector.members ? "" : "st-sector-empty"}>
          <div className="st-sector-row">
            <span className="st-sector-name"><i style={{ background: sector.color }} aria-hidden="true" />{sector.label}</span>
            <span className="st-muted">{sector.members} {sector.members === 1 ? "member" : "members"} · {sector.machines} machines</span>
          </div>
          <div className="st-bar" aria-hidden="true"><span style={{ width: `${(sector.machines / maxMachines) * 100}%`, background: sector.color }} /></div>
          {info && <small className="st-muted">{info.standard} · change tool at {info.limit_mm.toFixed(2)} mm wear</small>}
        </li>;
      })}
    </ul>
  </Panel>;
}

function RecentRounds({ data }: { data: StudioOverview }) {
  return <Panel title="Recent training rounds" lede="Each round, members improve the shared model on their own data and send back only the changes."
    aside={<a className="st-text-link" href="#/studio/training">All rounds <ArrowRight size={14} /></a>}>
    {data.recent_rounds.length === 0 ? <Empty>No rounds yet. Start one with “Run training round” above.</Empty> :
      <div className="table-scroll"><table>
        <thead><tr><th scope="col">Round</th><th scope="col">Finished</th><th scope="col">Members</th><th scope="col">Measured rows used</th><th scope="col">Result</th></tr></thead>
        <tbody>{data.recent_rounds.map((round) => <tr key={round.id}>
          <th scope="row">#{round.id}</th>
          <td>{timeAgo(round.finished_at)}</td>
          <td>{round.participants.length}</td>
          <td>{num(round.samples)}</td>
          <td>{round.status === "complete" ? <>Model v{round.new_version} · error {mm(round.benchmark_mae_after)}</> :
            <span className="st-warn-text">{round.status === "failed" ? "Failed" : "Running"}</span>}</td>
        </tr>)}</tbody>
      </table></div>}
  </Panel>;
}

/** The two demo buttons: run a round with sensible defaults, or pretend it is the last day of the quarter. */
function QuickActions({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState<"round" | "quarter" | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const runRound = async () => {
    setBusy("round"); setResult(null);
    try {
      const round = await portalApi.startRound({});
      const gain = improvement(round.benchmark_mae_before, round.benchmark_mae_after);
      setResult({ ok: true, text: `Model v${round.new_version} trained with ${round.participants.length} members. ` +
        (gain === null ? `Average error ${mm(round.benchmark_mae_after)}.` : `Average error ${mm(round.benchmark_mae_before)} → ${mm(round.benchmark_mae_after)} (${gain >= 0 ? `${(gain * 100).toFixed(1)}% better` : `${(-gain * 100).toFixed(1)}% worse`}).`) +
        (round.deployed ? " Deployed to every member." : " Not deployed: it did not beat the model in service.") });
      onDone();
    } catch (error) { setResult({ ok: false, text: friendlyError(error) }); }
    finally { setBusy(null); }
  };
  const runQuarter = async () => {
    setBusy("quarter"); setResult(null);
    try {
      const { synced } = await portalApi.runScheduler("quarter_end");
      const batches = synced.reduce((sum, item) => sum + item.queued_batches, 0);
      setResult({ ok: true, text: synced.length
        ? `End of quarter: ${synced.length} ${synced.length === 1 ? "member" : "members"} synced automatically, ${batches} new batches ready for the next round.`
        : "End of quarter simulated: no member on a quarterly schedule had new data to sync." });
      onDone();
    } catch (error) { setResult({ ok: false, text: friendlyError(error) }); }
    finally { setBusy(null); }
  };
  return <section className="st-actions" aria-label="Quick actions">
    <button type="button" className="button button-primary" onClick={runRound} disabled={busy !== null}>
      {busy === "round" ? <LoaderCircle className="spin" size={16} /> : <BrainCircuit size={16} />}
      {busy === "round" ? "Training… members are learning locally" : "Run training round"}
    </button>
    <button type="button" className="button button-outline" onClick={runQuarter} disabled={busy !== null}>
      {busy === "quarter" ? <LoaderCircle className="spin" size={16} /> : <CalendarClock size={16} />}
      Simulate end-of-quarter sync
    </button>
    <span className="st-muted st-actions-note"><AlarmClock size={14} /> Members choose when they share: manually, daily, weekly, monthly or at quarter end.</span>
    {result && (result.ok ? <p className="st-result" role="status">{result.text}</p> : <ErrorBox message={result.text} />)}
  </section>;
}
