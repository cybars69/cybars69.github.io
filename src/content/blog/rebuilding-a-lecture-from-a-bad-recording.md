---
title: "Rebuilding a 106-minute lecture from a bad recording and the original slides"
description: "Matching recorded frames to PPTX slides, replaying animation steps from the deck's XML, keeping the instructor's drawings, and a QA report that measures sync, loudness and flicker instead of eyeballing them."
date: 2026-10-26
tags: [Video, Computer vision, Python, Automation, AI agents]
---

We ran an applied machine-learning course with a university instructor, as the technology partner. Sessions were taught over a video call, and the recordings were what video calls produce: a soft, compressed screen share, a postage-stamp webcam, uneven audio. The deck itself existed as a crisp PPTX. So I had an agent rebuild the lecture: the same timing, the same narration and the same reveals, with every slide as sharp as the source file wherever that was honest.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-17 | Course notebooks reworked to load data from a Hugging Face dataset instead of the local filesystem; branded headers that render properly in Colab. |
| 2026-10-26 | A written brief for the rebuild: analyse, rebuild slide states, drawings, picture-in-picture, audio, compose, QA. |
| 2026-10-26 | A 90-second test render covering a slide change, a reveal and a drawing, approved before the full render. |
| 2026-10-26 | Full render: 1 h 46 min, 1080p, with a timeline file, chapter list and QA report. |

## What happened

### The brief came first

Before any code, I wrote the job down as a brief the agent could execute and be held to. The recording is the reference for **timing and behaviour**; the PPTX is the reference for **pixels**. Ground rules:
- don't invent content the instructor didn't present;
- list anything not in the deck (on-screen demos, other windows) before deciding what to do with it;
- propose trims, but never make them silently;
- show a short test render before the full one.

### Which slide is on screen, and when

Frames are sampled from the screen-share region at a dense interval. Every PPTX slide is rendered to an image. Each frame is matched to its slide by **perceptual hashing plus OCR text similarity**: hashing alone confuses slides with the same layout, and OCR alone struggles with diagrams. The output is a timeline: output time → source time → slide → animation step → what's shown. For this session it has about 380 rows.

### Replaying animations from the deck's XML

Slides reveal content step by step. The deck's animation sequence lives in the PPTX XML (`p:timing`). For each step, a cumulative image is rendered with the not-yet-revealed shapes hidden. Reveal times are detected in the recording, cross-checked against the XML, and **where the instructor did something different from the deck, the recording wins** and the difference is noted.

### What we kept from the recording

The plan was to redraw the instructor's pen strokes as smooth vectors on the 4K slides. In practice, a slide being drawn on is the instructor teaching, and faithfully replaying jittery strokes in a new style risks putting words in their mouth. So the final rule was simpler and more honest:

| Segment | Shown as |
|---|---|
| Clean slide (118 spans) | 4K render from the PPTX, with its fade-and-rise reveals replayed |
| Slide with drawing (136 spans) | The recorded screen, as taught |
| Not in the deck: a Colab demo, a zoom, call-window flashes (17 spans) | The recorded screen |

The instructor's webcam sits **beside** the slide area, never over it, so it can't hide content. It fades out when they leave the call.

### Measured QA, not vibes

The QA report checks what a viewer would notice:
- **Audio/video sync** is measured by cross-correlating the narration against the recording at eight points across the 106 minutes. The worst offset was 31 ms, against a 250 ms limit.
- **Loudness:** −16.0 LUFS integrated, −1.4 dBTP true peak.
- **Black frames:** only the intro fade.
- **Flicker:** 48 drawing spans, none separated by gaps under a second. Every view change is a 250 ms crossfade or the deck's own 500 ms entrance; there are no hard cuts.
- **Render seams:** checked at the four chunk boundaries.
- **Side-by-side frames** of recording against rebuild at ten timestamps.
- **Trims:** none.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Write the brief before building | The agent works to explicit rules and deliverables | Iterating by feel |
| Recording for timing, PPTX for pixels | Each source is authoritative for one thing | Upscaling the recording |
| Hash plus OCR for slide matching | Each covers the other's blind spot | Either alone |
| Keep drawn-on slides as recorded | Faithful to what was taught | Re-synthesising strokes |
| Approve a test render first | Cheap to catch systematic errors | Rendering 106 minutes blind |
| QA as measurements | Sync and loudness are numbers | Watching it once |
