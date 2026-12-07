---
title: "Making every store agent-ready: feeds, UCP checkout, WebMCP and a kill switch"
description: "Turning a multi-tenant commerce platform into something AI shopping agents can discover, read, fill carts on and check out through, with one canonical product view and a staged rollout."
date: 2026-10-09
tags: [AI agents, Ecommerce, UCP, MCP, Architecture]
---

Shoppers increasingly start in an assistant, not a search box. For a commerce platform, that means every hosted store has to be **discoverable, readable and cart-ready for agents by default**. Native agent checkout has to be gated by capability and country, and every unsupported flow has to end at the merchant's normal checkout. I took the platform from "has a Google feed" to that in about two weeks.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-27 | Readiness spec written and audited against the codebase. A checklist of phases 0–5 plus security gates. |
| 2026-09-27 → 29 | Phase 0: canonical catalogue fields, normalised policies, one `ProductView`, cart permalinks. |
| 2026-09-29 | Phases 1–3: structured data, crawler policy, Markdown and llms.txt, channel feeds, the UCP profile, catalogue search, carts, a public shopper MCP. |
| 2026-09-29 | Phase 4–5: checkout-session engine, Stripe-only native completion, signed order webhooks, WebMCP tools. |
| 2026-10-08 | Admin "AI & channels" page with a readiness score; agentic admin MCP tools; plan matrix decided; risk controls. |
| 2026-10-09 | Staged rollout with a platform kill switch; `store doctor agentic` in the CLI. |

## What happened

### One canonical product view

The platform already rendered the same product three ways: the HTML page, JSON-LD and a Google XML feed. Agents add more: Markdown, ACP JSONL for ChatGPT, a Meta CSV, the Merchant API, UCP catalogue responses. If each serializer read the database its own way, they'd disagree about price or stock within a week.

So the first phase was data, not endpoints:
- dedicated, validated fields for identifiers (GTIN, MPN, brand), apparel attributes, dimensions, and India's Legal Metrology details;
- normalised return policies and support contacts, replacing free-text pages;
- **one dependency-free `ProductView`** that every surface projects from.

Prices travel as integer minor units through a single conversion helper. "Discovery-ready" was defined as a test: HTML, JSON-LD, Markdown, the feed and UCP fixtures must agree on every commerce fact.

### Discovery on every plan

- **`robots.txt` in three groups:** search and shopping crawlers, user-triggered fetchers (always allowed), and model-training crawlers (a merchant toggle).
- **Agent-readable content:** a Markdown rendering of each product and an `llms.txt` that links only to surfaces that actually exist.
- **Feeds** from one pipeline: Google (with normalised shipping and returns), ChatGPT ACP, a Meta CSV. Microsoft reads the Google feed as-is. One failing channel can't block the storefront or another channel.
- **AI attribution:** a cart and order carry `utm_*`, `srsltid` and the UCP platform, so AI-referred revenue is measurable.

### Carts and checkout through UCP

The Universal Commerce Protocol profile lives at `/.well-known/ucp`, with a pinned-version alias. Behind it:
- **Catalogue search** on D1 FTS5 tables, kept in sync by triggers, rather than a `LIKE` approximation.
- **Carts** wrap the existing cart service, so there's no parallel implementation. Every response carries a `continue_url`: a cart permalink a human can finish in the normal checkout.
- **Agent requests** must carry `UCP-Agent` and `Request-Id` headers, plus `Idempotency-Key` on state changes. Outbound URLs go through an SSRF guard.
- **The checkout session** is a state machine: `not_ready_for_payment → ready_for_payment → processing → completed`, or `canceled`. Updates are full replacement, not merges, with current totals and messages on every response.
- **Native completion is Stripe-only** (which brings Google Pay). Razorpay or cash on delivery returns `unsupported_payment_method` early, and the agent hands the buyer the `continue_url`.

### On the store itself: WebMCP

A small bootstrap script, injected the same way as analytics, so no theme has to import anything, registers browser-side tools for an in-page agent when the browser supports WebMCP. It's feature-detected, so it's a no-op everywhere else.

### Risk controls with no setup

Agent orders reserve stock before payment, which invites abuse. The defaults need no configuration:
- a per-currency order cap (for example ₹50,000 or $1,000, overridable per merchant);
- at most 30 agent orders per platform per hour, and 5 per buyer email per day;
- at most 10 unpaid agent orders and 100 open sessions per platform.

### A kill switch that narrows, never widens

One platform-wide stage (`off`, `discovery`, `agent_cart`, `agent_checkout`) is written into each tenant's **signed entitlement document**, so changing it is a KV write, not a redeploy. It's applied last, and it only ever narrows what a plan includes. Named staging stores can skip it. Rolling back from checkout to cart returns in-flight sessions as `requires_escalation` with a `continue_url`: no lost orders, nothing stuck in `processing`.

### Packaging

The rule I set was "setup stays simple and nothing gates selling". So discovery is on every plan, and agent checkout and the store's shopping assistant are on the higher plans. The admin shows a 0–100 readiness score with the exact items to fix, and `store doctor agentic <store-url>` returns the same list from the command line.

### What's deliberately not done

Some things were left out on purpose, and documented:
- **Identity linking:** the OAuth primitive exists, but the consent model needs a decision first.
- **The A2A transport and the assistant's model loop:** only the card and gating are built.
- **A Google sandbox launch:** this needs a Merchant Center account.
- **India compliance:** needs counsel's review before any public claim.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Data first: one `ProductView` | Every surface agrees, by construction | A serializer per channel reading the DB |
| Always end at a human-completable `continue_url` | No dead ends for unsupported payment or country | Failing the agent request |
| Native checkout via Stripe only, for now | The only handler with a verified agent path | Promising Razorpay/COD flows |
| FTS5 for agent search | Relevance ranking at D1 scale | `LIKE` queries |
| Built-in risk caps | Stock reservation invites abuse | Opt-in limits |
| Rollout stage in signed entitlements | Instant, per-tenant, no redeploy | Feature flags in env vars |
