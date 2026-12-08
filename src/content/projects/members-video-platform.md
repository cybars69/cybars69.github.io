---
title: "Members video platform"
blurb: "A members-first content platform on one Worker: public site, member area, admin console and API, with uploads transcoded by an ffmpeg container into encrypted HLS that a copied link can't play."
era: recent
order: 11
year: 2026
image: /images/projects/members-video-platform.png
alt: "Diagram: uploads to R2, a queue, an ffmpeg container writing encrypted HLS, and session-bound segment tokens on playback"
tags: [Cloudflare Workers, Containers, Queues, R2, HLS, Astro]
kind: "Client work · anonymized"
featured: false
---

A members-first content platform: articles, audio and video for paying members, with an admin console to publish them. One Worker serves the public pages, the member area, the console, the API, the queue consumer and the container class. It started on Next.js on Workers, felt slow even locally, and was rebuilt on Astro with one rule: anything for viewing is server-rendered, anything for controls or admin is client-rendered.

## Upload, queue, transcode

Uploads go to R2 in 10 MB parts. Audio and video are queued, and the same Worker's queue handler starts an ffmpeg container that writes an HLS ladder back to R2 and calls back when it's done. Segments are 6-second fragmented MP4 with forced keyframes, so every rung switches cleanly.

## A copied link plays nothing

- **Encrypted segments.** ffmpeg only encrypts HLS for MPEG-TS, so the container encrypts every fMP4 segment itself, with AES-128, and writes the key tag into each playlist.
- **Session-bound tokens.** Only the master playlist checks the full session and permissions. Every URI it returns (variant playlists, the key, the segments) carries a short-lived HMAC token tied to that session.

## What it saves

At list prices, I estimate delivery costs 99% less per hour watched than a managed video service, because R2 doesn't charge for egress. That leaves out storage and encoding. The 1080p rung is capped at about 5 Mbit/s, roughly 85% below a typical phone original.

## Stack

TypeScript, Cloudflare Workers, Astro, Hono, React, D1, Better Auth, R2, Queues, Containers, ffmpeg, Video.js.

## Deep dives

- [Encrypted HLS video on one Worker](/blog/encrypted-hls-on-one-worker/): the pipeline, the player, and what a copied link gets you.
- [From Next.js to Astro in a day](/blog/next-to-astro-on-one-worker/): the rendering rule behind the rebuild.
