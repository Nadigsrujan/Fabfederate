"""Portal operations shared by the API, the scheduler and the CLI."""
from __future__ import annotations

from datetime import datetime, timedelta
import io
import json
import threading

import numpy as np
import pandas as pd

from fabfederate.models.bundle import load_bundle
from fabfederate.portal import demo_data
from fabfederate.portal.catalog import FEATURES, SCHEDULES, SECTORS, SHARE_MODES, iso, next_due, now
from fabfederate.portal.insights import STATUS_ORDER, machine_insight, sync_state
from fabfederate.portal.store import Store
from fabfederate.portal.training import deploy_version, run_round

MAX_UPLOAD_ROWS = 20_000
TRAIN_LOCK = threading.Lock()


class PortalError(ValueError):
    """User-facing validation error."""


# ------------------------------------------------------------------ registry
def create_org(store: Store, name: str, sector: str, site: str | None = None, contact: str | None = None,
               schedule: str = 'quarter_end', share_mode: str = 'updates_only', demo: bool = False,
               org_id: str | None = None) -> dict:
    if sector not in SECTORS:
        raise PortalError(f'sector must be one of {sorted(SECTORS)}')
    if schedule not in SCHEDULES or share_mode not in SHARE_MODES:
        raise PortalError('unknown schedule or share mode')
    org_id = org_id or store.unique_id('orgs', name)
    store.run('INSERT INTO orgs(id, name, sector, site, contact, schedule, share_mode, created_at, demo) '
              'VALUES (?,?,?,?,?,?,?,?,?)', (org_id, name.strip(), sector, site, contact, schedule, share_mode,
                                             iso(now()), int(demo)))
    store.log('client', 'joined', f'{name} joined the federation ({SECTORS[sector]["label"]})', org_id)
    return get_org(store, org_id)


def get_org(store: Store, org_id: str) -> dict:
    org = store.one('SELECT * FROM orgs WHERE id=?', (org_id,))
    if not org:
        raise KeyError('organisation not found')
    org['auto_contribute'] = bool(org['auto_contribute'])
    org['demo'] = bool(org['demo'])
    org['paused'] = bool(org['paused'])
    return org


def update_policy(store: Store, org_id: str, schedule: str | None, share_mode: str | None,
                  auto_contribute: bool | None) -> dict:
    org = get_org(store, org_id)
    schedule = schedule or org['schedule']
    share_mode = share_mode or org['share_mode']
    if schedule not in SCHEDULES or share_mode not in SHARE_MODES:
        raise PortalError('unknown schedule or share mode')
    auto = org['auto_contribute'] if auto_contribute is None else bool(auto_contribute)
    store.run('UPDATE orgs SET schedule=?, share_mode=?, auto_contribute=? WHERE id=?',
              (schedule, share_mode, int(auto), org_id))
    store.log('client', 'policy', f'Sync policy set to "{SCHEDULES[schedule]}"', org_id, share_mode=share_mode)
    return get_org(store, org_id)


def create_machine(store: Store, org_id: str, name: str, machine_type: str | None = None,
                   sector: str | None = None, material: str | None = None, tool: str | None = None,
                   shift_hours: float = 8, demo_source: str | None = None) -> dict:
    get_org(store, org_id)
    if sector and sector not in SECTORS:
        raise PortalError('unknown sector')
    if not 1 <= float(shift_hours) <= 24:
        raise PortalError('shift hours must be between 1 and 24')
    machine_id = store.unique_id('machines', f'{org_id}-{name}')
    store.run('INSERT INTO machines(id, org_id, name, machine_type, sector, material, tool, shift_hours, created_at, '
              'demo_source) VALUES (?,?,?,?,?,?,?,?,?,?)',
              (machine_id, org_id, name.strip(), machine_type, sector, material, tool, float(shift_hours),
               iso(now()), demo_source))
    store.log('client', 'machine_added', f'Registered machine "{name}"', org_id, machine_id=machine_id)
    return get_machine(store, org_id, machine_id)


def get_machine(store: Store, org_id: str, machine_id: str) -> dict:
    machine = store.one('SELECT * FROM machines WHERE id=? AND org_id=?', (machine_id, org_id))
    if not machine:
        raise KeyError('machine not found')
    if machine['demo_source']:
        total = len(demo_data.experiment(machine['demo_source']))
        machine['demo_remaining'] = max(0, total - machine['demo_cursor'])
    return machine


# ------------------------------------------------------------------ data ingest
def _deployed_bundle(store: Store):
    version = store.deployed_version()
    return (version, load_bundle(store.model_dir(version))) if version is not None else (None, None)


def ingest(store: Store, org_id: str, machine_id: str, readings: pd.DataFrame, source: str,
           note: str | None = None, status: str | None = None, created_at: str | None = None) -> dict:
    org = get_org(store, org_id)
    get_machine(store, org_id, machine_id)
    if readings.empty:
        raise PortalError('no readings in batch')
    version, bundle = _deployed_bundle(store)
    readings = readings.copy()
    if bundle is not None:
        readings['predicted_wear_mm'] = bundle.predict(readings[FEATURES])
        readings['model_version'] = version
    upload_id = store.new_upload_id()
    readings['upload_id'] = upload_id
    store.append_vault(org_id, machine_id, readings)
    labelled = int(readings.measured_wear_mm.notna().sum())
    status = status or 'in_vault'
    store.run('INSERT INTO uploads(id, org_id, machine_id, created_at, source, rows, labelled, status, model_version, '
              'note) VALUES (?,?,?,?,?,?,?,?,?,?)', (upload_id, org_id, machine_id, created_at or iso(now()), source,
                                                    len(readings), labelled, status, version, note))
    store.log('client', 'upload', f'{len(readings)} readings ({labelled} measured) stored in {org["name"]} vault',
              org_id, machine_id=machine_id, source=source)
    if bundle is not None:
        store.log('client', 'scored', f'Scored locally with model v{version}', org_id, machine_id=machine_id)
    return store.one('SELECT * FROM uploads WHERE id=?', (upload_id,))


def parse_csv(text: str) -> pd.DataFrame:
    try:
        frame = pd.read_csv(io.StringIO(text))
    except Exception as exc:
        raise PortalError(f'Could not read CSV: {exc}') from None
    frame.columns = [str(c).strip().lower() for c in frame.columns]
    missing = [f for f in FEATURES if f not in frame]
    if missing:
        raise PortalError(f'Missing columns: {", ".join(missing)}. Download the template for the expected layout.')
    if len(frame) == 0 or len(frame) > MAX_UPLOAD_ROWS:
        raise PortalError(f'Upload between 1 and {MAX_UPLOAD_ROWS:,} rows')
    for name in FEATURES + [c for c in ('cut_minutes', 'measured_wear_mm') if c in frame]:
        frame[name] = pd.to_numeric(frame[name], errors='coerce')
    if frame[FEATURES].isna().any().any() or not np.isfinite(frame[FEATURES].to_numpy(float)).all():
        raise PortalError('Sensor columns must be finite numbers in every row')
    if 'measured_wear_mm' in frame and frame.measured_wear_mm.dropna().gt(0.8).mean() > 0.5:
        raise PortalError('measured_wear_mm looks like micrometres (values above 0.8). Convert to millimetres.')
    if 'measured_wear_mm' in frame and ((frame.measured_wear_mm < 0) | (frame.measured_wear_mm > 2)).any():
        raise PortalError('measured_wear_mm must be between 0 and 2 mm')
    return frame


def ingest_csv(store: Store, org_id: str, machine_id: str, text: str, filename: str | None = None) -> dict:
    import hashlib
    digest = hashlib.sha256(text.replace('\r\n', '\n').strip().encode('utf-8')).hexdigest()
    duplicate = store.one('SELECT created_at FROM uploads WHERE machine_id=? AND content_hash=?', (machine_id, digest))
    if duplicate:
        raise PortalError(f'This exact file was already uploaded for this machine on {duplicate["created_at"][:10]}.')
    frame = parse_csv(text)
    existing = store.read_vault(org_id, machine_id)
    last_minutes = float(existing.cut_minutes.max()) if len(existing) else 0.0
    if 'cut_minutes' not in frame:
        frame['cut_minutes'] = last_minutes + (np.arange(1, len(frame) + 1) / 120.0)
    if 'timestamp' in frame:
        at = pd.to_datetime(frame.timestamp, errors='coerce', utc=True)
        frame['at'] = [iso(v.to_pydatetime()) if not pd.isna(v) else iso(now()) for v in at]
    else:
        frame['at'] = iso(now())
    if 'measured_wear_mm' not in frame:
        frame['measured_wear_mm'] = np.nan
    readings = frame[['at', 'cut_minutes', *FEATURES, 'measured_wear_mm']].copy()
    readings['predicted_wear_mm'] = np.nan
    readings['model_version'] = np.nan
    upload = ingest(store, org_id, machine_id, readings, 'csv', note=filename)
    store.run('UPDATE uploads SET content_hash=? WHERE id=?', (digest, upload['id']))
    _auto_contribute(store, org_id)
    return upload


def stream_demo_batch(store: Store, org_id: str, machine_id: str) -> dict:
    machine = get_machine(store, org_id, machine_id)
    tag = machine.get('demo_source')
    if not tag:
        raise PortalError('This machine has no demo sensor feed; upload a CSV instead.')
    total = len(demo_data.experiment(tag))
    start = int(machine['demo_cursor'])
    if start >= total:
        raise PortalError('Demo feed finished: this tool has reached the end of its recorded life.')
    stop = min(total, start + demo_data.stream_size(tag))
    readings = demo_data.readings_from_source(tag, start, stop, span=timedelta(minutes=(stop - start) / 2))
    store.run('UPDATE machines SET demo_cursor=? WHERE id=?', (stop, machine_id))
    upload = ingest(store, org_id, machine_id, readings, 'sensor_stream', note=f'Live feed ({tag})')
    _auto_contribute(store, org_id)
    return upload


def _auto_contribute(store: Store, org_id: str) -> None:
    """Daily-or-faster members queue new data immediately when auto-contribute is on."""
    org = get_org(store, org_id)
    if org['auto_contribute'] and org['schedule'] == 'daily':
        sync(store, org_id, actor='scheduler')


def reset_demo_machine(store: Store, org_id: str, machine_id: str) -> dict:
    """Simulate an insert change: archive readings and restart the demo feed."""
    machine = get_machine(store, org_id, machine_id)
    frame = store.read_vault(org_id, machine_id)
    store.archive_vault(org_id, machine_id)
    store.run('UPDATE machines SET demo_cursor=0 WHERE id=?', (machine_id,))
    store.log('client', 'tool_change', f'Insert changed on "{machine["name"]}" ({len(frame)} readings kept for training)', org_id)
    if machine.get('demo_source'):
        stream_demo_batch(store, org_id, machine_id)
    return get_machine(store, org_id, machine_id)


# ------------------------------------------------------------------ sync and schedules
def sync(store: Store, org_id: str, actor: str = 'client') -> dict:
    """Queue this member's new vault data for the next federated round."""
    org = get_org(store, org_id)
    pending = store.q("SELECT id, labelled FROM uploads WHERE org_id=? AND status='in_vault'", (org_id,))
    for upload in pending:
        store.run("UPDATE uploads SET status='queued' WHERE id=?", (upload['id'],))
    store.run('UPDATE orgs SET last_sync_at=? WHERE id=?', (iso(now()), org_id))
    labelled = sum(u['labelled'] for u in pending)
    store.log(actor, 'synced', f'{org["name"]}: {len(pending)} batches ({labelled} measured rows) queued for '
              'the next round; rows stay in the member vault', org_id, batches=len(pending))
    return dict(queued_batches=len(pending), queued_labelled=labelled)


def scheduler_tick(store: Store, reference: datetime | None = None, simulate: str | None = None) -> list[dict]:
    """Run every due scheduled sync. ``simulate`` forces all members on that schedule to sync now."""
    reference = reference or now()
    done = []
    for org in store.q('SELECT * FROM orgs'):
        if org['schedule'] == 'manual':
            continue
        due = next_due(org['schedule'], datetime.fromisoformat(org['last_sync_at'] or org['created_at']))
        if (simulate and org['schedule'] == simulate) or (due and due <= reference):
            done.append(dict(org_id=org['id'], **sync(store, org['id'], actor='scheduler')))
    return done


def start_round(store: Store, **kwargs) -> dict:
    if not TRAIN_LOCK.acquire(blocking=False):
        raise PortalError('A training round is already running')
    try:
        return run_round(store, **kwargs)
    finally:
        TRAIN_LOCK.release()


# ------------------------------------------------------------------ read models
def _bounds(store: Store):
    version = store.deployed_version()
    if version is None:
        return None, None
    manifest = json.loads((store.model_dir(version) / 'manifest.json').read_text())
    meta = manifest.get('metadata', {})
    return meta.get('feature_low'), meta.get('feature_high')


def machine_insights(store: Store, org_id: str, series_points: int = 160) -> list[dict]:
    org = get_org(store, org_id)
    low, high = _bounds(store)
    machines = store.q('SELECT * FROM machines WHERE org_id=? ORDER BY created_at, id', (org_id,))
    result = []
    for machine in machines:
        insight = machine_insight(machine, org, store.read_vault(org_id, machine['id']), low, high, series_points)
        insight['machine'] = get_machine(store, org_id, machine['id'])
        result.append(insight)
    return sorted(result, key=lambda i: (STATUS_ORDER[i['status']], i['minutes_to_limit'] or 1e9))


def org_summary(store: Store, org_id: str, series_points: int = 60) -> dict:
    org = get_org(store, org_id)
    uploads = store.q('SELECT * FROM uploads WHERE org_id=? ORDER BY created_at DESC', (org_id,))
    insights = machine_insights(store, org_id, series_points)
    counts = {status: sum(1 for i in insights if i['status'] == status) for status in STATUS_ORDER}
    rounds = [r for r in store.q('SELECT id, finished_at, new_version, participants, status, benchmark_mae_after '
                                 "FROM rounds WHERE status='complete' ORDER BY id DESC")
              if org_id in json.loads(r['participants'])]
    acks = {(a['machine_id'], a['status']) for a in store.q('SELECT * FROM acks WHERE org_id=?', (org_id,))}
    for insight in insights:
        insight['acknowledged'] = (insight['machine_id'], insight['status']) in acks
    maintenance = store.q('SELECT * FROM maintenance WHERE org_id=? ORDER BY planned_for DESC LIMIT 30', (org_id,))
    return dict(org=org, sector=SECTORS[org['sector']], machines=insights, status_counts=counts,
                maintenance=maintenance,
                sync=sync_state(org, uploads), uploads=uploads[:50],
                totals=dict(readings=sum(i['readings'] for i in insights), uploads=len(uploads),
                            labelled=sum(u['labelled'] for u in uploads),
                            contributed=sum(1 for u in uploads if u['status'] == 'contributed')),
                contributions=rounds, deployed_version=store.deployed_version())


def quality_score(uploads: list[dict], readings: int) -> float:
    """Simple 0–1 data-quality indicator: share of labelled rows and recency of uploads."""
    if not uploads or not readings:
        return 0.0
    labelled = sum(u['labelled'] for u in uploads) / max(1, readings)
    latest = max(datetime.fromisoformat(u['created_at']) for u in uploads)
    age_days = (now() - latest).total_seconds() / 86400
    recency = float(np.clip(1 - age_days / 60, 0, 1))
    return round(0.6 * min(1.0, labelled * 8) + 0.4 * recency, 3)


def creator_overview(store: Store) -> dict:
    orgs = store.q('SELECT * FROM orgs ORDER BY created_at, id')
    members, alerts = [], []
    by_sector = {key: dict(label=value['label'], color=value['color'], members=0, machines=0)
                 for key, value in SECTORS.items()}
    for org in orgs:
        uploads = store.q('SELECT * FROM uploads WHERE org_id=?', (org['id'],))
        insights = machine_insights(store, org['id'], series_points=2)
        readings = sum(i['readings'] for i in insights)
        by_sector[org['sector']]['members'] += 1
        by_sector[org['sector']]['machines'] += len(insights)
        state = sync_state(org, uploads)
        members.append(dict(
            id=org['id'], name=org['name'], sector=org['sector'], site=org['site'], schedule=org['schedule'],
            share_mode=org['share_mode'], machines=len(insights), readings=readings,
            labelled=sum(u['labelled'] for u in uploads), uploads=len(uploads),
            queued=sum(1 for u in uploads if u['status'] == 'queued'), pending=state['pending_uploads'],
            last_sync_at=org['last_sync_at'], next_sync_at=state['next_sync_at'], overdue=state['overdue'],
            quality=quality_score(uploads, readings), demo=bool(org['demo']), paused=bool(org['paused']),
            status_counts={s: sum(1 for i in insights if i['status'] == s) for s in STATUS_ORDER}))
        for insight in insights:
            if insight['status'] in ('critical', 'replace_soon'):
                alerts.append({k: insight[k] for k in ('machine_id', 'machine_name', 'org_id', 'status', 'headline',
                                                       'current_wear_mm', 'limit_mm', 'minutes_to_limit', 'sector')}
                              | dict(org_name=org['name']))
    models = store.q('SELECT * FROM models ORDER BY version DESC')
    rounds = store.q('SELECT id, finished_at, status, benchmark_mae_after, new_version, samples, participants '
                     'FROM rounds ORDER BY id DESC LIMIT 12')
    for r in rounds:
        r['participants'] = json.loads(r['participants'])
    return dict(
        totals=dict(members=len(orgs), machines=sum(m['machines'] for m in members),
                    readings=sum(m['readings'] for m in members), labelled=sum(m['labelled'] for m in members),
                    queued_batches=sum(m['queued'] for m in members),
                    rounds=store.one("SELECT COUNT(*) AS n FROM rounds WHERE status='complete'")['n'],
                    alerts=len(alerts)),
        members=members, sectors=by_sector, alerts=alerts, models=models, recent_rounds=rounds,
        deployed_version=store.deployed_version())


def ledger(store: Store, limit: int = 80, org_id: str | None = None) -> list[dict]:
    if org_id:
        rows = store.q('SELECT * FROM ledger WHERE org_id=? ORDER BY id DESC LIMIT ?', (org_id, limit))
    else:
        rows = store.q('SELECT * FROM ledger ORDER BY id DESC LIMIT ?', (limit,))
    for row in rows:
        row['data'] = json.loads(row['data']) if row['data'] else {}
    return rows


# ------------------------------------------------------------------ demo bootstrap
def seed_demo(store: Store, reset: bool = False) -> dict:
    if reset:
        for table in ('ledger', 'models', 'rounds', 'uploads', 'machines', 'orgs'):
            store.run(f'DELETE FROM {table}')
        for path in (store.root / 'vaults').glob('*/*.parquet'):
            path.unlink()
        import shutil
        for path in (store.root / 'models').glob('v*'):
            shutil.rmtree(path)
    if store.one('SELECT id FROM orgs LIMIT 1'):
        return dict(seeded=False, reason='portal already has members; use --reset to rebuild the demo')
    reference = now()
    for index, spec in enumerate(demo_data.DEMO_ORGS):
        create_org(store, spec['name'], spec['sector'], spec['site'], spec['contact'], spec['schedule'],
                   'updates_and_stats' if index % 2 else 'updates_only', demo=True, org_id=spec['id'])
        joined = reference - timedelta(days=120 - 7 * index)
        store.run('UPDATE orgs SET created_at=? WHERE id=?', (iso(joined), spec['id']))
        for m in spec['machines']:
            machine = create_machine(store, spec['id'], m['name'], m['machine_type'], None, m['material'],
                                     m['tool'], m['shift_hours'], demo_source=m['source'])
            total = len(demo_data.experiment(m['source']))
            stop = int(total * m['start'])
            cuts = np.linspace(0, stop, 5, dtype=int)
            for b, (lo, hi) in enumerate(zip(cuts[:-1], cuts[1:])):
                end_time = reference - timedelta(days=int(90 - 25 * b))
                readings = demo_data.readings_from_source(m['source'], lo, hi, end_time=end_time,
                                                          span=timedelta(days=6))
                status = 'queued' if b < 3 else 'in_vault'
                ingest(store, spec['id'], machine['id'], readings, 'csv', note=f'History batch {b + 1}',
                       status=status, created_at=iso(end_time))
            store.run('UPDATE machines SET demo_cursor=? WHERE id=?', (stop, machine['id']))
        store.run('UPDATE orgs SET last_sync_at=? WHERE id=?', (iso(reference - timedelta(days=40)), spec['id']))
    first = start_round(store, participants=[o['id'] for o in demo_data.DEMO_ORGS[:3]], num_rounds=4,
                        local_epochs=2, trigger='bootstrap')
    second = start_round(store, num_rounds=3, local_epochs=2, trigger='bootstrap')
    return dict(seeded=True, rounds=[first['id'], second['id']], deployed=store.deployed_version())


# ------------------------------------------------------------------ member convenience
def set_paused(store: Store, org_id: str, paused: bool) -> dict:
    org = get_org(store, org_id)
    store.run('UPDATE orgs SET paused=? WHERE id=?', (int(paused), org_id))
    store.log('client', 'paused' if paused else 'resumed',
              f'{org["name"]} {"paused" if paused else "resumed"} participation in training', org_id)
    return get_org(store, org_id)


def leave_federation(store: Store, org_id: str) -> dict:
    """Delete the member's vault, machines and registry entry. Published models keep only averaged weights."""
    import shutil
    org = get_org(store, org_id)
    shutil.rmtree(store.root / 'vaults' / org_id, ignore_errors=True)
    for table in ('maintenance', 'acks', 'uploads', 'machines'):
        store.run(f'DELETE FROM {table} WHERE org_id=?', (org_id,))
    store.run('DELETE FROM orgs WHERE id=?', (org_id,))
    store.log('hub', 'left', f'{org["name"]} left the federation; vault deleted', None, left_org=org_id)
    return dict(deleted=org_id)


def plan_maintenance(store: Store, org_id: str, machine_id: str, planned_for: str, note: str | None) -> dict:
    machine = get_machine(store, org_id, machine_id)
    try:
        when = datetime.fromisoformat(planned_for.replace('Z', '+00:00'))
    except ValueError:
        raise PortalError('planned_for must be an ISO date/time') from None
    item_id = store.run('INSERT INTO maintenance(org_id, machine_id, planned_for, note, created_at) VALUES (?,?,?,?,?)',
                        (org_id, machine_id, when.isoformat(), note, iso(now())))
    store.log('client', 'maintenance', f'Tool change planned for "{machine["name"]}" on {when:%d %b %H:%M}', org_id)
    return store.one('SELECT * FROM maintenance WHERE id=?', (item_id,))


def complete_maintenance(store: Store, org_id: str, item_id: int) -> dict:
    item = store.one('SELECT * FROM maintenance WHERE id=? AND org_id=?', (item_id, org_id))
    if not item:
        raise KeyError('maintenance item not found')
    store.run("UPDATE maintenance SET status='done', done_at=? WHERE id=?", (iso(now()), item_id))
    reset_demo_machine(store, org_id, item['machine_id'])
    store.run('DELETE FROM acks WHERE org_id=? AND machine_id=?', (org_id, item['machine_id']))
    return store.one('SELECT * FROM maintenance WHERE id=?', (item_id,))


def acknowledge(store: Store, org_id: str, machine_id: str, status: str) -> dict:
    get_machine(store, org_id, machine_id)
    store.run('INSERT OR REPLACE INTO acks(org_id, machine_id, status, acked_at) VALUES (?,?,?,?)',
              (org_id, machine_id, status, iso(now())))
    return dict(org_id=org_id, machine_id=machine_id, status=status, acked=True)


__all__ = ['set_paused', 'leave_federation', 'plan_maintenance', 'complete_maintenance', 'acknowledge', 'PortalError', 'create_org', 'update_policy', 'create_machine', 'ingest_csv', 'stream_demo_batch',
           'reset_demo_machine', 'sync', 'scheduler_tick', 'start_round', 'deploy_version', 'org_summary',
           'machine_insights', 'creator_overview', 'ledger', 'seed_demo']
