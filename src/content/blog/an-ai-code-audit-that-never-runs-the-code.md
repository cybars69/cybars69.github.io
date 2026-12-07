---
title: "An AI code audit that never runs the code: sandboxed reads, verified citations, pinned versions"
description: "A product that explains an AI-built app's repository to a non-technical founder, built in ten days on Workers AI, Sandboxes and Workflows, where every claim cites a line that is re-read before the report is saved."
date: 2026-08-16
tags: [AI agents, LLMs, Cloudflare Workers AI, Security, Product]
---

Non-technical founders are shipping apps built entirely with AI builders, and they can't tell whether what they have is sound. I built a product that reads a GitHub repository and writes them a plain-English briefing: what the app is, what's risky, and what changed since last time. The hard part wasn't the prompt. It was making the output trustworthy enough to pay for, without ever executing a stranger's code.

## Timeline

| Date | What happened |
|---|---|
| 2026-08-08 | Validation landing page with email capture, and the app scaffold: auth, billing, audit flows. |
| 2026-08-10 | Report-first audit platform: sandboxed reads, a structured report, evidence in R2. |
| 2026-08-10 | Pooled credits, repository watches, and New / Still open / Resolved comparisons between reports. |
| 2026-08-11 | Audit continuity and report history. |
| 2026-08-15 | Payments moved to a merchant of record with adaptive currency; marketing site rebuilt; legal pages. |
| 2026-08-16 | Fix: capacity is reserved for report finalisation, so an audit can't spend its whole budget exploring. |
| 2026-08-18 | A separate founder-HQ Worker with a read-only internal API and a cost ledger. |

## What happened

### The rule: read, never run

A repository from the internet is hostile input. So the pipeline is:

1. The Worker resolves the repository to an **immutable commit SHA**.
2. One name-addressed audit agent starts one deterministic Workflow.
3. The exact commit is cloned into a **job-scoped, ephemeral Sandbox**.
4. The model runs through the Workers AI binding with **only bounded, read-only tools**: tree, search, read, manifest, git and report.

Repository code is never installed, imported, built, tested, served or executed. No package scripts, no `npm install`. Whatever an AI builder put in `postinstall` stays inert.

### Every claim is checked against the code

A model that says "line 42 stores passwords in plain text" has to be right. The report has a strict schema (validated with Zod), and **every citation is re-read** from the sandbox before the report is accepted. A citation that doesn't match the file at that line doesn't ship. Accepted report and evidence objects are hash-verified and stored as immutable objects in private R2. D1 holds only ownership, budgets, progress, hashes and pointers. Durable Workflow results never contain source, prompts or tool output.

Every report pins the commit SHA and the **engine, model, prompt, tool and schema versions**, so a later report can be compared honestly: New, Still open, or Resolved, rather than different because the prompt changed.

### Budgets that leave room to finish

The model explores, reads files and writes the report under a budget. Early audits sometimes spent everything exploring and failed at the end. Capacity is now **reserved for finalisation**, so an audit that has read enough can always write up what it found.

### A shared cache for public repositories

Free audits of public repositories share one report per repository per month, keyed `github:{owner}:{repo}:{yyyy_mm}`. A cache hit never calls the model. A paid refresh replaces the shared pointer only after a valid new version has committed, so a failed run never wipes a good report. Private reports are always per user. Source access uses a GitHub App with read-only Metadata and Contents permissions, on repositories the user selects.

### Credits that pool

Plan-specific allowances became **pooled credits, spent earliest-expiry first**. The offer settled on one 90-day snapshot credit, or twelve credits plus 90 days of configurable repository watches with no repository cap. A credit is only held while a report is being prepared, and the hold is released if the work fails to publish.

Payments run through a merchant of record. The server controls every price. Before creating a checkout, it verifies the product belongs to an allowlisted brand at the expected fixed price, and isn't pay-what-you-want. Webhook signatures are checked over the raw body, timestamp and event id. Credits are granted only when the exact session, brand, product, quantity and internal order all match. With adaptive currency, the customer's charge and the settlement amount are recorded separately instead of being compared to the USD price.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Never execute repository code | Untrusted input; install scripts run arbitrary code | Building and testing the app |
| Read-only, bounded tools for the model | The model can't change or escape anything | A general shell |
| Re-read every citation before saving | Claims a founder pays for must be true | Trusting model output |
| Pin SHA plus model, prompt, tool and schema versions | Comparisons between reports are meaningful | Unversioned reports |
| Reserve budget for finalisation | Audits always produce a report | One shared budget |
| Shared monthly cache for public repos | Free tier with no model cost on hits | Per-user audits for everything |
