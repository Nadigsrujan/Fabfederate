"""SQLite registry plus per-organisation Parquet vaults for the portals."""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import sqlite3
import threading
from uuid import uuid4

import pandas as pd

from fabfederate.portal.catalog import FEATURES, iso, now

SCHEMA = """
CREATE TABLE IF NOT EXISTS orgs (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, sector TEXT NOT NULL, site TEXT, contact TEXT,
  schedule TEXT NOT NULL DEFAULT 'quarter_end', share_mode TEXT NOT NULL DEFAULT 'updates_only',
  auto_contribute INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_sync_at TEXT,
  demo INTEGER NOT NULL DEFAULT 0, paused INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS machines (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(id), name TEXT NOT NULL,
  machine_type TEXT, sector TEXT, material TEXT, tool TEXT, shift_hours REAL NOT NULL DEFAULT 8,
  created_at TEXT NOT NULL, demo_source TEXT, demo_cursor INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY, org_id TEXT NOT NULL, machine_id TEXT NOT NULL, created_at TEXT NOT NULL,
  source TEXT NOT NULL, rows INTEGER NOT NULL, labelled INTEGER NOT NULL, status TEXT NOT NULL,
  round_id INTEGER, model_version INTEGER, note TEXT, content_hash TEXT);
CREATE TABLE IF NOT EXISTS rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT, started_at TEXT NOT NULL, finished_at TEXT,
  algorithm TEXT NOT NULL, mu REAL NOT NULL, local_epochs INTEGER NOT NULL, num_rounds INTEGER NOT NULL,
  participants TEXT NOT NULL, samples INTEGER, base_version INTEGER, new_version INTEGER,
  benchmark_mae_before REAL, benchmark_mae_after REAL, member_metrics TEXT, history TEXT,
  bytes_up INTEGER, bytes_down INTEGER, status TEXT NOT NULL, deployed INTEGER NOT NULL DEFAULT 0,
  trigger TEXT NOT NULL, error TEXT);
CREATE TABLE IF NOT EXISTS models (
  version INTEGER PRIMARY KEY, created_at TEXT NOT NULL, round_id INTEGER, algorithm TEXT,
  benchmark_mae REAL, samples INTEGER, members INTEGER, deployed INTEGER NOT NULL DEFAULT 0, notes TEXT);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor TEXT NOT NULL, org_id TEXT,
  stage TEXT NOT NULL, message TEXT NOT NULL, data TEXT);
CREATE TABLE IF NOT EXISTS maintenance (
  id INTEGER PRIMARY KEY AUTOINCREMENT, org_id TEXT NOT NULL, machine_id TEXT NOT NULL,
  planned_for TEXT NOT NULL, note TEXT, status TEXT NOT NULL DEFAULT 'planned', created_at TEXT NOT NULL,
  done_at TEXT);
CREATE TABLE IF NOT EXISTS acks (
  org_id TEXT NOT NULL, machine_id TEXT NOT NULL, status TEXT NOT NULL, acked_at TEXT NOT NULL,
  PRIMARY KEY (org_id, machine_id, status));
"""

SAFE = re.compile(r'[a-z0-9][a-z0-9-]{0,63}\Z')


def slug(text: str) -> str:
    value = re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:40] or 'item'
    return value


class Store:
    def __init__(self, root: str | Path | None = None):
        self.root = Path(root or os.environ.get('FABFEDERATE_PORTAL_DIR')
                         or Path(__file__).resolve().parents[2] / 'artifacts' / 'portal').resolve()
        (self.root / 'vaults').mkdir(parents=True, exist_ok=True)
        (self.root / 'models').mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.db = sqlite3.connect(self.root / 'portal.db', check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.db.commit()

    # ---------------------------------------------------------------- basics
    def q(self, sql: str, args: tuple = ()) -> list[dict]:
        with self.lock:
            return [dict(row) for row in self.db.execute(sql, args).fetchall()]

    def one(self, sql: str, args: tuple = ()) -> dict | None:
        rows = self.q(sql, args)
        return rows[0] if rows else None

    def run(self, sql: str, args: tuple = ()) -> int:
        with self.lock:
            cursor = self.db.execute(sql, args)
            self.db.commit()
            return cursor.lastrowid

    def unique_id(self, table: str, base: str) -> str:
        candidate, n = slug(base), 2
        while self.one(f'SELECT id FROM {table} WHERE id=?', (candidate,)):
            candidate, n = f'{slug(base)}-{n}', n + 1
        return candidate

    def log(self, actor: str, stage: str, message: str, org_id: str | None = None, **data) -> None:
        self.run('INSERT INTO ledger(at, actor, org_id, stage, message, data) VALUES (?,?,?,?,?,?)',
                 (iso(now()), actor, org_id, stage, message, json.dumps(data, default=str)))

    # ---------------------------------------------------------------- vaults
    def vault_path(self, org_id: str, machine_id: str) -> Path:
        if not SAFE.match(org_id) or not SAFE.match(machine_id):
            raise ValueError('invalid identifier')
        directory = self.root / 'vaults' / org_id
        directory.mkdir(parents=True, exist_ok=True)
        return directory / f'{machine_id}.parquet'

    def read_vault(self, org_id: str, machine_id: str) -> pd.DataFrame:
        path = self.vault_path(org_id, machine_id)
        if not path.exists():
            return pd.DataFrame(columns=['seq', 'at', 'cut_minutes', *FEATURES, 'measured_wear_mm',
                                         'predicted_wear_mm', 'model_version', 'upload_id'])
        return pd.read_parquet(path)

    def write_vault(self, org_id: str, machine_id: str, frame: pd.DataFrame) -> None:
        with self.lock:
            frame.reset_index(drop=True).to_parquet(self.vault_path(org_id, machine_id), index=False)

    def append_vault(self, org_id: str, machine_id: str, rows: pd.DataFrame) -> pd.DataFrame:
        with self.lock:
            existing = self.read_vault(org_id, machine_id)
            start = int(existing.seq.max()) + 1 if len(existing) else 0
            rows = rows.copy()
            rows.insert(0, 'seq', range(start, start + len(rows)))
            combined = rows if existing.empty else pd.concat([existing, rows], ignore_index=True)
            self.write_vault(org_id, machine_id, combined)
            return combined

    def archive_vault(self, org_id: str, machine_id: str) -> None:
        """Tool change: move the finished tool life to the archive so wear restarts but labels are kept."""
        with self.lock:
            path = self.vault_path(org_id, machine_id)
            frame = self.read_vault(org_id, machine_id)
            archive = path.with_name(f'{machine_id}.archive.parquet')
            if len(frame):
                old = pd.read_parquet(archive) if archive.exists() else frame.iloc[0:0]
                pd.concat([old, frame], ignore_index=True).to_parquet(archive, index=False)
            self.write_vault(org_id, machine_id, frame.iloc[0:0])

    def org_frames(self, org_id: str) -> dict[str, pd.DataFrame]:
        """Every tool life per machine (archive first, then the current vault), in time order."""
        frames = {}
        for m in self.q('SELECT id FROM machines WHERE org_id=?', (org_id,)):
            current = self.read_vault(org_id, m['id'])
            archive = self.vault_path(org_id, m['id']).with_name(f"{m['id']}.archive.parquet")
            frames[m['id']] = pd.concat([pd.read_parquet(archive), current], ignore_index=True) \
                if archive.exists() else current
        return frames

    def new_upload_id(self) -> str:
        return 'up-' + uuid4().hex[:10]

    def deployed_version(self) -> int | None:
        row = self.one('SELECT version FROM models WHERE deployed=1 ORDER BY version DESC LIMIT 1')
        return row['version'] if row else None

    def model_dir(self, version: int) -> Path:
        return self.root / 'models' / f'v{int(version)}'
