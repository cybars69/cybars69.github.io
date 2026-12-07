---
title: "A clinic queue platform in four days: Durable Objects, hibernating sockets and a silent printer"
description: "Waiting-room TVs, a reception desk, online bookings and printed token slips for many clinics, on one Worker with a Durable Object per clinic."
date: 2026-10-13
tags: [Cloudflare Durable Objects, WebSockets, Architecture, Printing, Healthcare]
---

A skincare clinic we already ran the website and ads for wanted a token system: a slip at reception, a number on the waiting-room TV, a call to a room. They also wanted the TV to double as an advertising screen. We decided to build it once, white-label it, and run it for many clinics from one deployment. Four days later it was running, with online bookings flowing in from a CRM.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-09 | Brief. Question: won't an all-day connection on serverless cost a fortune? Durable Objects with hibernating WebSockets chosen. |
| 2026-10-10 | Initial commit, staff UI redesign, public screens stripped of clinic volumes. |
| 2026-10-10 | Silent slip printing: HTML slip designs and a local print app. |
| 2026-10-11 | Online bookings from the CRM: a booked queue, visit events back to the CRM, wait estimates. |
| 2026-10-12 | Custom-domain checks fixed; configurable CRM webhook format. |
| 2026-10-13 | Print app gets a tray/menu bar icon and a Windows build. GitHub Actions removed. |

## What happened

### The cost question came first

TVs and the reception desk need updates the instant a token is called, all day. My first worry was the obvious one: holding a connection open all day on a serverless platform sounds expensive and impractical. We discussed server-sent events and web push as cheaper options. They aren't cheaper: SSE keeps a Worker request open the whole time.

The answer was **one Durable Object per clinic**, holding the queue in its SQLite storage, with TVs and reception connected over WebSockets using the **hibernation API**:
- idle sockets aren't billed;
- ping/pong is answered automatically, without waking the object;
- outgoing messages are free.

Each clinic is isolated, and check-in, numbering and call order can't race because they all happen inside one object.

### One rule for who's next

With online bookings, each service has two queues: walk-ins and bookings. The rule lives in one function, `callOrder`:

1. arrived bookings whose slot is due (on time first, by slot; then late arrivals, by arrival time);
2. then walk-ins;
3. then early bookings, so rooms never sit idle.

Reception can move someone to the front for exceptions. The call buttons, the TV's "next" and the wait estimates all read the same order. Each room calls per lane, and the server picks the patient, so two desks can never call the same person.

### Wait estimates that ignore breaks

A walk-in's wait is: patients ahead ÷ rooms serving now × the **median** consultation time of the last ten patients, plus time left on consultations in progress. The input that matters is *called → marked Done*, not call-to-call, because call-to-call counts breaks and gaps as slowness. Rooms show a **Done** button while busy instead of finishing a patient implicitly on the next call, so more consultations end with a clean timestamp. With fewer than three data points, the service's configured minutes-per-patient is used instead.

### Public screens leak more than you think

TVs are public: anyone with the clinic's screen address can open the feed. The first version sent the full day's state. That exposed patient volume, no-show rate, completed treatments and busy hours, which together are a proxy for revenue. Internal token ids rose across days, so they leaked the all-time total too. Public screens now get only what they display: tokens being served, the next ten per service, and a waiting count. Reception gets the full day over an authenticated socket. The one leak left is written down: sequential daily numbers hint at volume. The client chose one shared sequence anyway.

### Printing without a print dialog

Reception needed a slip to come out the moment a token is issued, with no dialog. The slip is an **HTML design**, like the TV screens, so the agency controls every detail. Reception renders it in the browser to a 1-bit image at the printer's width and posts it to a tiny local app on `127.0.0.1`. The app prints it as ESC/POS raster: straight to USB on a Mac, a RAW print-queue job on Windows.

| Option | Why not |
|---|---|
| WebUSB | Needs a driver swap on Windows |
| Rendering inside the app | Means bundling Chromium, about 150 MB |
| Text-only slips | Too limited for the clinic's branding |
| The app connecting to our server | More moving parts; puts us in the print path |

As a hidden background process, reception had no way to tell whether it was running. So it got a menu bar / tray icon showing printer status, a test page and Quit. The Windows installer is built locally; GitHub Actions came out of the repo to avoid an open-ended CI bill.

### Many clinics, one Worker

Each clinic gets a nested subdomain under the agency's domain, attached by hand as a Custom Domain. The app holds no Cloudflare API token. Two lessons came out of this:

- **Never put Custom Domains in `wrangler.jsonc` here.** Deploying would replace every Custom Domain on the Worker and take every clinic offline.
- **A Worker can't reliably fetch a Custom Domain that routes back to itself.** The console's "Connected" check therefore runs from the browser: DNS over HTTPS, then a fetch of the clinic's health endpoint, which must return that clinic's id.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| A Durable Object per clinic with hibernating WebSockets | Idle sockets free, instant updates, no races | SSE, web push, polling |
| One `callOrder` function | Buttons, TV and estimates always agree | Ordering logic per screen |
| Estimates from called → Done medians | Breaks don't inflate waits | Call-to-call pace; a learned model |
| Minimal public feed | Volume and no-shows are business data | Full state on every screen |
| HTML slips rasterised in the browser, printed by a local app | Full design control, tiny app | WebUSB, bundled Chromium |
| Domains attached by hand, checked from the browser | No API token in the app; deploys can't drop clinics | Domains in config; automatic attachment |
