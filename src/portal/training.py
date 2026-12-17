"""Federated rounds over member vaults, model versioning and re-scoring.

Each member trains locally (in its own vault) from the current global parameters and returns
only parameters plus an example count; the hub averages them (FedAvg, optional FedProx term).
Preprocessing is built from member *aggregate statistics* (count, sum, sum of squares), so no
member rows are pooled for scaling.
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler

from fabfederate.federated.fedavg import aggregate_updates
from fabfederate.models.bundle import ModelBundle, load_bundle
from fabfederate.models.mlp import make_mlp, model_parameters, set_parameters, train_epochs
from fabfederate.portal.catalog import FEATURES, WEAR_UNIT, iso, now
from fabfederate.portal.demo_data import benchmark_frame
from fabfederate.portal.store import Store

MODEL_CONFIG = dict(hidden_dims=[16, 8], dropout=0.0, learning_rate=0.003, batch_size=128, seed=11)
VALIDATION_FRACTION = 0.2
MIN_MEMBERS = 2          # never publish a model that could be traced to a single member
REJECT_RATIO = 4.0       # updates whose change is this many times the median are discarded


def screen_updates(global_params, updates, names):
    """Norm-based screening: drop updates far larger than the median member change."""
    if len(updates) < 3:
        return updates, []
    norms = np.array([np.sqrt(sum(float(np.sum((u - g) ** 2)) for u, g in zip(arrays, global_params)))
                      for arrays, _ in updates])
    median = float(np.median(norms)) or 1e-12
    keep, rejected = [], []
    for name, update, norm in zip(names, updates, norms):
        if norm / median > REJECT_RATIO:
            rejected.append((name, norm / median))
        else:
            keep.append(update)
    return keep, rejected


def member_statistics(frame: pd.DataFrame) -> dict:
    values = frame[FEATURES].to_numpy(dtype=float)
    return dict(n=len(values), sum=values.sum(axis=0), sumsq=(values ** 2).sum(axis=0),
                low=values.min(axis=0), high=values.max(axis=0))


def federated_preprocessing(stats: list[dict]):
    n = sum(s['n'] for s in stats)
    mean = sum(s['sum'] for s in stats) / n
    var = np.maximum(sum(s['sumsq'] for s in stats) / n - mean ** 2, 1e-12)
    imputer = SimpleImputer(strategy='mean').fit(mean.reshape(1, -1))
    imputer.statistics_ = mean
    scaler = StandardScaler()
    scaler.mean_, scaler.var_, scaler.scale_ = mean, var, np.sqrt(var)
    scaler.n_features_in_, scaler.n_samples_seen_ = len(FEATURES), n
    low = np.min([s['low'] for s in stats], axis=0)
    high = np.max([s['high'] for s in stats], axis=0)
    return imputer, scaler, low, high


def member_dataset(store: Store, org_id: str, eligible_statuses=('queued', 'contributed')):
    """Labelled rows from eligible uploads, split by time per machine (last 20% = member validation)."""
    uploads = {u['id'] for u in store.q('SELECT id, status FROM uploads WHERE org_id=?', (org_id,))
               if u['status'] in eligible_statuses}
    train, validation = [], []
    for frame in store.org_frames(org_id).values():
        labelled = frame[frame.upload_id.isin(uploads) & frame.measured_wear_mm.notna()]  # already in time order
        if len(labelled) < 10:
            continue
        cut = int(len(labelled) * (1 - VALIDATION_FRACTION))
        train.append(labelled.iloc[:cut])
        validation.append(labelled.iloc[cut:])
    if not train:
        return None, None, set()
    return pd.concat(train), pd.concat(validation), uploads


def _xy(frame, imputer, scaler):
    x = scaler.transform(imputer.transform(frame[FEATURES].to_numpy(dtype=float)))
    return x, frame.measured_wear_mm.to_numpy(dtype=float)


def _mae(model, x, y) -> float:
    import torch
    model.eval()
    with torch.no_grad():
        prediction = model(torch.tensor(x, dtype=torch.float32)).numpy().ravel()
    return float(np.mean(np.abs(prediction - y)))


def run_round(store: Store, participants: list[str] | None = None, algorithm: str = 'fedavg',
              mu: float = 0.0, local_epochs: int = 2, num_rounds: int = 3, trigger: str = 'studio',
              auto_deploy: bool = True) -> dict:
    if algorithm not in ('fedavg', 'fedprox'):
        raise ValueError('algorithm must be fedavg or fedprox')
    mu = float(mu) if algorithm == 'fedprox' else 0.0
    orgs = [o['id'] for o in store.q('SELECT id FROM orgs ORDER BY id')]
    participants = [p for p in (participants or orgs) if p in orgs]
    started = iso(now())
    round_id = store.run(
        'INSERT INTO rounds(started_at, algorithm, mu, local_epochs, num_rounds, participants, status, trigger) '
        'VALUES (?,?,?,?,?,?,?,?)', (started, algorithm, mu, local_epochs, num_rounds,
                                     json.dumps(participants), 'running', trigger))
    store.log('studio', 'round_started', f'Round {round_id} started with {len(participants)} members',
              round_id=round_id, algorithm=algorithm)
    try:
        result = _train(store, round_id, participants, algorithm, mu, local_epochs, num_rounds, auto_deploy)
    except Exception as exc:  # recorded for the Studio, then re-raised to the caller
        store.run('UPDATE rounds SET status=?, error=?, finished_at=? WHERE id=?',
                  ('failed', str(exc)[:500], iso(now()), round_id))
        store.log('studio', 'round_failed', f'Round {round_id} failed: {exc}', round_id=round_id)
        raise
    return result


def _train(store, round_id, participants, algorithm, mu, local_epochs, num_rounds, auto_deploy):
    members = {}
    paused = {o['id'] for o in store.q('SELECT id FROM orgs WHERE paused=1')}
    for org_id in participants:
        if org_id in paused:
            store.log('hub', 'member_skipped', 'Sharing paused by the member; not contacted', org_id,
                      round_id=round_id)
            continue
        train, validation, uploads = member_dataset(store, org_id)
        if train is None:
            store.log('hub', 'member_skipped', 'No eligible labelled rows in vault', org_id, round_id=round_id)
            continue
        members[org_id] = dict(train=train, validation=validation, uploads=uploads,
                               stats=member_statistics(train))
        store.log('client', 'stats_shared', f'Shared aggregate statistics for {len(train)} rows',
                  org_id, round_id=round_id)
    if len(members) < MIN_MEMBERS:
        raise ValueError(f'Need at least {MIN_MEMBERS} members with synced, measured data '
                         f'(found {len(members)}). Ask members to sync first.')

    base_version = store.deployed_version()
    if base_version is not None:
        base = load_bundle(store.model_dir(base_version))
        imputer, scaler = base.imputer, base.scaler
        low, high = np.array(base.metadata['feature_low']), np.array(base.metadata['feature_high'])
        global_model = base.model
    else:
        imputer, scaler, low, high = federated_preprocessing([m['stats'] for m in members.values()])
        global_model = make_mlp(len(FEATURES), MODEL_CONFIG)
    bench = benchmark_frame()
    bx, by = _xy(bench, imputer, scaler)
    before = _mae(global_model, bx, by) if base_version is not None else None
    member_before = {o: _mae(global_model, *_xy(m['validation'], imputer, scaler)) for o, m in members.items()}

    global_params = model_parameters(global_model)
    param_bytes = int(sum(p.nbytes for p in global_params))
    history = []
    for r in range(1, num_rounds + 1):
        updates = []
        for i, (org_id, m) in enumerate(members.items()):
            local = make_mlp(len(FEATURES), {**MODEL_CONFIG, 'seed': MODEL_CONFIG['seed'] + r * 31 + i})
            set_parameters(local, global_params)
            x, y = _xy(m['train'], imputer, scaler)
            reference = [p.detach().clone() for p in local.parameters()] if mu > 0 else None
            train_epochs(local, x, y, {**MODEL_CONFIG, 'seed': MODEL_CONFIG['seed'] + r}, local_epochs,
                         reference=reference, mu=mu)
            updates.append((model_parameters(local), len(x)))
        updates, rejected = screen_updates(global_params, updates, list(members))
        for org_id, ratio in rejected:
            store.log('hub', 'update_rejected', f'Update rejected in round step {r}: change {ratio:.1f}x larger '
                      'than the median member (possible faulty sensor or corrupted data)', org_id, round_id=round_id)
        global_params = aggregate_updates(updates)
        set_parameters(global_model, global_params)
        history.append(dict(round=r, benchmark_mae=_mae(global_model, bx, by)))
    store.log('hub', 'aggregated', f'Averaged {len(members)} member updates over {num_rounds} rounds',
              round_id=round_id, bytes_per_update=param_bytes)

    after = history[-1]['benchmark_mae']
    member_metrics = {}
    for org_id, m in members.items():
        member_metrics[org_id] = dict(train_rows=len(m['train']), validation_rows=len(m['validation']),
                                      mae_before=member_before[org_id],
                                      mae_after=_mae(global_model, *_xy(m['validation'], imputer, scaler)))
    samples = sum(len(m['train']) for m in members.values())
    version = (store.one('SELECT MAX(version) AS v FROM models')['v'] or 0) + 1
    bundle = ModelBundle(feature_names=FEATURES, wear_unit=WEAR_UNIT, model_kind='portal_fedavg',
                         model=global_model, imputer=imputer, scaler=scaler,
                         metadata=dict(version=version, round_id=round_id, algorithm=algorithm, mu=mu,
                                       local_epochs=local_epochs, num_rounds=num_rounds,
                                       members=list(members), samples=samples, config=MODEL_CONFIG,
                                       benchmark='NUAA experiment W9 (public, held out from members)',
                                       benchmark_mae=after, feature_low=low.tolist(), feature_high=high.tolist(),
                                       preprocessing='Mean/variance pooled from member aggregate statistics.'))
    bundle.save(store.model_dir(version))
    improves = before is None or after <= before
    deploy = auto_deploy and improves
    store.run('INSERT INTO models(version, created_at, round_id, algorithm, benchmark_mae, samples, members, deployed, notes) '
              'VALUES (?,?,?,?,?,?,?,?,?)', (version, iso(now()), round_id, algorithm, after, samples, len(members), 0,
                                             None if improves else 'Did not beat the deployed model on the benchmark'))
    bytes_up = param_bytes * len(members) * num_rounds
    store.run('UPDATE rounds SET finished_at=?, samples=?, base_version=?, new_version=?, benchmark_mae_before=?, '
              'benchmark_mae_after=?, member_metrics=?, history=?, bytes_up=?, bytes_down=?, status=? WHERE id=?',
              (iso(now()), samples, base_version, version, before, after, json.dumps(member_metrics),
               json.dumps(history), bytes_up, bytes_up, 'complete', round_id))
    for org_id, m in members.items():
        for upload_id in m['uploads']:
            store.run("UPDATE uploads SET status='contributed', round_id=COALESCE(round_id, ?) WHERE id=?",
                      (round_id, upload_id))
        store.log('client', 'update_sent', f'Local update ({param_bytes:,} bytes per round) sent to hub',
                  org_id, round_id=round_id, rows=len(m['train']))
    store.log('studio', 'version_created', f'Model v{version} created (benchmark MAE {after:.4f} mm)',
              round_id=round_id, version=version)
    if deploy:
        deploy_version(store, version)
    return round_summary(store, round_id)


def deploy_version(store: Store, version: int) -> None:
    if not store.one('SELECT version FROM models WHERE version=?', (version,)):
        raise ValueError('unknown model version')
    store.run('UPDATE models SET deployed = CASE WHEN version=? THEN 1 ELSE 0 END', (version,))
    store.run('UPDATE rounds SET deployed=1 WHERE new_version=?', (version,))
    store.log('studio', 'deployed', f'Model v{version} deployed to all members', version=version)
    rescore_all(store)


def rescore_all(store: Store) -> None:
    version = store.deployed_version()
    if version is None:
        return
    bundle = load_bundle(store.model_dir(version))
    for machine in store.q('SELECT id, org_id FROM machines'):
        frame = store.read_vault(machine['org_id'], machine['id'])
        if frame.empty:
            continue
        frame['predicted_wear_mm'] = bundle.predict(frame[FEATURES])
        frame['model_version'] = version
        store.write_vault(machine['org_id'], machine['id'], frame)


def round_summary(store: Store, round_id: int) -> dict:
    row = store.one('SELECT * FROM rounds WHERE id=?', (round_id,))
    for key in ('participants', 'member_metrics', 'history'):
        row[key] = json.loads(row[key]) if row.get(key) else ([] if key != 'member_metrics' else {})
    row['deployed'] = bool(row['deployed'])
    return row
