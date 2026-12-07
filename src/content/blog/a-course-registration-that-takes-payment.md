---
title: "A course registration that takes payment: one question per screen, verified payments, group bookings"
description: "A full-screen registration form with inline checkout, D1 as the record, Sheets as a mirror, a single paid transition, and rejecting email addresses that can't receive mail."
date: 2026-10-06
tags: [Payments, Cloudflare Workers, D1, Forms, UX]
---

Our studio started running an applied AI course as the technology partner for an instructor. The course page's call to action needed to become the whole funnel: register, pay, get confirmed, get reminded. That all had to fit in our existing website, on Workers, in about a week.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-29 | Course and instructor pages are added to the site. |
| 2026-09-30 | One-question-per-screen registration with inline checkout; D1 as the record, Sheets as a mirror, signed webhooks. |
| 2026-10-01 | Early-bird pricing driven by one setting. |
| 2026-10-03 | Group bookings for students; 3-D Secure redirect fixed for Indian cards; email queue; checkout country locked to the request. |
| 2026-10-06 | Undeliverable emails blocked at sign-up; outreach scripts for registrants. |
| 2026-10-12 | Early bird extended; payments matched by email, phone or name. |

## What happened

### One question per screen

Name, email, country, phone, profession, institution: one question per screen, focused automatically, with guarded auto-advance so a required question can't be skipped. Unsent answers stay in `localStorage` until checkout opens, and a `?r=` link resumes a registration. The price tier (student or working professional) follows from the answers instead of a "which price do you want?" question.

### The payment provider decides nothing on its own

Payment is inline, through the provider's embedded checkout. A seat is confirmed **only after our backend has verified the payment with the provider**, either by asking it directly from a status endpoint or through its signed webhook. Both paths end in **one conditional update** from pending to paid. Only one of them can win, so the confirmation emails and the sheet row happen exactly once.

The payment account is shared with other products, so the webhook ignores events from them (checkouts are tagged with a source) and acknowledges them with 200, so the provider doesn't retry forever.

Price by country turned out to need locking too. The checkout now takes its billing country from Cloudflare's view of the request, not from the form, and the buyer can't edit it. Unknown or Tor requests get the international price, and the first checkout's country is reused for resumes and retries, so the price shown is the price charged.

### D1 is the record; Sheets is a view

D1 holds registrations, with its schema created on first use. A Google Sheet mirrors each row through a service account, because that's where the instructor works. The sheet is never read back.

### Group bookings

Students and researchers can register 2 to 10 people. The **server** derives the quantity and the discount (5, 10 or 15%) for student products only; the browser never sends a price. The form adds a roster step with edit links, and organiser, participant and team emails go out once, from the single paid transition. The migration that added participants is atomic and idempotent.

Testing turned up two payment bugs:
- Indian cards couldn't complete, because the provider's 3-D Secure redirect wasn't being followed.
- A partial checkout breakdown overwrote the order summary.

### Emails that can't arrive

Mistyped emails meant confirmations that never arrived. The form rejects:
- common domain typos, with a suggested fix;
- impossible Gmail addresses;
- test and throwaway domains;
- on the server, domains with **no MX record**, checked over DNS-over-HTTPS. A failed lookup lets the address through, so a DNS blip never blocks a person.

When the server rejects an address, the form reopens that one question.

Reminders ("finish your registration") are delayed messages on a Cloudflare Queue, cancelled on payment. The send provider is a switch between Resend and Cloudflare Email Sending.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Confirm only after server-side verification | Client redirects can be faked or lost | Trusting the success redirect |
| One conditional paid transition | Status poll and webhook can't both send | Separate handlers with their own side effects |
| D1 as record, Sheets as mirror | Integrity in the DB, convenience for the instructor | Sheets as the database |
| Group price derived on the server | The browser never sets a price | Client-sent quantities and discounts |
| MX check fails open | DNS problems never block a registrant | Fail closed |
| Reminders on a queue, cancelled on payment | No reminder after someone pays | Cron scans |
