---
title: "The sync that wasn't waiting on Google: a duplicate-lead race and a three-fix timeout hunt"
description: "A Workers cron that pulls ad leads from Google Sheets created duplicate leads under concurrency, then started hanging. Two timeouts later, diagnostic logs showed the actual cause was in our own loop."
date: 2026-09-16
tags: [Cloudflare Workers, Debugging, Concurrency, D1, Incidents]
---

A lead CRM on Cloudflare Workers pulls new Meta ad leads from Google Sheets every five minutes, assigns them, writes custom fields, sends confirmation emails, and fires conversion events back to Meta. In one week it had two production problems in the same function. The second one taught me the most, because the first two fixes were reasonable and both wrong.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-12 | A verification pass finds a race: two syncs of one source can create a duplicate lead. Fixed the same day. |
| 2026-09-14 | Incident: one stalled Google API call blocks email, WhatsApp and Meta actions for **every tenant** for 10.5 hours. |
| 2026-09-16 08:16 | Fix 1: timeouts on Google calls; the sync and action passes decoupled. |
| 2026-09-16 16:18 | A manual sync hangs anyway. Fix 2: a `Promise.race` hard timeout alongside `AbortSignal`. Still hangs. |
| 2026-09-16 16:21 | Stop guessing: step-by-step diagnostic logging on the sync path. |
| 2026-09-16 16:26 | Cause found: unchanged rows re-running a 5–8 query cascade. Fixed, plus a time budget. |
| 2026-09-16 16:30 | The stall moves to finalisation: a dead push subscription. Hard timeouts on push and email sends. |
| 2026-09-16 22:17 | Sheet diffs queue in a pending table, so a large ingest resumes instead of restarting. |

## What happened

### The race

For each sheet row, the sync checked whether a `lead_events` row existed for `(source, external id)`. If not, it created a lead, resolved attribution, wrote custom fields, assigned a contact, and **finally** inserted the `lead_events` row. That last insert held the only uniqueness constraint.

Two syncs of the same source could both pass the check before either inserted. That isn't theoretical: the cron runs every five minutes, and an admin can click "Sync now" in the middle of a tick. A throwaway test running two syncs with `Promise.allSettled` produced **2 leads, 1 event row, and one rejected call**. The duplicate was orphaned, and the losing sync aborted mid-source.

The fix **claims first**: insert the bare lead, then immediately the `lead_events` row, before any side effect. On a unique violation, delete the speculative lead and apply the row to the winner, using the same update path an already-known row takes. The race window shrinks from "the whole creation sequence" to two inserts, and what remains of it ends in a correct outcome instead of corruption. A regression test runs the two concurrent syncs and asserts one lead, one event, no rejection.

The same test turned up a sibling bug: creating a workspace's default pipeline had the same select-then-insert shape, with no unique constraint at all. It only bites in the moment before a new workspace's first pipeline exists, and a proper fix needs a schema migration, so it was logged rather than patched in the same pass.

### The 10.5-hour outage

On the 14th, one Google API response simply never arrived. There was no fetch timeout. Worse, the cron handler awaited the sync pass and **then** the workflow-action pass in one chain. One hung sheet silently stopped confirmation emails, WhatsApp messages and Meta conversion events for every tenant, until someone noticed.

Fix 1: `AbortSignal.timeout(20_000)` on all Google calls, and the two passes as independent `waitUntil` tasks, each with its own `try/catch`. That was correct, and it shipped.

### Two days later: hanging past the timeout

A manual sync sat at zero progress for minutes, well past the 20-second deadline, until Cloudflare's background-task budget killed it. The same request from outside Workers finished in under a second, and re-applying known-good secrets changed nothing. So the theory became: `AbortSignal` isn't reliably unblocking a stuck call in this runtime.

Fix 2: race every Google call against a plain `setTimeout` rejection, so even if the fetch never settles, our code stops waiting. It still hung.

### Stop guessing

Two timeout mechanisms had failed, so a third one would have been more of the same. Instead I added temporary logging before and after every `await` on the sync path. The next log capture made it obvious: **the Google calls finished in under a second.** The time went into the per-row loop.

Every already-known row re-ran the full update cascade (attribution, field writes, stage-transition check, contact reassignment): 5–8 sequential D1 round trips, even when the row hadn't changed. A full-sheet re-read with a 360-row backlog blew the background-task budget every time. And because `rows_seen` was only written at the very end, every diagnostic query had read 0, which looked exactly like "stuck before the loop".

The fix that worked:
- if a known row's raw content is **byte-identical** to what's stored, skip the cascade. It's deterministic, so it would produce the same result anyway. One cheap read replaces 5–8 round trips.
- a 25-second budget on the loop as a safety net: stop cleanly, persist progress, and let the next tick continue.

### Then the stall moved

The next log tail showed the loop breaking cleanly at 355 of 360 rows, and the invocation *still* being killed. Now it was in finalisation: a push notification to a stale subscription, with no timeout. Dead push endpoints go quiet rather than erroring. Push got the same hard timeout (10 s). The email SDK doesn't expose an `AbortSignal`, so its whole `send()` promise is raced against a timeout (15 s).

Last, sheet diffs now queue in a pending table, so a large ingest resumes where it stopped instead of restarting.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Claim the unique row before side effects | Turns a corrupting race into a handled one | Check-then-act |
| Independent `waitUntil` tasks per pass | One tenant's hang can't stop everyone's actions | One sequential chain |
| Instrument instead of adding a third timeout | Two theories had failed | More defensive layers |
| Skip byte-identical rows | The cascade is deterministic | Re-processing everything |
| A time budget and resumable progress | Large backlogs drain over several ticks | One all-or-nothing run |
| Hard timeouts on every outbound call | Dead endpoints hang rather than fail | Trusting SDK defaults |
