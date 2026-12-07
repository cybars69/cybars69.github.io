---
title: "Content sites on Workers without 1102s: caches that were silently off, lazy Turnstile and stale pages"
description: "Three CMS-driven sites on Cloudflare Workers, and the same lesson three times: the cache you configured may not be running, and the slow part of a page is often a widget."
date: 2026-10-27
tags: [Cloudflare Workers, Caching, Performance, Astro, Next.js]
---

Over four months I put three content sites for clients onto Cloudflare Workers: an IT services firm on Next.js via OpenNext, and an investment firm and a travel company, both on Astro with a CMS backed by D1. Each one hit a version of the same surprise. Rendering on demand at the edge is cheap until nothing is cached, and in each case something was quietly not being cached.

## Timeline

| Date | What happened |
|---|---|
| 2026-06-30 | IT services site: pages fail with Cloudflare errors 1102 and 503. OpenNext had no incremental cache. A KV cache is added; a 20× prefetch burst stays 200. |
| 2026-07-30 | Investment firm: `Astro.cache.set()` was a no-op. A KV-backed cache provider and route rules are added. |
| 2026-08-19 | A purge script for the KV route cache after deploys. |
| 2026-10-21 | CMS upgrade from 0.15 to 1.3.1 with D1 migrations run from the CLI login, without an account API token. |
| 2026-10-23 | Travel site: stale-while-revalidate for a day; cache warming after deploys; photos actually resized; Turnstile loaded on first interaction. |
| 2026-10-25 | A form honeypot that browsers autofilled was discarding genuine enquiries. |
| 2026-10-27 | Resized photos cached at the edge; plain-http requests redirected so https pages stay cacheable. |

## What happened

### 1102 means you ran out of CPU

The IT services site worked, then started returning Cloudflare error 1102 (Worker exceeded resource limits) and 503s, on cold starts and when the browser prefetched several links at once. OpenNext had **no incremental cache configured**, so every page and every RSC request was a cache miss and re-rendered on demand.

The fix was a KV incremental cache wrapped in a regional Cache API layer, so prerendered HTML and RSC payloads are served as hits. Verified in production: `x-nextjs-cache: HIT`, and a burst of 20 concurrent prefetches stayed at 200.

### "Caching is not enabled"

On the investment firm's Astro site, every `Astro.cache.set()` call did nothing; Astro was quietly reporting "caching is not enabled". Setting `s-maxage` alone doesn't make Cloudflare cache a Worker's dynamic response either. The fixes:
- enable the cache with a KV-backed provider;
- add route rules: the CMS's cache hints supply tags and last-modified, but without a `maxAge` nothing is cacheable.

I verified HIT, MISS and STALE against the local Workers runtime. A few weeks later, a script to purge the route cache after deploys was added.

### Stale is fine for content

On the travel site, public pages are fresh for 5 minutes, then **served stale for up to 24 hours** while a single request re-renders them in the background. Two details:
- campaign landing pages with an end date are never served past it;
- a deploy empties the cache, so `pnpm warm` opens every sitemap page and published landing page right after deploying.

### Photos that were never resized

Every `srcset` width on the campaign pages was the original upload, about 900 KB. Astro only builds resized URLs for remote images it's allowed to fetch, and the CMS adds its own media route to that list only when a `siteUrl` is known at **build time**. With that set, the phone-size hero is a ~100 KB WebP. Separately, middleware had marked the media route `no-store`, so photos downloaded again on every view. Resized images now stay fresh for a day and stale for a week, instead of being revalidated by the Worker on every view (2–5 seconds per photo).

One more cache-killer: plain-http requests. A page rendered over `http://` carries `http://` media links, so it can't be cached for https visitors, because mixed content blocks every photo. The Worker now redirects http to https before rendering.

### The widget that cost 4 seconds

Every page loaded Turnstile up front and rendered a widget in every form; a campaign page had three. On a mid-range phone that kept the main thread busy for about 5 seconds and held first paint back to about 7. Now the script loads on the **first click or focus in a form**, renders only that form's widget, and a submit waits up to 15 seconds for its token.

Measured on the production campaign page, with Turnstile blocked to stand in for the lazy load:

| Lighthouse mobile, campaign page | Before | After |
|---|---|---|
| Score | 31 | 67–76 |
| LCP | 6.7 s | 3.5 s |
| TBT | 4.9 s | 0.5–0.9 s |

<h3 id="the-honeypot-that-ate-real-leads">The honeypot that ate good leads</h3>

The enquiry form had a hidden "company" field as a honeypot. A browser's autofill filled it with the visitor's own company name, and those enquiries were silently discarded as bots. The field was renamed to something autofill won't match, and dropped enquiries are now logged instead of vanishing.

### Upgrading the CMS without an API token

The CMS upgrade from 0.15 to 1.3.1 needed D1 migrations before deploying. The documented path wanted a Cloudflare account API token. The migration CLI could run on the existing Wrangler login instead, so no new long-lived token was needed, with Time Travel restore points as the backup. The deploy docs now cover that, plus stuck-lock recovery. A schema-sync script was also reporting false drift, because the API returns validation objects in a different key order. It now compares with object keys sorted, while array order still counts.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Always verify HIT/MISS in the runtime itself | Two caches were configured but off | Trusting config |
| Stale-while-revalidate for a day | Content changes rarely; CPU is the limit | Short TTLs with on-demand renders |
| Warm the cache after deploys | A deploy starts empty | Letting the first visitors pay |
| Load Turnstile on first interaction | It was the largest cost on the page | Loading on every page view |
| Log dropped submissions | Silent anti-bot drops hide good leads | Discarding quietly |
| Migrations on the CLI login | No new long-lived account token | Minting an API token |
