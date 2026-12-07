---
title: "Encrypted HLS on one Worker: queue, ffmpeg container, session-bound segments"
description: "Members upload video and audio; a queue feeds an ffmpeg container that writes CMAF HLS to R2; every playlist, key and segment URL is signed for the viewer's own session."
date: 2026-10-24
tags: [Video, HLS, Cloudflare Workers, Cloudflare Containers, Security]
---

A members-only content platform needed video and audio that play like YouTube (start fast, adapt to the connection, resume where you left off), where a copied link is useless to anyone else. I built it in about a day and a half on one Cloudflare Worker, with an ffmpeg container behind a queue.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-24 | The rich-text editor gets audio and video embeds; uploads go to R2 in 10 MB parts. |
| 2026-10-24 | Question: why transcode at all? Answer: bitrate. A capped constant-quality ladder is added. |
| 2026-10-24 | Playback downloaded whole files. Switched to HLS with adaptive bitrate, loading a few segments ahead. |
| 2026-10-24 | "Can we make it more tamper-proof?" AES-128 segments and session-bound tokens. Same-device resume. |
| 2026-10-24 | Bug: opening the embed settings dialog sent every embed back to "processing". Found and fixed in the editor. |
| 2026-10-25 | Committed and pushed. |

## What happened

### Why transcode at all

The first question was a fair one: why not serve the file as uploaded? Because a phone records 1080p at around 35 Mbit/s, and most viewers can't stream that. So the pipeline re-encodes everything once into a standard ladder:

| Rung | Video cap | Audio |
|---|---|---|
| 1080p | 5000 kbps | 128 kbps |
| 720p | 2800 kbps | 128 kbps |
| 480p | 1400 kbps | 96 kbps |
| 360p | 800 kbps | 96 kbps |

Video is encoded at constant quality (CRF 23), and the bitrate is only a **cap**. A talking head comes out well under it, and busy footage hits it. Rungs taller than the source are skipped. Audio-only uploads get a 64 and a 128 kbps ladder.

### The pipeline

```text
Browser ──► /api/uploads (10 MB parts) ──► R2 originals/<id>/
                     │
       video/audio ──► Queue ──► the same Worker's queue handler ──► Container (ffmpeg)
                                                                       │ writes R2 hls/<id>/…
                     /api/internal/transcode ◄── callback (bearer secret) ◄┘
```

There's one Worker for everything: public pages, the member area, the admin console, the API, the queue consumer and the container class. Locally, containers are off and a small script runs the same ffmpeg module in watch mode, so development needs no Docker. Both paths import one `transcode.mjs`, so they produce identical output.

Segments are 6-second **fragmented MP4 (CMAF)**, not MPEG-TS: less overhead per segment, and the only container Video.js's own HLS engine plays. Keyframes are forced every 6 seconds with scene-cut detection off, so every rung's segments line up and the player can switch quality at any boundary.

### Playing it like a streaming site

The first player downloaded whole files. With HLS, the browser fetches the master playlist, picks a rung for the current bandwidth, and buffers only a few segments ahead. Video.js runs over hls.js. A position saved per device in `localStorage` lets someone come back hours later and continue where they stopped. That was the requirement, and same-device was enough.

### Making a copied link useless

Two protections, chosen out of a longer list:

1. **Encrypted segments.** ffmpeg can only encrypt HLS for MPEG-TS, so the container encrypts every fMP4 segment and init segment itself, with AES-128-CBC, and adds the key tag to each variant playlist. The key is never written next to the files. It goes to D1, and the Worker serves it only to an authorised viewer. The files in R2 are unplayable on their own.
2. **Session-bound tokens.** The master playlist is the only request that checks the full session and the viewer's permissions. Every URI it returns (variant playlists, the key, the segments) gets a short-lived HMAC token appended. The token is bound to the viewer's session cookie, which segment requests read straight from the cookie, so the thousands of segment requests never hit the session store. A link copied into another browser, or shared with another member, fails.

### The dialog that reset every embed

Each video and audio embed got a settings dialog for a description and a thumbnail. These feed captions, the poster, and the `VideoObject`/`AudioObject` structured data. Opening it made every embed flicker back to "processing", and the dialog never appeared.

The cause was accessibility code. A modal marks everything outside itself `aria-hidden`. That attribute change landed inside the ProseMirror editor, ProseMirror treated it as a DOM mutation and redrew its paragraphs, every embed was recreated with fresh state, and recreating the embed closed the dialog. The fix was `aria-live="off"` on the editor root, so the modal's `aria-hidden` pass stops at the editor instead of walking into its content.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Transcode once to a capped CRF ladder | Predictable bandwidth; quality matched to the content | Serving uploads as-is; a fixed bitrate per rung |
| A container behind a queue | ffmpeg needs more than a Worker; the queue absorbs bursts | Cloudflare Stream; transcoding in the browser |
| CMAF segments | Less overhead; Video.js support | MPEG-TS |
| Encrypt in our own code | ffmpeg only encrypts TS | No encryption |
| Tokens bound to the session cookie | Copied links fail; no session lookup per segment | Long-lived signed URLs |
| Local stand-in script for ffmpeg | No Docker in development, same code | Running the container locally |
