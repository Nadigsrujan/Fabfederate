import { createContext, useContext, useEffect, useState } from "react";
import { Activity as ActivityIcon, ArrowLeftRight, CalendarClock, Factory, Home, IndianRupee, ShieldCheck } from "lucide-react";
import { portalApi } from "@/portal/api";
import { PhoneAccess } from "@/portal/PhoneAccess";
import type { OrgSummary, PortalMeta } from "@/portal/types";
import { ErrorState, Loading, SectorChip, go, orgHref, rememberOrg, storedOrg, usePolling } from "./shared";
import { CompanyPicker } from "./Onboarding";
import { FleetHome } from "./Fleet";
import { MachineDetail } from "./MachineDetail";
import { DataSharing } from "./DataSharing";
import { Planner } from "./Planner";
import { ActivityPage } from "./Activity";
import { ValuePage } from "./Value";
import "@/portal/portal.css";
import "./client.css";

export interface ClientCtx { orgId: string; meta: PortalMeta | null; summary: OrgSummary; reload: () => Promise<void> }
const Ctx = createContext<ClientCtx | null>(null);
export const useClient = () => { const value = useContext(Ctx); if (!value) throw new Error("useClient outside ClientApp"); return value; };

const TABS = [
  { id: "", label: "Fleet", icon: Factory },
  { id: "plan", label: "Plan", icon: CalendarClock },
  { id: "data", label: "Data", icon: ShieldCheck },
  { id: "activity", label: "Activity", icon: ActivityIcon },
  { id: "value", label: "Value", icon: IndianRupee },
] as const;

function useMeta() {
  const [meta, setMeta] = useState<PortalMeta | null>(null);
  useEffect(() => { portalApi.meta().then(setMeta).catch(() => setMeta(null)); }, []);
  return meta;
}

export function ClientApp({ segments }: { segments: string[] }) {
  const meta = useMeta();
  const [orgId, ...rest] = segments;
  useEffect(() => {
    // Phones reopen straight into their own fleet.
    if (!orgId) { const last = storedOrg(); if (last) window.location.replace(orgHref(last)); }
  }, [orgId]);
  useEffect(() => { document.title = "FabFederate · Client portal"; }, []);
  if (!orgId) return <CompanyPicker meta={meta} />;
  return <OrgShell key={orgId} orgId={orgId} view={rest} meta={meta} />;
}

function OrgShell({ orgId, view, meta }: { orgId: string; view: string[]; meta: PortalMeta | null }) {
  const { data, error, loading, reload } = usePolling(() => portalApi.org(orgId, 60), [orgId]);
  useEffect(() => { if (data) rememberOrg(orgId); }, [data, orgId]);
  useEffect(() => { document.documentElement.scrollTop = 0; }, [view.join("/")]);
  const tab = view[0] === "machine" ? "" : (view[0] ?? "");
  const switchCompany = () => { rememberOrg(null); go("#/client"); };

  let body;
  if (loading && !data) body = <Loading label="Loading your machines…" />;
  else if (!data) {
    const missing = /not found|unknown/i.test(error);
    body = missing
      ? <ErrorState message={`We couldn't find a company called “${orgId}”. It may have left FabFederate.`}>
          <button type="button" className="c-btn primary" onClick={switchCompany}>Choose a company</button></ErrorState>
      : <ErrorState message={error} onRetry={reload} />;
  } else {
    const ctx: ClientCtx = { orgId, meta, summary: data, reload };
    const page = view[0] === "machine" && view[1] ? <MachineDetail machineId={view[1]} />
      : tab === "plan" ? <Planner /> : tab === "data" ? <DataSharing onLeft={switchCompany} />
      : tab === "activity" ? <ActivityPage /> : tab === "value" ? <ValuePage /> : <FleetHome />;
    body = <Ctx.Provider value={ctx}>
      {error && <p className="c-offline" role="status">Connection lost — showing the last data we had. Retrying every 15 seconds.</p>}
      {page}
    </Ctx.Provider>;
  }

  return <div className="c-app">
    <a className="skip-link" href="#client-main" onClick={(e) => { e.preventDefault(); document.getElementById("client-main")?.focus(); }}>Skip to content</a>
    <aside className="c-side" aria-label="Client portal">
      <a className="c-brand" href="#/"><span className="c-brand-mark" aria-hidden="true">FF</span><span>FabFederate<small>Member portal</small></span></a>
      <nav className="c-nav" aria-label="Sections">
        {TABS.map(({ id, label, icon: Icon }) => <a key={id || "fleet"} href={orgHref(orgId, ...(id ? [id] : []))}
          className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined}><Icon size={18} /><span>{label}</span></a>)}
      </nav>
      <div className="c-side-foot">
        <button type="button" className="c-link" onClick={switchCompany}><ArrowLeftRight size={15} /> Switch company</button>
        <a className="c-link" href="#/"><Home size={15} /> FabFederate home</a>
      </div>
    </aside>
    <div className="c-main-wrap">
      <header className="c-top">
        <div className="c-top-org">
          <strong>{data?.org.name ?? orgId}</strong>
          {data && <SectorChip sector={data.org.sector} meta={meta} small />}
        </div>
        <div className="c-top-actions">
          <span className="c-hide-sm"><PhoneAccess /></span>
          <button type="button" className="c-icon-btn c-show-sm" onClick={switchCompany} aria-label="Switch company"><ArrowLeftRight size={18} /></button>
        </div>
      </header>
      <main id="client-main" className="c-main" tabIndex={-1}>{body}</main>
    </div>
    <nav className="c-tabbar" aria-label="Sections">
      {TABS.map(({ id, label, icon: Icon }) => <a key={id || "fleet"} href={orgHref(orgId, ...(id ? [id] : []))}
        className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined}><Icon size={20} /><span>{label}</span></a>)}
    </nav>
  </div>;
}
