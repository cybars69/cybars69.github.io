---
title: "Airline pricing data pipelines"
blurb: "Backend work for an airline pricing and revenue-management SaaS: a batch job turned into a Lambda fleet, a 7-million-row job taken from 10 GB to 800 MB, and 500K rows a day ingested without throttling."
era: recent
order: 12
year: 2025
image: /images/projects/airline-pricing-pipelines.png
alt: "Diagram: BigQuery results streamed through generators and fanned out across Lambda workers, with SQS dead-letter queues and shared configuration in Redis"
tags: [Python, AWS Lambda, SQS, BigQuery, DynamoDB, Redis]
kind: "Full-time role · Airnguru"
featured: false
---

Contract backend development at Airnguru, an airline pricing and revenue-management SaaS (April 2024 – June 2025). The work was in the data paths underneath the product, where volumes had outgrown the code written for them.

## A batch job becomes a fleet

A monolithic batch step became distributed AWS Lambda workers with SQS dead-letter queues and automatic retries: about 170 seconds down to about 40, with a 99.9% pipeline success rate. The work earned the company's Passion for Excellence award in February 2025.

## Built for 3,000 rows, fed 7 million

A post-processing job designed for about 3,000 rows was receiving about 7 million and held them all in an in-memory dictionary, with an 800 MB configuration copied into every thread. Generators over chunked BigQuery queries, fan-out across Lambdas where one invocation wasn't enough, and a shared configuration in Redis took peak memory from about 10 GB to about 800 MB.

## 500K rows a day

An ingestion path writing 500K+ rows a day to DynamoDB stopped tripping write throttling: per-source validation with error thresholds, an explicit rule for duplicate keys, and backpressure. Downstream, 500K+ duplicate rows were removed from Aurora, and idempotent writes plus composite indexes cut query latency by about 45%.

## Stack

Python, AWS Lambda, SQS, BigQuery, DynamoDB, Aurora, Redis, CloudFormation, CloudWatch.

## Deep dives

- [Built for 3,000 rows, fed 7 million](/blog/ten-gigabytes-to-eight-hundred-megabytes/): 10 GB to 800 MB, and ingestion without throttling.
