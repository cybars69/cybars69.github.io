---
title: "Static sites with one Worker route: the pattern behind four client sites"
description: "Pages never run code; only /api does. Lead forms that survive no-JS, reloads and double submits, emails batched by a cron with claims in D1, and a rate limiter that said yes to everything."
date: 2026-10-30
tags: [Cloudflare Workers, Astro, Forms, Email, Architecture]
---

Most of our client websites need exactly one dynamic thing: a form that turns a visitor into a lead. Over October 2026, four sites (an engineering firm, an eye clinic, a fabrication workshop and a tutoring business) ended up on the same shape. The pages are fully static, and a Worker runs only for `/api/*`. The interesting parts are all in what happens after someone presses Send.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-09 | Tutoring site: static Astro on Workers with an email-backed form API. |
| 2026-10-11 | Engineering firm: Worker only on `/api/*`, a honeypot, no-JS result pages, security and cache headers. |
| 2026-10-28 | Eye clinic: moved off Pages; a two-step booking form; emails batched every 5 minutes; a rate-limiter surprise. |
| 2026-10-29 | Workshop: a five-step quote form, wheel pickers for sizes, resumable quote links, instant lead emails. |
| 2026-10-30 | Workshop: sent quotes locked server-side; the thank-you screen replaces the form. |

## What happened

### The shape

```text
dist/ (Astro, fully static) ── served from Workers static assets, cached at the edge
/api/*  ── run_worker_first ── one small Worker: validate, Turnstile, rate limit, D1, email
```

Pages never execute Worker code, so they cost nothing and can't break. One `wrangler deploy` ships both. Email goes through Cloudflare Email Sending from a subdomain of ours. The domain is attached as a Worker custom domain, and `www` redirects to the apex.

<h3 id="forms-that-survive-real-people">Forms that survive people</h3>

- **No JavaScript:** the form posts normally and gets a server-rendered result page.
- **Reloads and other devices:** after step 1 the URL carries `?lead=<id>`, and the Worker can reload the saved answers. The link in the customer's email resumes the quote anywhere.
- **Double submits:** a sent quote records `submitted_at`, and the Worker refuses later saves with `409 already_submitted`. Opening a sent quote's link shows a read-only summary of what we received.
- **Values the UI constrains are enforced by the server too.** Width and height come from feet-and-inch scroll wheels (1 to 15 ft) on the page, and the Worker checks the same range.

A small bug: the thank-you message appeared **below** the form instead of replacing it, so people thought the form still needed filling in. A component's own `display` was beating the `hidden` attribute. A global `[hidden] { display: none !important }` fixed it everywhere.

### Batching emails instead of sending per request

The clinic's booking form has two steps, and a patient might fill in step 2 minutes later, or never. Sending on every request would mean two emails per patient, or a clinic email missing step 2's details. A cron batches by arrival time instead:

```text
every 5 minutes:
  for leads that arrived in the last window:
    one clinic email per lead
    a "details added" follow-up if step 2 arrived after that email
    the patient's confirmation
```

Each send is **claimed in D1** before it goes out, so overlapping cron runs can't double-send. Failures retry up to 5 times. Everything is stored in D1 first, so email is a side effect that can be retried, never the record.

### The rate limiter that said yes

The Worker uses Cloudflare's rate-limiting binding: 10 requests a minute per IP. Two findings:
- **Namespace IDs are account-wide.** The config used `1001`, the value from the docs example, so it now has its own namespace.
- **In production the binding returned success for every call** (tested on 28 October). The limit wasn't limiting anything.

So Turnstile (with step 2 required to carry step 1's token) and a same-origin check are the actual guards, and the rate limiter is a bonus if it starts working.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Worker only on `/api/*` | Pages are free, cached and can't fail | SSR for every page |
| D1 first, email as a retried side effect | No lead is lost to an email outage | Email as the record |
| Batch sends on a closed window | One email per lead, with follow-ups when needed | Sending per request |
| Claim each send in D1 | Overlapping crons can't double-send | Hoping runs don't overlap |
| Server-side lock on sent quotes | Links stay safe to reopen | Client-side state |
| Verify the rate limiter in production | It silently allowed everything | Trusting the binding |
