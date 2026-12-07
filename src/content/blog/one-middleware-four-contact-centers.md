---
title: "One middleware, many contact-center platforms: handing a call from AI to a human without losing anything"
description: "Middleware between an AI agent-assist platform and Salesforce, Amazon Connect, Talkdesk and NICE CXone: one internal model that carries the whole call, including the AI's conversation before escalation, plus a cache that a dropped call clears."
date: 2024-04-01
tags: [Integrations, FastAPI, Express, Redis, Salesforce, Amazon Connect, Reliability]
---

At an enterprise conversational-AI company, our product sat inside other companies' contact centers. An AI agent talks to the customer first. When it escalates, a human agent on the customer's contact-center platform takes over, with streaming transcription and suggested answers on screen. Every enterprise customer ran a different platform: Salesforce, Amazon Connect, Genesys, Talkdesk, NICE CXone. Each had its own data shapes, authentication and failure modes.

The middleware that made them all look like one thing was built by a team of two. My teammate owned the Genesys pieces; the rest was mine. It ran for every active enterprise customer.

## Timeline

| Date | What happened |
|---|---|
| 2023-06 | Joined; started on the integration middleware. |
| 2023-06 → 2024-04 | Adapters per platform in FastAPI and Express (TypeScript), scoped directly with enterprise customers. |
| 2023-12 | The streaming transcription pipeline on Amazon Connect: [from 10 s to under 1 s](/blog/transcription-latency-from-ten-seconds-to-under-one/). |
| 2023-06 → 2024-04 | Circuit breakers and backoff, a Redis cache, blue-green deployments with automatic rollback. |

## What happened

### One model that carries the whole call

Each platform got an adapter that translated its proprietary format into one internal model. The model held everything about an active interaction: the contact, the interaction itself, the agent's state, the transcript, **and the conversation between the customer and the AI before escalation**.

That last part is what made escalation work. When the AI hands a customer to a person, the agent sees what has already been said, what the AI tried and why it escalated. The customer doesn't start again, whichever platform the agent happens to work in.

### The hardest integration

The hardest was **Salesforce running with Amazon Connect's agent softphone (CCP)**. It was hard on two fronts at once. Salesforce development was a new platform for me, with its own conventions to learn while building on it. And the Amazon Connect side carried the call's audio as it happened, which is where the streaming transcription work came from: the call audio, the agent's screen inside Salesforce and our platform all had to agree on one active interaction.

### Assume the upstream is down

Third-party contact-center APIs fail, throttle and time out. Every outbound call went through:

- **exponential backoff** for retries, so a struggling upstream isn't hammered;
- **circuit breakers**, so a failing platform is cut off quickly instead of tying up workers and spreading the outage to every other customer.

### A cache whose lifetime is the call

Redis held the hot state of each active interaction: contact, interaction, agent state and transcript. Every screen refresh and every event during a call read from it instead of the database, which cut database load by about 70% and made API responses about 3× faster.

Invalidation followed the domain rather than a clock. **A call drop invalidates all of it.** Cached call state has no meaning once the call has ended, and tying its lifetime to the call's lifetime removed the usual question of how stale is acceptable.

### Shipping safely

Role-based access on JWTs, with TLS everywhere. A GitHub Actions pipeline deployed Docker workloads through CloudFormation blue-green deployments, with automatic rollback when tests failed. I was also on the weekend rotation monitoring customer integrations.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| One internal model, an adapter per platform | The product is built once; platforms are plugged in | Platform-specific logic throughout |
| Carry the pre-escalation AI conversation | The human starts with full context; the customer never repeats themselves | Handing over only contact details |
| Backoff plus circuit breakers on every upstream | One platform's outage stays one platform's problem | Plain retries |
| Cache lifetime = call lifetime | Call state is meaningless after the call | Time-based expiry |
| Blue-green with automatic rollback | Enterprise integrations can't take a bad deploy | In-place deploys |
