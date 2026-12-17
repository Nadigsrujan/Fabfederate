import { useEffect, useState } from "react";
import { ArrowRight, Factory, FlaskConical, ShieldCheck } from "lucide-react";
import { portalApi } from "@/portal/api";
import { PhoneAccess } from "@/portal/PhoneAccess";
import { WearDimension } from "@/portal/drawing";
import "@/portal/portal.css";

export function HomePage() {
  const [version, setVersion] = useState<number | null>(null);
  useEffect(() => { document.title = "FabFederate"; portalApi.meta().then((m) => setVersion(m.deployed_version)).catch(() => undefined); }, []);
  return <div className="home-page">
    <header className="home-header">
      <span className="home-brand">FabFederate</span>
      <PhoneAccess path="#/client" />
    </header>
    <main className="home-body">
      <section className="home-hero">
        <div>
          <h1>Factories learn together.<br /><span>Their data stays home.</span></h1>
          <p className="home-lede">Member workshops send sensor readings into their own private vault. FabFederate trains one wear model
            across all of them without moving their data, and sends every member early warnings before a cutting tool wears out.</p>
        </div>
        <figure className="home-figure" aria-label="Example of a wear reading">
          <p><strong>Example reading.</strong> A milling insert at 0.111 mm of wear, against the 0.16 mm limit for medical parts.</p>
          <WearDimension wear={0.111} limit={0.16} status="watch" />
        </figure>
      </section>
      <section className="home-roles" aria-label="Choose your view">
        <a className="home-role" href="#/client">
          <Factory size={30} />
          <h2>Client portal</h2>
          <p>For member companies. See every machine’s tool health, get “change the tool soon” alerts, upload readings or let them sync on a schedule.</p>
          <span>Open client portal <ArrowRight size={17} /></span>
        </a>
        <a className="home-role" href="#/studio">
          <FlaskConical size={30} />
          <h2>FabFederate Studio</h2>
          <p>For the FabFederate team. Watch the federation, run training rounds, release model versions and explain how data flows.</p>
          <span>Open Studio <ArrowRight size={17} /></span>
        </a>
      </section>
      <footer className="home-footer"><ShieldCheck size={16} /> Raw readings never leave a member’s vault · {version ? `Model v${version} in service` : "No model released yet"}</footer>
    </main>
  </div>;
}
