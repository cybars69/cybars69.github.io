---
title: "Rebuilding a billing flow from a screen recording, and one overflow bug three times"
description: "Matching an incumbent billing app's invoice flow from a phone recording, deciding what not to copy, and root-causing a mobile layout bug that kept coming back."
date: 2026-09-27
tags: [UX, Mobile, CSS, Product]
---

The construction business we were building a ledger for already billed its clients with a popular mobile billing app. For a switch to make sense, our invoice screen had to do what theirs did, on a phone. The specification was a screen recording of them creating a bill.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-26 | The recording arrives. A field-parity checklist is made from it. |
| 2026-09-27 | Invoice extras, payments and allocations are built through one pricing path. |
| 2026-09-27 | Mobile pass 1: tables become cards below `sm`. First occurrence of the overflow bug. |
| 2026-09-27 | Mobile pass 2: the remaining tables. The line editor is rebuilt to match the recording's interaction. Overflow bug, third occurrence, root-caused. |

## What happened

### Parity first, then interaction

The first pass was about fields. From the recording:
- a typed invoice number, to continue an existing series;
- line discounts and box counts;
- additional charges, which are taxed but take no bill discount;
- bill discount, TCS, amount received, vehicle number, ship-to and terms.

Extras live in one validated JSON column on the document. A draft can change them; posting freezes them into the snapshot.

The second pass was about **how it feels**. I watched the recording again for layout and interaction only, and adopted two things:

1. **A line collapses to a summary card** (item, "qty × rate", tax, total) with Edit and Remove. Edit opens a two-tab dialog instead of keeping every field on screen.
2. **Each extra is a separate one-tap reveal.** "+ Discount", "+ Apply TCS" and "+ Amount Received" are each their own button, not one combined "Additional…" toggle. People reach for exactly the one they need.

The actions sit in a bar pinned to the bottom of the phone screen, as in the recording, so nobody scrolls back up to finish.

### Writing down what we didn't copy

Two pieces of the recording were substantial work: the full-screen party picker with current balances, and an item picker with current stock and inline "create new item". Both stayed plain dropdowns. I logged them as not built, by name, so nobody would later assume parity meant those too. E-invoicing, e-way bills and editing a posted invoice were also left out. In a ledger that never edits, you cancel and re-enter.

### Tables become cards, from the same column definitions

On a phone, a ten-column table is a horizontal scroll nobody uses. CSS-only table reflow tricks get brittle, so each table renders twice from the **same** data and the **same** per-column render functions:
- a `<table>` from `sm` up;
- a stacked card below it.

The card follows a plain rule: the first column is the title, a trailing column with an empty header is the button footer, and everything else is a label/value list with empty values skipped. The rule fitted every existing table without touching their definitions. The day book, whose rows expand to show debits and credits, got its own card version, sharing the expand state with the desktop table.

### The overflow bug, three times

**First:** a long button label with `whitespace-nowrap`, sitting inside a bare `grid`, widened the page by about 70px. Tailwind's `.grid` sets no column template, so the one implicit column sized itself to the button's un-wrapped width. That dragged every field in the same card, far above the button, wider than the viewport. The only signal was a faint scrollbar.

**Second:** it came back while two-up field rows were added to the mobile line card. A long `<select>` value can force the same widening, so `min-w-0` had already gone onto the shared input and select styles as a guard.

**Third:** a `position: sticky` action bar. Sticky elements stay in the normal flow for width, so the moment the bar held content that couldn't shrink, it started the same overflow.

Fixing instances wasn't working, so I fixed the class:
- `min-w-0` on every structural wrapper between the card and its leaf content, and on the shared input and select styles;
- the action bar became `position: fixed`, out of the flow entirely, like the bottom navigation.

The general rule: a grid or flex child's minimum width defaults to its content's minimum width, so nesting multiplies the risk.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Use a recording of the incumbent as the spec | It shows what users actually do and expect | A written requirements list |
| Separate field parity from interaction parity | Different passes catch different gaps | One pass |
| Name the features not copied | Parity claims stay honest | Silent omission |
| Dual render from shared column definitions | The table and the card can't drift apart | CSS-only reflow |
| Fix the overflow by class (`min-w-0`, fixed bar) | It recurred three times | Patching each instance |
