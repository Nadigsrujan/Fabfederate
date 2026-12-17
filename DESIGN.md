---
name: FabFederate
description: Federated tool-wear prediction for CNC workshops, drawn as a clean engineering drawing sheet.
colors:
  paper: "#ffffff"
  paper-edge: "#f3f5f8"
  ink: "#14181f"
  graphite: "#3a4350"
  pencil: "#586272"
  rule-light: "#e9edf2"
  rule: "#d3d9e1"
  field-stroke: "#8f9aa8"
  drawing-blue: "#1f5fbf"
  drawing-blue-deep: "#184d9c"
  blue-wash: "#e8f0fb"
  critical-red: "#c62f25"
  soon-amber: "#9a5b00"
  healthy-green: "#237a4b"
  no-data-grey: "#7b8592"
  on-ink: "#f4f6f9"
  on-ink-muted: "#a9b2bf"
  ink-rule: "#3a4352"
  ink-hover: "#222834"
  on-ink-blue: "#6ea0ec"
  on-ink-focus: "#8fb6f2"
typography:
  display:
    fontFamily: "Geist Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(40px, 5.6vw, 80px)"
    fontWeight: 650
    lineHeight: 1
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Geist Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(34px, 4.4vw, 56px)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.01em"
  figure:
    fontFamily: "Geist Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(34px, 3.4vw, 48px)"
    fontWeight: 600
    lineHeight: 1
    fontFeature: "\"tnum\""
  title:
    fontFamily: "Geist Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.15
  body:
    fontFamily: "Geist Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "\"tnum\""
  caption:
    fontFamily: "Geist Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Geist Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "11.5px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
  dimension:
    fontFamily: "Geist Mono Variable, ui-monospace, Cascadia Mono, monospace"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1
rounded:
  drawing: "2px"
  round: "50%"
spacing:
  xs: "8px"
  sm: "14px"
  md: "18px"
  lg: "28px"
  xl: "40px"
  gutter: "clamp(16px, 3vw, 48px)"
components:
  button-primary:
    backgroundColor: "{colors.drawing-blue}"
    textColor: "{colors.paper}"
    rounded: "{rounded.drawing}"
    padding: "9px 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.drawing-blue-deep}"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.drawing}"
    padding: "9px 18px"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.paper-edge}"
  button-danger:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.critical-red}"
    rounded: "{rounded.drawing}"
    padding: "0 18px"
    height: "46px"
  input-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.drawing}"
    padding: "0 12px"
    height: "46px"
  ink-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    height: "60px"
  tab-bar-item-active:
    backgroundColor: "{colors.blue-wash}"
    textColor: "{colors.drawing-blue}"
    height: "62px"
  title-block-label:
    textColor: "{colors.pencil}"
    typography: "{typography.label}"
    padding: "7px 12px 8px"
  status-tag:
    textColor: "{colors.critical-red}"
    padding: "3px 10px"
  machine-sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    padding: "16px 18px"
---

# Design System: FabFederate

## Overview

**Creative North Star: "The Engineering Drawing Sheet"**

Every screen reads like a drawing the shop floor already knows how to read: white paper, ink linework, a title block in the corner, and measurements given as dimensions rather than gauges. The system refuses the category default of a dark dashboard of glowing tiles and nested cards. Structure comes from rules, not boxes; a section is a heading sitting on a line, and headline figures are separated by thin vertical rules instead of being boxed into tiles.

Density is calm and legible in a lit room and on a projector: 15px body, generous 28 to 40px gaps between sections, 44px minimum targets everywhere. Colour is almost entirely ink on paper. One drawing blue marks what can be acted on or what is selected; red, amber and green appear only to carry wear status, never as decoration. Geist carries every word; Geist Mono is reserved for code and for the figures printed on wear dimensions, where it reads as a draughtsman's lettering.

The signature is the wear dimension: tool wear drawn as a dimensioned callout with arrowheads from zero to the current wear, a filled stock bar, and a dashed red extension line at the sector's wear limit.

**Key Characteristics:**
- White paper ground, ink (#14181f) top bars and linework, 1px rules between everything.
- One action colour: drawing blue, for buttons, links, selection and the active tab.
- Status colour is semantic only and always paired with words ("Change now", "Change soon", "Watch", "Healthy").
- Title blocks (ruled label/value grids) beside every page title.
- Square drawing corners (2px); circles only where a drawing uses them (step numbers, timeline nodes, toggles).
- Tabular numerals everywhere.

## Colors

Ink on white paper, one drawing blue, and a strict four-state status scale.

### Primary
- **Drawing Blue** (#1f5fbf): primary buttons, text links, the active tab indicator, selected choices and checkboxes, the deployed model point on charts, the hub in federation diagrams. Hover deepens to **Deep Drawing Blue** (#184d9c).
- **Blue Wash** (#e8f0fb): the fill behind a selected or live item (selected choice card, live model row, active bottom tab, selected table row). Never a section background.

### Neutral
- **Paper** (#ffffff): page ground and every surface.
- **Paper Edge** (#f3f5f8): hover fill for outline buttons and list rows; the inset plan form.
- **Ink** (#14181f): body text, the top bar, title-block frames, heavy 2px section rules, machine sheet frames, and the "Watch" status.
- **Graphite** (#3a4350): secondary text, and the single neutral swatch used for every sector.
- **Pencil** (#586272): muted text, labels, captions, axis text.
- **Rule** (#d3d9e1) and **Light Rule** (#e9edf2): the 1px dividers between rows, figures and list items; chart gridlines use the light rule.
- **Field Stroke** (#8f9aa8): input borders and dashed drop zones.
- **On-Ink** (#f4f6f9) and **On-Ink Muted** (#a9b2bf): text on the ink bar. **Ink Rule** (#3a4352) outlines buttons on the bar; **Ink Hover** (#222834) is their hover fill; **On-Ink Blue** (#6ea0ec) is the active tab underline on the bar; **On-Ink Focus** (#8fb6f2) is the focus ring on the bar.

### Status
- **Critical Red** (#c62f25): "Change now" only, plus the wear-limit line, destructive actions and error states.
- **Soon Amber** (#9a5b00): "Change soon", late or overdue plans, queued uploads, disclaimers and research caveats.
- **Healthy Green** (#237a4b): "Healthy", successful sync, data that stays on site.
- **No-Data Grey** (#7b8592): machines with no reading yet.

### Named Rules
**The One Blue Rule.** Drawing blue means "you can act here" or "this is selected". It never colours a heading, a figure or a status.

**The Status Is Words Rule.** Red, amber and green appear only with the status word beside them, and "Watch" is plain ink. No colour carries meaning on its own.

**The Neutral Sector Rule.** Every sector swatch is graphite (#3a4350) and the sector is named in text. Sectors are not colour-coded.

## Typography

**Display Font:** Geist Variable (with Segoe UI, system-ui)
**Body Font:** Geist Variable
**Label/Mono Font:** Geist Mono Variable (with ui-monospace, Cascadia Mono), for code and wear-dimension figures only

**Character:** One sober grotesque at different weights does all the work, the way a drawing uses one lettering style at several heights. Mono appears only where a value is printed onto a drawing.

### Hierarchy
- **Display** (650, clamp(40px, 5.6vw, 80px), 1, -0.035em): the home page headline only.
- **Headline** (600, clamp(34px, 4.4vw, 56px), 1, -0.01em): page titles in Studio and the client portal (client range clamp(34px, 7vw, 54px)).
- **Figure** (600, clamp(34px, 3.4vw, 48px), 1): headline figures separated by rules; tool-life percentages run 40px and 64px.
- **Title** (600, 22 to 24px, 1.15): section headings on a rule, machine names, member names.
- **Body** (400, 15px, 1.55): all running text; ledes run 16px with a 58 to 68ch measure.
- **Caption** (400, 13 to 13.5px): help text, dt labels, timestamps, chart legends.
- **Label** (600, 11.5px, 0.06em, uppercase): title-block field labels and table-style column heads only.
- **Dimension** (Geist Mono 600, 15px; limit text 12.5px): figures printed on the wear dimension.

### Named Rules
**The Tabular Rule.** Body sets `font-variant-numeric: tabular-nums`; numbers line up in every list, table and figure row.

**The Uppercase Belongs To The Title Block Rule.** Small uppercase tracked text is reserved for title-block labels and column heads. It never sits above a heading as a decorative tag.

## Layout

Pages are a single sheet under a sticky ink bar. Content is centred with a max width (client 1200px, Studio 1320px, home 1240px) and a fluid gutter of clamp(16px, 3vw, 48px). Every page opens with the same heading band: the title and lede on the left, a title block on the right, aligned to the baseline, closed by a 2px ink rule. Sections stack with 28 to 40px gaps; each section is a heading sitting on a 1px rule, not a box.

Headline figures sit in a row divided by 1px vertical rules (six across in Studio, reflowing to three then two). Machines are the one framed unit: an auto-filling grid of 340px-minimum sheets on desktop, one column on phones, beside a 330px side column from 1000px.

Navigation lives in the ink bar on wide screens. Below 641px (client) and 821px (Studio) the sections move to a fixed bottom tab bar with 60 to 62px items, a 1.5px ink top rule and safe-area padding; the page reserves bottom padding for it. On phones the title block drops fields already shown in the ink bar.

## Elevation & Depth

The sheet is flat. Depth is conveyed by rule weight (1px light rules, 1px ink frames, 2px ink section closers) and by the blue wash behind selected items. Shadows exist only on layers that float above the sheet.

### Shadow Vocabulary
- **Dialog** (`box-shadow: 0 16px 40px rgba(20, 24, 31, .25)`): the phone-access dialog.
- **Popover** (`box-shadow: 0 10px 28px rgba(20, 24, 31, .16)`): the Studio overflow menu.
- **Tooltip** (`box-shadow: 0 8px 22px rgba(20, 24, 31, .22)`): ink tooltips on hint buttons.
- **Tab indicator** (`box-shadow: inset 0 3px 0 #1f5fbf`): the active bottom-tab marker; a line, not a lift.

### Named Rules
**The Flat Sheet Rule.** Nothing on the paper casts a shadow at rest. Only dialogs, popovers and tooltips float, and their shadows are soft and ink-tinted.

## Shapes

Corners are drawing-square: 2px on buttons, inputs, choice cards and chips; title blocks, machine sheets, alerts and status tags are fully square. Circles appear only where a technical drawing would use them: numbered step markers, timeline and ledger nodes, the toggle switch, and live dots. Lines are the primary form: 1px rules, 1.5px frames on title blocks and the tab bar, 2px ink rules closing heading bands and topping sections. Dashed lines mean "boundary" or "projection": the wear limit, drop zones, data that leaves the site, caveat boxes.

## Components

### Buttons
Plain, confident, ruled.
- **Shape:** drawing corners (2px), 44px minimum height (46px in the client portal), 600 weight.
- **Primary:** solid drawing blue with white text; at most one per view, beside the page title or at the foot of a form.
- **Outline:** paper with a 1px ink border; hover fills with paper edge.
- **Danger:** paper with a red border and red text; hover adds a faint red tint.
- **On the ink bar:** transparent with an ink-rule border, on-ink text, ink-hover fill on hover, lighter blue focus ring.
- **Focus:** 2px drawing-blue outline, offset 4px.

### Status Tags
- **Style:** square tag with a 1.5px border and text in the status colour, a small filled square before the word, 13 to 13.5px at 600 to 700 weight.
- **States:** Change now (red), Change soon (amber), Watch (ink), Healthy (green), No data (grey).

### Title Block
The drawing title block: a two-column ruled grid in a 1.5px ink frame, inner 1px ink rules, uppercase 11.5px pencil labels over 15px 600 values. Fields are company, sector, wear limit and model in service on client pages; drawing, sheet, model and date in Studio. Provided once per page through a provider and rendered beside the page title.

### Wear Dimension (signature)
Tool wear as a dimensioned callout in a 320 by 62 viewBox: ink extension lines at zero and at current wear, a double-headed ink dimension line with the wear printed above in Geist Mono ("0.111 mm"), a stock bar in the status colour over a muted track, and a dashed 1.5px red extension line at the sector limit labelled "limit 0.16 mm". It carries a full text label for assistive tech and reads "no reading yet" when empty. It appears on every machine sheet and on the machine detail page.

### Machine Sheet
- **Corner Style:** square.
- **Background:** paper, 1px ink frame, 16 to 18px padding.
- **Content:** machine name (24px title), status tag, tool-life percentage in the status colour, wear dimension, key/value facts, a footer on a light rule with the last reading time.

### Inputs / Fields
- **Style:** paper fill, 1px field-stroke border, 2px corners, 44 to 46px height, 16px text so phones do not zoom.
- **Focus:** border and a 2px outline in drawing blue.
- **Choice cards:** 1px rule border; selected adds blue border, inset blue ring and blue wash.
- **Error / Disabled:** red bordered note with a faint red tint; disabled at 56% opacity.

### Navigation
- **Ink bar:** sticky, 56 to 60px, ink ground, wordmark in a ruled square mark, sections as on-ink-muted links with a 3px light-blue underline when active.
- **Bottom tab bar (phones):** paper ground, 1.5px ink top rule, icon over 12 to 12.5px label, active tab in drawing blue with a 3px inset top line and blue wash.
- **Segmented filters and sub-tabs:** joined buttons inside a 1px ink frame; the selected one inverts to ink with paper text.

### Headline Figures
Figures separated by 1px vertical rules between light top and bottom rules, each with a caption label above and a small note below. A figure turns red only when it counts machines needing attention, green only when it reports health.

## Do's and Don'ts

### Do:
- **Do** open every page with title and lede left, a title block right, closed by a 2px ink rule.
- **Do** show tool wear with the wear dimension, limit dashed in red, figures in Geist Mono.
- **Do** separate sections and figures with 1px rules (#d3d9e1 / #e9edf2) instead of boxes.
- **Do** keep drawing blue (#1f5fbf) for actions and selection, and pair every status colour with its status word.
- **Do** keep every target at least 44px and move navigation to the bottom tab bar below 641px (client) and 821px (Studio).
- **Do** name the sector in text next to a graphite (#3a4350) swatch.

### Don't:
- **Don't** build a dark dashboard of glowing tiles or nest cards inside cards.
- **Don't** colour headings, figures or decoration blue; blue means action or selection.
- **Don't** use red for anything but "Change now", the wear limit, destructive actions and errors.
- **Don't** colour-code sectors.
- **Don't** put small uppercase tags above headings; uppercase is for title-block labels and column heads.
- **Don't** cast shadows on anything that sits on the sheet; only dialogs, popovers and tooltips float.
- **Don't** round corners beyond 2px except the circles a drawing uses (step numbers, nodes, toggles).
