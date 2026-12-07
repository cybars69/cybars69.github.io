---
title: "Regional pricing on a page the edge can still cache"
description: "Five independent price books, one cached HTML response, and a currency chosen from the visitor's country, plus the middleware, sitemap and cache traps on Next.js over OpenNext."
date: 2026-10-12
tags: [Next.js, Cloudflare Workers, Caching, Pricing, OpenNext]
---

Our studio's own website sells to India, the US, the UK, Europe and the Gulf. A price page in rupees reads as a different business to a buyer in Austin, and a page that converts rupees at today's FX rate reads as an afterthought. We wanted local prices that were set deliberately per market, without giving up a static, edge-cached site. It took three months, and most of the work turned out to be about caching rather than prices.

## Timeline

| Date | What happened |
|---|---|
| 2026-07-07 | The site moves from a Vite SPA to Next.js on Workers via OpenNext. Everything static except the contact function. |
| 2026-07-30 | Five price books; currency chosen from the visitor's country; prices revealed before first paint. |
| 2026-07-31 | Build fails: Next 16 pins `proxy.*` to the Node runtime, but OpenNext only bundles Edge middleware. Renamed back to `middleware`. |
| 2026-08-30 | The sitemap route 500s; currency middleware is marking every first-load page private. Both fixed. |
| 2026-08-31 | A teammate drops the unused R2/KV incremental cache for the "dummy" cache. |
| 2026-09-01 | Dynamic routes 404 because the dummy cache always misses. Prerendered routes served from Workers Static Assets. |
| 2026-09-21 | A separate India pricing page is added back. |
| 2026-10-12 | Regional pricing restored: each visitor sees only their own currency. |

## What happened

### Price books, not exchange rates

Five independent price books: INR, USD, EUR, GBP and AED. Each is a market anchor, deliberately **not** a conversion of the rupee tiers. The pricing page, FAQ, landing pages, calculators and blog posts all read prices from the same services catalogue, so two pages can't drift apart. A validation script fails the build if any price lacks a currency.

### One cached page for every country

The HTML renders USD, with the other currencies in data attributes. Middleware reads Cloudflare's country for the request and sets a currency cookie. An inline script in the layout, together with CSS, reveals the matching price **before first paint**. Every visitor gets the same cached response, and the swap happens in the browser.

The first version got that wrong. The middleware marked first-load HTML `private` on every route, including pages that don't show any prices, so nothing was edge-cached. The middleware now only touches what it needs to.

### The middleware that wouldn't build

Next.js 16 renamed `middleware` to `proxy` and pins any `proxy.*` file to the Node runtime, whatever the config says. OpenNext on Cloudflare only bundles Edge middleware, so the build aborted. The deprecated `middleware.*` name still compiles to Edge, and the code was already Edge-compatible, so we renamed it back until OpenNext supports Node middleware.

### Caches that weren't there

- **The sitemap route read the filesystem at request time**, which doesn't exist on Workers, so it returned 500. It's now generated at build time as a static asset.
- **An R2/KV incremental cache was pure scaffolding.** Nothing used ISR or on-demand revalidation, and R2 wasn't even enabled on the account, which blocked deploys. A teammate swapped it for OpenNext's "dummy" cache.
- **The dummy cache always misses.** So prerendered dynamic routes (service pages, blog posts, landing pages) returned 404 once the working cache was gone. They're now served from **Workers Static Assets**, as files, without touching a cache at all.

### Pricing the checkout too

The same rule later applied to course payments. The checkout's billing country is **locked to the request's Cloudflare country**, so the price shown is the price charged. Unknown or Tor requests get the international price, and the form's own country answer no longer affects price. Copy that advertised country-dependent pricing was removed. The mechanism is invisible, and it isn't a menu.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Independent price books per market | Prices look deliberate locally | FX conversion of one price list |
| One cached HTML, currency swapped before paint | Edge caching survives localisation | Rendering per country |
| Automatic currency, no switcher | The visitor sees one coherent price | A currency dropdown |
| Build-time sitemap; static assets for prerendered routes | Workers has no filesystem; the dummy cache always misses | Request-time generation |
| Checkout country from the request | Shown price equals charged price | Trusting a form field |
