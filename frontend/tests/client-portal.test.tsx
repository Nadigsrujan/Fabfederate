import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ClientApp } from "@/client/ClientApp";
import { timeLeft } from "@/client/shared";

const machine = (id: string, name: string, status: string, health: number, wear: number, minutes: number | null) => ({
  machine_id: id, machine_name: name, org_id: "acme", sector: "medical", limit_mm: 0.16, readings: 500, status, health,
  current_wear_mm: wear, wear_rate_mm_per_hour: 0.02, minutes_to_limit: minutes, shifts_to_limit: null, last_reading_at: new Date().toISOString(),
  headline: status === "critical" ? "Wear limit reached" : "Healthy", recommendation: "", series: [], projection: [], signals: [], measured_points: 0,
  acknowledged: false,
  machine: { id, org_id: "acme", name, machine_type: "Swiss-type lathe", sector: null, material: null, tool: null, shift_hours: 8, created_at: "", demo_source: null, demo_cursor: 0 },
});

const summary = {
  org: { id: "acme", name: "Acme MedTech", sector: "medical", site: null, contact: null, schedule: "weekly", share_mode: "updates_only", auto_contribute: true, paused: false, demo: false, created_at: "", last_sync_at: null },
  sector: { label: "Medical devices", standard: "ISO 13485", limit_mm: 0.16, color: "#5eead4", description: "" },
  machines: [machine("m-ok", "Healthy cell", "healthy", 0.7, 0.05, 300), machine("m-bad", "Worn lathe", "critical", 0, 0.17, 0)],
  status_counts: { critical: 1, replace_soon: 0, watch: 0, healthy: 1, no_data: 0 },
  maintenance: [], uploads: [], contributions: [],
  sync: { schedule: "weekly", last_sync_at: null, next_sync_at: null, overdue: false, pending_uploads: 2, pending_labelled: 10 },
  totals: { readings: 1000, uploads: 2, labelled: 10, contributed: 0 }, deployed_version: 2,
};

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

it("shows fleet machines sorted by urgency with an alert to acknowledge", async () => {
  const fetchMock = vi.fn((url: string) => {
    if (url.startsWith("/api/portal/meta")) return json({ sectors: {}, schedules: { weekly: "Every Sunday at 23:00" }, share_modes: {}, machine_types: [], features: [], wear_unit: "mm", deployed_version: 2, lan_addresses: [], port: 80, has_members: true });
    if (url.endsWith("/ack")) return json({ acked: true });
    if (url.startsWith("/api/portal/orgs/acme")) return json(summary);
    return json({ detail: "not found" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<ClientApp segments={["acme"]} />);

  const cards = await screen.findAllByRole("link", { name: /Worn lathe|Healthy cell/ });
  const cardList = within(screen.getByRole("region", { name: "Machines" })).getAllByRole("heading", { level: 2 });
  expect(cardList.map((h) => h.textContent)).toEqual(["Worn lathe", "Healthy cell"]);
  expect(cards.length).toBeGreaterThan(0);
  expect(screen.getByText(/1 of 2 machines needs attention/)).toBeInTheDocument();
  expect(screen.getByText("Every Sunday at 23:00")).toBeInTheDocument();
  await waitFor(() => expect(localStorage.getItem("ff.client.org")).toBe("acme"));

  await userEvent.click(screen.getByRole("button", { name: "Acknowledge" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/portal/orgs/acme/machines/m-bad/ack", expect.objectContaining({ method: "POST" })));
});

it("shows a friendly message when the hub is unreachable", async () => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
  render(<ClientApp segments={["acme"]} />);
  expect(await screen.findByText(/Can't reach the FabFederate hub/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Try again/ })).toBeInTheDocument();
});

it("describes time left in plain words", () => {
  expect(timeLeft(null)).toBe("Not known yet");
  expect(timeLeft(0)).toBe("Limit reached");
  expect(timeLeft(12)).toBe("about 12 cutting min");
  expect(timeLeft(150)).toBe("about 2.5 cutting hours");
  expect(timeLeft(60 * 24, 8)).toBe("about 3 shifts");
});
