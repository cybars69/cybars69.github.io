---
title: "Agent-assist for contact centers"
blurb: "Streaming call transcription and AI-to-human handoff for enterprise contact centers: a streaming pipeline cut from about 10 seconds to under 1, and middleware that made five platforms look like one."
era: recent
order: 7
year: 2023
image: /images/projects/agent-assist-contact-centers.png
alt: "Diagram: call audio through a media stream, a Lambda consumer and speech recognition to the agent's screen, with adapters for Salesforce, Amazon Connect, Talkdesk and NICE CXone"
tags: [AWS Lambda, Amazon Connect, Kinesis Video Streams, FastAPI, Express, Redis]
kind: "Full-time role · Kore.ai"
featured: true
---

My first full-time role, at Kore.ai (June 2023 – April 2024). The product sat inside enterprise contact centers: an AI agent talks to the customer first, and when it escalates, a human agent takes over with a running transcript and suggested answers on screen.

## 10 seconds to under 1

Transcripts reached the agent about 10 seconds behind the speech, on a pipeline the cloud provider's own team had designed and called the best possible. Six months into the job, I owned the fix end to end.

Swapping the transcription provider didn't help, and neither did re-architecting around it. The cause was upstream of both: transcription started only when both participants had joined, 10–15 seconds into the call, and the consumer then read the recording from its start at playback speed, so it never caught up. Reading from the latest point of the stream, with backpressure and a WebSocket session per call, brought end of speech to agent screen under one second.

## One model for every platform

A team of two built the integration middleware; my teammate owned Genesys, and the rest was mine. Each platform (Salesforce, Amazon Connect, Talkdesk, NICE CXone) got an adapter into one internal model holding the contact, interaction, agent state, transcript and the AI's conversation before escalation, so the human never starts from zero.

- Backoff and circuit breakers on every upstream call.
- A Redis cache whose lifetime is the call: a dropped call invalidates it. Database load fell about 70% and responses got about 3× faster.
- Blue-green deployments through CloudFormation, with automatic rollback.

The Shining Start and Spotlight awards came during this role.

## Stack

AWS Lambda, Amazon Connect, Kinesis Video Streams, WebSockets, Node.js, TypeScript, Express, Python, FastAPI, Redis, CloudFormation, GitHub Actions.

## Deep dives

- [Call transcription from 10 seconds to under 1](/blog/transcription-latency-from-ten-seconds-to-under-one/): why the lag was in where the consumer started reading.
- [One middleware, many contact-center platforms](/blog/one-middleware-four-contact-centers/): carrying the whole call across the AI-to-human handoff.
