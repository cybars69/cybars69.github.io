---
title: "When every query costs 100 ms: end-to-end tests against production, then cutting round trips"
description: "An agent drove every portal against the deployed stack, OTPs and all. What it found was slow writes, and the fixes were about round trips and inline work, not query speed."
date: 2026-10-17
tags: [Performance, PostgreSQL, Testing, FastAPI, AI agents]
---

A procurement platform with five portals was in internal testing, and some errors were turning up that our own testing never found. Locally, Postgres was on the same machine. In production, it was a managed database over a slow link, at roughly 100 ms or more per query. That one fact explained almost everything, but we first had to see it.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-15 | Decision: run an end-to-end test of every frontend endpoint against the **deployed** stack. |
| 2026-10-15 → 17 | An agent drives the portals as each role. OTPs are read from the server logs because SMS isn't wired yet. |
| 2026-10-16 | First fix batch: emails in the background, PDFs in a worker thread, batched inserts, pool tuning. |
| 2026-10-17 | Second batch: checkout from 62 queries to 37, flat in line count; a query-budget test. |
| 2026-10-17 | An E2E folder with repeatable tests is added, with fixes made in parallel as issues appear. |

## What happened

### Test what's deployed

Whatever was wrong didn't show up in local testing. So the test had to run against production, signed in as its users: a superadmin account, impersonating distributors, receptionists, pharmacists and doctors. Sign-in is by OTP, and SMS wasn't configured end to end yet, so the codes went to the server logs. The agent requested an OTP, I read it from the log, and it signed in and carried on. The stock report was test data, so it could be overwritten freely.

What came back wasn't a list of broken features. It was a list of **slow writes**: confirming an order, finalising a prescription, uploading an invoice.

### Where the time went

Two kinds of waste, both invisible on localhost.

**Work done inline before responding:**
- Order-confirmation and doctor-payout emails waited on the email provider, up to 15 seconds. They're now sent in the background.
- Rendering prescription PDFs and parsing invoice PDFs blocked other requests. They now run in a worker thread.
- Every upload or download built a new S3 client and rechecked the bucket. There's now one client per settings object.

**Round trips:**
- Placing and routing an order flushed once per line. It now batches the inserts and skips a redundant re-sync.
- Checkout resolved routing twice, and loaded master-stockist scope and blocked distributors **per medicine**. Both now load once for all lines: **62 → 37 queries, flat in the number of lines**. Batch rerouting uses the same batched lookup.
- Rider pickup built order and package views and then threw them away.
- Packing and drop-off lines loaded per package; they now load per order.
- The clinics list computed "overdue" per clinic; it now uses a fixed number of queries.

### The connection pool mattered too

- The pool was sized for parallel page loads, and the prepared-statement cache was raised.
- The most recently used pooled connection is reused, so its prepared statements stay warm instead of being re-prepared on each connection in turn.
- Connections are recycled before the managed database drops them, instead of pinging on every checkout.

### Keeping it fixed

A **query-budget test** fails if checkout's query count grows. On a remote database, query count is latency, and it's far easier to assert in a test than milliseconds.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| E2E against the deployed stack | Local Postgres hides network latency | Local-only testing |
| Read OTPs from logs during testing | SMS wasn't wired yet; testing couldn't wait | Disabling auth in tests |
| Side effects in the background | The user shouldn't wait on email providers | Inline sends |
| CPU-heavy PDF work in a worker thread | It no longer blocks other requests | Inline rendering |
| Batch lookups across lines | Query count flat in order size | Per-line queries |
| A query-budget test | Count is a stable proxy for remote latency | Timing assertions |
