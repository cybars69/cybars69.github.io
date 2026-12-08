---
title: "Handing a call from AI to a human, across many contact-center platforms"
description: "Middleware between an AI agent-assist platform and contact-center platforms, so the human agent sees everything the customer already told the AI."
date: 2024-04-01
tags: [Integrations, FastAPI, Express, Redis, Salesforce, Amazon Connect, Reliability]
---

At an enterprise conversational-AI company, our product sat inside other companies' contact centers. An AI agent talks to the customer first. When it escalates, a human agent on the customer's contact-center platform takes over, with streaming transcription and suggested answers on screen. Every enterprise customer ran a different platform: Salesforce, Amazon Connect, Genesys, Talkdesk, NICE CXone. Each had its own data shapes, authentication and failure modes.

Two of us built the middleware that made them all look the same. My teammate owned the Genesys pieces; the rest was mine. It ran for every active enterprise customer.

## One model that carries the whole call

Each platform got an adapter that translated its proprietary format into one internal model. The model held everything about an active interaction: the contact, the interaction itself, the agent's state, the transcript, **and the conversation between the customer and the AI before escalation**.

So when the AI hands a customer to a person, the agent sees what has already been said, what the AI tried and why it escalated. The customer doesn't start again, whichever platform the agent happens to work in.

## The hardest integration

The hardest was **Salesforce running with Amazon Connect's agent softphone (CCP)**. Salesforce development was new to me, and I learned its conventions while building on it. Meanwhile the Amazon Connect side carried the call's audio as it happened, which is where the streaming transcription work came from: the call audio, the agent's screen inside Salesforce and our platform all had to agree on one active interaction.

## Assume the upstream is down

Third-party contact-center APIs fail, throttle and time out. Every outbound call went through:

- **exponential backoff** for retries, so a struggling upstream isn't hammered;
- **circuit breakers**, so a failing platform is cut off quickly instead of tying up workers and spreading the outage to every other customer.

## A cache whose lifetime is the call

Redis held the hot state of each active interaction: contact, interaction, agent state and transcript. Every screen refresh and every event during a call read from it instead of the database, which cut database load by about 70% and made API responses about 3× faster.

Invalidation followed the domain rather than a clock. **A call drop invalidates all of it.** Cached call state has no meaning once the call has ended, and tying its lifetime to the call's lifetime removed the usual question of how stale is acceptable.

## Shipping safely

Access was role-based on JWTs, with TLS everywhere. A GitHub Actions pipeline deployed Docker workloads through CloudFormation blue-green deployments, with automatic rollback when tests failed. I was also on the weekend rotation monitoring customer integrations.

## Timeline

| Date | What happened |
|---|---|
| 2023-06 | Joined; started on the integration middleware. |
| 2023-06 → 2024-04 | Adapters per platform in FastAPI and Express (TypeScript), scoped directly with enterprise customers. |
| 2023-12 | The streaming transcription pipeline on Amazon Connect: [from 10 s to under 1 s](/blog/transcription-latency-from-ten-seconds-to-under-one/). |
| 2023-06 → 2024-04 | Circuit breakers and backoff, a Redis cache, blue-green deployments with automatic rollback. |
