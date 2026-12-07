---
title: "Matching messy stock files to a canonical medicine catalogue"
description: "Every distributor uploads its own item codes and spellings. Codes owned per uploader, parsed names, trigram candidates and a scored suggestion that an admin confirms."
date: 2026-10-19
tags: [Data quality, PostgreSQL, Search, Healthcare]
---

On a medicine procurement platform, every distributor and clinic uploads stock as a spreadsheet, in its own words. One file might say "PARACETAMOL 650MG TAB" and another "Dolo-650 Tablet", and each uses its own item codes. Ordering, routing and pricing all need to know these are the same medicine. The canonical catalogue is the spine of the platform, and matching uploads to it was a five-month problem.

## Timeline

| Date | What happened |
|---|---|
| 2026-05-13 | Uploads link stock to canonical medicines by `(company, code)`; names are not the key. |
| 2026-07-31 | Canonical import tooling: images, ecommerce details, batch imports with progress. |
| 2026-08-21 | Canonical fields preserved on save; MRP kept in sync. |
| 2026-10-19 | Codes owned per uploader; scored match suggestions for unlinked stock; an accuracy replay script. |

## What happened

### Names are not identity

The first rule, set early: **medicine-name matching is not the upload key**. Uploads link by `(company, code)`. An unknown code creates a draft canonical medicine plus a mapping. Duplicate codes inside one file are aggregated before inventory is updated, and rows for the wrong company are skipped without zeroing unrelated inventory.

Canonical medicines hold universal identity: name, salt composition, pack, manufacturer, schedule, images, MRP. Stock never lives on the canonical record; it lives in per-owner inventory rows.

### Codes belong to their uploader

Then came the bug in that rule. A product code is one distributor's or clinic's **own** item number. Two uploaders can use the same code for different medicines. So a confirmed link now belongs to one owner: `(owner, company, code)`. Existing links were copied to every owner whose stock used them, and links no stock row used were switched off.

### Suggestions, not auto-linking

Rows that stay unlinked get up to three suggested canonical medicines, scored from 0 to 100 with plain reasons:

| Score | Label |
|---|---|
| 85+ | good |
| 60–84 | possible |
| below 60 | weak |

How it works:
- **Names are parsed** into brand, variant, strength and form on both sides, and stored on the medicine and the stock row whenever the name is set. Matching compares structured parts, not raw strings.
- **Candidates come from batched exact and trigram brand lookups**, never a scan of the catalogue.
- **Conflicts rule a candidate out.** A strength or form mismatch disqualifies it; 650 mg is not 500 mg, and a syrup is not a tablet. Typos or differing variants can never reach "good".
- **Prior links win.** A product other uploaders already linked, under the same company and parsed name, becomes the top suggestion.

Suggestions are computed after each upload for new or renamed rows, and on demand from an admin refresh. A rejected suggestion never comes back, linking clears the rest, and merging two canonicals re-suggests the affected rows.

### Measuring the matcher

`match_accuracy.py` replays every link an admin has confirmed and checks what the matcher would have suggested. When parsing rules change, a second script recomputes the stored parsed fields. Tuning becomes a measurement, not a guess.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Link by code, not by name | Names are spelled a hundred ways | Fuzzy name matching as the key |
| Codes scoped per uploader | Item numbers are private to each business | Global codes |
| Suggest, then an admin confirms | A wrong medicine link is a patient-safety problem | Auto-linking above a threshold |
| Strength and form are hard conflicts | Near-identical names can be different drugs | Pure similarity scores |
| Trigram candidates, batched | Fast at catalogue scale | Scanning every canonical |
| An accuracy replay from confirmed links | Matcher changes are measurable | Tuning by eye |
