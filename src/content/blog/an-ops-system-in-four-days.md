---
title: "An agency's operating system in four days: contracts, signing, billing, scheduling and an MCP"
description: "Replacing a billing tracker, a Word contract playbook and a scheduling SaaS with one Cloudflare-native app, including hashed e-signatures, built-in booking on Google Calendar, email failover and a 6.5 MB Worker cut to 2.8 MB at start-up."
date: 2026-10-22
tags: [Cloudflare Workers, Architecture, E-signatures, Scheduling, MCP]
---

Our studio ran on four tools that didn't talk to each other: a billing tracker on Postgres, a playbook that built contracts as Word files, a scheduling SaaS, and email. I wrote down what we actually needed in a `demand.md`, and four days later we had one app on Cloudflare doing all of it, operable from an AI assistant.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-18 | `demand.md` written: replace the billing tracker and the Word playbook. Multi-currency, email over two providers, passkeys. |
| 2026-10-19 | Built: clients, contracts with a preview as you type, built-in e-signing, billing at parity with the old tracker, email failover, auth, client portal with chat. |
| 2026-10-20 | Decision: build scheduling instead of integrating a SaaS. Brands; booking pages on Google Calendar; signing fields; deployed. |
| 2026-10-21 | Contract PDFs in house style; a permanent ledger with running balances; a CA pack; cold starts cut; the MCP server with about 55 tools. |
| 2026-10-21 | Bug: emailed PDFs couldn't be opened. Base64 passed as text to one provider. |
| 2026-10-22 | Proposals accepted online and turned into agreements; email delivery reports; dead-letter queue; MCP refinements. |

## What happened

### Parity first, to the paisa

The old billing tracker ran on Postgres. The new system had to match it exactly before it could replace it:
- any currency, with a tax rate per line;
- a mixed bill split into linked GST and non-GST invoices;
- the monthly billing run, the ledger and the dashboard.

A legacy export was imported, and **totals had to match to the paisa** before anything else mattered.

The ledger became append-only. Each entry stores its account's balance after it and points at the account's previous entry. Database triggers refuse updates and deletes, and on every insert they check the chain and the arithmetic. A mistake is reversed once with an opposite entry, which reopens a paid invoice.

### E-signing we can defend

Contracts are drafted from the playbook's templates with a preview as you type, then sent for signature:
- the content is **frozen and hashed** at send time;
- each signer gets a token link: the client signs first, then us;
- signing fields like `{sign:client}` and `{initials:provider}` can sit anywhere in the text;
- there's an audit trail and a certificate of completion.

Later, display changes (named, coloured signing spots per signer) were deliberately kept **out of the hashed rendering**, and a test pins it, so contracts already out for signing still verify.

### Scheduling: build, don't integrate

The plan was to integrate a scheduling SaaS. The requirements killed it: per-brand booking pages, routing to whichever teammate is free, and inviting colleagues automatically, all of which needed the provider's team plan. So I asked whether we could do away with it entirely, and we built it:
- meeting types per brand, each with a pool of hosts;
- slots from working hours plus each host's Google Calendar free/busy;
- routing to the least-loaded free host;
- **a conditional D1 insert so two bookings can't take the same person**;
- the event is created on the host's own calendar, with a Meet link;
- Google push channels sync changes made directly in Calendar.

Someone whose calendar can't be read isn't offered for bookings, instead of breaking the page. The booking page follows the familiar month-calendar-plus-times layout. A chosen time chip splits into "start time | Next" with a small animation, which is turned off when the user prefers reduced motion. Bookers who aren't clients yet become leads.

### Email over two providers

Email goes through Resend or Cloudflare Email Sending, with quota tracking and automatic failover between them. Delivery reports from both (delivered, delayed, bounced, refused, complained) are mapped onto one shape. A dead-letter queue catches events that keep failing to process.

One bug only showed up on one provider. The Cloudflare binding treats a **string** attachment as the file's text, so the base64 we passed arrived as a `.pdf` full of base64 characters that no viewer could open. It now gets raw bytes; Resend still gets base64, as its API expects. The end-to-end suite now checks that emailed attachments are valid PDFs.

### Cold starts: 6.5 MB down to 2.8 MB

Every cold start loaded the entire 6.5 MB Worker, including the PDF engine and its fonts, the Word generator, the MCP SDK and the OAuth provider. Most requests touch none of those. They now load on first use:
- PDF renderers only when a PDF is actually drawn (cache hits don't need them);
- the Word generator only for Word exports;
- everything MCP-related only on `/mcp`, `/oauth/*` and `/.well-known/*`.

The start-up chunk dropped to 2.8 MB, and script evaluation from about 50 ms to about 20 ms. Smart Placement runs the Worker near D1. PDFs are stored in R2 under a SHA-256 of everything printed on them plus the renderer version, so each is drawn once.

### Run it from an assistant

About 55 MCP tools cover the whole app. Each one is an in-process call to the app's own API as the connected person, so permissions, validation and the activity log are the app's own. Tools that email people, record money or can't be undone are marked for confirmation. Files come back as `resource_link`s fetched over the same signed-in connection, not base64 in the chat: a 100 KB invoice had been filling the assistant's context. One more fix: the app's service worker answered every navigation with the cached app shell, including `/oauth/authorize`, so the consent page never appeared. OAuth, MCP and `.well-known` navigations now always go to the network.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Parity with the old tool before new features | Trust in the numbers comes first | A fresh start |
| Hash the frozen contract; keep display out of the hash | Signatures stay verifiable as the UI evolves | Rendering-dependent hashes |
| Built-in scheduling | Team routing and branding without a team plan | A scheduling SaaS |
| Conditional insert per host and slot | No double bookings | Checking availability, then inserting |
| Two email providers with failover | One provider's limits or outage doesn't stop billing | A single provider |
| Lazy-load heavy modules | Most requests never need them | One monolithic bundle |
