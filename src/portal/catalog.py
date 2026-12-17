"""Sector, machine-type and sync-schedule catalogues used by both portals."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

FEATURES = ['force_z', 'vibration_x', 'vibration_y']
FEATURE_LABELS = {'force_z': 'Cutting force Z (N)', 'vibration_x': 'Vibration X (g)',
                  'vibration_y': 'Vibration Y (g)'}
WEAR_UNIT = 'mm'

# Flank-wear limits are configurable defaults, chosen relative to the NUAA demo wear range.
# They are not certified thresholds; tighter sectors replace tools earlier.
SECTORS = {
    'medical': dict(label='Medical devices', standard='ISO 13485', limit_mm=0.16, color='#3a4350',
                    description='Implants and surgical instruments: tightest surface and dimension tolerance.'),
    'aerospace': dict(label='Aerospace', standard='AS9100', limit_mm=0.18, color='#3a4350',
                      description='Titanium and nickel alloys; scrap is expensive and traceability mandatory.'),
    'automotive': dict(label='Automotive', standard='IATF 16949', limit_mm=0.20, color='#3a4350',
                       description='High-volume parts; balance tool cost against line stoppage.'),
    'mould_die': dict(label='Mould and die', standard='ISO 9001', limit_mm=0.20, color='#3a4350',
                      description='Hardened steels with long finishing passes.'),
    'energy': dict(label='Energy and heavy equipment', standard='ISO 9001', limit_mm=0.22, color='#3a4350',
                   description='Large components such as turbine and pump parts.'),
    'industrial': dict(label='General industrial', standard='ISO 9001', limit_mm=0.24, color='#3a4350',
                       description='Job shops and general machining.'),
}

MACHINE_TYPES = ['3-axis vertical mill', '5-axis machining centre', 'Horizontal machining centre',
                 'CNC lathe / turn-mill', 'Swiss-type lathe', 'Gantry mill']

SCHEDULES = {
    'manual': 'Only when we press Sync now',
    'daily': 'Every day at 23:00',
    'weekly': 'Every Sunday at 23:00',
    'monthly': 'Last day of each month',
    'quarter_end': 'End of each quarter (31 Mar, 30 Jun, 30 Sep, 31 Dec)',
}

SHARE_MODES = {
    'updates_only': 'Model updates only: weights computed in our vault; no rows leave the site.',
    'updates_and_stats': 'Model updates plus aggregate statistics (counts, feature ranges) for data-quality checks.',
}


def now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def next_due(schedule: str, after: datetime) -> datetime | None:
    """Next scheduled sync strictly after ``after`` (UTC, 23:00)."""
    if schedule == 'manual':
        return None
    base = after.replace(hour=23, minute=0, second=0, microsecond=0)
    if schedule == 'daily':
        return base if base > after else base + timedelta(days=1)
    if schedule == 'weekly':
        days = (6 - base.weekday()) % 7
        candidate = base + timedelta(days=days)
        return candidate if candidate > after else candidate + timedelta(days=7)

    def month_end(year: int, month: int) -> datetime:
        first_next = datetime(year + (month == 12), month % 12 + 1, 1, 23, tzinfo=timezone.utc)
        return first_next - timedelta(days=1)

    months = range(1, 13) if schedule == 'monthly' else (3, 6, 9, 12)
    if schedule not in ('monthly', 'quarter_end'):
        raise ValueError('unknown schedule')
    for year in (after.year, after.year + 1):
        for month in months:
            candidate = month_end(year, month)
            if candidate > after:
                return candidate
    return None
