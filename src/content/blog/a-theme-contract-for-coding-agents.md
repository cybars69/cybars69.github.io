---
title: "A theme contract for coding agents: letting AI build storefronts without touching commerce"
description: "Designing a storefront SDK, CLI and simulator so that a coding agent can redesign a shop's whole customer-facing side, and can't reach payments, data or release authority."
date: 2026-10-07
tags: [AI agents, SDK design, Architecture, Ecommerce, Astro]
---

On a multi-tenant commerce platform, merchants want their shop to look like nobody else's. Today, the fastest way to get there is to hand a coding agent the theme and a description. That changes what a theme system has to be. It isn't an API for a careful developer any more, it's a boundary an agent can't cross by accident. I designed the platform's storefront customisation around that.

## Timeline

| Date | What happened |
|---|---|
| 2026-07-30 | First theming SDK ships alongside hosted entitlements; theme builds are counted against the plan. |
| 2026-08-09 | A store-aware theme handbook is generated per store; theme handoff through the CMS. |
| 2026-09-04 | SDK and CLI architecture proposed. |
| 2026-10-05 | Revised plan: authorization-first, one managed release authority, exact-build activation. |
| 2026-10-06 | Public storefront boundary extracted; CLI published; canary authorization API in the control plane. |
| 2026-10-06 | Test: an agent rebuilds a store as a colourful kidswear shop, in phases, inside the contract. |
| 2026-10-07 | SDK published; `store dev`; the simulator documented as local-only. |
| 2026-10-09 | `store doctor agentic` checks a theme for agent-readiness. |

## What happened

### Draw the line first

A theme owns **presentation**: catalogue, content, sign-in, account, order history, cart and checkout pages, including their loading and error states. The platform owns **behaviour**: authentication rules, prices and totals, inventory, payments, order persistence, permissions and releases. The admin is never themeable.

That split is enforced in the theme's own `AGENTS.md`, which is written as non-negotiable rules an agent reads first:

1. Server SDK imports only in Astro frontmatter; client and analytics SDK only in browser code.
2. Never import Worker code, database repositories, Cloudflare bindings, Node APIs or files outside the theme.
3. Never call admin APIs, and never expose secrets, private media, unpublished entries or staff previews.
4. Don't claim platform routes: `/api`, `/admin`, `/media`, `/mcp`, `/oauth`, `/.well-known`, webhooks, sitemap, robots.
5. No remote script tags. Merchants install trusted scripts in the admin.
6. Money is integer minor units, formatted only by SDK helpers.
7. Interactive controls stay keyboard-accessible, labelled, safe with reduced motion, and stable in layout.

Instructions alone aren't enough, though. The validator rejects any import that isn't one of five public SDK entry points, so a rule the agent ignores still fails the build.

### Same interface, different adapters

Theme code never branches on "local or deployed":

```text
Theme source
    │
Storefront SDK
    ├── simulator adapter   deterministic local data and states
    └── Worker adapter      the deployed storefront
```

The **simulator** is what makes agents productive. It ships personas: guest, new customer, returning customer with addresses, large order history, digital downloads, refunded and cancelled orders. It has catalogue scenarios (empty, variants, out of stock, no search results, broken media), a local commerce state machine (cart, discounts, shipping, fake payment success, decline, timeout, pending) and **fault injection** (latency, expired session, rate limiting, server errors, inventory races). An agent can design every unhappy path without a production store.

But passing the simulator **never** counts as release evidence. The same schemas, error codes and fixtures are shared by the simulator, SDK, runtime, validator, builder and control plane, so the mock can't silently drift from production. Acceptance still happens on production infrastructure.

### Authorization first

Before a theme can be previewed, built or published:
- the CLI discovers the store's control plane;
- the merchant grants a store-scoped authorization-code + PKCE grant in their browser;
- credentials go to the OS keychain.

Preview sessions are short-lived and bound to the local preview gateway. They're held by the CLI proxy, so they never appear in theme files, browser JavaScript or the build. Production stores give read-only, storefront-safe data. Anything that mutates (carts, checkout, orders) needs a merchant-designated **test** store.

### One release authority, exact builds

`store build` isn't a local compile. It uploads an immutable source digest, receives a one-time build grant, and watches a server-side build. Activation names an exact artifact, build and output digest, never "the latest successful build". Rollback selects an existing build, and never rebuilds old source against new dependencies. Only the control plane can activate; the per-tenant Worker serves storefronts and can't publish anything.

### The test: a kidswear store

To check the contract held, an agent redesigned a test store as a bright, doodle-heavy kidswear shop, phase by phase. Where it wanted features the platform doesn't have ("email me when it's back in stock"), it had to stop and use what exists instead. Email templates went through the store's MCP server, not the repo. The boundary held: the theme changed everything a shopper sees and nothing they don't.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Themes own presentation only | Agents can't break checkout, prices or data | Full-stack themes |
| Rules in `AGENTS.md` **and** a validator | Agents follow instructions most of the time; a check catches the rest | Documentation alone |
| A simulator with personas and faults | Agents can design every state without a store | Developing against production data |
| Simulator results never count as release evidence | Mocks drift | Trusting local tests |
| Activate exact immutable builds | Rollback works and is reproducible | "Latest successful build" |
| One release authority (the control plane) | No second path to production | Tenant-side publishing |
