import { useEffect, useRef, useState } from "react";
import { BookOpenText, Boxes, BrainCircuit, Building2, FlaskConical, Home, LayoutDashboard, MoreHorizontal, Network, RotateCcw } from "lucide-react";
import { portalApi } from "@/portal/api";
import { PhoneAccess } from "@/portal/PhoneAccess";
import { TitleBlockProvider } from "@/portal/drawing";
import "@/portal/portal.css";
import "./studio.css";
import { ConfirmButton, friendlyError, useLoad } from "./ui";
import { OverviewPage } from "./OverviewPage";
import { MembersPage } from "./MembersPage";
import { TrainingPage } from "./TrainingPage";
import { ModelsPage } from "./ModelsPage";
import { MethodologyPage } from "./MethodologyPage";
import type { PortalMeta } from "@/portal/types";

export interface StudioPageProps {
  meta: PortalMeta | null;
  /** Changes whenever shared data (members, rounds, models) changed; pages reload on it. */
  version: number;
  /** Call after an action that changes data, so every page refreshes. */
  changed: () => void;
  segments: string[];
}

const TABS = [
  { id: "overview", label: "Overview", short: "Overview", icon: LayoutDashboard },
  { id: "members", label: "Members", short: "Members", icon: Building2 },
  { id: "training", label: "Training rounds", short: "Training", icon: BrainCircuit },
  { id: "models", label: "Model versions", short: "Models", icon: Boxes },
  { id: "methodology", label: "Methodology", short: "Method", icon: Network },
] as const;

export function StudioApp({ segments }: { segments: string[] }) {
  const tab = TABS.some((item) => item.id === segments[0]) ? segments[0] : "overview";
  const [version, setVersion] = useState(0);
  const meta = useLoad(() => portalApi.meta(), []);
  const changed = () => setVersion((value) => value + 1);
  const props: StudioPageProps = { meta: meta.data, version, changed, segments: segments.slice(1) };
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { document.title = `${TABS.find((item) => item.id === tab)?.label ?? "Studio"} · FabFederate Studio`; }, [tab]);

  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const sheet = TABS.findIndex((item) => item.id === tab) + 1;
  const titleRows = [
    { label: "Drawing", value: "FabFederate Studio" },
    { label: "Sheet", value: `${sheet} of ${TABS.length}` },
    { label: "Model in service", value: meta.data?.deployed_version ? `v${meta.data.deployed_version}` : "none yet" },
    { label: "Date", value: today },
  ];

  return <div className="st-shell">
    <a href="#studio-main" className="skip-link" onClick={(event) => { event.preventDefault(); mainRef.current?.focus(); }}>Skip to content</a>
    <header className="st-appbar">
      <a className="st-brand" href="#/" aria-label="FabFederate home">
        <span className="brand-icon" aria-hidden="true"><FlaskConical size={17} /></span>
        <span>FabFederate <small>Studio</small></span>
      </a>
      <nav className="st-nav" aria-label="Studio sections">
        {TABS.map(({ id, label, short, icon: Icon }) =>
          <a key={id} href={`#/studio/${id}`} className={`st-nav-item${tab === id ? " active" : ""}`} aria-current={tab === id ? "page" : undefined}>
            <Icon size={17} aria-hidden="true" /><span className="st-nav-long">{label}</span><span className="st-nav-short">{short}</span>
          </a>)}
        <a href="#overview" className="st-nav-item st-nav-research"><BookOpenText size={17} aria-hidden="true" /><span className="st-nav-long">Research evidence</span><span className="st-nav-short">Research</span></a>
      </nav>
      <div className="st-bar-actions">
        <a className="st-home-link" href="#/" aria-label="FabFederate home"><Home size={16} /></a>
        <PhoneAccess path={`#/studio/${tab}`} label="Open on phone" />
        <StudioMenu onReset={changed} />
      </div>
    </header>

    <TitleBlockProvider rows={titleRows}>
      <main id="studio-main" ref={mainRef} tabIndex={-1} className="st-main">
        {tab === "overview" && <OverviewPage {...props} />}
        {tab === "members" && <MembersPage {...props} />}
        {tab === "training" && <TrainingPage {...props} />}
        {tab === "models" && <ModelsPage {...props} />}
        {tab === "methodology" && <MethodologyPage {...props} />}
        <p className="st-foot">Studio sees counts, quality and model scores. Member sensor readings never leave their own vault.</p>
      </main>
    </TitleBlockProvider>
  </div>;
}

/** Small overflow menu holding the rarely used, destructive "reset demo" action. */
function StudioMenu({ onReset }: { onReset: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const reset = async () => {
    setBusy(true); setNote(null);
    try { await portalApi.resetDemo(); setNote("Demo data restored."); onReset(); }
    catch (error) { setNote(friendlyError(error)); }
    finally { setBusy(false); }
  };
  return <div className="st-menu" ref={ref}>
    <button type="button" className="button button-ghost button-icon" aria-label="More actions" aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal size={18} /></button>
    {open && <div className="st-menu-pop">
      <p>Rebuild the demo from scratch: every member, reading, training round and model version is wiped and the four demo companies are set up again. Takes a few seconds; cannot be undone.</p>
      <ConfirmButton confirmText="Reset everything?" onConfirm={reset} disabled={busy}><RotateCcw size={14} /> {busy ? "Resetting…" : "Reset demo data"}</ConfirmButton>
      {note && <p role="status" className="st-menu-note">{note}</p>}
    </div>}
  </div>;
}
