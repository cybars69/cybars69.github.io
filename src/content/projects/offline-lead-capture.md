---
title: "Offline event lead capture"
blurb: "An iPad app for event booths with no internet. Every lead is encrypted before it touches storage, kept until the server confirms it, and synced when the connection comes back."
era: recent
order: 4
year: 2026
image: /images/projects/offline-lead-capture.png
alt: "Diagram: booth iPad to encryption to on-device storage to sync to export, with a form builder"
tags: [React, PWA, IndexedDB, FastAPI, PostgreSQL]
kind: "Full-time role · Gruve, at Bio-Rad"
---

Event booths often have no usable internet. This app is built for that.

## Offline is the normal case

The app is a PWA that works fully without a connection. Opening it, filling in a form and saving a lead all happen on the iPad, so a busy booth never waits for a network. The server only matters later, when there's a connection to reach it.

## What happens to a lead

```text
Visitor taps Submit
  → the lead gets a unique ID, on the iPad
  → it's encrypted with the public key
  → the encrypted copy is saved to IndexedDB
        … minutes or hours offline …
  → connection returns, or staff tap Sync
  → the encrypted copy goes to the server
  → the server saves it and confirms
  → the iPad deletes its copy
```

## Encrypted before it's saved

Any device at an event could be left on a counter or picked up by the wrong person, and this one collects other people's contact details. So a lead is encrypted as soon as it's submitted, **before** it's stored and before it's sent.

It uses a key pair. The iPad only has the public key, which can lock a lead but can't unlock one. In practice:

- **On the iPad**, storage holds only encrypted leads. Someone who opens it up can't read them, and neither can the app that wrote them.
- **On the way to the server**, a lead is already encrypted before the connection adds its own protection.

## Sync that can fail halfway

Event Wi-Fi doesn't just go down. It comes back for ten seconds, accepts half a request and leaves again. Sync is built for that:

- **Two ways to start.** It runs when the connection returns, and staff can tap Sync before they pack up.
- **Nothing is deleted on hope.** A lead stays on the iPad until the server confirms it was saved. If the connection drops first, the lead is still there for the next attempt.
- **Sending twice is harmless.** If the server saved a lead but its reply got lost, the iPad sends it again. The ID was made on the iPad, so the server recognises the repeat and doesn't create a duplicate.
- **Nothing stays behind.** Once a lead is confirmed, its copy on the iPad is deleted.
- **Staff can see where they stand.** The app shows how many leads are still waiting, so nobody has to guess whether it's safe to put the iPad away.

## Forms without a developer

Every event asks different questions. The marketing team builds each event's form and exports the leads afterwards.

## Visitors fill it in themselves

Visitors type their own details into a proper form so nothing gets misheard or retyped.

It's in production.
