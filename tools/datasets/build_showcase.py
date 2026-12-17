"""Build the FabFederate showcase datasets with Lexsi Labs' CuratorKIT (no LLM needed).

Every question and answer comes from real NUAA milling data (CC BY 4.0) and FabFederate's own
rules: the portal's wear-insight engine and its upload validator. CuratorKIT then cleans,
deduplicates, checks schema and secrets, splits, and exports the set with a dataset card,
provenance and checksums.

    pip install curatorkit                             # once; not in requirements.txt (optional tool)
    python tools/datasets/build_showcase.py            # writes datasets/fabfederate-wear-qa/
"""
from __future__ import annotations

import json
from pathlib import Path
import random
import shutil

import numpy as np
import pandas as pd

from fabfederate.portal import demo_data
from fabfederate.portal.catalog import MACHINE_TYPES, SECTORS
from fabfederate.portal.insights import machine_insight
from fabfederate.portal.service import PortalError, parse_csv

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'datasets' / 'fabfederate-wear-qa'
SEED = 7
CUTS_PER_EXPERIMENT = 14          # points along each recorded tool life
WINDOW = 240                      # readings before each point that feed the insight


QUESTION_TEMPLATES = [
    'I run {article} {sector} workshop ({standard}, wear limit {limit:.2f} mm). Our {machine} on {shift} h shifts '
    'now estimates {wear:.3f} mm of flank wear{rate}. Latest reading: cutting force {force:.1f} N, vibration '
    '{vx:.2f} / {vy:.2f}. What should the operator do?',
    'Tool check on a {machine} ({sector}, limit {limit:.2f} mm): estimated wear {wear:.3f} mm{rate}; cutting force '
    '{force:.1f} N. Do we change the insert now, plan it, or keep cutting?',
    'Our {sector} line uses a {limit:.2f} mm wear limit. The {machine} reads {wear:.3f} mm{rate} with vibration '
    '{vx:.2f} and {vy:.2f}. Shifts are {shift} hours. What is your advice?',
]


def wear_questions(rng: random.Random) -> list[dict]:
    rows = []
    tags = sorted(demo_data.nuaa().experiment_tag.unique())
    for tag in tags:
        exp = demo_data.experiment(tag)
        frame = demo_data.readings_from_source(tag, 0, len(exp))
        # The measured wear curve stands in for a perfect model, so answers follow the app's rules exactly.
        frame['predicted_wear_mm'] = exp.tool_wear.to_numpy()
        frame.insert(0, 'seq', range(len(frame)))
        for stop in np.linspace(WINDOW, len(frame), CUTS_PER_EXPERIMENT, dtype=int):
            sector = rng.choice(list(SECTORS))
            info = SECTORS[sector]
            machine = {'id': f'{tag}-{stop}', 'name': rng.choice(MACHINE_TYPES), 'shift_hours': rng.choice([8, 12])}
            window = frame.iloc[max(0, stop - WINDOW):stop]
            insight = machine_insight(machine, {'id': 'shop', 'sector': sector}, window)
            last = window.iloc[-1]
            rate = insight['wear_rate_mm_per_hour']
            rate_text = f', rising {rate:.4f} mm per cutting hour' if rate else ''
            question = rng.choice(QUESTION_TEMPLATES).format(
                sector=info['label'].lower(), article='an' if info['label'][0] in 'AEIOU' else 'a', standard=info['standard'], limit=info['limit_mm'],
                machine=machine['name'], shift=machine['shift_hours'], force=abs(last.force_z),  # signed signals: report magnitude
                vx=abs(last.vibration_x), vy=abs(last.vibration_y), wear=insight['current_wear_mm'], rate=rate_text)
            rows.append(dict(
                instruction=question, input='',
                output=f"{insight['headline']}. {insight['recommendation']}",
                category='tool_change_decision', sector=sector, status=insight['status'],
                source_experiment=tag, health_pct=None if insight['health'] is None else round(insight['health'] * 100),
            ))
    return rows


UPLOAD_CASES = [
    ('force_z,vibration_x\n120,1.1', 'missing a sensor column'),
    ('force_z,vibration_x,vibration_y\n', 'an empty file'),
    ('force_z,vibration_x,vibration_y\n118,abc,2.2', 'text in a number column'),
    ('force_z,vibration_x,vibration_y,measured_wear_mm\n120,1.1,2.2,140\n119,1.2,2.1,150', 'wear written in micrometres'),
    ('force_z,vibration_x,vibration_y,measured_wear_mm\n120,1.1,2.2,-0.1', 'a negative wear value'),
    ('force_z,vibration_x,vibration_y,measured_wear_mm\n120,1.1,2.2,0.12\n121,1.0,2.4,', 'a valid file with one measured row'),
]


def upload_questions() -> list[dict]:
    rows = []
    for text, case in UPLOAD_CASES:
        try:
            frame = parse_csv(text)
            labelled = int(frame.get('measured_wear_mm', pd.Series(dtype=float)).notna().sum())
            answer = (f'The file is accepted: {len(frame)} readings, {labelled} with measured wear. '
                      'They are stored in your own vault and scored by the current shared model.')
        except PortalError as error:
            answer = f'The upload is refused with this message: "{error}"'
        rows.append(dict(instruction=f'What happens when I upload a sensor CSV with {case}?', input=text,
                         output=answer, category='upload_validation', sector=None, status=None,
                         source_experiment=None, health_pct=None))
    return rows


def sector_questions() -> list[dict]:
    return [dict(
        instruction=f"What wear limit does FabFederate use for {'an' if info['label'][0] in 'AEIOU' else 'a'} "
                    f"{info['label'].lower()} workshop, and why?",
        input='',
        output=(f"{info['limit_mm']:.2f} mm of flank wear ({info['standard']}). {info['description']} "
                'These are sensible defaults, not certified values; confirm a tool decision by measurement.'),
        category='sector_limit', sector=key, status=None, source_experiment=None, health_pct=None)
        for key, info in SECTORS.items()]


def main() -> None:
    from curatorkit import Curator, CuratorConfig

    rng = random.Random(SEED)
    rows = wear_questions(rng) + upload_questions() + sector_questions()
    raw = OUT / 'raw' / 'fabfederate_wear_qa.jsonl'
    for old in ('raw', 'curated'):  # keep README.md; rebuild the generated parts
        shutil.rmtree(OUT / old, ignore_errors=True)
    raw.parent.mkdir(parents=True)
    with raw.open('w', encoding='utf-8') as handle:
        for row in rows:
            handle.write(json.dumps(row) + '\n')
    print(f'{len(rows)} grounded examples written to {raw.relative_to(ROOT)}')
    Curator(CuratorConfig(
        dataset=str(raw), clean=True, dedup='minhash', minhash_threshold=0.9, min_tokens=5,
        export_formats=['alpaca', 'sharegpt'],
        output_split={'train': 0.8, 'val': 0.1, 'test': 0.1},
        output_dir=str(OUT / 'curated'),
    )).run()
    curated = sum(1 for _ in (OUT / 'curated').glob('*/sft_alpaca.jsonl') for _ in _.open(encoding='utf-8'))
    assert curated >= 0.9 * len(rows), f'curation kept only {curated} of {len(rows)} examples'
    print(f'{curated} curated examples in {(OUT / "curated").relative_to(ROOT)}')


if __name__ == '__main__':
    main()
