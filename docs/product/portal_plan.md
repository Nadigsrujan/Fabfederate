# FabFederate portals: scope and plan

FabFederate started as a research workspace: one screen for the team that trains and evaluates
federated tool-wear models. This plan turns it into the two-sided product the project describes.

* **FabFederate Studio (creators):** the team that coordinates federated training, ships model
  versions and watches data quality across member companies.
* **Client portal (member companies):** CNC shops that register machines, send sensor batches
  when they like or on a schedule, and get wear insights back ("this tool will reach its limit in
  about 3 cutting hours").

## Scope of improvements

### Client / user point of view

| Need | Improvement |
| --- | --- |
| Shops in different sectors tolerate different wear | Machines are categorised by **sector**: medical devices, aerospace, automotive, general industrial, energy, mould and die. Each sector has its own flank-wear limit and quality standard (ISO 13485, AS9100, IATF 16949, ISO 9001). |
| "Is a tool about to fail?" | Per-machine **wear trend**, health %, wear rate and **estimated cutting time until the limit**. Status runs healthy → watch → replace soon → critical, with a plain-language recommendation. |
| Data sharing on the shop's terms | **Sync policy** per company: manual, daily, weekly, monthly or end of quarter. A consent level says what leaves the site (model updates only, or also aggregate statistics). There is also a "Sync now" button. |
| Proof of what was shared | A **contribution history**: which batches went into which training round, and what came back (the model version). |
| Getting data in | A CSV upload with a downloadable template and validation messages. For demos, a "stream next batch" button replays real NUAA sensor data. |
| Shop floor and phones | A responsive client portal reachable from phones on the same Wi-Fi (QR code on screen). It installs as a home-screen web app (PWA). |

### Creator point of view

| Need | Improvement |
| --- | --- |
| Who is in the federation, and is their data usable? | A member registry with sector, machines, labelled rows, last sync, schedule, consent and a data-quality score. Raw rows are never shown. |
| Run training | **Federated round** launcher: pick participants, FedAvg or FedProx (μ), local epochs. Each member trains locally from the current global model in its own vault; updates are sample-weighted and averaged. |
| Know if a new model is better | Each round is scored on a held-out public benchmark machine and on each member's validation rows. A version is promoted only if it is better, or by an explicit deploy. |
| Explain the system | A **Methodology** tab with two views: *Technical* (the pipeline from sensor to weights to global model) and *Stakeholders & SDG 9* (who gives and gets what, privacy boundaries, SDG targets 9.4/9.5/9.b), plus a live ledger of data-flow events. |
| Keep the research evidence | The original research workspace (experiments, clients, dataset, SHAP estimate) stays available inside Studio. |

### Out of scope (stated honestly in the UI)

* No authentication: demo organisation picker on a trusted LAN only.
* Member vaults and their local training run on the hub machine. In a deployment each vault and
  trainer would run on site and only parameter updates would travel.
* Wear limits are configurable defaults, not certified thresholds. Estimates still need confirmation
  by measurement.

## Architecture

```
phone / laptop browser ──LAN──> hub (FastAPI :8000, serves built React app + /api)
                                   ├─ /api/experiments/...   research workspace (existing)
                                   └─ /api/portal/...        portals (new)
                                        ├─ SQLite registry: orgs, machines, uploads, rounds, models, ledger
                                        ├─ vaults/<org>/*.parquet   member data (never returned raw)
                                        └─ models/vN/               ModelBundle per global version
```

* Feature schema: `force_z, vibration_x, vibration_y` (NUAA / Uniwear signals), wear in mm.
* Demo data: the NUAA subset of the Uniwear dataset (CC BY 4.0, Katulu), committed gzipped under
  `src/portal/demo/`. Experiments W1–W8 become eight machines in four demo companies; W9 is the
  hub's public benchmark.
* `fabfederate portal init` seeds the demo and trains v1 by a federated round, offline.
* `fabfederate serve --host 0.0.0.0` serves the API and the built web app on one port for LAN and phones.

## Work split

1. Backend portal package, API contract, router shell, LAN serving and scripts (lead).
2. Studio UI (`frontend/src/studio/`) — subagent.
3. Client portal UI (`frontend/src/client/`) — subagent.
4. Integration, end-to-end browser test on desktop and phone sizes, tests, commit (lead).
