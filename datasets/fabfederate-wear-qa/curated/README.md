---
tags:
- curatorkit
configs:
- config_name: sft_alpaca
  default: true
  description: curatorkit sft_alpaca export, sha256 f40d7525fde380ef48ec4b05e9138b829683f25c2c3d69a435ab2878feee322b
  data_files:
  - split: test
    path: test/sft_alpaca.jsonl
  - split: train
    path: train/sft_alpaca.jsonl
  - split: val
    path: val/sft_alpaca.jsonl
- config_name: sft_sharegpt
  description: curatorkit sft_sharegpt export, sha256 4437c42e8c2101cba3c9c9975ccc22a7a42dc125153c16c205570730051da242
  data_files:
  - split: test
    path: test/sft_sharegpt.jsonl
  - split: train
    path: train/sft_sharegpt.jsonl
  - split: val
    path: val/sft_sharegpt.jsonl
---

# Dataset Card: curatorkit_run

## Summary

- **Run timestamp**: 2026-12-17T04:45:51.835982Z
- **Wall clock time**: 1.8s
- **Pipeline config hash**: `4413fdebe114e13b`

## Source Documents

  - Unknown

## Pipeline Stages

| Step | Input | Passed | Recovered | Rejected | Forward |
|------|-------|--------|-----------|----------|---------|
| JSONLReader | 138 | 138 | — | 0 | 138 |
| SchemaGate | 138 | 138 | 0 | 0 | 138 |
| ExactDeduplicator | 138 | 138 | — | — | 138 |
| MinHashDeduplicator | 138 | 136 | — | — | 136 |
| TextCleaner | 136 | 136 | — | — | 136 |

## Gate Pass Rates and Rejection Breakdown

- **JSONLReader**: 138/0 passed (N/A), 0 rejected
- **SchemaGate**: 138/138 passed (100.0%), 0 rejected


**Rejection reasons:**
  - None

## Deduplication

  - near_duplicates_removed: 2
  - surviving_count: 136
  - exact_duplicates_removed: 0

## Known Limitations

- MinHash threshold used: **0.9** — this is a starting point, not a universal answer. Adjust per domain (legal, medical, and other domain-specific corpora may need a lower threshold to avoid losing structurally similar but semantically valid examples).
- Table extraction requires `extract_tables: true` on the PDF reader and MinerU with GPU support. Disabled by default.
- Token counting uses a whitespace tokenizer by default. For exact LLM context window
  enforcement, enable `use_tiktoken: true` in the SchemaGate config.
- Both within-run (MinHash/Diversity) and cross-run (EmbeddingDeduplicator) deduplication
  are available. Cross-run dedup persists an embedding index across runs; use
  `embedding_reset_index: true` to start fresh.

## Reproduction

```bash
pip install curatorkit
curatorkit run pipeline.yaml --output-dir ./out/
```

## Tool Versions

- **curatorkit**: 0.1.30
- **python**: 3.12.10

## Configs

Load one with `datasets.load_dataset("<this folder or Hub repo>", "<config>")`.

| Config | Splits (rows) | Columns |
|--------|---------------|---------|
| `sft_alpaca` | test (15), train (108), val (13) | `instruction`: string<br>`input`: string (empty when there is no input)<br>`output`: string |
| `sft_sharegpt` | test (15), train (108), val (13) | `conversations`: list of {from, value}; from is system, human or gpt |
