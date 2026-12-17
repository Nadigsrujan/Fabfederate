# FabFederate for people, not just models

A plain-language guide to who uses FabFederate, what each person gets, and how the system
protects them. It is written for reviewers who are not machine-learning specialists.

## The problem in one paragraph

A CNC machine cuts metal with a small replaceable insert. The insert wears a little with every
part. Change it too early and you throw away money; change it too late and you scrap an
expensive part, or the tool breaks. Each factory has too little data to predict wear well on
its own, and factories will not hand their production data to anyone. FabFederate lets them
learn together while every company's data stays in its own vault.

## Who is involved and what they get

| Person | Their worry | What FabFederate gives them | Where in the app |
| --- | --- | --- | --- |
| **Machine operator** | "Is this tool about to fail during my shift?" | A colour status per machine (Healthy, Watch, Change soon, Change now) and "about 12 cutting minutes left", on their phone | Client portal → Fleet, Machine |
| **Maintenance planner** | Surprise breakdowns, no spare inserts | Suggested tool changes, a one-tap planner, "mark done" resets the wear curve | Client portal → Plan |
| **Quality / plant manager** | Scrapped parts, audits (ISO 13485, AS9100, IATF 16949) | Sector-specific limits (medical is the strictest) and an activity log of every reading and model update | Client portal → Machine, Activity |
| **Company owner** | Cost, and "will my data leak to competitors?" | A savings calculator with their own numbers. They choose what leaves the factory (only model updates) and when (manual, daily, weekly, monthly, end of quarter). They can pause sharing or leave and have their vault deleted. | Client portal → Value, Data & sharing |
| **FabFederate team** | Training a model that is better for everyone without holding anyone's data | Member registry with data-quality scores, one-click training rounds, a benchmark check before release, rollback | Studio |
| **Industry and society (SDG 9)** | Waste, small firms left behind | 9.4: tools used to their real life and less scrap. 9.5: shared research capability. 9.b: small domestic workshops gain technology they could not build alone. | Studio → Methodology → Stakeholders |

## A day with FabFederate (user journey)

1. **Join (2 minutes).** The owner opens the client portal, picks the sector (for example
   *Medical devices*) and the sync schedule (*End of quarter*), and adds the first machine.
2. **Readings arrive.** The machine's sensor feed or a CSV upload lands in the company's own
   vault. The current model scores it immediately; nothing is shared yet.
3. **Alert.** The operator's phone shows *Change soon: about 12 cutting minutes left*. They tap
   **Acknowledge**, and the planner books a tool change for the next break.
4. **Tool changed.** The planner taps **Mark done**. The machine's wear curve restarts.
5. **Quarter end.** The scheduler queues the quarter's measured readings for training. The data
   itself stays in the vault.
6. **Training round.** The FabFederate team starts a round. Each member trains on its own data
   and sends back only model changes. The hub combines them and checks the result on a machine
   no member owns. If the result is better, it is released to everyone.
7. **Everyone benefits.** Every member's predictions improve, including the small shop that
   contributed only a few readings.

## Convenience features

* Works on phones on the same Wi-Fi: scan the QR code and *Add to Home Screen* for an app icon.
* Reopens straight into your company on your phone (remembered locally).
* Sync on a schedule, so nobody has to remember to upload. "Sync now" is there when you want it.
* Downloadable CSV template, plus clear messages when a file is wrong.
* Plain-language statuses and recommendations; no machine-learning terms on the shop floor.
* Savings calculator that uses the company's own costs.

## What can go wrong, and how it is handled

| Situation | What happens |
| --- | --- |
| Wrong file layout, empty file, text in number columns | The upload is refused, and the message says exactly which column is wrong. |
| Wear entered in micrometres instead of millimetres | Detected (values above 0.8) and refused, with "convert to millimetres". |
| The same file uploaded twice | Recognised by its fingerprint and refused, with the date it was first uploaded. |
| A sensor reading far outside anything seen in training | The machine shows a "check the sensor" warning, so a broken sensor is not trusted silently. |
| Sudden vibration rise | "Possible chipping or loose clamping" warning. |
| A member's data is corrupted, or someone sends a harmful update | Updates far larger than the others (4× the median change) are rejected and logged. |
| Only one company available for training | The round is refused: a model built from one company could reveal that company's data. |
| A new model is worse | It is not released. The old model stays in service, and the team can roll back at any time. |
| A member wants a break | "Pause sharing": they are not contacted in training rounds until they resume. |
| A member wants to leave | "Leave FabFederate" deletes the vault. Released models keep only averaged numbers. |
| Two people press "Train" at once | Only one round runs; the second gets "a training round is already running". |
| A sync is missed | The schedule shows **overdue** and the automatic scheduler catches up. |

## Honest limits

* The demo runs every vault on the hub laptop. In a real deployment each vault and its local
  training would run inside each factory.
* There is no login; use it only on a trusted network.
* Wear limits are sensible defaults, not certified values. A tool decision should still be
  confirmed by measurement.
* Demo data is the public NUAA milling dataset, replayed as eight machines in four fictional
  companies.
