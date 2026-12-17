---
version: 1
slug: "frontend-src"
primary_target: "frontend/src"
related_targets: []
---

# Surface brief: FabFederate web app (home, Studio, client portal, research)

Mode: Operate. Audience: CNC workshop staff and owners (client portal), the FabFederate team (Studio), non-technical evaluators watching on a projector, laptop and phones. Job: see tool health and act; run and explain the federation. Constraints: light theme readable in a lit room, plain language, 44 px targets, all existing behaviour, routes and copy kept.

## Direction contract

THESIS: Every screen is a clean engineering drawing sheet: the product speaks the language its users already read on the shop floor. It refuses the category default of a dark dashboard of glowing tiles and nested cards.

OWN-WORLD: White paper ground, ink-black linework (#14181f), one drawing blue (#1f5fbf) for actions and selection, red (#d4372c) only for critical, amber for "soon", green for healthy; thin 1 px rules (#e9edf2 / #c9d1db) instead of shaded cards; square corners; Barlow for text, Barlow Condensed for headings and title-block labels; tabular numerals everywhere.

STORY: A visitor sees which machine needs a tool change and how close it is to its limit, measured like a drawing dimension; the team sees members, rounds and models as a tidy drawing set; everyone understands what stays in the factory.

FIRST VIEWPORT: Slim ink top bar (wordmark, page navigation, Open on phone). Under it, the page title at large condensed scale on the left and a title block on the right (company, sector, wear limit, model version, date). Then the primary content: machine rows with a wear dimension callout each (client) or headline figures separated by rules (Studio). The primary action is a solid blue button beside the title.

FORM: Engineering drawing sheet, IMPECCABLE'S PICK card, chosen by the user over the assigned "Goal 9 Report" direction (position 1 on the ordered list). seed:026b680f8064e3da. Signature move: tool wear drawn as a dimensioned callout, with dimension arrows from zero to the current wear and an extension line at the sector's limit.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
