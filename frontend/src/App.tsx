import { useEffect, useState } from "react";
import { ResearchWorkspace } from "@/research/ResearchWorkspace";
import { StudioApp } from "@/studio/StudioApp";
import { ClientApp } from "@/client/ClientApp";
import { HomePage } from "@/portal/HomePage";

const RESEARCH = new Set(["overview", "experiments", "clients", "dataset", "estimate"]);

/** Hash routes: #/ (choose role), #/studio/<tab>, #/client/<org>/<tab>/<id>, #overview… (research). */
export function parseHash(hash: string) {
  const raw = hash.replace(/^#/, "");
  if (RESEARCH.has(raw)) return { area: "research" as const, segments: [raw] };
  const segments = raw.replace(/^\//, "").split("/").filter(Boolean).map(decodeURIComponent);
  if (segments[0] === "studio") return { area: "studio" as const, segments: segments.slice(1) };
  if (segments[0] === "client") return { area: "client" as const, segments: segments.slice(1) };
  return { area: "home" as const, segments: [] };
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => { if (window.location.hash !== "#main-content") setHash(window.location.hash); };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const route = parseHash(hash);
  if (route.area === "research") return <ResearchWorkspace />;
  if (route.area === "studio") return <StudioApp segments={route.segments} />;
  if (route.area === "client") return <ClientApp segments={route.segments} />;
  return <HomePage />;
}
