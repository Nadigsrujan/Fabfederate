import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Building2, Check, Home, Lock, Plus, Send } from "lucide-react";
import { portalApi } from "@/portal/api";
import { PhoneAccess } from "@/portal/PhoneAccess";
import type { OrgListItem, PortalMeta, Schedule, SectorId, ShareMode } from "@/portal/types";
import { ErrorState, Loading, NoteLine, SectorChip, go, orgHref, rememberOrg, useAction } from "./shared";

/** #/client — pick your company, or join. */
export function CompanyPicker({ meta }: { meta: PortalMeta | null }) {
  const [orgs, setOrgs] = useState<OrgListItem[] | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const load = () => { setError(""); portalApi.orgs().then(setOrgs).catch((e: Error) => setError(e.message)); };
  useEffect(load, []);
  const open = (id: string) => { rememberOrg(id); go(orgHref(id)); };

  return <main className="c-picker">
    <header className="c-picker-top">
      <a className="c-brand" href="#/"><span className="c-brand-mark" aria-hidden="true">FF</span><span>FabFederate<small>Member portal</small></span></a>
      <div className="c-row"><span className="c-hide-sm"><PhoneAccess path="#/client" /></span><a className="c-icon-btn" href="#/" aria-label="FabFederate home"><Home size={18} /></a></div>
    </header>
    {joining ? <JoinWizard meta={meta} onCancel={() => setJoining(false)} onDone={open} /> : <>
      <section className="c-picker-hero">
        <h1>Which company are you?</h1>
        <p>Open your factory's dashboard to see every machine's tool health. Your readings stay in your own private vault.</p>
      </section>
      {error ? <ErrorState message={error} onRetry={load} /> : !orgs ? <Loading label="Loading member companies…" /> : <>
        {orgs.length === 0 && <p className="c-empty">No companies have joined yet. Be the first.</p>}
        <ul className="c-org-list">
          {orgs.map((org) => <li key={org.id}>
            <button type="button" className="c-org" onClick={() => open(org.id)}>
              <Building2 size={22} aria-hidden="true" />
              <span className="c-org-text"><strong>{org.name}</strong><small>{org.site ?? "Site not set"}</small></span>
              <SectorChip sector={org.sector} meta={meta} small />
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </li>)}
        </ul>
      </>}
      <button type="button" className="c-btn primary c-join" onClick={() => setJoining(true)}><Plus size={18} /> Join FabFederate</button>
    </>}
  </main>;
}

const STEPS = ["Your company", "Sharing", "First machine"];

function JoinWizard({ meta, onCancel, onDone }: { meta: PortalMeta | null; onCancel: () => void; onDone: (id: string) => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(""); const [site, setSite] = useState(""); const [contact, setContact] = useState("");
  const [sector, setSector] = useState<SectorId>("industrial");
  const [schedule, setSchedule] = useState<Schedule>("quarter_end");
  const [share, setShare] = useState<ShareMode>("updates_only");
  const [machine, setMachine] = useState({ name: "", machine_type: "", material: "", tool: "" });
  const { busy, note, run } = useAction();
  const [createdId, setCreatedId] = useState<string | null>(null);

  if (!meta) return <Loading label="Loading options…" />;
  const sectors = Object.entries(meta.sectors) as [SectorId, PortalMeta["sectors"][SectorId]][];

  const next = (event: FormEvent) => { event.preventDefault(); if (step < 2) setStep(step + 1); else void finish(); };
  const finish = () => run("create", async () => {
    // If the company was already made (machine step failed), don't create it twice.
    let id = createdId;
    if (!id) {
      const org = await portalApi.createOrg({ name: name.trim(), sector, site: site.trim() || undefined, contact: contact.trim() || undefined, schedule, share_mode: share });
      id = org.id; setCreatedId(id);
    }
    if (machine.name.trim()) await portalApi.addMachine(id, { name: machine.name.trim(), machine_type: machine.machine_type || undefined, material: machine.material.trim() || undefined, tool: machine.tool.trim() || undefined });
    onDone(id);
  });

  return <form className="c-wizard c-card" onSubmit={next} aria-labelledby="join-title">
    <div className="c-wizard-head">
      <h1 id="join-title">Join FabFederate</h1>
      <ol className="c-steps">{STEPS.map((label, i) => <li key={label} className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
        <span>{i < step ? <Check size={13} /> : i + 1}</span>{label}</li>)}</ol>
    </div>

    {step === 0 && <fieldset className="c-fields">
      <legend>Tell us who you are. Your sector sets how much tool wear is allowed before we warn you.</legend>
      <label>Company name<input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sharma Precision Pvt Ltd" autoFocus disabled={!!createdId} /></label>
      <div className="c-grid2">
        <label>Site / city <span className="c-opt">optional</span><input maxLength={120} value={site} onChange={(e) => setSite(e.target.value)} placeholder="e.g. Peenya, Bengaluru" disabled={!!createdId} /></label>
        <label>Contact email <span className="c-opt">optional</span><input type="email" maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} disabled={!!createdId} /></label>
      </div>
      <p className="c-label">What do you make?</p>
      <div className="c-choices" role="radiogroup" aria-label="Sector">
        {sectors.map(([id, info]) => <label key={id} className={`c-choice${sector === id ? " on" : ""}`}>
          <input type="radio" name="sector" value={id} checked={sector === id} onChange={() => setSector(id)} disabled={!!createdId} />
          <span className="c-choice-title"><SectorChip sector={id} meta={meta} small /> <em>limit {info.limit_mm} mm</em></span>
          <span className="c-choice-text">{info.description}</span>
        </label>)}
      </div>
    </fieldset>}

    {step === 1 && <fieldset className="c-fields">
      <legend>Choose when your readings are offered for training, and what is allowed to leave your factory.</legend>
      <p className="c-label">When should we sync?</p>
      <div className="c-choices" role="radiogroup" aria-label="Sync schedule">
        {(Object.entries(meta.schedules) as [Schedule, string][]).map(([id, text]) => <label key={id} className={`c-choice${schedule === id ? " on" : ""}`}>
          <input type="radio" name="schedule" value={id} checked={schedule === id} onChange={() => setSchedule(id)} />
          <span className="c-choice-text">{text}</span>
        </label>)}
      </div>
      <p className="c-label">What may be shared?</p>
      <div className="c-choices" role="radiogroup" aria-label="Sharing level">
        {(Object.entries(meta.share_modes) as [ShareMode, string][]).map(([id, text]) => <label key={id} className={`c-choice${share === id ? " on" : ""}`}>
          <input type="radio" name="share" value={id} checked={share === id} onChange={() => setShare(id)} />
          <span className="c-choice-text">{text}</span>
        </label>)}
      </div>
      <StaysLeaves share={share} />
    </fieldset>}

    {step === 2 && <fieldset className="c-fields">
      <legend>Add your first machine. You can add more later, or skip this for now.</legend>
      <label>Machine name<input maxLength={80} value={machine.name} onChange={(e) => setMachine({ ...machine, name: e.target.value })} placeholder="e.g. VMC bay 2" autoFocus /></label>
      <div className="c-grid2">
        <label>Machine type<select value={machine.machine_type} onChange={(e) => setMachine({ ...machine, machine_type: e.target.value })}>
          <option value="">Choose…</option>{meta.machine_types.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Material cut <span className="c-opt">optional</span><input maxLength={60} value={machine.material} onChange={(e) => setMachine({ ...machine, material: e.target.value })} placeholder="e.g. EN8 steel" /></label>
      </div>
      <label>Cutting tool <span className="c-opt">optional</span><input maxLength={60} value={machine.tool} onChange={(e) => setMachine({ ...machine, tool: e.target.value })} placeholder="e.g. Carbide insert" /></label>
      {machine.name.trim().length === 1 && <p className="c-note error">Machine name needs at least 2 letters.</p>}
    </fieldset>}

    <NoteLine note={note} />
    <div className="c-wizard-nav">
      <button type="button" className="c-btn" onClick={() => step ? setStep(step - 1) : onCancel()}><ArrowLeft size={16} /> {step ? "Back" : "Cancel"}</button>
      <button type="submit" className="c-btn primary" disabled={!!busy || (step === 0 && name.trim().length < 2) || machine.name.trim().length === 1}>
        {step < 2 ? <>Next <ArrowRight size={16} /></> : busy ? "Setting up…" : machine.name.trim() ? "Join and add machine" : "Join without a machine"}
      </button>
    </div>
  </form>;
}

/** Simple "what stays / what leaves" explanation used in onboarding and Data & sharing. */
export function StaysLeaves({ share }: { share: ShareMode }) {
  return <div className="c-stays" aria-label="What stays in your factory and what leaves">
    <div className="c-stays-col stays">
      <h3><Lock size={16} /> Stays in your factory</h3>
      <ul><li>Every sensor reading (force, vibration)</li><li>Your wear measurements</li><li>Machine names and part details</li></ul>
    </div>
    <div className="c-stays-arrow" aria-hidden="true"><ArrowRight size={20} /></div>
    <div className="c-stays-col leaves">
      <h3><Send size={16} /> Leaves (small, anonymous)</h3>
      <ul><li>Model “lessons learned” — a few kilobytes of numbers</li>
        {share === "updates_and_stats" && <li>Totals and ranges (e.g. “284 rows, force 40–380 N”) for quality checks</li>}
        <li>Never a single raw row</li></ul>
    </div>
  </div>;
}
