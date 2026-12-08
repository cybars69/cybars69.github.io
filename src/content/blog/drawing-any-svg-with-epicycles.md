---
title: "Drawing any SVG with epicycles"
description: "A tool that turns a logo or symbol into a video of rotating circles drawing it, and spends time only where the drawing visibly changes."
date: 2026-10-17
tags: [Math, Python, Animation, Fourier, Side project]
---

A short video went past of a logo being drawn by a chain of rotating circles, each one spinning on the end of the last, the pen at the tip tracing the shape more precisely as circles were added. I wanted to make these for our brand, and for any symbol. A rough version worked within the hour. The formats that made it worth watching came over the next four days.

## From SVG to something one pen can trace

One pen can only trace a single closed curve, and an SVG is made of paths with subpaths, overlaps and holes. The loader:
- samples every subpath evenly by length, flipping SVG's y-down coordinates;
- merges overlapping pieces into solid shapes under SVG's own nonzero fill rule;
- drops specks under 1% of the total area;
- **opens every hole with a hairline slit to the outside**, so the inside of an O or a 9 becomes part of one loop that a single pen can trace.

Each separate shape becomes its own evenly sampled closed loop, with its own circle chain.

## Two real series instead of one complex one

The classic approach treats the curve as one complex function and draws one chain of circles. Here x(t) and y(t) each get a **real Fourier series** from an `rfft` of the samples, one circle per term:

```text
f(t) = offset + Σ amps[k] · cos(k·t + phases[k])
```

That gives two chains, one driving horizontal motion and one vertical, which reads well on a portrait phone screen. Truncating to the first *n* harmonics shows the approximation improving.

## Not wasting the viewer's time

The first mode showed rounds at 1, 3, 7, 15, 31, 63 and 127 harmonics. "No skip" mode plays every *n* in sequence, one per second, which holds attention better, but after about 50 harmonics most rounds look identical. So a round is skipped when its drawing differs from the last one shown by less than a threshold, measured as **1 − IoU** of the filled shapes. The video only spends time where something visibly changes.

## Grow: pacing by how much a circle matters

The final format computes the full transform once, then fades the circles in **one harmonic at a time**, while the complete shape morphs from a dot into the target. Each harmonic's ramp time grows with how much it visibly changes the shape (the square root of that change, capped at 2.5 seconds). The first circles take seconds; the long tail of tiny ones takes a few frames each. A continuous log-scale error graph runs along the bottom, so you can watch the approximation converge, placed with enough room that it never crowds the drawing.

Small touches made the output usable without editing:
- the accent colour is picked from the SVG's own primary colours;
- there's optional sound;
- videos are numbered and logged in a CSV;
- output works in portrait, landscape and square.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-13 | Breakdown of the reference video, and an estimate. Scaffold: SVG → samples → Fourier series → manim scene. |
| 2026-10-13 | Colour picked from the SVG itself; better source SVGs for π, ν and Ω. |
| 2026-10-13 | "No skip" mode: every harmonic count in sequence, with near-identical frames skipped. |
| 2026-10-17 | "Grow" mode: the whole transform computed up front, circles faded in one harmonic at a time, with a log-error graph. |
