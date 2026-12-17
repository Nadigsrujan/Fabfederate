"""FastAPI routes for the Studio (creators) and the member client portal."""
from __future__ import annotations

import os
import socket
import threading
import time
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, ConfigDict, Field

from fabfederate.portal import service
from fabfederate.portal.catalog import (FEATURE_LABELS, FEATURES, MACHINE_TYPES, SCHEDULES, SECTORS,
                                        SHARE_MODES, WEAR_UNIT)
from fabfederate.portal.service import PortalError
from fabfederate.portal.store import Store
from fabfederate.portal.training import round_summary

Schedule = Literal['manual', 'daily', 'weekly', 'monthly', 'quarter_end']
ShareMode = Literal['updates_only', 'updates_and_stats']


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)


class OrgIn(Strict):
    name: str = Field(min_length=2, max_length=80)
    sector: str
    site: str | None = Field(default=None, max_length=120)
    contact: str | None = Field(default=None, max_length=120)
    schedule: Schedule = 'quarter_end'
    share_mode: ShareMode = 'updates_only'


class PolicyIn(Strict):
    schedule: Schedule | None = None
    share_mode: ShareMode | None = None
    auto_contribute: bool | None = None
    paused: bool | None = None


class MachineIn(Strict):
    name: str = Field(min_length=2, max_length=80)
    machine_type: str | None = Field(default=None, max_length=60)
    sector: str | None = None
    material: str | None = Field(default=None, max_length=60)
    tool: str | None = Field(default=None, max_length=60)
    shift_hours: float = Field(default=8, ge=1, le=24)
    demo_source: Literal['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'] | None = None


class CsvIn(Strict):
    filename: str | None = Field(default=None, max_length=200)
    content: str = Field(min_length=1, max_length=5_000_000)


class MaintenanceIn(Strict):
    machine_id: str = Field(min_length=1, max_length=64)
    planned_for: str = Field(min_length=10, max_length=40)
    note: str | None = Field(default=None, max_length=300)


class AckIn(Strict):
    status: str = Field(min_length=1, max_length=20)


class RoundIn(Strict):
    participants: list[str] | None = Field(default=None, max_length=50)
    algorithm: Literal['fedavg', 'fedprox'] = 'fedavg'
    mu: float = Field(default=0.01, ge=0, le=1)
    local_epochs: int = Field(default=2, ge=1, le=10)
    num_rounds: int = Field(default=3, ge=1, le=20)
    auto_deploy: bool = True


def lan_addresses() -> list[str]:
    addresses, primary = set(), None
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            addresses.add(info[4][0])
    except OSError:
        pass
    try:  # the address of the default route, which is usually the Wi-Fi/LAN adapter
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        probe.connect(('10.255.255.255', 1))
        primary = probe.getsockname()[0]
        addresses.add(primary)
        probe.close()
    except OSError:
        pass
    private = [a for a in addresses if a.startswith(('192.168.', '10.')) or
               (a.startswith('172.') and 16 <= int(a.split('.')[1]) <= 31)]
    # The default-route adapter first: virtual WSL/Hyper-V adapters are unreachable from phones.
    return sorted(private, key=lambda a: (a != primary, a))


def start_scheduler(store: Store, interval: float = 60.0) -> None:
    if os.environ.get('FABFEDERATE_SCHEDULER', '1') == '0':
        return

    def loop():
        while True:
            time.sleep(interval)
            try:
                service.scheduler_tick(store)
            except Exception:  # the scheduler must never stop the API
                pass
    threading.Thread(target=loop, name='portal-scheduler', daemon=True).start()


def create_router(store: Store | None = None) -> APIRouter:
    store = store or Store()
    router = APIRouter(prefix='/api/portal')

    def guard(call, *args, **kwargs):
        try:
            return call(*args, **kwargs)
        except PortalError as exc:
            raise HTTPException(422, str(exc)) from None
        except KeyError as exc:
            raise HTTPException(404, str(exc).strip("'")) from None
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None

    # ---------------------------------------------------------- shared
    @router.get('/meta')
    def meta(port: int = Query(default=8000, ge=1, le=65535)):
        version = store.deployed_version()
        return dict(sectors=SECTORS, schedules=SCHEDULES, share_modes=SHARE_MODES, machine_types=MACHINE_TYPES,
                    features=[dict(name=f, label=FEATURE_LABELS[f]) for f in FEATURES], wear_unit=WEAR_UNIT,
                    deployed_version=version, lan_addresses=lan_addresses(), port=port,
                    has_members=bool(store.one('SELECT id FROM orgs LIMIT 1')))

    @router.get('/template.csv', response_class=PlainTextResponse)
    def template():
        return ('timestamp,cut_minutes,force_z,vibration_x,vibration_y,measured_wear_mm\n'
                '2026-12-17T09:00:00Z,0.5,150.7,4.06,4.23,\n'
                '2026-12-17T09:00:30Z,1.0,93.3,1.27,1.51,0.118\n')

    # ---------------------------------------------------------- client portal
    @router.get('/orgs')
    def orgs():
        return [dict(id=o['id'], name=o['name'], sector=o['sector'], site=o['site'])
                for o in store.q('SELECT id, name, sector, site FROM orgs ORDER BY name')]

    @router.post('/orgs', status_code=201)
    def create_org(body: OrgIn):
        return guard(service.create_org, store, **body.model_dump())

    @router.get('/orgs/{org_id}')
    def org(org_id: str, points: int = Query(default=80, ge=2, le=400)):
        return guard(service.org_summary, store, org_id, points)

    @router.delete('/orgs/{org_id}')
    def leave(org_id: str, confirm: str = Query(...)):
        if confirm != org_id:
            raise HTTPException(422, 'Type the organisation id to confirm')
        return guard(service.leave_federation, store, org_id)

    @router.put('/orgs/{org_id}/policy')
    def policy(org_id: str, body: PolicyIn):
        result = guard(service.update_policy, store, org_id, body.schedule, body.share_mode, body.auto_contribute)
        if body.paused is not None:
            result = guard(service.set_paused, store, org_id, body.paused)
        return result

    @router.post('/orgs/{org_id}/sync')
    def sync(org_id: str):
        return guard(service.sync, store, org_id)

    @router.post('/orgs/{org_id}/machines', status_code=201)
    def add_machine(org_id: str, body: MachineIn):
        return guard(service.create_machine, store, org_id, **body.model_dump())

    @router.get('/orgs/{org_id}/machines/{machine_id}')
    def machine(org_id: str, machine_id: str, points: int = Query(default=200, ge=2, le=600)):
        insights = guard(service.machine_insights, store, org_id, points)
        for insight in insights:
            if insight['machine_id'] == machine_id:
                insight['uploads'] = store.q('SELECT * FROM uploads WHERE machine_id=? ORDER BY created_at DESC '
                                             'LIMIT 30', (machine_id,))
                return insight
        raise HTTPException(404, 'machine not found')

    @router.post('/orgs/{org_id}/machines/{machine_id}/uploads', status_code=201)
    def upload(org_id: str, machine_id: str, body: CsvIn):
        return guard(service.ingest_csv, store, org_id, machine_id, body.content, body.filename)

    @router.post('/orgs/{org_id}/machines/{machine_id}/stream', status_code=201)
    def stream(org_id: str, machine_id: str):
        return guard(service.stream_demo_batch, store, org_id, machine_id)

    @router.post('/orgs/{org_id}/machines/{machine_id}/tool-change')
    def tool_change(org_id: str, machine_id: str):
        return guard(service.reset_demo_machine, store, org_id, machine_id)

    @router.post('/orgs/{org_id}/machines/{machine_id}/ack')
    def ack(org_id: str, machine_id: str, body: AckIn):
        return guard(service.acknowledge, store, org_id, machine_id, body.status)

    @router.post('/orgs/{org_id}/maintenance', status_code=201)
    def maintenance(org_id: str, body: MaintenanceIn):
        return guard(service.plan_maintenance, store, org_id, body.machine_id, body.planned_for, body.note)

    @router.post('/orgs/{org_id}/maintenance/{item_id}/done')
    def maintenance_done(org_id: str, item_id: int):
        return guard(service.complete_maintenance, store, org_id, item_id)

    @router.get('/orgs/{org_id}/activity')
    def activity(org_id: str, limit: int = Query(default=50, ge=1, le=300)):
        return service.ledger(store, limit, org_id)

    # ---------------------------------------------------------- studio (creators)
    @router.get('/studio/overview')
    def overview():
        return service.creator_overview(store)

    @router.get('/studio/rounds')
    def rounds():
        return [round_summary(store, r['id']) for r in store.q('SELECT id FROM rounds ORDER BY id DESC LIMIT 50')]

    @router.post('/studio/rounds', status_code=201)
    def new_round(body: RoundIn):
        return guard(service.start_round, store, trigger='studio', **body.model_dump())

    @router.get('/studio/models')
    def models():
        return store.q('SELECT * FROM models ORDER BY version DESC')

    @router.post('/studio/models/{version}/deploy')
    def deploy(version: int):
        guard(service.deploy_version, store, version)
        return dict(deployed_version=store.deployed_version())

    @router.post('/studio/scheduler/run')
    def scheduler(simulate: Schedule | None = None):
        return dict(synced=service.scheduler_tick(store, simulate=simulate))

    @router.get('/studio/ledger')
    def ledger(limit: int = Query(default=80, ge=1, le=500)):
        return service.ledger(store, limit)

    @router.post('/studio/demo/reset')
    def reset_demo():
        return guard(service.seed_demo, store, reset=True)

    return router
