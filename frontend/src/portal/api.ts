import { request } from "@/lib/experiments";
import type {
  LedgerEvent, Machine, MachineInsight, Maintenance, ModelVersion, Org, OrgListItem, OrgSummary, PortalMeta,
  Round, RoundRequest, Schedule, SectorId, ShareMode, StudioOverview, Upload,
} from "@/portal/types";

const json = (method: string, body?: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
});
const base = "/api/portal";
const o = (orgId: string) => `${base}/orgs/${encodeURIComponent(orgId)}`;

export const portalApi = {
  meta: () => request<PortalMeta>(`${base}/meta?port=${window.location.port || 80}`),
  templateUrl: `${base}/template.csv`,

  // client portal
  orgs: () => request<OrgListItem[]>(`${base}/orgs`),
  createOrg: (body: { name: string; sector: SectorId; site?: string; contact?: string; schedule?: Schedule; share_mode?: ShareMode }) =>
    request<Org>(`${base}/orgs`, json("POST", body)),
  org: (orgId: string, points = 80) => request<OrgSummary>(`${o(orgId)}?points=${points}`),
  leave: (orgId: string) => request<{ deleted: string }>(`${o(orgId)}?confirm=${encodeURIComponent(orgId)}`, { method: "DELETE" }),
  setPolicy: (orgId: string, body: { schedule?: Schedule; share_mode?: ShareMode; auto_contribute?: boolean; paused?: boolean }) =>
    request<Org>(`${o(orgId)}/policy`, json("PUT", body)),
  sync: (orgId: string) => request<{ queued_batches: number; queued_labelled: number }>(`${o(orgId)}/sync`, json("POST")),
  addMachine: (orgId: string, body: { name: string; machine_type?: string; sector?: SectorId | null; material?: string; tool?: string; shift_hours?: number }) =>
    request<Machine>(`${o(orgId)}/machines`, json("POST", body)),
  machine: (orgId: string, machineId: string, points = 200) =>
    request<MachineInsight>(`${o(orgId)}/machines/${encodeURIComponent(machineId)}?points=${points}`),
  uploadCsv: (orgId: string, machineId: string, content: string, filename?: string) =>
    request<Upload>(`${o(orgId)}/machines/${encodeURIComponent(machineId)}/uploads`, json("POST", { content, filename })),
  streamBatch: (orgId: string, machineId: string) =>
    request<Upload>(`${o(orgId)}/machines/${encodeURIComponent(machineId)}/stream`, json("POST")),
  toolChange: (orgId: string, machineId: string) =>
    request<Machine>(`${o(orgId)}/machines/${encodeURIComponent(machineId)}/tool-change`, json("POST")),
  acknowledge: (orgId: string, machineId: string, status: string) =>
    request<{ acked: boolean }>(`${o(orgId)}/machines/${encodeURIComponent(machineId)}/ack`, json("POST", { status })),
  planMaintenance: (orgId: string, body: { machine_id: string; planned_for: string; note?: string }) =>
    request<Maintenance>(`${o(orgId)}/maintenance`, json("POST", body)),
  maintenanceDone: (orgId: string, itemId: number) => request<Maintenance>(`${o(orgId)}/maintenance/${itemId}/done`, json("POST")),
  activity: (orgId: string, limit = 50) => request<LedgerEvent[]>(`${o(orgId)}/activity?limit=${limit}`),

  // studio (creators)
  overview: () => request<StudioOverview>(`${base}/studio/overview`),
  rounds: () => request<Round[]>(`${base}/studio/rounds`),
  startRound: (body: RoundRequest) => request<Round>(`${base}/studio/rounds`, json("POST", body)),
  models: () => request<ModelVersion[]>(`${base}/studio/models`),
  deploy: (version: number) => request<{ deployed_version: number }>(`${base}/studio/models/${version}/deploy`, json("POST")),
  runScheduler: (simulate?: Schedule) =>
    request<{ synced: { org_id: string; queued_batches: number }[] }>(`${base}/studio/scheduler/run${simulate ? `?simulate=${simulate}` : ""}`, json("POST")),
  ledger: (limit = 80) => request<LedgerEvent[]>(`${base}/studio/ledger?limit=${limit}`),
  resetDemo: () => request<{ seeded: boolean }>(`${base}/studio/demo/reset`, json("POST")),
};

export const statusLabel: Record<string, string> = {
  critical: "Change now", replace_soon: "Change soon", watch: "Watch", healthy: "Healthy", no_data: "No data",
};
export const statusColor: Record<string, string> = {
  critical: "var(--danger)", replace_soon: "var(--amber)", watch: "var(--foreground)", healthy: "var(--sage)", no_data: "var(--neutral-trace)",
};

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "never";
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  const future = seconds < 0; const s = Math.abs(seconds);
  const text = s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} days`;
  return text === "just now" ? text : future ? `in ${text}` : `${text} ago`;
}
