---
title: "Built for 3,000 rows, fed 7 million: 10 GB to 800 MB, and 500K rows a day without throttling"
description: "At an airline pricing SaaS, a post-processing job designed for a few thousand rows received seven million and held them all in a dictionary. Generators over chunked BigQuery queries, shared config in Redis, and an ingestion path that stopped tripping DynamoDB."
date: 2025-05-15
tags: [Python, BigQuery, AWS Lambda, DynamoDB, Redis, Performance, Data pipelines]
---

In spring 2025, at an airline pricing and revenue-management SaaS, two data problems landed on me in the same few months. Both had the same root: code that was correct for the data it was designed for, meeting data three orders of magnitude bigger.

## Timeline

| Date | What happened |
|---|---|
| 2025-03 → 05 | A post-processing job built for ~3,000 rows receives ~7 million and needs about 10 GB per run. |
| 2025-03 → 05 | Rebuilt around generators and chunked BigQuery queries; shared configuration moved to Redis. Peak memory about 800 MB. |
| 2025-03 → 05 | Ingestion of 500K+ rows a day stops tripping DynamoDB throttling; 500K+ duplicate rows cleaned out of Aurora. |

## What happened

### 3,000 rows by design, 7 million in practice

A post-processing step read results from BigQuery and transformed them. Each row had five key columns and two value columns. The job had been built for about **3,000 rows**. It was now receiving about **7 million**.

The code loaded everything into an in-memory key-value dictionary keyed on those five columns, then worked on the dictionary. For 3,000 rows that's nothing. For 7 million it was about 10 GB per run, and the job ran multi-threaded, so concurrent runs multiplied it.

Finding the problem didn't need a profiler. The incoming data size and a dictionary holding all of it explained the number on sight.

### Streaming instead of holding

- **Generators over plain BigQuery queries.** Results were processed as they arrived, row by row, instead of being materialised first. Memory became proportional to the working set, not the dataset.
- **Chunking across Lambdas when needed.** When one invocation's share was still too big, the query was split into chunks and fanned out across Lambda invocations, each streaming its own chunk.
- **Gzip on API responses**, which cut network usage by about 95%.

### The configuration that every thread copied

The second multiplier was configuration. Each thread loaded its own copy of a large configuration, about **800 MB per thread**. Concurrency multiplied memory before any data was processed.

The configuration moved into **Redis**, about 2 GB in total, shared by every thread and every run, and read from there instead of being copied per thread.

Together, peak memory went from about 10 GB to about 800 MB, roughly 92% lower.

### 500K rows a day without throttling

A separate ingestion path took in 500K+ rows a day from multiple sources and wrote them to DynamoDB, which throttled writes at peak load.

- **Per-source validation schemas** with configurable error thresholds. A source over its threshold was rejected as a whole, never half-ingested.
- **Clashing keys.** A clash was two rows with identical values in all five key columns. The rule was explicit: **the later row overwrites the earlier one**.
- **Backpressure and batching** kept write rates under the table's capacity during spikes, instead of retrying into throttling.

Downstream in Aurora, 500K+ duplicate rows had already accumulated. They were removed, and composite indexes plus **idempotent write patterns** stopped new ones and cut query latency by about 45%.

### What I took from it

- Every data structure has a size it was designed for. Write it down, and check it when the input changes.
- Memory problems under concurrency are usually per-thread copies of something that could be shared.
- Decide what a duplicate key means, and make the rule explicit.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Generators over the query results | Memory follows the working set, not the dataset | Bigger instances |
| Chunk queries across Lambdas | Each invocation streams a bounded slice | One invocation for everything |
| Shared configuration in Redis | Concurrency no longer multiplies memory | 800 MB copied per thread |
| Later row overwrites on a key clash | Deterministic, documented behaviour | Rejecting or merging duplicates |
| Reject whole sources over threshold | No half-ingested files | Row-by-row best effort |
| Idempotent writes | Duplicates can't reappear | Periodic cleanup |
