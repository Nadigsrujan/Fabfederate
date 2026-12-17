import { useState } from "react";
import { Award, LogOut } from "lucide-react";
import { portalApi } from "@/portal/api";
import type { Schedule, ShareMode } from "@/portal/types";
import { useClient } from "./ClientApp";
import { SyncCard } from "./Fleet";
import { StaysLeaves } from "./Onboarding";
import { NoteLine, PageIntro, dateTime, useAction } from "./shared";

const parseList = (raw: string) => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v as string[] : []; } catch { return []; } };

export function DataSharing({ onLeft }: { onLeft: () => void }) {
  const { orgId, meta, summary, reload } = useClient();
  const { org, totals, contributions } = summary;
  const { busy, note, run } = useAction();
  const save = (body: Parameters<typeof portalApi.setPolicy>[1], text: string) =>
    run("policy", async () => { await portalApi.setPolicy(orgId, body); await reload(); return text; });

  return <>
    <PageIntro title="Data & sharing">You decide when your readings help train the shared model, and what leaves your factory. Changes save straight away.</PageIntro>
    <div className="c-two">
      <div className="c-stack">
        <section className="c-card">
          <h2 className="c-h2">When should we sync?</h2>
          <div className="c-choices" role="radiogroup" aria-label="Sync schedule">
            {meta && (Object.entries(meta.schedules) as [Schedule, string][]).map(([id, text]) => <label key={id} className={`c-choice${org.schedule === id ? " on" : ""}`}>
              <input type="radio" name="schedule" checked={org.schedule === id} disabled={!!busy} onChange={() => save({ schedule: id }, `Schedule saved: ${text}.`)} />
              <span className="c-choice-text">{text}</span></label>)}
          </div>
        </section>
        <section className="c-card">
          <h2 className="c-h2">What may be shared?</h2>
          <div className="c-choices" role="radiogroup" aria-label="Sharing level">
            {meta && (Object.entries(meta.share_modes) as [ShareMode, string][]).map(([id, text]) => <label key={id} className={`c-choice${org.share_mode === id ? " on" : ""}`}>
              <input type="radio" name="share" checked={org.share_mode === id} disabled={!!busy} onChange={() => save({ share_mode: id }, "Sharing level saved.")} />
              <span className="c-choice-text">{text}</span></label>)}
          </div>
          <StaysLeaves share={org.share_mode} />
        </section>
        <section className="c-card c-toggles">
          <Toggle label="Send automatically on schedule" hint="Off: batches wait until you press Sync now." checked={org.auto_contribute} disabled={!!busy}
            onChange={(v) => save({ auto_contribute: v }, v ? "Automatic sync is on." : "Automatic sync is off. Use Sync now when you're ready.")} />
          <Toggle label="Pause sharing" hint={org.paused ? "Paused: your data will not be used in training until you resume. Alerts keep working." : "Stops all training use of your data. Your alerts keep working."}
            checked={org.paused} disabled={!!busy} onChange={(v) => save({ paused: v }, v ? "Sharing paused. Your data will not be used in training until you resume." : "Sharing resumed.")} />
          <NoteLine note={note} />
        </section>
      </div>
      <div className="c-stack">
        <SyncCard />
        <section className="c-card">
          <h2 className="c-h2">Your contribution</h2>
          <dl className="c-totals">
            <div><dt>Readings in your vault</dt><dd>{totals.readings.toLocaleString()}</dd></div>
            <div><dt>Measured wear rows</dt><dd>{totals.labelled.toLocaleString()}</dd></div>
            <div><dt>Batches uploaded</dt><dd>{totals.uploads}</dd></div>
            <div><dt>Batches used in training</dt><dd>{totals.contributed}</dd></div>
          </dl>
          {contributions.length === 0 ? <p className="c-empty">You haven't joined a training round yet. Your next sync will put you in line.</p>
            : <ul className="c-rounds">{contributions.map((c) => <li key={c.id}>
              <Award size={18} aria-hidden="true" />
              <span><strong>You helped build model v{c.new_version}</strong><br />
                <small className="c-muted">Training round {c.id} · {dateTime(c.finished_at)} · with {Math.max(0, parseList(c.participants).length - 1)} other companies</small></span>
            </li>)}</ul>}
        </section>
        <LeaveZone orgId={orgId} name={org.name} onLeft={onLeft} />
      </div>
    </div>
  </>;
}

function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return <label className="c-toggle">
    <span><strong>{label}</strong><small className="c-muted">{hint}</small></span>
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <i aria-hidden="true" />
  </label>;
}

function LeaveZone({ orgId, name, onLeft }: { orgId: string; name: string; onLeft: () => void }) {
  const [typed, setTyped] = useState("");
  const { busy, note, run } = useAction();
  return <section className="c-card c-danger" aria-labelledby="leave-title">
    <h2 id="leave-title" className="c-h2">Leave FabFederate</h2>
    <p>This deletes {name}'s vault: every reading, machine and plan. Models already trained keep what they learned, but nothing about you can be read back out. This can't be undone.</p>
    <label>Type <code>{orgId}</code> to confirm<input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} /></label>
    <button type="button" className="c-btn danger" disabled={typed !== orgId || !!busy}
      onClick={() => run("leave", async () => { await portalApi.leave(orgId); onLeft(); })}><LogOut size={16} /> {busy ? "Deleting…" : "Leave and delete my vault"}</button>
    <NoteLine note={note} />
  </section>;
}
