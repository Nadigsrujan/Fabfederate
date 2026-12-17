"""Per-machine wear insights: trend, health, time-to-limit and recommendations."""
from __future__ import annotations

from datetime import datetime

import numpy as np
import pandas as pd

from fabfederate.portal.catalog import FEATURES, SECTORS, next_due, now

FRESH_MM = 0.06          # typical starting flank-wear level in the demo data
SMOOTH = 15              # readings in the rolling median
TREND_POINTS = 240       # most recent readings used for the wear-rate fit
STATUS_ORDER = {'critical': 0, 'replace_soon': 1, 'watch': 2, 'healthy': 3, 'no_data': 4}


def machine_limit(machine: dict, org: dict) -> tuple[str, float]:
    sector = machine.get('sector') or org['sector']
    return sector, SECTORS.get(sector, SECTORS['industrial'])['limit_mm']


def machine_insight(machine: dict, org: dict, frame: pd.DataFrame, feature_low=None, feature_high=None,
                    series_points: int = 160) -> dict:
    sector, limit = machine_limit(machine, org)
    base = dict(machine_id=machine['id'], machine_name=machine['name'], org_id=org['id'], sector=sector,
                limit_mm=limit, readings=int(len(frame)))
    if frame.empty or frame.predicted_wear_mm.isna().all():
        return {**base, 'status': 'no_data', 'health': None, 'current_wear_mm': None,
                'wear_rate_mm_per_hour': None, 'minutes_to_limit': None, 'shifts_to_limit': None,
                'last_reading_at': None, 'headline': 'No readings yet',
                'recommendation': 'Upload a sensor batch or connect a scheduled sync.', 'series': [],
                'signals': [], 'measured_points': 0}
    frame = frame.sort_values('seq')
    wear = frame.predicted_wear_mm.rolling(SMOOTH, min_periods=1).median().to_numpy()
    minutes = frame.cut_minutes.to_numpy(dtype=float)
    current = float(wear[-1])
    tail = slice(max(0, len(wear) - TREND_POINTS), len(wear))
    rate = None
    if len(wear[tail]) >= 10 and np.ptp(minutes[tail]) > 0:
        rate = float(np.polyfit(minutes[tail], wear[tail], 1)[0])  # mm per cutting minute
    remaining = None
    if current >= limit:
        remaining = 0.0
    elif rate and rate > 1e-7:
        remaining = (limit - current) / rate
    health = float(np.clip((limit - current) / (limit - FRESH_MM), 0, 1))
    shift_minutes = float(machine.get('shift_hours') or 8) * 60
    shifts = None if remaining is None else remaining / shift_minutes
    if current >= limit:
        status = 'critical'
    elif health < 0.2 or (remaining is not None and remaining < 30):
        status = 'replace_soon'
    elif health < 0.45 or (remaining is not None and remaining < 120):
        status = 'watch'
    else:
        status = 'healthy'
    headline, recommendation = _advice(status, current, limit, remaining, shifts, sector)

    signals = []
    if feature_low is not None and feature_high is not None:
        recent = frame.tail(50)[FEATURES].to_numpy(dtype=float)
        outside = ((recent < np.asarray(feature_low)) | (recent > np.asarray(feature_high))).mean(axis=0)
        for name, share in zip(FEATURES, outside):
            if share > 0.1:
                signals.append(dict(kind='sensor_range', feature=name, share=float(share),
                                    message=f'{name} is outside the model\'s training range in {share:.0%} '
                                            'of recent readings. Check the sensor before trusting the estimate.'))
    vibration = np.abs(frame[['vibration_x', 'vibration_y']].to_numpy(dtype=float))  # signed signal: compare magnitude
    if len(vibration) > 100:
        recent, earlier = vibration[-50:].mean(), vibration[:-50].mean()
        if earlier > 0 and recent > 1.5 * earlier:
            signals.append(dict(kind='vibration_rise', share=float(recent / earlier),
                                message=f'Vibration is {recent / earlier:.1f}x its earlier average: '
                                        'possible chipping or loose clamping.'))

    step = max(1, len(frame) // series_points)
    sampled = frame.iloc[::step]
    smooth_sampled = wear[::step]
    series = [dict(t=float(m), wear=round(float(w), 5),
                   measured=None if pd.isna(v) else round(float(v), 5), at=str(a))
              for m, w, v, a in zip(sampled.cut_minutes, smooth_sampled, sampled.measured_wear_mm, sampled['at'])]
    if series and series[-1]['t'] != float(minutes[-1]):
        series.append(dict(t=float(minutes[-1]), wear=round(current, 5), measured=None, at=str(frame['at'].iloc[-1])))
    projection = []
    if rate and rate > 1e-7 and current < limit and remaining is not None:
        projection = [dict(t=float(minutes[-1]), wear=round(current, 5)),
                      dict(t=float(minutes[-1] + remaining), wear=round(limit, 5))]
    return {**base, 'status': status, 'health': round(health, 4), 'current_wear_mm': round(current, 5),
            'wear_rate_mm_per_hour': None if rate is None else round(rate * 60, 6),
            'minutes_to_limit': None if remaining is None else round(remaining, 1),
            'shifts_to_limit': None if shifts is None else round(shifts, 2),
            'cut_minutes': round(float(minutes[-1]), 1), 'last_reading_at': str(frame['at'].iloc[-1]),
            'model_version': None if frame.model_version.isna().all() else int(frame.model_version.iloc[-1]),
            'headline': headline, 'recommendation': recommendation, 'series': series, 'projection': projection,
            'signals': signals, 'measured_points': int(frame.measured_wear_mm.notna().sum())}


def _advice(status, current, limit, remaining, shifts, sector):
    sector_label = SECTORS.get(sector, SECTORS['industrial'])['label'].lower()
    if status == 'critical':
        return ('Wear limit reached', f'Estimated flank wear {current:.3f} mm is at or above the {sector_label} '
                f'limit of {limit:.2f} mm. Stop and change the insert before the next part; confirm under a microscope.')
    eta = _eta_text(remaining, shifts)
    when = 'soon' if remaining is None else f'in about {eta}'
    if status == 'replace_soon':
        return (f'Tool change due {when}', f'Plan an insert change {when}. Keep spare inserts at the machine '
                'and inspect the edge at the next stop.')
    if status == 'watch':
        return (f'Approaching limit {when}', f'Wear is rising towards the {limit:.2f} mm limit. Schedule an '
                'inspection and order inserts.')
    return ('Healthy', f'Wear {current:.3f} mm is well below the {limit:.2f} mm limit'
            + (f'; about {eta} of cutting left.' if remaining is not None else '.'))


def _eta_text(remaining, shifts):
    if remaining is None:
        return 'soon'
    if remaining < 60:
        return f'{remaining:.0f} cutting minutes'
    if shifts is not None and shifts >= 1:
        return f'{shifts:.1f} shifts ({remaining / 60:.1f} cutting hours)'
    return f'{remaining / 60:.1f} cutting hours'


def sync_state(org: dict, uploads: list[dict], reference: datetime | None = None) -> dict:
    reference = reference or now()
    last = datetime.fromisoformat(org['last_sync_at']) if org.get('last_sync_at') else None
    due = next_due(org['schedule'], last or datetime.fromisoformat(org['created_at']))
    pending = [u for u in uploads if u['status'] == 'in_vault']
    return dict(schedule=org['schedule'], last_sync_at=org.get('last_sync_at'),
                next_sync_at=due.isoformat() if due else None,
                overdue=bool(due and due <= reference),
                pending_uploads=len(pending), pending_labelled=sum(u['labelled'] for u in pending))
