import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDown, ArrowUp, BellRing, CalendarClock, CheckCircle2, Cpu, Database, Factory, FlaskConical, Gauge, Globe2, GraduationCap, Network, RefreshCw, Rocket, Scale, Send, ShieldCheck, Undo2, Users, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { portalApi, timeAgo } from "@/portal/api";
import type { LedgerEvent } from "@/portal/types";
import type { StudioPageProps } from "./StudioApp";
import { Empty, LoadGate, PageHeading, Panel, useLoad } from "./ui";

type View = "technical" | "stakeholders";

export function MethodologyPage(props: StudioPageProps) {
  const view: View = props.segments[0] === "stakeholders" ? "stakeholders" : "technical";
  return <>
    <PageHeading title="Methodology"
      lede="How FabFederate works, told two ways: the technical pipeline step by step, and what each person involved gives and gets." />
    <nav className="st-subtabs" aria-label="Methodology views">
      <a href="#/studio/methodology/technical" aria-current={view === "technical" ? "page" : undefined}><Cpu size={15} /> Technical pipeline</a>
      <a href="#/studio/methodology/stakeholders" aria-current={view === "stakeholders" ? "page" : undefined}><Users size={15} /> Stakeholders &amp; SDG 9</a>
    </nav>
    {view === "technical" ? <Technical /> : <Stakeholders {...props} />}
  </>;
}

/* ------------------------------------------------------------------ technical */

type Zone = "member" | "network" | "hub";
const ZONES: Record<Zone, { title: string; note: string }> = {
  member: { title: "At the member's factory", note: "Runs on the member's own computer. Raw readings never leave." },
  network: { title: "Over the network", note: "The only thing that travels: a few kilobytes of model numbers." },
  hub: { title: "At the FabFederate hub", note: "Combines, checks and publishes the shared model." },
};
const STEPS: { zone: Zone; icon: LucideIcon; title: string; text: string }[] = [
  { zone: "member", icon: Activity, title: "Sensors on the CNC machine", text: "While the tool cuts, sensors record the cutting force and the vibration of the spindle in two directions." },
  { zone: "member", icon: Database, title: "Private member vault", text: "Readings are checked before they are stored: correct columns, sensible units and ranges, and the same file is never stored twice." },
  { zone: "member", icon: Gauge, title: "Local wear estimate", text: "The model in service estimates how worn the cutting tool is from each reading, right there on site." },
  { zone: "member", icon: BellRing, title: "Wear trend and alerts", text: "The trend is compared with the sector's wear limit, e.g. 0.16 mm for medical implants: “change tool in about 25 minutes”." },
  { zone: "member", icon: CalendarClock, title: "Sync on the member's schedule", text: "Manual, daily, weekly, monthly or end of quarter. While sharing is paused, nothing happens." },
  { zone: "member", icon: GraduationCap, title: "Local training", text: "A copy of the shared model practises on this member's measured readings and gets a little better for this shop." },
  { zone: "network", icon: Send, title: "Only model changes are sent", text: "The improved model numbers go to the hub. Not a single sensor reading is included." },
  { zone: "hub", icon: ShieldCheck, title: "Screening", text: "An update that changes the model 4× more than the typical member is rejected: likely a faulty sensor or corrupted file." },
  { zone: "hub", icon: Scale, title: "Weighted averaging", text: "FedAvg: the hub averages everyone's changes, bigger datasets counting more. FedProx also stops one unusual shop pulling the model off course." },
  { zone: "hub", icon: FlaskConical, title: "Benchmark check", text: "The new model is tested on a public machine (NUAA experiment W9) that no member owns, so the score is fair." },
  { zone: "hub", icon: Rocket, title: "Deploy only if better", text: "If the error went down it is deployed. If not, the old model stays. Any older version can be rolled back." },
  { zone: "member", icon: RefreshCw, title: "Back to every member", text: "All members now estimate wear with the improved model, including small shops that had little data of their own." },
];
const SAFEGUARDS = [
  { icon: Users, title: "At least 2 members per round", text: "No published model can be traced back to one company." },
  { icon: ShieldCheck, title: "Paused members are never contacted", text: "A member can stop sharing at any time from their own dashboard." },
  { icon: FlaskConical, title: "Benchmark gate", text: "A model that does worse on the public test machine is never deployed automatically." },
  { icon: Undo2, title: "One-click rollback", text: "Studio can put any earlier model back into service." },
  { icon: Database, title: "Input checks", text: "Wrong columns, impossible values, unit mix-ups and duplicate rows are caught before storage." },
  { icon: Network, title: "Outlier rejection", text: "With 3 or more members, abnormal updates are dropped before averaging." },
];

function Technical() {
  const groups: { zone: Zone; steps: { step: (typeof STEPS)[number]; n: number }[] }[] = [];
  STEPS.forEach((step, index) => {
    const last = groups[groups.length - 1];
    if (last && last.zone === step.zone) last.steps.push({ step, n: index + 1 });
    else groups.push({ zone: step.zone, steps: [{ step, n: index + 1 }] });
  });
  return <>
    <Panel title="The pipeline, step by step" lede="Follow one sensor reading from the machine to a better shared model and back again. Numbers show the order.">
      <ol className="st-flow" aria-label="FabFederate pipeline">
        {groups.map((group, gi) => <li key={gi} className={`st-lane st-lane-${group.zone}`}>
          <div className="st-lane-head"><strong>{ZONES[group.zone].title}</strong><span>{ZONES[group.zone].note}</span></div>
          <ol className="st-steps">
            {group.steps.map(({ step, n }) => <li key={n} value={n}>
              <span className="st-step-n" aria-hidden="true">{n}</span>
              <step.icon size={18} aria-hidden="true" />
              <div><h3>{step.title}</h3><p>{step.text}</p></div>
            </li>)}
          </ol>
          {gi < groups.length - 1 && <ArrowDown className="st-lane-arrow" size={18} aria-hidden="true" />}
        </li>)}
      </ol>
    </Panel>
    <Panel title="Safeguards" lede="What stops bad data, bad models or over-sharing from hurting anyone.">
      <ul className="st-safeguards">
        {SAFEGUARDS.map((item) => <li key={item.title}><item.icon size={18} aria-hidden="true" /><div><strong>{item.title}</strong><p>{item.text}</p></div></li>)}
      </ul>
    </Panel>
  </>;
}

/* ------------------------------------------------------------------ stakeholders */

const PEOPLE: { icon: LucideIcon; who: string; gives: string; gets: string }[] = [
  { icon: Wrench, who: "Shop-floor operator", gives: "Nothing extra. Keeps machining as usual.", gets: "An early warning on their phone before the tool wears out, instead of finding out from a ruined part." },
  { icon: CalendarClock, who: "Maintenance planner", gives: "Logs tool changes and plans them in the dashboard.", gets: "Tool changes planned at shift breaks, fewer surprise stoppages." },
  { icon: CheckCircle2, who: "Plant / quality manager", gives: "Occasional wear measurements to keep the model honest.", gets: "Fewer scrapped parts and a dated record of every tool decision for ISO 13485, AS9100 or IATF 16949 audits." },
  { icon: Factory, who: "Company owner", gives: "Model updates from their vault, on a schedule they choose.", gets: "Lower tooling and scrap cost, a model trained on far more data than they own, and their data stays private." },
  { icon: FlaskConical, who: "FabFederate team (us)", gives: "Runs the hub, trains and checks the shared model.", gets: "A better model each quarter without ever holding anyone's raw data or carrying that risk." },
  { icon: Globe2, who: "Wider industry and society", gives: "—", gets: "Tools used for their full life, less scrap and energy waste, and modern tech within reach of small workshops." },
];
const SDG = [
  { code: "9.4", title: "Resource-efficient industry", text: "Tools are used to their real limit instead of being thrown away early, and fewer parts are scrapped, saving metal, energy and money." },
  { code: "9.5", title: "Research capability", text: "Many small factories together build a dataset no single one could, and the public benchmark keeps results checkable." },
  { code: "9.b", title: "Domestic technology", text: "Local job shops get predictive maintenance that used to need a large company's data team, without giving their data away." },
];

function Stakeholders({ version }: StudioPageProps) {
  return <>
    <Panel title="Who is involved, and what's in it for them" lede="Everyone gives a little and gets more back. Nobody hands over their factory's raw data.">
      <div className="st-people" role="table" aria-label="Stakeholders">
        <div className="st-people-head" role="row"><span role="columnheader">Who</span><span role="columnheader">Gives</span><span role="columnheader">Gets</span></div>
        {PEOPLE.map((p) => <div className="st-person" role="row" key={p.who}>
          <span role="rowheader"><p.icon size={18} aria-hidden="true" /> <strong>{p.who}</strong></span>
          <span role="cell"><em>Gives</em>{p.gives}</span>
          <span role="cell"><em>Gets</em>{p.gets}</span>
        </div>)}
      </div>
    </Panel>
    <Panel title="How data and value flow" lede="Data stays home. Only model updates go up. An improved model and alerts come back down.">
      <FlowDiagram />
    </Panel>
    <Panel title="UN Sustainable Development Goal 9" lede="Industry, innovation and infrastructure: the three targets FabFederate contributes to.">
      <ul className="st-sdg">{SDG.map((item) => <li key={item.code}><span>{item.code}</span><div><strong>{item.title}</strong><p>{item.text}</p></div></li>)}</ul>
    </Panel>
    <LiveLedger version={version} />
  </>;
}

function FlowDiagram() {
  const members = ["Medical shop", "Aerospace shop", "Automotive shop"];
  return <figure className="st-flowsvg">
    <svg viewBox="0 0 680 300" role="img" aria-labelledby="flow-title flow-desc">
      <title id="flow-title">Data and value flow</title>
      <desc id="flow-desc">Three member factories each keep their readings in a locked vault. Each sends only model updates to the FabFederate hub. The hub sends an improved model and alerts back to all of them.</desc>
      <defs>
        <marker id="st-arrow-up" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--amber)" /></marker>
        <marker id="st-arrow-down" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--primary)" /></marker>
      </defs>
      {members.map((name, i) => {
        const y = 22 + i * 92;
        return <g key={name}>
          <rect x="8" y={y} width="220" height="76" rx="3" className="st-svg-box" />
          <text x="22" y={y + 26} className="st-svg-title">{name}</text>
          <text x="22" y={y + 48} className="st-svg-note">Readings locked in own vault</text>
          <text x="22" y={y + 64} className="st-svg-note">never leave the site</text>
          <path d={`M232,${y + 26} C330,${y + 26} 360,130 446,128`} className="st-svg-up" markerEnd="url(#st-arrow-up)" />
          <path d={`M446,170 C360,172 330,${y + 54} 232,${y + 54}`} className="st-svg-down" markerEnd="url(#st-arrow-down)" />
        </g>;
      })}
      <rect x="450" y="96" width="222" height="108" rx="3" className="st-svg-hub" />
      <text x="466" y="126" className="st-svg-title">FabFederate hub</text>
      <text x="466" y="148" className="st-svg-note">combines updates, tests on a</text>
      <text x="466" y="164" className="st-svg-note">public machine, deploys if better</text>
      <text x="466" y="186" className="st-svg-note">holds no raw readings</text>
    </svg>
    <ol className="st-flow-mobile" aria-hidden="true">
      <li className="is-member"><strong>Each member factory</strong><span>Readings locked in its own vault. They never leave the site.</span></li>
      <li className="is-up"><ArrowUp size={16} aria-hidden="true" /> Model updates (a few KB) go up</li>
      <li className="is-hub"><strong>FabFederate hub</strong><span>Combines updates, tests on a public machine, deploys if better. Holds no raw readings.</span></li>
      <li className="is-down"><ArrowDown size={16} aria-hidden="true" /> Improved model and wear alerts come back to every member</li>
    </ol>
    <figcaption className="st-chart-legend">
      <span><i style={{ background: "var(--amber)" }} /> model updates (a few KB) go up</span>
      <span><i style={{ background: "var(--primary)" }} /> improved model and wear alerts come back</span>
    </figcaption>
  </figure>;
}

/* ------------------------------------------------------------------ live ledger */

type Actor = LedgerEvent["actor"];
const ACTORS: Record<Actor, { label: string; icon: LucideIcon; color: string }> = {
  client: { label: "Member site", icon: Factory, color: "var(--sage)" },
  hub: { label: "Hub", icon: Network, color: "var(--amber)" },
  studio: { label: "Studio", icon: FlaskConical, color: "var(--primary)" },
  scheduler: { label: "Scheduler", icon: CalendarClock, color: "var(--orange)" },
};

function LiveLedger({ version }: { version: number }) {
  const [tick, setTick] = useState(0);
  const [actor, setActor] = useState<Actor | "all">("all");
  const ledger = useLoad(() => portalApi.ledger(80), [version, tick]);
  const overview = useLoad(() => portalApi.overview(), [version]);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const names = useMemo(() => Object.fromEntries((overview.data?.members ?? []).map((m) => [m.id, m.name])), [overview.data]);
  return <Panel title="Live data-flow log" lede="Every event in the federation as it happens: uploads stored in vaults, syncs, model updates and deployments. Refreshes every 10 seconds."
    aside={<span className="st-live" aria-hidden="true"><i /> live</span>}>
    <div className="st-filter" role="group" aria-label="Filter by who acted">
      <button type="button" aria-pressed={actor === "all"} onClick={() => setActor("all")}>Everyone</button>
      {(Object.keys(ACTORS) as Actor[]).map((id) => <button type="button" key={id} aria-pressed={actor === id} onClick={() => setActor(id)}>{ACTORS[id].label}</button>)}
    </div>
    <LoadGate load={ledger} label="the data-flow log">{(events) => {
      const shown = events.filter((event) => actor === "all" || event.actor === actor);
      if (shown.length === 0) return <Empty>No events yet for this filter.</Empty>;
      return <ol className="st-ledger" aria-live="polite">
        {shown.map((event) => {
          const info = ACTORS[event.actor] ?? ACTORS.hub;
          return <li key={event.id}>
            <span className="st-ledger-icon" style={{ ["--actor" as string]: info.color }} title={info.label}><info.icon size={15} aria-hidden="true" /></span>
            <div>
              <p>{event.message}</p>
              <small className="st-muted">{info.label}{event.org_id ? ` · ${names[event.org_id] ?? event.org_id}` : ""} · <time dateTime={event.at}>{timeAgo(event.at)}</time></small>
            </div>
          </li>;
        })}
      </ol>;
    }}</LoadGate>
  </Panel>;
}
