"""Demo federation built from the committed NUAA/Uniwear subset (CC BY 4.0, Katulu)."""
from __future__ import annotations

from datetime import timedelta
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from fabfederate.portal.catalog import FEATURES, iso, now

DATA = Path(__file__).parent / 'demo' / 'nuaa_uniwear.csv.gz'
BENCHMARK_EXPERIMENT = 'W9'
LABEL_EVERY = 8          # demo shops measure wear on roughly one reading in eight
STREAM_FRACTION = 0.06   # one simulated batch = 6 % of the experiment's tool life

DEMO_ORGS = [
    dict(id='sushrut-medtech', name='Sushrut MedTech Implants', sector='medical', site='Peenya, Bengaluru',
         contact='quality@sushrut-medtech.example', schedule='weekly', machines=[
             dict(name='Implant 5-axis cell A', machine_type='5-axis machining centre', material='Ti-6Al-4V',
                  tool='Carbide end mill, 6 mm', source='W1', start=0.35, shift_hours=8),
             dict(name='Bone-screw Swiss lathe', machine_type='Swiss-type lathe', material='316LVM stainless',
                  tool='Coated carbide insert', source='W2', start=0.5, shift_hours=8)]),
    dict(id='deccan-aero', name='Deccan Aero Components', sector='aerospace', site='Hosur, Tamil Nadu',
         contact='mro@deccan-aero.example', schedule='quarter_end', machines=[
             dict(name='Bracket HMC-1', machine_type='Horizontal machining centre', material='Al 7075-T6',
                  tool='Indexable face mill', source='W3', start=0.6, shift_hours=10),
             dict(name='Turbine blade 5-axis', machine_type='5-axis machining centre', material='Inconel 718',
                  tool='Ceramic insert', source='W4', start=0.85, shift_hours=10)]),
    dict(id='kaveri-auto', name='Kaveri Auto Parts', sector='automotive', site='Chakan, Pune',
         contact='maintenance@kaveri-auto.example', schedule='monthly', machines=[
             dict(name='Gearbox housing VMC-3', machine_type='3-axis vertical mill', material='Cast iron GG25',
                  tool='Carbide insert', source='W5', start=0.4, shift_hours=16),
             dict(name='Crank flange turn-mill', machine_type='CNC lathe / turn-mill', material='42CrMo4 steel',
                  tool='CVD-coated insert', source='W6', start=0.55, shift_hours=16)]),
    dict(id='peenya-precision', name='Peenya Precision Works', sector='industrial', site='Peenya, Bengaluru',
         contact='owner@peenya-precision.example', schedule='manual', machines=[
             dict(name='Job-shop VMC', machine_type='3-axis vertical mill', material='EN8 steel',
                  tool='Carbide end mill, 10 mm', source='W7', start=0.45, shift_hours=8),
             dict(name='Die block gantry', machine_type='Gantry mill', material='H13 tool steel',
                  tool='Indexable shoulder mill', source='W8', start=0.7, shift_hours=8)]),
]


@lru_cache(maxsize=1)
def nuaa() -> pd.DataFrame:
    frame = pd.read_csv(DATA)
    return frame.sort_values(['experiment_tag', 'timestamp']).reset_index(drop=True)


def experiment(tag: str) -> pd.DataFrame:
    return nuaa().loc[nuaa().experiment_tag.eq(tag)].reset_index(drop=True)


def benchmark_frame() -> pd.DataFrame:
    frame = experiment(BENCHMARK_EXPERIMENT).copy()
    frame['measured_wear_mm'] = frame.tool_wear
    return frame


def readings_from_source(tag: str, start: int, stop: int, end_time=None, span=None) -> pd.DataFrame:
    """Turn NUAA rows [start, stop) into portal readings; label one in LABEL_EVERY rows."""
    source = experiment(tag).iloc[start:stop]
    end_time = end_time or now()
    span = span or timedelta(minutes=max(1, len(source) // 2))
    offsets = np.linspace(0, 1, len(source)) if len(source) > 1 else np.array([1.0])
    at = [iso(end_time - span * (1 - o)) for o in offsets]
    labelled = (source.index.to_numpy() % LABEL_EVERY) == 0
    return pd.DataFrame({
        'at': at, 'cut_minutes': (source.timestamp / 60).round(4).to_numpy(),
        **{name: source[name].to_numpy(dtype=float) for name in FEATURES},
        'measured_wear_mm': np.where(labelled, source.tool_wear.to_numpy(), np.nan),
        'predicted_wear_mm': np.nan, 'model_version': np.nan,
    })


def stream_size(tag: str) -> int:
    return max(60, int(len(experiment(tag)) * STREAM_FRACTION))
