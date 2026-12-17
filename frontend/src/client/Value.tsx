import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useClient } from "./ClientApp";
import { PageIntro, rupees } from "./shared";

interface Inputs { machines: number; insertCost: number; insertsPerMonth: number; wastedPct: number; scrapCost: number; scrapPerMonth: number; caughtPct: number }
const DEFAULTS: Omit<Inputs, "machines"> = { insertCost: 1200, insertsPerMonth: 30, wastedPct: 25, scrapCost: 4500, scrapPerMonth: 6, caughtPct: 80 };

const FIELDS: { key: keyof Inputs; label: string; hint: string; unit?: string; max: number; step?: number }[] = [
  { key: "machines", label: "Machines", hint: "How many machines use wear-based changes.", max: 500 },
  { key: "insertCost", label: "Cost of one insert / tool", unit: "₹", hint: "What you pay for one cutting insert or end mill.", max: 1_000_000, step: 50 },
  { key: "insertsPerMonth", label: "Tool changes per machine per month", hint: "On your current fixed schedule.", max: 2000 },
  { key: "wastedPct", label: "Tool life thrown away today", unit: "%", hint: "Fixed schedules change tools early; how much life is left on a removed tool, on average.", max: 90 },
  { key: "scrapCost", label: "Cost of one scrapped part", unit: "₹", hint: "Material + machine time + rework, for a part ruined by a worn tool.", max: 10_000_000, step: 100 },
  { key: "scrapPerMonth", label: "Parts scrapped per month by worn tools", hint: "Whole factory, from tools changed too late.", max: 10000 },
  { key: "caughtPct", label: "Late changes the alerts would catch", unit: "%", hint: "Be cautious: no system catches everything.", max: 100 },
];

/** Savings calculator with the customer's own numbers. Saved per company on this device. */
export function ValuePage() {
  const { orgId, summary } = useClient();
  const key = `ff.client.value.${orgId}`;
  const fresh = (): Inputs => ({ ...DEFAULTS, machines: summary.machines.length || 1 });
  const [inputs, setInputs] = useState<Inputs>(() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(key) ?? "{}") }; } catch { return fresh(); } });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(inputs)); } catch { /* ignore */ } }, [key, inputs]);

  const v = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0);
  const toolSaving = v(inputs.machines) * v(inputs.insertsPerMonth) * v(inputs.insertCost) * Math.min(v(inputs.wastedPct), 90) / 100;
  const scrapSaving = v(inputs.scrapPerMonth) * v(inputs.scrapCost) * Math.min(v(inputs.caughtPct), 100) / 100;
  const total = toolSaving + scrapSaving;
  const toolsSaved = v(inputs.machines) * v(inputs.insertsPerMonth) * Math.min(v(inputs.wastedPct), 90) / 100;
  const share = total ? toolSaving / total : 0;

  return <>
    <PageIntro title="What could you save?">Change tools when they are actually worn, not by the calendar. Put in your own numbers — everything updates instantly and is remembered on this device.</PageIntro>
    <div className="c-two">
      <form className="c-card c-value-form" onSubmit={(e) => e.preventDefault()} aria-label="Your numbers">
        {FIELDS.map((f) => <label key={f.key}>
          <span>{f.label}{f.unit && <span className="c-opt"> ({f.unit})</span>}</span>
          <input type="number" inputMode="decimal" min={0} max={f.max} step={f.step ?? 1} value={Number.isFinite(inputs[f.key]) ? inputs[f.key] : ""}
            onChange={(e) => setInputs({ ...inputs, [f.key]: e.target.value === "" ? NaN : Number(e.target.value) })} />
          <small className="c-muted">{f.hint}</small>
        </label>)}
        <button type="button" className="c-btn" onClick={() => setInputs(fresh())}><RotateCcw size={15} /> Reset to example numbers</button>
      </form>
      <section className="c-card c-value-result" aria-live="polite" aria-label="Estimated savings">
        <h2 className="c-h2">Estimated savings per month</h2>
        <p className="c-big">{rupees(total)}</p>
        <p className="c-muted">About {rupees(total * 12)} a year.</p>
        <div className="c-split" role="img" aria-label={`${Math.round(share * 100)} percent from tools, ${Math.round((1 - share) * 100)} percent from scrap`}>
          <span style={{ width: `${share * 100}%` }} className="tools" /><span style={{ width: `${(1 - share) * 100}%` }} className="scrap" />
        </div>
        <dl className="c-totals">
          <div><dt><i className="sw tools" /> Fewer tools bought</dt><dd>{rupees(toolSaving)}</dd><small className="c-muted">≈ {Math.round(toolsSaved)} fewer tool changes a month</small></div>
          <div><dt><i className="sw scrap" /> Fewer scrapped parts</dt><dd>{rupees(scrapSaving)}</dd><small className="c-muted">≈ {Math.round(v(inputs.scrapPerMonth) * Math.min(v(inputs.caughtPct), 100) / 100)} parts saved a month</small></div>
        </dl>
        <p className="c-disclaimer"><strong>This is an estimate with your own numbers, not a measured result.</strong> Real savings depend on how often your team acts on the alerts. Downtime saved from fewer surprise breakages is not counted here.</p>
      </section>
    </div>
  </>;
}
