import { useState } from "react";
import { CheckCircle2, Rocket, Undo2 } from "lucide-react";
import { portalApi } from "@/portal/api";
import type { StudioPageProps } from "./StudioApp";
import { ConfirmButton, Empty, ErrorBox, LoadGate, PageHeading, Panel, algorithmLabel, dateTime, friendlyError, mm, num, useLoad } from "./ui";

export function ModelsPage({ version, changed }: StudioPageProps) {
  const load = useLoad(() => portalApi.models(), [version]);
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const deploy = async (target: number, rollback: boolean) => {
    setBusy(target); setMessage(null);
    try {
      await portalApi.deploy(target);
      setMessage({ ok: true, text: `${rollback ? "Rolled back to" : "Deployed"} model v${target}. Every member's machines are being re-scored with it.` });
      changed();
    } catch (error) { setMessage({ ok: false, text: friendlyError(error) }); }
    finally { setBusy(null); }
  };

  return <>
    <PageHeading title="Model versions"
      lede="Every shared model the federation has produced. Only one is in service at a time. If a new model behaves badly on the shop floor, roll back to an older one with one click." />
    {message && (message.ok ? <p className="st-result" role="status">{message.text}</p> : <ErrorBox message={message.text} />)}
    <LoadGate load={load} label="model versions">{(models) => {
      const live = models.find((m) => m.deployed);
      if (models.length === 0) return <Panel title="No models yet"><Empty>Run a training round to create the first shared model.</Empty></Panel>;
      return <ul className="st-models">{models.map((model) => {
        const isLive = Boolean(model.deployed);
        const rollback = live !== undefined && model.version < live.version;
        const delta = live && !isLive ? model.benchmark_mae - live.benchmark_mae : null;
        return <li key={model.version} className={isLive ? "is-live" : ""}>
          <div className="st-model-name">
            <strong>v{model.version}</strong>
            {isLive && <span className="st-status" style={{ ["--status" as string]: "var(--primary)" }}><CheckCircle2 size={13} /> In service</span>}
          </div>
          <dl>
            <div><dt>Created</dt><dd>{dateTime(model.created_at)}</dd></div>
            <div><dt>Method</dt><dd>{algorithmLabel(model.algorithm)} · round #{model.round_id}</dd></div>
            <div><dt>Average error</dt><dd>{mm(model.benchmark_mae)}{delta !== null && <small className={delta <= 0 ? "st-ok-text" : "st-warn-text"}> {delta <= 0 ? "better" : "worse"} than v{live?.version}</small>}</dd></div>
            <div><dt>Learned from</dt><dd>{model.members} members · {num(model.samples)} rows</dd></div>
          </dl>
          {model.notes && <p className="st-model-note">{model.notes}</p>}
          <div className="st-model-actions">
            {!isLive && <ConfirmButton disabled={busy !== null}
              confirmText={`${rollback ? "Roll back" : "Deploy"} to v${model.version} for all members?`}
              onConfirm={() => deploy(model.version, rollback)}>
              {rollback ? <Undo2 size={14} /> : <Rocket size={14} />} {busy === model.version ? "Working…" : rollback ? "Roll back to this" : "Deploy"}
            </ConfirmButton>}
          </div>
        </li>;
      })}</ul>;
    }}</LoadGate>
  </>;
}
