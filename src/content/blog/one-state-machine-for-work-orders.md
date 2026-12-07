---
title: "From workflow engine to kitchen tickets: a print shop's order system, rewritten"
description: "A print shop's order system went from a full production workflow to one three-state task machine with an atomic pickup, gates stored as data, a signed ledger, direct-to-R2 uploads with a signed size cap, and a bootstrap query that stopped loading everything."
date: 2026-07-20
tags: [Architecture, Data modelling, PostgreSQL, Cloudflare R2, Performance]
---

A print shop needed an order management system: Sales takes the job, Accounts invoices it, and departments (design, solvent, digital, UV, flatbed, 3D signage, outsourced work, delivery) do it. The first version came from an outsourced developer and modelled the whole production workflow: stages, assignments, send-backs, quality control, dispatch. I took it over in June: first its server and deployment, then, from July, the whole system. It was faithful to how a workflow diagram says a shop runs, and the client's contract amendment asked for it to be replaced with something much simpler.

My rewrite deleted almost all of it. What replaced it works like a restaurant kitchen: tickets go into shared department queues, and whoever is free picks one up. This post covers that model, how it absorbed a contract amendment without a new code path, how large design files reach storage without passing through the server, and the performance fixes after launch.

## Timeline

| Date | What happened |
|---|---|
| 2026-05-24 | First version under way, built by an outsourced developer: workflow stages, reports, audit log. |
| 2026-06-01 | I take over the server: Hono on Cloudflare Workers, with RBAC, presigned uploads, comment threads and a single-product order model. |
| 2026-06-06 | The monolithic design is too slow on Workers; the API moves to a Node container on a VPS behind nginx, with Neon for Postgres. Files stay on R2. |
| 2026-06-06 → 15 | Workflow features, shared with the original developer: sequential dispatch, QC, send-back, assignment with target dates. |
| 2026-07-14 | Decision record for the simplification, written against the client's contract amendment. |
| 2026-07-20 | My queue-based rewrite ships; cancellation becomes permanently read-only. From here the system is mine alone. |
| 2026-08-13 | Second amendment: an accounts gate and multi-item work orders. |
| 2026-08-15 | Production gated on design, per item. |
| 2026-08-23 → 24 | Login made fast: bootstrap scoped in SQL, single-order loads, audit log off the poll. |
| 2026-09-14 | Print-shop file formats allowed; uploads raised to 350 MB and the size-cap bypass closed. |

## What happened

### What the first version got wrong

The inherited version encoded a workflow: orders had line items with products, materials, quantities and rates; each item moved through stages; managers assigned work to named people and could send it back. Every rule was reasonable on its own. Together they meant a floor worker had to understand a workflow engine to print a banner.

The decision record I wrote with the client on 14 July set the new direction in one line: *replace the workflow-heavy system with a simple, kitchen-order-style experience.* Then it listed what would be removed: line items, products, rates, urgency, workflow stages, assignment, reassignment, send-back and dispatch controls.

### One state machine

A **work order** is one customer job: number, customer, a free-text details block, the departments Sales selected, and flags for installation, transport and repair. Its status is `active`, `completed` or `cancelled`, and a cancelled order is permanently read-only.

Each selected department produces a **department task**, and that is the *only* operational state machine:

```text
Pending  --Start (any worker in the department)-->  Started  --Finish (same worker)-->  Completed
```

A pending task has no owner. There are no assignee fields, suggestions, transfers, load balancing or approvals. That absence is the feature.

### Concurrency is a `WHERE` clause

The one race is two workers pressing Start at the same moment. The answer is a conditional update (a sketch, not the code):

```sql
UPDATE department_tasks
   SET status = 'started', picked_up_by = $1
 WHERE id = $2 AND status = 'pending'
RETURNING *;
```

No row back means someone else got there first, and the second worker's screen refreshes. No locks, no queue, no version column: `WHERE status = 'pending'` *is* the lock. A started task disappears from every other worker's dashboard.

Admins get exactly three recovery powers: release a started task back to pending, complete one as an override, or reopen a completed one. They can't hand a task to a person. After a release, someone has to pick it up themselves. Every transition is audited.

### Gates as data, and why that paid off

Availability is a column, not a code path. A task exists from the moment the order is created but has no `available_at` until its prerequisites complete, so a gated task is just a row the queue query doesn't return yet.

In July the rule was simple: delivery becomes available when every selected production task is done. A month later the client's second amendment changed it substantially:

- **Nothing** is available until Accounts records the invoice.
- An order now has **one or more items**, each with its own design task, production tasks and delivery.
- Each item's production waits for **its own** design task. Its delivery, installation and transport wait for its own production.
- Delivery for one item warns, but doesn't block, when another item isn't ready.

That's a different dependency graph, and it needed no new kind of machinery: more rows and different rules for when `available_at` is set. The state machine, the queues and the Start query didn't change.

### People without a role zoo

- `admin` is the only security privilege.
- Every other role is normalised to `worker`.
- Sales, Accounts and queue access come from **department membership**, a many-to-many `user_departments` table, so one person can sit in Sales, Accounts and two production queues.

One bug is worth recording because it's so easy to write. A boot-time migration used the legacy roles table to decide whom to demote to `worker`, and the admin's legacy kind was `manager`. **Admins were demoted on every boot.** Migrations that run on every boot must be idempotent *and* tested against the roles that already exist.

### A ledger of signed entries

Money is a `customer_ledger_entries` table: opening balances (signed), invoices (positive, synchronised with the work order's invoice), payments (negative) and adjustments (signed). A customer's balance is the **sum of their entries** across all their orders. Quote changes never post, because a quote is a promise, not a debt. No stored balance exists to drift.

Legacy orders became migration sources only. Ambiguous active records were excluded rather than guessed at, since a generic "production" step can't say which print department owns it. Completed and cancelled records stayed as immutable history.

### Files that never touch the server

Print jobs come with large files: PDFs, `.ai`, `.cdr`, `.eps`, `.psd`, `.indd`, `.dxf`, TIFFs, video, and zipped bundles. They go **from the browser straight to R2** in three steps:

```text
1. Presign   POST /files/presign   { filename, contentType, size, target }
             -> { uploadUrl, fileId, key }     (URL valid for 15 minutes)
2. PUT       browser PUT uploadUrl <bytes>     (the credentials are in the signed URL)
3. Confirm   POST /files/confirm   { fileId, key, ... }  -> the saved file record
```

The server authorises the order and permission, signs a short-lived URL for one key, and writes a database row only when the client **confirms**. An aborted upload leaves an unreferenced object for a bucket lifecycle rule to clean up, never a row pointing at nothing. The bucket's CORS rule is applied from code at startup through the Cloudflare API, so a new environment doesn't break until someone remembers the dashboard.

Storage sits behind a two-method `ObjectStorage` interface. That paid off within a week. The server I'd inherited was designed as a monolith, and on Workers it was too slow for this workload, so five days after moving it there I moved the API to a Node container on a VPS. The R2 *binding* implementation was dropped, the S3-compatible one carried on, and no controller changed.

### The size cap that wasn't

In September the shop needed bigger files, so the limit went from 50 MB to 350 MB, in the app, the compose file and both nginx configs. Reviewing that change exposed a hole: the presign endpoint checked the size **only if the client sent one**. Omitting the field skipped the check, and the signed URL accepted any body.

Two fixes:
- **The declared size is mandatory** on every presign request.
- **The declared `Content-Length` is signed into the URL**, so R2 itself rejects a PUT whose body doesn't match what was validated.

The rule I took away: when the server never sees the bytes, every limit has to be part of what you sign. Anything else is advice to the client.

### Login was slow because bootstrap loaded everything

After launch, login felt slow. The post-login `/zen/bootstrap` call, which also ran as a 60-second poll, loaded **every** work order, task, item and client, then discarded most of it in JavaScript based on the user's departments. A detail page made the same mistake: `getWorkOrder` loaded the full list and filtered for one ID.

Three changes on 23–24 August:
- **Scope in SQL.** Non-admins fetch only orders they can see; clients are queried only for roles that can see them.
- **Load one order by ID** for detail views.
- **Take the audit log off the poll.** The last 500 audit rows now load only when an admin opens the audit page, instead of every 60 seconds for everyone.

None of it was clever. It's the predictable cost of a first version that filters in application code, and it's cheap to fix once you look at what the hot path actually loads.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Shared department queues, self-pickup | Matches how the floor works; nothing to manage | Assignment by managers |
| One three-state task machine | Every other workflow state was overhead | Stages, QC, send-back, dispatch |
| Conditional update as the lock | The race is one row; the database already solves it | Locks, queues, version columns |
| Availability as a column | A new dependency graph is new rules, not new code | Gate logic in handlers |
| Roles from department membership | One person, several hats | A role per combination |
| Ledger as signed entries | Balances are sums and can't drift | A stored balance |
| Exclude ambiguous legacy records | Wrong data is worse than missing data | Best-guess migration |
| Presign → PUT → confirm | Server never streams files; DB records only finished uploads | Proxying uploads |
| Sign the `Content-Length` | Limits must be enforced by storage, not the client | An optional size field |
| Storage behind an interface | Survived the runtime move unchanged | Vendor SDK in controllers |
| Move the inherited monolith to a VPS | Its monolithic design was too slow on Workers | Re-architecting it for the edge |
| Scope bootstrap in SQL | Load what the user can see | Load all, filter in JS |
