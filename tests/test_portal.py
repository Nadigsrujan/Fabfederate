"""Portal: schedules, upload validation, update screening, insights and an end-to-end demo round."""
from datetime import datetime, timezone

from fastapi import FastAPI
from fastapi.testclient import TestClient
import numpy as np
import pandas as pd
import pytest

from fabfederate.portal import service
from fabfederate.portal.catalog import next_due
from fabfederate.portal.insights import machine_insight
from fabfederate.portal.router import create_router
from fabfederate.portal.store import Store
from fabfederate.portal.training import member_dataset, screen_updates


def utc(*args):
    return datetime(*args, tzinfo=timezone.utc)


def test_schedules_cover_quarter_end_and_manual():
    assert next_due('manual', utc(2026, 12, 17)) is None
    assert next_due('quarter_end', utc(2026, 12, 17)) == utc(2026, 12, 31, 23)
    assert next_due('quarter_end', utc(2026, 12, 31, 23, 30)) == utc(2027, 3, 31, 23)
    assert next_due('monthly', utc(2026, 2, 3)) == utc(2026, 2, 28, 23)
    assert next_due('weekly', utc(2026, 12, 17)).weekday() == 6


@pytest.mark.parametrize('text, message', [
    ('a,b\n1,2', 'Missing columns'),
    ('force_z,vibration_x,vibration_y\n', 'between 1 and'),
    ('force_z,vibration_x,vibration_y\n1,x,3', 'finite numbers'),
    ('force_z,vibration_x,vibration_y,measured_wear_mm\n1,2,3,-1', 'between 0 and 2'),
])
def test_csv_validation_messages(text, message):
    with pytest.raises(service.PortalError, match=message):
        service.parse_csv(text)


def test_screening_drops_outlier_update():
    base = [np.zeros(3, dtype=np.float32)]
    updates = [([np.full(3, .1, np.float32)], 10), ([np.full(3, .12, np.float32)], 10),
               ([np.full(3, .09, np.float32)], 10), ([np.full(3, 5., np.float32)], 10)]
    kept, rejected = screen_updates(base, updates, ['a', 'b', 'c', 'bad'])
    assert len(kept) == 3 and rejected[0][0] == 'bad'


def test_vibration_warning_uses_magnitude_not_signed_mean():
    swing = np.tile([1., -1.], 100)  # same-size swings; only the tiny offset differs, so signed means mislead
    offset = np.r_[np.full(150, .01), np.full(50, .03)]
    signed = np.c_[swing + offset, swing + offset]
    frame = pd.DataFrame({'seq': range(200), 'at': '2026-12-17T00:00:00+00:00', 'cut_minutes': np.linspace(0, 20, 200),
                          'force_z': 1., 'vibration_x': signed[:, 0], 'vibration_y': signed[:, 1],
                          'measured_wear_mm': np.nan, 'predicted_wear_mm': .08, 'model_version': 1})
    insight = machine_insight({'id': 'm', 'name': 'M', 'shift_hours': 8}, {'id': 'o', 'sector': 'industrial'}, frame)
    assert not [s for s in insight['signals'] if s['kind'] == 'vibration_rise']
    assert 'in about in about' not in insight['recommendation']


def test_insight_flags_tool_over_sector_limit():
    frame = pd.DataFrame({'seq': range(50), 'at': ['2026-12-17T00:00:00+00:00'] * 50,
                          'cut_minutes': np.linspace(0, 10, 50), 'force_z': 1., 'vibration_x': 1.,
                          'vibration_y': 1., 'measured_wear_mm': np.nan,
                          'predicted_wear_mm': np.linspace(.08, .20, 50), 'model_version': 1})
    org = {'id': 'o', 'sector': 'medical'}
    insight = machine_insight({'id': 'm', 'name': 'M', 'shift_hours': 8}, org, frame)
    assert insight['status'] == 'critical' and insight['limit_mm'] == .16
    assert insight['minutes_to_limit'] == 0


def test_demo_federation_end_to_end(tmp_path):
    store = Store(tmp_path)
    assert service.seed_demo(store)['deployed'] == 2
    app = FastAPI()
    app.include_router(create_router(store))
    client = TestClient(app)
    overview = client.get('/api/portal/studio/overview').json()
    assert overview['totals']['members'] == 4 and overview['totals']['machines'] == 8
    org = client.get('/api/portal/orgs/sushrut-medtech').json()
    machine = org['machines'][0]['machine_id']
    # Live feed, duplicate CSV protection and unit check.
    assert client.post(f'/api/portal/orgs/sushrut-medtech/machines/{machine}/stream').status_code == 201
    csv = 'force_z,vibration_x,vibration_y,measured_wear_mm\n120,1.2,2.3,0.12\n118,1.1,2.2,\n'
    assert client.post(f'/api/portal/orgs/sushrut-medtech/machines/{machine}/uploads',
                       json={'content': csv}).status_code == 201
    duplicate = client.post(f'/api/portal/orgs/sushrut-medtech/machines/{machine}/uploads', json={'content': csv})
    assert duplicate.status_code == 422 and 'already uploaded' in duplicate.json()['detail']
    microns = 'force_z,vibration_x,vibration_y,measured_wear_mm\n1,2,3,120\n'
    refused = client.post(f'/api/portal/orgs/sushrut-medtech/machines/{machine}/uploads', json={'content': microns})
    assert refused.status_code == 422 and 'micrometres' in refused.json()['detail']
    same_file_crlf = client.post(f'/api/portal/orgs/sushrut-medtech/machines/{machine}/uploads',
                                 json={'content': csv.replace('\n', '\r\n')})
    assert same_file_crlf.status_code == 422
    # A tool change restarts the wear curve but keeps the measured rows for training.
    labelled_before = len(member_dataset(store, 'sushrut-medtech')[0])
    client.post(f'/api/portal/orgs/sushrut-medtech/machines/{machine}/tool-change')
    assert len(member_dataset(store, 'sushrut-medtech')[0]) >= labelled_before
    # Paused members are never contacted; a round needs two members.
    client.put('/api/portal/orgs/sushrut-medtech/policy', json={'paused': True})
    client.post('/api/portal/studio/scheduler/run?simulate=weekly')
    round_ = client.post('/api/portal/studio/rounds', json={'participants': ['sushrut-medtech', 'deccan-aero'],
                                                             'num_rounds': 1, 'local_epochs': 1})
    assert round_.status_code == 422 and 'at least 2' in round_.json()['detail']
    client.put('/api/portal/orgs/sushrut-medtech/policy', json={'paused': False, 'schedule': 'daily'})
    ok = client.post('/api/portal/studio/rounds', json={'num_rounds': 1, 'local_epochs': 1}).json()
    assert ok['status'] == 'complete' and ok['new_version'] == 3
    assert client.post('/api/portal/studio/models/1/deploy').json()['deployed_version'] == 1  # rollback
    # Leaving deletes the vault.
    assert client.delete('/api/portal/orgs/kaveri-auto?confirm=kaveri-auto').status_code == 200
    assert not (tmp_path / 'vaults' / 'kaveri-auto').exists()
