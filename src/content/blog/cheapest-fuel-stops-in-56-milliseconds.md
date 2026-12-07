---
title: "Cheapest fuel stops on a 1,000-mile route: from Dijkstra to a NumPy DP in 56 ms"
description: "A take-home assessment: plan a US road trip with partial fill-ups at the cheapest stations. Three benchmarked versions, and why the last 1.8 seconds belong to someone else's API."
date: 2026-06-13
tags: [Algorithms, Python, NumPy, Performance, Django]
---

A take-home assessment asked for an API that takes two US locations and returns the route, the optimal fuel stops, and the total fuel cost. The vehicle has a 500-mile range at 10 MPG, fuel prices come from a CSV of a few thousand truck stops, and external API calls should be kept to a minimum. Getting a correct answer took a day. Making it fast took three measured versions.

## Timeline

| Date | What happened |
|---|---|
| 2026-06-12 | v1: Django API, React and Leaflet map, a weighted Dijkstra over (station, fuel level) states. 5.75 s per request. |
| 2026-06-12 | v2: parallel geocoding and a NumPy forward DP replacing Dijkstra. 3.56 s. |
| 2026-06-12 | v3: a geocode cache and an in-memory vectorised station index. 1.79 s. |
| 2026-06-13 | Offline GeoNames geocoding for the stations: zero API calls for about 95% of them. |

## What happened

### The problem

Partial fills matter: the optimal plan often buys just enough at an expensive station to reach a cheap one. That makes it a shortest-path problem over **(station, fuel in tank)** states, not just over stations. The request spends exactly three external calls: two geocodes and one directions call. Everything else is local.

### v1: correct, slow

Stations were pre-geocoded into SQLite. Per request: geocode both ends one after the other, fetch the route, find stations in a corridor along it with a spatial query plus a Python loop, and run a heap-based Dijkstra over discretised fuel levels. 5.75 seconds on a warm run, Chicago → Denver.

### v2: −38%

- **Geocode both ends in parallel** on two threads, saving about 0.5 s.
- **Replace Dijkstra with a forward DP in NumPy.** Stations along the route are already ordered by distance, so there's no need for a priority queue. Process stations in order, and for each one compute every (buy amount × next station) transition as a **broadcast matrix operation**. The optimiser went from about 2 s to **56 ms**, roughly 35× faster.

### v3: −69% overall

- **A geocode cache** in SQLite: repeated addresses resolve in under a millisecond instead of about a second.
- **Station corridor search in memory.** All geocoded stations load as NumPy arrays at startup, and "which stations are near this route?" becomes one N×M projection of stations onto route segments. It dropped from about 800 ms to about 70 ms.

| Version | Average (5 warm runs) | vs v1 |
|---|---|---|
| v1 | 5.748 s | — |
| v2 | 3.559 s | −38% |
| v3 | 1.792 s | −69% |

### The floor is the network

On a warm request, the directions call (~1.8 s) is now nearly the entire cost. It's a round trip to an external API, so it can only be reduced by caching route geometry, which the brief didn't justify. I wrote that ceiling down in the benchmark notes rather than pretending it was solved.

### Geocoding thousands of stations for free

The free geocoder rate-limits hard, and pre-geocoding several thousand stations took days of cached runs. The fix was **GeoNames** as the default backend: a one-time 17 MB download, fully offline, covering about 95% of the stations' cities. The online geocoder remains a fallback for the tail.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| States are (station, fuel level) | Partial fills are where the savings are | Full tank at every stop |
| Forward DP over ordered stations | Order along the route makes a priority queue unnecessary | Dijkstra with a heap |
| Vectorise transitions with broadcasting | 35× faster than Python loops | Pure-Python DP |
| Stations in memory as arrays | Corridor search in ~70 ms | Spatial SQL per request |
| Offline geocoding for stations | No rate limits, no per-call cost | Geocoding every station online |
| Measure each version on the same route | Claims are comparable | Optimising by feel |
