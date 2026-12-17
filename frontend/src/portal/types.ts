// Shared contract for /api/portal (see src/portal/router.py). Keep in sync with the backend.

export type SectorId = "medical" | "aerospace" | "automotive" | "mould_die" | "energy" | "industrial";
export type Schedule = "manual" | "daily" | "weekly" | "monthly" | "quarter_end";
export type ShareMode = "updates_only" | "updates_and_stats";
export type Status = "critical" | "replace_soon" | "watch" | "healthy" | "no_data";

export interface Sector { label: string; standard: string; limit_mm: number; color: string; description: string }

export interface PortalMeta {
  sectors: Record<SectorId, Sector>;
  schedules: Record<Schedule, string>;
  share_modes: Record<ShareMode, string>;
  machine_types: string[];
  features: { name: string; label: string }[];
  wear_unit: string;
  deployed_version: number | null;
  lan_addresses: string[];
  port: number;
  has_members: boolean;
}

export interface OrgListItem { id: string; name: string; sector: SectorId; site: string | null }

export interface Org {
  id: string; name: string; sector: SectorId; site: string | null; contact: string | null;
  schedule: Schedule; share_mode: ShareMode; auto_contribute: boolean; paused: boolean; demo: boolean;
  created_at: string; last_sync_at: string | null;
}

export interface Machine {
  id: string; org_id: string; name: string; machine_type: string | null; sector: SectorId | null;
  material: string | null; tool: string | null; shift_hours: number; created_at: string;
  demo_source: string | null; demo_cursor: number; demo_remaining?: number;
}

export interface SeriesPoint { t: number; wear: number; measured: number | null; at: string }
export interface Signal { kind: "sensor_range" | "vibration_rise"; feature?: string; share: number; message: string }

export interface MachineInsight {
  machine_id: string; machine_name: string; org_id: string; sector: SectorId; limit_mm: number; readings: number;
  status: Status;
  health: number | null;              // 0..1, 1 = fresh insert
  current_wear_mm: number | null;
  wear_rate_mm_per_hour: number | null;
  minutes_to_limit: number | null;    // cutting minutes until the sector limit
  shifts_to_limit: number | null;
  cut_minutes?: number;
  last_reading_at: string | null;
  model_version?: number | null;
  headline: string;
  recommendation: string;
  series: SeriesPoint[];
  projection?: { t: number; wear: number }[];
  signals: Signal[];
  measured_points: number;
  machine: Machine;
  acknowledged?: boolean;
  uploads?: Upload[];                 // only on the single-machine endpoint
}

export interface Upload {
  id: string; org_id: string; machine_id: string; created_at: string;
  source: "csv" | "sensor_stream" | string; rows: number; labelled: number;
  status: "in_vault" | "queued" | "contributed"; round_id: number | null; model_version: number | null;
  note: string | null;
}

export interface SyncState {
  schedule: Schedule; last_sync_at: string | null; next_sync_at: string | null; overdue: boolean;
  pending_uploads: number; pending_labelled: number;
}

export interface Maintenance {
  id: number; org_id: string; machine_id: string; planned_for: string; note: string | null;
  status: "planned" | "done"; created_at: string; done_at: string | null;
}

export interface OrgSummary {
  org: Org; sector: Sector; machines: MachineInsight[];
  status_counts: Record<Status, number>;
  maintenance: Maintenance[];
  sync: SyncState; uploads: Upload[];
  totals: { readings: number; uploads: number; labelled: number; contributed: number };
  contributions: { id: number; finished_at: string; new_version: number; participants: string; status: string; benchmark_mae_after: number }[];
  deployed_version: number | null;
}

export interface LedgerEvent {
  id: number; at: string; actor: "client" | "hub" | "studio" | "scheduler"; org_id: string | null;
  stage: string; message: string; data: Record<string, unknown>;
}

export interface MemberRow {
  id: string; name: string; sector: SectorId; site: string | null; schedule: Schedule; share_mode: ShareMode;
  machines: number; readings: number; labelled: number; uploads: number; queued: number; pending: number;
  last_sync_at: string | null; next_sync_at: string | null; overdue: boolean; quality: number; demo: boolean;
  paused: boolean; status_counts: Record<Status, number>;
}

export interface ModelVersion {
  version: number; created_at: string; round_id: number; algorithm: string; benchmark_mae: number;
  samples: number; members: number; deployed: number; notes: string | null;
}

export interface Round {
  id: number; started_at: string; finished_at: string | null; algorithm: "fedavg" | "fedprox"; mu: number;
  local_epochs: number; num_rounds: number; participants: string[]; samples: number | null;
  base_version: number | null; new_version: number | null;
  benchmark_mae_before: number | null; benchmark_mae_after: number | null;
  member_metrics: Record<string, { train_rows: number; validation_rows: number; mae_before: number; mae_after: number }>;
  history: { round: number; benchmark_mae: number }[];
  bytes_up: number | null; bytes_down: number | null; status: "running" | "complete" | "failed";
  deployed: boolean; trigger: string; error: string | null;
}

export interface StudioOverview {
  totals: { members: number; machines: number; readings: number; labelled: number; queued_batches: number; rounds: number; alerts: number };
  members: MemberRow[];
  sectors: Record<SectorId, { label: string; color: string; members: number; machines: number }>;
  alerts: { machine_id: string; machine_name: string; org_id: string; org_name: string; status: Status; headline: string; current_wear_mm: number; limit_mm: number; minutes_to_limit: number | null; sector: SectorId }[];
  models: ModelVersion[];
  recent_rounds: { id: number; finished_at: string | null; status: string; benchmark_mae_after: number | null; new_version: number | null; samples: number | null; participants: string[] }[];
  deployed_version: number | null;
}

export interface RoundRequest {
  participants?: string[] | null; algorithm?: "fedavg" | "fedprox"; mu?: number; local_epochs?: number;
  num_rounds?: number; auto_deploy?: boolean;
}
