# FabFederate tool-wear Q&A dataset

A question-and-answer dataset that teaches an assistant to answer the questions FabFederate's members
ask: *"Our machine shows this wear. Should we change the insert now, plan it, or keep cutting?"*,
*"Why was my upload refused?"* and *"What wear limit applies to my sector?"*.

It was curated with **[CuratorKIT](https://github.com/Lexsi-Labs/CuratorKIT)** by Lexsi Labs, a data
curation toolkit for LLM training data.

## How it was made

```text
NUAA milling data (real tool-life recordings, 9 experiments)
  → FabFederate's own rules write each question and answer
      · the portal's wear-insight engine (sector limit, wear rate, time to limit, advice)
      · the portal's CSV upload validator (the exact message a user sees)
      · the sector catalogue (limits and standards)
  → CuratorKIT: schema gate → exact dedup → MinHash near-duplicate removal → text cleaning
  → export: Alpaca and ShareGPT formats, 80 / 10 / 10 train / val / test split,
    dataset card, provenance record and checksums
```

No language model wrote any answer. Every answer is what the FabFederate app itself would say for
that reading, so nothing is made up. Rebuild it with:

```powershell
.venv\Scripts\python -m pip install curatorkit
.venv\Scripts\python tools\datasets\build_showcase.py
```

## What is inside

| Folder / file | What it is |
| --- | --- |
| `raw/fabfederate_wear_qa.jsonl` | All 138 generated examples, with labels (category, sector, status, source experiment, health %) |
| `curated/train`, `curated/val`, `curated/test` | The 136 curated examples in `sft_alpaca.jsonl` and `sft_sharegpt.jsonl` |
| `curated/dataset_card.md` | CuratorKIT's report: every stage, how many passed, what was removed |
| `curated/manifest.json`, `curated/lexsi_provenance.json` | Machine-readable run record: config hash, tool versions, inputs |
| `curated/checksums.txt` | Fingerprints of every exported file, to prove nothing changed after curation |

Three kinds of question:

* **Tool-change decisions (126):** six sectors and many machine types. Each question gives the
  estimated wear, the wear rate and the cutting force and vibration, and each answer is a status with
  a recommendation.
* **Upload checks (6):** missing columns, an empty file, text in number columns, wear in micrometres,
  negative wear, and a valid file.
* **Sector limits (6):** medical 0.16 mm, aerospace 0.18 mm, automotive 0.20 mm, mould and die
  0.20 mm, energy 0.22 mm, general industrial 0.24 mm.

## Honest limits

* The wear in each question is the **measured** wear from the NUAA recordings, standing in for a perfect
  model's estimate. The machines, sectors and shift lengths are assigned at random to show the
  sector rules. They are not real factories.
* Force and vibration are shown as magnitudes; the raw sensor signal swings above and below zero.
* NUAA tools start at about 0.12 mm of wear, so most examples are "change soon" or "change now".
  Healthy and watch examples are fewer.
* Sector wear limits are FabFederate's sensible defaults, not certified values.

## Licences

* Source data: NUAA Ideahouse milling dataset (Uniwear), CC BY 4.0. See `src/portal/demo/README.md`.
* CuratorKIT: LSAL v1.1, free for research, education and non-commercial use.
