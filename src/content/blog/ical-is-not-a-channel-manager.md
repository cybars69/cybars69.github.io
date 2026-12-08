---
title: "iCal is not a channel manager"
description: "An audit of a stays marketplace against what an online travel agency needs, and the availability, rates and inventory model behind it."
date: 2026-03-25
tags: [Marketplaces, Data modelling, Booking systems, Audits]
---

When I built a stays marketplace for a remote valley in Kashmir, hosts needed a way to keep availability in sync with the calendars they already used. iCal feeds were the quick answer and they do work. But an audit I ran against "what a proper online travel agency (OTA) needs" made the limits very clear, and the gap list doubles as a map of the domain.

## What the platform did well

It had around 150 endpoints across six domains: auth, customer, merchant, admin, one webhook and one iCal feed. The audit rated all three sides strong: supply (properties, room types, rate plans, availability, cancellation policy), demand (search, quotes, bookings, payments) and operations (approvals, refunds, payouts, disputes, audit logs). Availability was **block-based**, at property, room-type and room-number scope.

<h2 id="what-ical-actually-carries">What iCal carries</h2>

An iCal feed is a list of busy time ranges. It tells another system *when a room is taken*. It does not carry:

- **prices** or rate plans,
- **restrictions** of any kind,
- **modifications** to an existing reservation, or
- a way to **reconcile** what each side thinks happened.

That makes it fine for "don't double-book this room across two calendars" and useless for distribution, where a partner needs to know prices and rules per night, and needs to be told when they change.

## ARI: availability, rates, inventory

Channel managers exchange **ARI** (availability, rates and inventory) with per-night data. The audit's biggest finding was that the restriction layer was missing entirely. The terms:

| Restriction | Meaning |
|---|---|
| **CTA** (closed to arrival) | Guests can stay *through* this night but cannot *arrive* on it |
| **CTD** (closed to departure) | The mirror image, for the last night |
| **Stop-sell** | Not bookable at all, without changing the underlying availability count |
| **Min / max length of stay** | Bounds on the number of nights, per arrival date |
| **Release period** | A cut-off: no bookings within N days of arrival |
| **Per-channel overrides** | Different rules and prices for different distribution partners |
| **Derived rates** | A rate defined as an adjustment on another (for example breakfast-included is base plus a fixed amount) |

A sketch of where they live in a data model, keyed by room type and date rather than stored on the booking:

```sql
CREATE TABLE ari_restrictions (
  room_type_id  uuid NOT NULL,
  night         date NOT NULL,
  channel_id    uuid,            -- NULL = applies to all channels
  stop_sell     boolean NOT NULL DEFAULT false,
  closed_to_arrival    boolean NOT NULL DEFAULT false,
  closed_to_departure  boolean NOT NULL DEFAULT false,
  min_los       smallint,
  max_los       smallint,
  release_days  smallint,
  PRIMARY KEY (room_type_id, night, channel_id)
);
```

Restrictions are **per night and per channel**, and the booking engine evaluates them at quote time as well as at confirmation. Bulk *delta* pushes (only what changed) then keep partners current without resending the calendar.

## The booking lifecycle had holes too

The core flow was quote, payment, confirmation. An OTA also needs:

- **amendments** (change dates or guests),
- **partial cancellation**,
- **no-show** and **early departure or extension** handling,
- **invoices and receipts** (there was no endpoint to download one),
- and **reconciliation artefacts** for merchants.

These are ordinary events in the middle of a guest's stay.

## Other gaps the audit named

The platform had no dynamic or demand-based pricing (rules were static), no documented overbooking protection, no consistent error codes or rate limiting on the API, and no way for customers to write reviews (only merchant moderation). It assumed a single currency, and the reports page was a stub. Listing the gaps next to the strengths kept the conversation about launch scope honest.

## What I took from it

Audit against the domain's lifecycle, not against your own feature list. The audit's most valuable line was a percentage, and it was not flattering.
