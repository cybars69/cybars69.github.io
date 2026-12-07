---
title: "From Next.js to Astro in a day: one Worker, cached public pages, a client-side console"
description: "A content platform started on Next.js for Workers, felt slow even locally, and was rebuilt on Astro with a simple rule about what gets server-rendered."
date: 2026-10-23
tags: [Astro, Next.js, Cloudflare Workers, Architecture, SEO]
---

A members-first content platform needed two very different things: public pages that search engines and AI crawlers can read, and a logged-in console for members, reviewers and admins. I started it on Next.js for Workers. A day later I rebuilt it on Astro, and the reason is a rule worth writing down.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-22 | Scaffold on Next.js via vinext: Workers cache ISR, KV data cache, D1 schema, Better Auth. |
| 2026-10-23 | The compatibility check passes, but the app is slow even locally. |
| 2026-10-23 | The rule: anything about controls or admin is always client-rendered; anything for viewing is server-rendered. |
| 2026-10-23 | Astro chosen for the public side. `web-astro/` started, with the Next.js version kept as reference. |
| 2026-10-23 | Public pages and the console built on one Worker. |
| 2026-10-25 | Both versions committed; only Astro deploys. |

## What happened

### What felt wrong

The Next.js build worked: every import passed the compatibility report. But navigating the admin was slow on the same machine that served it. The console was paying for server rendering on every click. It didn't need that, because nothing behind a login is ever indexed.

### The rule

Pages split cleanly into two kinds:

| Kind | Examples | Rendering |
|---|---|---|
| Indexable | home, library, articles, topics, authors, series, tags, legal pages, sitemap | Server-rendered, **never reads the session**, cached at the edge |
| Never indexed | admin, member area, sign-in and account pages | One prerendered static shell, a React SPA, `X-Robots-Tag: noindex` |

"Never reads the session" is what makes the cache safe. One cached copy of an article serves everyone. Whatever differs per viewer (the members-only body, saved state, reading progress) comes from a small island that calls a `no-store` endpoint after load. Publishing purges the affected pages by cache tag.

### Why Astro, not a hybrid of two frameworks

The first idea was a hybrid: a React SPA for the console, and Next.js only for the public pages. But it all had to run on **one Worker**. Two frameworks in one Worker means two routers, two build pipelines and two sets of conventions for one small team. Astro does both jobs:
- server output with route caching for the public side;
- a static page that hosts the React console.

So the Worker's routing is three lines of intent:

```text
/api/*                       Hono API: auth, console RPC, uploads, media, no-store data for islands
/admin, /me, /sign-in, …     static console shell → React SPA
everything else              Astro pages, cached at the edge
```

### Permissions live on the server

Hiding a link in the console is cosmetic. Every console loader and action is a server function that checks permissions itself. A script generates the console's typed client stubs from the server's exports, so adding an action is: export it, regenerate.

### Keeping the mistakes

I didn't delete the Next.js version. It sits next to the Astro app as reference, with a note that it isn't deployed. Comparing the two later is cheaper than remembering why.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Render by indexability | Crawlers need HTML; the console needs speed | Server-rendering everything |
| Public pages never read the session | One cached copy serves everyone | Per-user server rendering |
| Astro for both halves on one Worker | One router, one build | Next.js plus a separate SPA |
| Permissions checked in every server function | UI hiding isn't security | Route-level guards only |
| Keep the abandoned version | Cheap reference for later | Deleting it |
