---
title: "When the boot flag outlives the database: two self-healing fixes in two days"
description: "A per-tenant Worker that boots its own schema failed permanently twice: once on an unrecognised SQLite error message, once because a KV flag claimed a schema a fresh D1 had never had."
date: 2026-07-31
tags: [Cloudflare Workers, D1, KV, Incidents, Migrations]
---

On a multi-tenant commerce platform, each store is its own Worker with its own D1 database and KV namespace, and it migrates and seeds itself on boot. There's no migration step in the deploy pipeline: the first request on a cold isolate brings the schema up to date. In one week, the same store went down twice, and both times "redeploy" fixed nothing. Both fixes followed the same principle: **make the repair path the normal path.**

## Timeline

| Date | What happened |
|---|---|
| 2026-07-30 | Incident 1: every request returns 500 with `duplicate column name: discount_code`. |
| 2026-07-30 | Fixed: the race-tolerance check now recognises both SQLite phrasings. Boot side tasks no longer take the site down. |
| 2026-07-31 | Incident 2: `store_settings not seeded — boot did not run` on every request; the hourly cron and analytics sync also fail. |
| 2026-07-31 | Fixed: the KV flag becomes a cache that's verified, and is stamped with the deployment id. |

## What happened

### Incident 1: the error message nobody expected

Boot applies migrations in order and records the version in a `schema_meta` row. Two isolates can race to apply the same migration. The code expected that: if a migration fails with "already exists", the other isolate won, so record the version and move on.

But that's SQLite's wording for `CREATE TABLE` and `CREATE INDEX` conflicts. An `ALTER TABLE … ADD COLUMN` conflict, which is most of this repo's migrations, says `duplicate column name: X`. Once a race left the version row behind the actual schema, every boot re-attempted an already-applied column add, hit the unrecognised message, and threw. Forever.

The fix recognises both phrasings, and a regression test pins them. Because it lives on the boot path, it **self-heals on the next deploy**: the conflict is swallowed, the version row catches up, and nobody has to touch D1 by hand.

A second fix the same day: two side tasks during boot (not migrations) had no error handling. A transient D1 error, such as a concurrent export briefly rejecting writes, would 500 every request (storefront, checkout and admin) until it cleared. Those are now caught and logged, and the next cold isolate retries. Migrations and seeding still hard-fail, because a half-applied schema mustn't serve traffic.

### Incident 2: the flag that lied

To avoid querying D1 on every cold start, boot kept a fast path: a KV key holding the schema version.

```ts
if (!cached || Number(cached) < LATEST_SCHEMA_VERSION) {
  await migrate();
  await seedBaseline();
}
```

Seeding lived *inside* that fast path. Then a store ended up with a **fresh D1 database but its old KV namespace**. They're separate resources with independent lifetimes, and the deploy tooling provisions each automatically. The flag asserted a schema the new database had never had, so every isolate skipped both migrations and seeding. One cause, three symptoms: the storefront 500, the failing cron, and the analytics sync error.

The obvious response, redeploying, changed nothing, because nothing on that path ever invalidated the flag.

### Two changes

1. **The flag is a cache, not the authority.** Boot checks that the baseline settings row actually exists before trusting the flag, and reruns if it doesn't. That costs one indexed lookup per cold isolate, and boot already queries D1 a few lines later anyway.
2. **The flag is stamped with the deployment id** (`CF_VERSION_METADATA.id`). A new deployment always reruns boot, so **redeploy is now a repair**: platform settings are reapplied and drift is corrected, even when the schema version hasn't moved.

Existing tenants held a bare version number, which can't match the new stamp. So the first deploy of the fix reran boot everywhere and healed the broken store without any manual intervention.

### What rerunning boot depends on

If boot can run any time, it must be idempotent. Every baseline `INSERT` is guarded by `WHERE NOT EXISTS`, so settings a merchant edited are never overwritten, while platform-owned fields (plan details, analytics config) keep following the platform. Tests pin the self-heal, the deployment stamp and that idempotency.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Recognise every conflict phrasing SQLite uses | The tolerance logic was right; its pattern was incomplete | Retrying blindly |
| Side tasks never fail the request | A transient error shouldn't take checkout down | Fail-fast everything |
| Verify the flag against D1 | KV and D1 lifetimes are independent | Trusting a cache as truth |
| Stamp the flag with the deployment id | Redeploy becomes a reliable repair | Manual KV deletes |
| Idempotent, guarded seeding | Boot can safely rerun at any time | One-shot seeding |
| Fixes that heal on deploy | No hand edits to tenant databases | Operator runbooks |
