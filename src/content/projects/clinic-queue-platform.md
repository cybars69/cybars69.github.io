---
title: "Clinic queue platform"
blurb: "Waiting-room TVs, a reception desk, online bookings and silently printed token slips for many clinics, on one Worker with a Durable Object per clinic. Built in four days, then white-labelled."
era: recent
order: 9
year: 2026
image: /images/projects/clinic-queue-platform.png
alt: "Diagram: reception and online bookings feeding a per-clinic Durable Object that pushes to waiting-room TVs over hibernating WebSockets and prints token slips"
tags: [Cloudflare Workers, Durable Objects, WebSockets, MCP, Printing]
kind: "Studio work · anonymized"
featured: true
---

A skincare clinic we already ran the website and ads for wanted a token system: a slip at reception, a number on the waiting-room TV, a call to a room, and a TV that doubles as an advertising screen. We built it once, white-labelled it, and had it running for the first clinic in four days.

## A connection open all day, almost free

TVs and reception need updates the instant a token is called, all day. Each clinic gets **one Durable Object** holding its queue in SQLite, with screens connected over WebSockets using the hibernation API: idle sockets aren't billed, pings are answered without waking the object, and check-in, numbering and call order can't race because they all happen in one place.

## Who's next, in one function

With online bookings from the clinic's CRM, every service has two queues. One function decides the order: arrived bookings that are due, then walk-ins, then early bookings, so rooms never sit idle. Visit events go back to the CRM, and wait estimates come out.

## Printing without a dialog

Token slips are HTML designs printed silently by a small local print app with a tray icon, for macOS and Windows. Rendering inside the web app was rejected because it would mean bundling Chromium, about 150 MB.

## Screens designed by agents

An MCP server lets an AI assistant design TV screens and slips against the platform's display API, and set up the CRM integration, while a person still decides what gets published.

## Stack

TypeScript, Cloudflare Workers, Durable Objects (SQLite, hibernating WebSockets), D1, R2, MCP, a desktop print app.

## Deep dives

- [A clinic queue platform in four days](/blog/a-clinic-queue-platform-in-four-days/): Durable Objects, hibernating sockets and a silent printer.
