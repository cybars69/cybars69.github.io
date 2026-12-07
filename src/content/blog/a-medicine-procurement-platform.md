---
title: "A medicine procurement platform: one identity across portals, priority routing and four ledgers"
description: "Clinics, distributors, master stockists, riders, patients and an operator on one backend that I built alone: multi-portal identity with challenge-based OTP, priority routing, reconciliation separate from receipt, append-only ledgers, and observability that lives outside the app."
date: 2026-10-18
tags: [Architecture, RBAC, Auth, Data modelling, Healthcare, PostgreSQL, Observability]
---

A healthcare logistics business supplies medicines to clinics. A clinic orders, the demand is routed to distributors through regional master stockists, a master reconciles what actually arrived and packs it, and the operator delivers to the clinic. Every hop has money attached, and later, patients joined too: appointments, prescriptions and orders from a patient app.

I built the backend, the web portals for every party, the mobile app and the operations stack: 259 commits over five and a half months, all of them mine. The model was discovered as it was built, so this post is as much about what changed as about what exists.

## Timeline

| Date | What happened |
|---|---|
| 2026-05-04 | Project starts: clinic, distributor and admin portals on one FastAPI backend. |
| 2026-05-25 | Hierarchical multi-portal RBAC: one user, many portals, many clinics and distributors. |
| 2026-06-04 | Inventory becomes company-scoped; distributors ordered by priority. A separate observability stack goes into production. |
| 2026-06-21 | Master-stockist routing: one platform order per master per batch run, with distributor batches as children. |
| 2026-06-23 | Clinic procurement and settlement workflows finalised. |
| 2026-08-21 → 22 | Patient side: access, appointments, prescriptions linked by phone, Google sign-in, payments and ratings. |
| 2026-08-23 | OTP verification hardened: purpose-bound challenges and atomic limits. |
| 2026-08-24 | One account ledger per master stockist. |
| 2026-10-16 | Disabled distributors stop receiving routed stock; held clinics are kept out of batch runs. |
| 2026-10-18 | Every ledger becomes append-only with stored running balances. |

## What happened

### One identity, many portals

The same person can be a pharmacist at two clinics and also hold a distributor login. So there is one identity across every surface, and the rules about *who a person is* come before any token:

- Phones are unique and normalised to E.164; emails are unique and normalised.
- Admin provisioning **reuses** an existing user instead of creating a duplicate.
- Any create or update that would **split one person across two records** (a phone belonging to one user, an email to another) is rejected.
- Google sign-in only signs in known users, matching on normalised phone or email. It never creates accounts.

Everything downstream, including tenant membership, ledgers and audit trails, assumes one human is one row.

Access is then three questions, asked separately:

1. **Portal access** (`role`): which surfaces a user may enter. It's additive, a list like `['admin', 'clinic', 'distributor']`.
2. **Fine-grained roles** (`rbac_roles`): for example `clinic:receptionist`, `clinic:pharmacist`, `distributor:user`.
3. **Tenant scope and active context**: membership in *this* clinic or distributor, and which one is active for *this* request.

```python
get_current_user               # who is this?
require_role(...)              # may they enter this portal?
require_rbac_role(...)         # do they hold this fine-grained role?
verify_clinic_assignment(...)  # are they a member of THIS clinic, right now?
```

Portal access alone never authorises a clinic action. An older single-role field survives only as a backward-compatible projection, explicitly not a source of truth.

### OTP as a challenge, not a code

Most users log in by SMS. The server issues a **challenge**, not just a code:

```text
POST /auth/otp/request  { phone }              -> { challenge_id }
POST /auth/otp/verify   { challenge_id, otp }  -> { access_token, refresh_token }
POST /auth/refresh      { refresh_token }      -> rotated pair
```

A challenge is **purpose-bound** (usable only for the action and account it was created for) and **single-use** (a resend invalidates the previous one). The limits are the actual security control, so they're enforced **atomically in Redis**: a naive read-then-increment lets a parallel burst of guesses slip past the counter.

| Rule | Value |
|---|---|
| Code lifetime | 5 minutes |
| Resend cooldown | 60 seconds |
| Sends per destination | 7 per rolling hour, plus network and account limits |
| Wrong attempts | 5, then the challenge dies and that purpose and destination are locked for 15 minutes |

Staging and production **refuse to start** if development OTP logging is on, and the console SMS provider (which logs full message bodies) needs two separate explicit flags. Unsafe configuration should take effort.

The access token is a JWT carrying the active tenant context (`clinic_id`, `distributor_id`, `distributor_role`). The refresh token is opaque: only its **SHA-256 hash** is stored, refresh **rotates** it, and revoking one revokes its whole family, so a stolen token can't be quietly reused after the legitimate client has rotated.

### Routing demand

At checkout the order snapshots name, unit, price and scheme for every line. Internal demand is then **allocated by company and master-stockist priority**: a lower number wins, and two distributors can't share a priority in the same routing context. Disabled distributors receive nothing, and held clinics are kept out of batch runs.

```text
platform order  (one per master stockist per batch run)
 └── distributor batches   pending → accepted → ready_to_pickup → dispatched
```

The master's workflow is where the physical world intrudes:

1. receive dispatched batches;
2. **reconcile received quantities, as a step separate from receipt**;
3. cancel an unresponsive distributor's batch if needed;
4. allocate reconciled stock to demand;
5. pack, upload the invoice and ship one consolidated order.

Receipt and reconciliation are separate because what a box claims to contain and what's in it differ. Reconciliation stays editable until shipment. A cancelled batch reconciles to zero and stops blocking shipment, but its unfulfilled demand **carries forward** unless an admin closes it with an audited reason. Shortages follow global FIFO across patient and clinic demand; allocation can never exceed reconciled stock or requested demand. A clinic's order is "delivered" only when the operator delivers its package.

### Four ledgers, one rule

Money moves between four pairs: clinic ↔ operator, operator ↔ master stockist, master stockist ↔ distributor, and doctor ↔ clinic or operator. Originally each portal computed its own running balance from transactions, and statements disagreed with screens.

The October rewrite made every ledger **append-only with stored running balances**:

- each entry stores its sequence, running debit and credit totals, and the balance after it;
- a balance is read from the last entry, never re-summed;
- every write goes through one helper holding a **per-account advisory lock**, so two concurrent writes can't compute the same balance;
- an ORM guard refuses any update or delete of a ledger row.

Corrections are visible entries: replacing an invoice reverses the old one and posts the new one, and a metadata correction posts the difference. The migration backfilled every existing account in event order, and PDFs and portals now show the stored balance instead of doing their own arithmetic.

### Operations that don't share the app's fate

When the app is unhealthy, the tools for looking at it shouldn't be. Observability runs as **its own compose stack**, joined to the application only by an external Docker network:

```text
docker-compose.yaml                 API, migrations, inventory worker, Redis, RabbitMQ
docker-compose.observability.yaml   Grafana, Loki, Promtail, Prometheus, cAdvisor, node_exporter

containers     -> Promtail -> Loki ----------\
host/containers-> node_exporter, cAdvisor -> Prometheus -> Grafana
```

Promtail labels logs from Compose metadata, so filtering by service needed no application change. Datasources and the overview dashboard are provisioned from files. Every service binds to `127.0.0.1`, and only Grafana is reverse-proxied.

The runbook lists what the stack **can't** see yet: no application `/metrics`, no health-route scraping, no synthetic probe, no latency histograms or alert routing. Writing the gaps down stops anyone assuming a dashboard means the app is watched, and it doubles as the backlog.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Portal access + roles + tenant scope, each checked | One person really holds several roles across tenants | A single role per user |
| Reject split identities | Duplicate people corrupt access and ledgers | Merging later |
| Google sign-in never creates users | Identity is provisioned, not discovered | Social signup |
| OTP as a purpose-bound, single-use challenge with atomic limits | The limits are the security control | Code-only OTP with app-side counters |
| Hashed, rotating refresh tokens revoked by family | A leak or theft can't be replayed | Stored raw tokens |
| Priority-ordered routing per company | Deterministic, explainable allocation | Cheapest-first or manual routing |
| Reconciliation separate from receipt | Delivered quantities differ from claimed ones | Trusting the dispatch |
| Carry forward by default; closing needs a reason | Demand never silently disappears | Auto-closing shortages |
| Stored running balances under an advisory lock | Fast statements that can't race | Re-summing on every read |
| Observability as a separate stack | The watchers survive what they watch | Monitoring inside the app compose file |
