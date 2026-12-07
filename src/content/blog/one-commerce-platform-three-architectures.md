---
title: "One commerce platform, three architectures in eight months"
description: "From a deploy script that cloned a shop per client, to a shared FastAPI monolith with host-based tenancy, to a Worker per tenant run by a signed control plane, and what each rewrite fixed."
date: 2026-07-30
tags: [Architecture, Multi-tenancy, Ecommerce, Cloudflare Workers, SaaS]
---

The same idea, a white-label store for small brands, went through three architectures between February and July 2026, across four versions (v1 and v2 share the first). I wrote all of it. None of the rewrites was a whim. Each one removed the specific thing that hurt most in the previous version. This post is the arc; the deeper parts have their own notes.

## Timeline

| Date | What happened |
|---|---|
| 2026-02-14 | v1 begins: React storefront and admin, FastAPI API, one deployment per client. |
| 2026-02-20 | Deploy script: Docker Compose on a VPS, Certbot, Nginx, Cloudflare Pages for the storefront. A day of "CF Pages fix" commits. |
| 2026-02-26 | Brand config injected per client; the second client deploys from the same codebase. |
| 2026-03-04 | Storefront data prebuilt to static JSON, with rebuild triggers and retry backoff. |
| 2026-03-15 | v2: plan tiers, feature gating, PWA install, HEIC uploads on a thread pool. Still one deployment per client. |
| 2026-04-25 | v3 plan: one shared backend monolith on EC2 behind Nginx; tenant resolved from `Host`; bring-your-own domains. |
| 2026-07-12 | v4: a self-hostable shop on Cloudflare Workers, one Worker serving storefront, admin and API, on D1, R2 and KV. |
| 2026-07-25 → 30 | The control plane: tenant lifecycle, signed entitlements, usage ingestion, billing, provisioning, backups. |

## What happened

### v1: a deploy script per client (February)

The first version was a normal web app: a React storefront and admin, and a FastAPI backend with Postgres. Each new client was a **copy**: a deploy script provisioned containers on a VPS, wrote Nginx config, issued certificates with Certbot, ran migrations, and created a Cloudflare Pages project for the storefront. Branding came from a per-client `config.json` injected at build time.

It worked for two clients and showed every crack of per-client deploys:
- **Config drift.** The brand normaliser silently dropped new keys. A checkout step reset `config.json` after injection. There's literally a commit called "fix drift between client configs".
- **Slow storefronts on a small VPS.** Storefront data was **prebuilt to static JSON** at build time. Saving products in the admin triggered a rebuild, with retry backoff, of the Pages project.

### v2: the same shape, more product (March)

v2 kept per-client deploys but added what clients asked for:
- plan tiers with feature gating (coupons, cart recovery and nudges for higher tiers);
- installable PWAs with per-brand manifests;
- uploads that accept HEIC from iPhones, with variants encoded on a thread pool so a burst of photos didn't block the API.

Each client was still its own deployment to upgrade, back up and debug.

### v3: one shared monolith (April)

So in April the plan inverted. **One FastAPI backend on EC2 behind Nginx**:
- `api.` for the API, `seller.` for the seller portal, `design.` for the theme editor;
- every store at `<tenant>.` or on its own domain;
- the storefront proxies `/api/*` to the backend, so shopper traffic stays same-origin;
- tenant identity comes from the incoming `Host`;
- seller traffic resolves the tenant from the auth context, never from a header the browser can set;
- raw tenant headers work only on localhost, for development.

The database became the source of truth for domains and storefront config, which killed config drift. Bring-your-own domains became self-serve.

### v4: a Worker per tenant, run by a control plane (July)

Then the platform moved again, to Cloudflare Workers: one Worker per store serving the Astro storefront, the React admin and the Hono API, with its own D1, R2 and KV.

The goal was operational, and the first README states it: **no servers, no Docker, no database to babysit.** A "Deploy to Cloudflare" button provisions the database, bucket and key-value namespace on a fresh account; the schema migrates itself inside the Worker on first request, so no deploy depends on a migration command; and a store with zero secrets configured still boots and sells, with offline payments and logged emails. Compared with v1's per-client VPS deploys and v3's shared EC2 box, a Worker per store kept tenants isolated and left no server to run.

What made per-tenant Workers manageable was a separate **control plane**:
- **Entitlements** moved off Worker environment variables onto Ed25519-signed documents in each tenant's KV. A packaging change became a KV write instead of a rebuild of every tenant. Signing happens in the API and publishing in the runner, so KV write access alone can't grant anything.
- **A six-state tenant lifecycle**, with logged reasons. Suspension and termination refuse to run without a delivered export bundle, and that gate can't be forced.
- **Usage ingestion** that can't double count: snapshots upsert on (store, period) with a timestamp guard, so a replay or a late report can't roll a period backwards.
- **Billing that never takes a store offline.** Dunning narrows entitlements but never touches storefront, checkout or orders. One behaviour was deliberately removed: an auto-suspension at 90 days, because it broke the export-first rule.
- **Operations:** per-plan backups verified by reading them back, per-tenant migrations with canary cohorts and halting, demo-tenant resets, and consented, time-limited support access.

The commit was honest about one gap: no restore drill had been run yet, so no backup claim could ship.

### What carried across all four

Integer minor units for money, a storefront that never waits on the admin, and gradually moving every "remember to do X per client" into code.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| v1: a deploy script per client | Fastest path to the first two paying clients | Building multi-tenancy first |
| v1: prebuilt storefront JSON | Fast pages from a small VPS | API calls on every page |
| v3: tenant from `Host`; from auth for sellers | Browsers can't spoof which store they're in | Trusting an `X-Tenant` header |
| v4: a Worker per store, self-migrating | No servers to run; every store isolated; deploys never wait on migrations | A bigger shared monolith |
| v4: entitlements as signed documents | Repackaging without redeploying every tenant | Environment variables |
| v4: export before suspension, unforceable | A merchant's data is never held hostage | Automatic suspension on non-payment |
| v4: billing narrows features, never checkout | Revenue for the merchant keeps flowing | Hard caps |

Further reading: [signed entitlements over KV](/blog/signed-entitlements-over-kv/), [the control-plane seam](/blog/control-plane-seam-usage-events-hmac/), [plans that never block checkout](/blog/plans-that-never-block-checkout/), [demo mode as signed config](/blog/demo-mode-as-signed-config/).
