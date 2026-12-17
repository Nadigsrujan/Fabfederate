import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudioApp } from "@/studio/StudioApp";

const overview = {
  totals: { members: 2, machines: 3, readings: 1200, labelled: 300, queued_batches: 1, rounds: 1, alerts: 1 },
  members: [
    { id: "med", name: "Sushrut MedTech", sector: "medical", site: "Peenya", schedule: "weekly", share_mode: "updates_only", machines: 2,
      readings: 800, labelled: 200, uploads: 3, queued: 1, pending: 0, last_sync_at: null, next_sync_at: null, overdue: false,
      quality: 0.82, demo: true, paused: false, status_counts: { critical: 1, replace_soon: 0, watch: 0, healthy: 1, no_data: 0 } },
    { id: "aero", name: "Deccan Aero", sector: "aerospace", site: null, schedule: "quarter_end", share_mode: "updates_only", machines: 1,
      readings: 400, labelled: 100, uploads: 2, queued: 0, pending: 0, last_sync_at: null, next_sync_at: null, overdue: false,
      quality: 0.4, demo: true, paused: true, status_counts: { critical: 0, replace_soon: 0, watch: 0, healthy: 1, no_data: 0 } },
  ],
  sectors: { medical: { label: "Medical devices", color: "#5eead4", members: 1, machines: 2 }, aerospace: { label: "Aerospace", color: "#93c5fd", members: 1, machines: 1 } },
  alerts: [{ machine_id: "m1", machine_name: "Bone-screw lathe", org_id: "med", org_name: "Sushrut MedTech", status: "critical",
    headline: "Wear limit reached", current_wear_mm: 0.17, limit_mm: 0.16, minutes_to_limit: 0, sector: "medical" }],
  models: [{ version: 1, created_at: "2026-12-01T00:00:00Z", round_id: 1, algorithm: "fedavg", benchmark_mae: 0.05, samples: 300, members: 2, deployed: 1, notes: null }],
  recent_rounds: [], deployed_version: 1,
};
const ledger = [
  { id: 2, at: "2026-12-17T04:00:00Z", actor: "client", org_id: "med", stage: "upload", message: "208 readings stored in vault", data: {} },
  { id: 1, at: "2026-12-17T03:00:00Z", actor: "studio", org_id: null, stage: "deployed", message: "Model v1 deployed to all members", data: { version: 1 } },
];

function mockFetch() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.includes("/studio/overview") ? overview : url.includes("/studio/ledger") ? ledger
      : url.includes("/meta") ? { sectors: {}, schedules: { weekly: "Every Sunday at 23:00", quarter_end: "End of each quarter" }, lan_addresses: [] } : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  });
}

beforeEach(() => { vi.stubGlobal("fetch", mockFetch()); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("StudioApp", () => {
  it("shows the stakeholder methodology with the live data-flow log, filterable by actor", async () => {
    render(<StudioApp segments={["methodology", "stakeholders"]} />);
    expect(screen.getByRole("heading", { name: "Methodology", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Shop-floor operator")).toBeInTheDocument();
    expect(screen.getByText("Resource-efficient industry")).toBeInTheDocument();
    expect(await screen.findByText("208 readings stored in vault")).toBeInTheDocument();
    expect(screen.getByText(/Member site · Sushrut MedTech/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Studio" }));
    expect(screen.queryByText("208 readings stored in vault")).not.toBeInTheDocument();
    expect(screen.getByText("Model v1 deployed to all members")).toBeInTheDocument();
  });

  it("shows the technical pipeline by default with safeguards", () => {
    render(<StudioApp segments={["methodology"]} />);
    const pipeline = screen.getByRole("list", { name: "FabFederate pipeline" });
    expect(within(pipeline).getByText("Only model changes are sent")).toBeInTheDocument();
    expect(screen.getByText("At least 2 members per round")).toBeInTheDocument();
  });

  it("overview lists KPIs and fleet alerts; members page flags paused sharing", async () => {
    const { unmount } = render(<StudioApp segments={[]} />);
    expect(await screen.findByText("Bone-screw lathe")).toBeInTheDocument();
    expect(screen.getByText("Machines needing attention")).toBeInTheDocument();
    unmount();
    render(<StudioApp segments={["members"]} />);
    expect(await screen.findByText(/Sharing paused by member/)).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Data quality for Sushrut MedTech" })).toHaveAttribute("aria-valuenow", "82");
  });

  it("shows a friendly error with retry when the hub is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    render(<StudioApp segments={["models"]} />);
    expect(await screen.findByText(/hub is not answering/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Try again/ })).toBeInTheDocument();
  });
});
