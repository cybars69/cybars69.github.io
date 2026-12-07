---
title: "The invoice that was one paisa off: GST per slab, allocated back to lines"
description: "Why per-line tax rounding drifts on long invoices, how tax-inclusive quotes lose a paisa, and a largest-remainder split that keeps every total exact."
date: 2026-09-26
tags: [Accounting, GST, Rounding, TypeScript]
---

While building GST invoicing for a construction ledger, I compared my output against invoices the business had received. One of them, from a supplier, printed a grand total one paisa off the quoted price. The cause was rounding in the wrong place, and the fix generalises to anything that has to split money exactly.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-26 | First version computes CGST and SGST per line, rounded half-up. |
| 2026-09-26 | Comparing against received invoices shows totals drifting by paise on long invoices. Tax moves to per-slab computation. |
| 2026-09-26 | Tax-inclusive quotes: the odd paisa goes to CGST so the total equals the quote exactly. |
| 2026-09-27 | Charges, bill discounts and TCS are added through one pricing function used everywhere. |

## What happened

### Per-line rounding drifts

The obvious implementation taxes each line and rounds:

```text
10 lines × ₹1.05 at 18% (intra-state: 9% CGST + 9% SGST)

per line:  CGST = round(105 × 0.09) = round(9.45) = 9 paise   → 10 lines = 90 paise
per slab:  CGST = round(1050 × 0.09) = round(94.5) = 95 paise
```

That's 5 paise of CGST and 5 of SGST, gone on a ten-line invoice. The GST portal, and the invoices people actually reconcile against, tax the **slab**: the total taxable value at each rate. So that's what the ledger has to book.

### Per-slab tax, then share it back

The slab total is the number that gets booked. But each line still needs its own tax for display, and for the non-tax rendition of the same invoice (more on that below). So the slab's tax is split back across its lines in proportion to their value, using a **largest-remainder** allocation in whole paise:

```ts
/** Split `total` across `weights` in whole paise, exactly (largest remainder; ties go to the earlier line). */
export function allocate(total: number, weights: number[]): number[] {
  const W = weights.reduce((a, w) => a + w, 0);
  if (!total || W <= 0) return weights.map(() => 0);
  const T = BigInt(total), BW = BigInt(W);
  const floors = weights.map((w) => (T * BigInt(w)) / BW);
  const rems = weights.map((w, i) => ({ i, r: (T * BigInt(w)) % BW }));
  let left = Number(T - floors.reduce((a, f) => a + f, 0n));
  rems.sort((x, y) => (x.r === y.r ? x.i - y.i : x.r > y.r ? -1 : 1));
  const out = floors.map(Number);
  for (const { i } of rems) { if (left <= 0) break; out[i] += 1; left -= 1; }
  return out;
}
```

Every line gets its floor, and the leftover paise go to the lines with the largest remainders. The parts always sum to the whole. `BigInt` is there because `total × weight` can exceed 2⁵³ on large invoices. The same function also spreads a bill-level discount across item lines.

### The paisa in a tax-inclusive quote

Some quotes already include tax, say "₹999, all in". Working backwards:

```text
taxable = round(99900 / 1.18) = 84661
tax     = 99900 − 84661       = 15239      (odd)

naive:  CGST = SGST = round(84661 × 0.09) = 7619   → total 99899   ✗ one paisa short
ours:   SGST = floor(15239 / 2) = 7619, CGST = 15239 − 7619 = 7620 → total 99900   ✓
```

Rounding each component separately is how that supplier's invoice ended up a paisa off. Deriving tax as *quote minus taxable* and giving the odd paisa to CGST keeps the total equal to what the client agreed to pay.

### One invoice, two renditions

Some clients want a tax invoice, and some want a plain bill with the same grand total and no GST breakup. I didn't make that a second invoice or a status flag. It's the same posted document rendered two ways. GST is always computed and booked, so the ledger never depends on which rendition was sent. A separate append-only log records which rendition went out, and when.

### One pricing path

Charges (taxed, but not discounted), bill discounts, TCS (charged on the after-GST total), and an optional round-off to the nearest rupee all go through one function. Posting, draft previews, PDFs and the web form all call it. A preview can't disagree with the posted invoice, because they're the same computation.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Tax per rate slab | Matches the GST portal and received invoices | Per-line rounding, which drifts by paise |
| Largest-remainder allocation back to lines | Lines always sum to the slab, exactly | Proportional rounding, which can be off by one |
| Inclusive quotes: tax = gross − taxable, odd paisa to CGST | Total equals the quoted price | Rounding CGST and SGST independently |
| Two renditions of one document | The ledger is identical whichever was sent | Separate tax and non-tax invoices |
| Round-off as its own revenue account | The rounding difference is visible and balanced | Silently absorbing it into a line |
