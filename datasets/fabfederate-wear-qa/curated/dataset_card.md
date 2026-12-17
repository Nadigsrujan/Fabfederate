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
