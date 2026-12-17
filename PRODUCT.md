# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Member companies (client portal):** CNC workshops in medical devices, aerospace, automotive, mould & die, energy and general industry. Machine operators check tool health on a phone at the machine. Maintenance planners book tool changes. Owners and plant managers decide what data to share and when.
- **The FabFederate team (Studio):** the people who run the federation. They watch members and data quality, run federated training rounds, release or roll back model versions, and explain the method.
- **Evaluators:** this is a student project (RVCE, Team 57 "Triton"), judged by teachers who are not technical. They look at it from a customer, user and stakeholder point of view and value convenience and clarity. They see Studio on a laptop or projector and try the client portal on phones.

## Product Purpose

FabFederate predicts CNC milling tool wear and warns before a tool wears out. Member companies keep their sensor readings in their own private vault. A shared model is trained across all of them with federated learning, so only model updates travel, never raw readings. Success: an operator changes the insert at the right time (not too early, not too late), and a small shop gets a model it could never train alone.

## Positioning

Shared learning without shared data: each workshop's readings stay home, and everyone still gets the better model. Sector-specific wear limits (medical is the strictest) and member-controlled sync schedules (manual, daily, weekly, monthly, end of quarter).

## Operating Context

- Demo setup: one hub laptop serves the app on the Wi-Fi; another laptop and phones open it over the network (QR code, installable as a home-screen app).
- Shown on a projector with room lights on, on laptop screens up close, and on phones in hand.
- Demo data: the public NUAA milling dataset (CC BY 4.0) replayed as eight machines in four fictional companies.

## Capabilities and Constraints

- Client portal: fleet health, machine detail with wear trend and projection, CSV upload or live sensor feed, acknowledge alerts, plan and complete tool changes, sync schedule, sharing level, pause sharing, leave and delete vault, activity log, savings estimate.
- Studio: overview, members and data quality, training rounds (FedAvg/FedProx), model versions with deploy/rollback, Methodology (technical pipeline; stakeholders and SDG 9 with a live data-flow ledger).
- Research workspace: the original model-research screens (NASA/NUAA studies, explanations).
- Stack: React 19, Vite, Tailwind 4, TypeScript; FastAPI backend. No login (trusted network only).

## Brand Commitments

- Name: FabFederate. Team 57 "Triton". SDG 9 (industry, innovation and infrastructure).
- The user rejected the previous look: dark olive background, lime accent, blocky Tektur display font, dense boxed layouts. It read as gloomy, generic and cluttered. Do not return to it.

## Evidence on Hand

- Real model results: federated model error 0.0584 mm vs central 0.0607 mm on NUAA (research workspace); portal demo benchmark 0.081 → 0.045 mm across rounds.
- No real customers, testimonials or pricing exist. Do not invent them. Savings figures are estimates from the user's own inputs.

## Product Principles

1. Plain language first: every screen explains itself to someone who has never heard of machine learning.
2. The next action is obvious: change the tool, plan it, sync, or nothing to do.
3. Privacy is visible: always show what stays in the factory and what leaves.
4. Calm until it matters: healthy machines recede, problems stand out.
5. Works on the phone at the machine as well as on a projector.

## Accessibility & Inclusion

Readable from the back of a lit classroom and in a workshop: strong contrast, large type for key numbers, colour never the only signal, 44 px touch targets.
