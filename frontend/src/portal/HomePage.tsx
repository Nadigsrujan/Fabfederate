import { useEffect, useState } from "react";
import { ArrowRight, Factory, FlaskConical, ShieldCheck } from "lucide-react";
import { portalApi } from "@/portal/api";
import { PhoneAccess } from "@/portal/PhoneAccess";
import "@/portal/portal.css";

export function HomePage() {
  const [version, setVersion] = useState<number | null>(null);
  useEffect(() => { document.title = "FabFederate"; portalApi.meta().then((m) => setVersion(m.deployed_version)).catch(() => undefined); }, []);
  return <main className="home-page">
    <header className="home-header">
      <span className="home-brand">FabFederate</span>
      <PhoneAccess path="#/client" />
    </header>
    <section className="home-hero">
      <p className="home-kicker">Shared learning for CNC tool wear</p>
      <h1>Factories learn together.<br /><span>Their data stays home.</span></h1>
      <p className="home-lede">Member workshops send sensor readings into their own private vault. FabFederate trains one wear model
        across all of them without moving their data, and sends every member early warnings before a cutting tool wears out.</p>
    </section>
    <section className="home-roles" aria-label="Choose your view">
      <a className="home-role" href="#/client">
        <Factory size={28} />
        <h2>Client portal</h2>
        <p>For member companies. See every machine’s tool health, get “change the tool soon” alerts, upload readings or let them sync on a schedule.</p>
        <span>Open client portal <ArrowRight size={16} /></span>
      </a>
      <a className="home-role" href="#/studio">
        <FlaskConical size={28} />
        <h2>FabFederate Studio</h2>
        <p>For the FabFederate team. Watch the federation, run training rounds, release model versions and explain how data flows.</p>
        <span>Open Studio <ArrowRight size={16} /></span>
      </a>
    </section>
    <footer className="home-footer"><ShieldCheck size={15} /> Raw readings never leave a member’s vault · {version ? `Model v${version} in service` : "No model released yet"}</footer>
  </main>;
}
