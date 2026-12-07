---
title: "Three plans for a call-first CRM, and why the third one won"
description: "Planning a CRM for a business whose leads arrive by phone: extending a form-centric CRM, building a standalone one, or growing the ledger app that already owned the hard half."
date: 2026-10-26
tags: [Architecture, Product, CRM, SaaS]
---

A floor-heating installer described their process on a call: the phone rings, someone visits the site, takes measurements, works out materials, sends a quote on WhatsApp, installs, and bills. Most leads start as a phone call, not a form. They wanted software for the whole chain. I wrote three plans in two days, and the interesting part is why the first two lost.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-25 | The client's call is transcribed. Plan 1: extend our existing lead CRM and use it as the SSO provider for a separate app. |
| 2026-10-25 | Plan 2: a new standalone multi-tenant CRM, for SaaS independence. |
| 2026-10-26 | Plan 3: grow the ledger app (books, GST, stock) into the CRM instead. The frequency-first screen design is added. |
| 2026-10-26 | A frequency survey is drafted for the proof-of-concept clients. Nothing is built until it comes back. |

## What happened

### Plan 1: extend the CRM we already had

We already ran a lead CRM: pipelines, custom fields, Meta lead sync, webhooks. Extending it, and using it as the identity provider for a dedicated app, looked like the shortest path. It lost on two counts. The transcript made clear that **calls are the main lead source**, and that CRM is built around forms and ad leads, so every screen would have needed bending. And if sign-in and roles lived in it, every future customer of the new product would also need a workspace in our CRM, which makes it an agency product rather than one we could sell on its own.

### Plan 2: a new standalone CRM

So: a clean call-first CRM, sellable on its own. Better fit, but it would have had to rebuild, or integrate with, everything after "quote accepted": materials issued to site, used and returned, the GST invoice, the payment. That's the regulated, hard half.

### Plan 3: grow the ledger app

We had also built a ledger app for a construction business: double-entry books, GST invoices, stock per site, an OAuth MCP server, workspaces and roles. Laying the installer's steps against it made the decision for me:

| Step | Ledger app today |
|---|---|
| Accounts, invites, seat limits, roles | Done |
| Client + site created together | Done |
| Material sent to site, used, returned | Done: append-only stock ledger, average cost |
| GST bill and payment | Done |
| Quote PDF shared on WhatsApp | Mostly: PDFs, share links and QR exist |
| Call → lead → visit → measurements → estimate | **Missing** |

The ledger app already owned the back half. The pitch writes itself: from the first call to the paid GST bill. And one item master means the cable in the estimate is the same item that gets quoted, sent, used and billed. "Planned vs used vs billed" becomes one query instead of a sync between two systems.

### The risk: it was already too much

The ledger app's own users found it overwhelming, and a CRM on top would make that worse. So the plan puts **simplification first**, and drives it with data instead of opinion:

- Every task is listed in the client's words ("Send material to a site", not `stock_transfer`).
- Each role scores each task from 0 (never) to 5 (many times a day), on a call while we watch them work, not by email.

| Tier | Score | Where it lives |
|---|---|---|
| A | 4–5 | The role's home screen. Four actions at most. |
| B | 3 | One tap away, under "More". |
| C | 1–2 | Never on screen. Reached through search or Settings. |
| Off | 0 for everyone | Disabled for new workspaces. |

Capabilities decide what a person *may* do; frequency decides what they *see*. A salesperson should never meet the words Ledger, Day Book or Journal. A `usage_events` table then checks the survey against reality every month, and moving a task between tiers is a one-line config change.

### Keeping the books safe

The ledger is append-only and enforced by database triggers. CRM data (leads, attempts, surveys, quotes) is ordinary editable data in its own tables, and it touches the books only through the existing posting function. Field roles get record scope `assigned`, enforced in the query helper the same way `tenant_id` is. Price fields are dropped by the API, not hidden by the UI, when a role lacks `prices.read`.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Grow the ledger app | It already owns the regulated half and the SaaS plumbing | Extending a form-centric CRM; a standalone CRM |
| Simplify before adding | Existing users were already overwhelmed | Ship the CRM screens first |
| Screens chosen by measured frequency | What people say they do differs from what they do | Designing navigation by intuition |
| CRM as a switchable module | Sell books-only, CRM-only or both | One fixed product |
| CRM never writes to the books directly | Keeps the trigger-enforced invariants intact | Shared tables |
