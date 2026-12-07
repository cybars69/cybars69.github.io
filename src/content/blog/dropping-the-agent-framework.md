---
title: "A WhatsApp booking agent, built twice: eight services, then one process"
description: "I built a multi-agent booking platform on Google ADK with eight services and RabbitMQ, then rebuilt it as one framework-free process: a cheap classifier, a plain router, a tool loop, a human handoff and per-tenant provisioning."
date: 2026-03-17
tags: [AI agents, Architecture, Python, LLMs, WhatsApp, Distributed systems]
---

A client wanted any merchant's website turned into a working WhatsApp booking agent: the customer messages a number, the agent answers questions about products, checks availability and books. I was the only engineer on both versions. The first grew into a multi-agent system on Google ADK spread across eight services. It worked in production. Three months in, I rebuilt it as one process with no agent framework at all.

This post covers both versions and why the second is better, then follows a message through the rebuilt system: the request path, the tool loop, the handoff to a human, and how each business gets its own WhatsApp number.

## Timeline

| Date | What happened |
|---|---|
| 2025-12 | Contract starts. v1: specialised agents on Google ADK and Gemini 2.5 Flash, 15+ database tools, eight services on RabbitMQ. |
| 2025-12 → 2026-02 | v1 in production: dead-letter queues, circuit breakers, Socket.IO for instant updates, a Playwright-based ingestion scraper. |
| 2026-03-17 | v2 begins from a one-page plan: no framework, classifier plus router, Chatwoot for the inbox. |
| 2026-03-18 | Model switch and the orchestrator APIs. |
| 2026-03-19 | Reliability fixes on the webhook path, CI/CD, and documentation of the booking system. |
| 2026-04 | Per-business provisioning: Twilio subaccount, number, Chatwoot account, bot and inbox, then Meta embedded signup. |

## What happened

### Version 1: a distributed system

The first version was built the way agent platforms were being built at the time:

- **Specialised agents** on Google ADK for intent classification, product discovery, booking and FAQ resolution, backed by 15+ database-backed tools for inventory lookups, booking actions and session state.
- **Eight containerised Python services** talking through RabbitMQ, processing about 3,000 messages a day. A dual-queue layout separated latency-sensitive work from bulk work, and Redis cached upstream tokens, which cut upstream API calls by about 70%.
- **Reliability patterns** for a system with that many moving parts: dead-letter queues for poison messages, consumer backpressure, and circuit breakers that stopped one failing dependency from cascading. Cascading failures dropped by about 95%.
- **A Socket.IO server** for instant updates, sustaining 500+ concurrent connections at under 100 ms p99.
- **An ingestion engine** that turned a merchant's website into tenant data: JSON-LD parsing, HTML extraction, Playwright rendering for JavaScript-heavy sites, and Gemini to interpret the result.
- **15+ normalised tables** with row-level tenant isolation. Index tuning and query-plan work cut p95 query latency by 60%, across 20+ zero-downtime migrations.

All of it was justified locally. Each queue, breaker and service answered a failure that had happened. But the sum had a cost: no tests and no evals for the agent behaviour, a scraper nobody wanted to touch, and a trace for a wrong booking that ran through a framework's internal state and three services.

### Seeing the actual problem

The deciding observation was that the *workload* had never needed any of that. A booking chatbot does three things per message: work out what the customer wants, run one or two database queries, and reply. Nothing is long-running, nothing needs durable pause and resume, and no agents need to cooperate. Most of v1's complexity existed to coordinate agents and services that the job didn't require.

So the rebuild started from a one-page plan with a blunt key decision: **no framework**. No ADK, no CrewAI, no LangGraph, no message queue, no headless browser.

### Version 2: one process

```text
WhatsApp → Twilio → Chatwoot (self-hosted) → agent-bot webhook
  → intent classifier (fast, cheap model)
  → router (plain Python)
  → handler (conversational model) + tools (database queries)
  → reply through Chatwoot
```

- A **small fast model classifies intent** in about 200 ms, for a fraction of a cent per message.
- A **plain Python router** picks one of five handlers: greeting, query, booking, FAQ and escalation.
- The **handler** calls a conversational model with a system prompt, the history and tenant-scoped tools. The tools are ordinary functions that query the database.
- **Chatwoot** provides the inbox, conversation history and human takeover, none of which needed building.

Every box is a function that can be tested. An eval is a dataset and a runner. When a booking goes wrong, the trace is a Python stack.

Ingestion got the same treatment. A business gives a website URL, a document or raw text, and a plain HTTP fetch plus an HTML parser plus an LLM extraction populates its products, locations, FAQs and tone. Three endpoints replaced the queue-driven scraper.

Behaviour moved out of code. In v1 the agent's identity and guardrails were Python strings, so changing a rule meant a deploy. In v2 behaviour is split into independent, editable pieces (identity, personality, rules, knowledge), so each one can change without touching the others.

The plan had five phases, each with a milestone that can be checked from a terminal: a `curl` returns a formatted reply; a WhatsApp message round-trips through Chatwoot; a website URL populates every tenant table; `pytest` and the eval runner pass; `docker compose up` brings up a first business end to end.

### The request path

**Filter first.** Chatwoot calls the webhook for *every* message event, including the bot's own replies and human agents' messages. The handler keeps only `message_created` events of type `incoming` from a `contact`. Without that filter the bot answers itself and loops, or talks over a human.

**Acknowledge, then work.** The handler resolves the tenant with one lookup on the Chatwoot account ID, **returns 200 immediately**, and dispatches the work as a background task:

```text
webhook -> filter -> resolve tenant -> 200 OK   (milliseconds)
                                        \-> background: classify -> handle -> reply
```

An LLM call plus tools takes seconds. A webhook that waits for it invites timeouts and duplicate deliveries. Conversation IDs are namespaced (`chatwoot-7`) before they reach the database, so IDs from different sources can never collide.

**State is a small blob.** Per-conversation state is a JSON document: whether the customer has been greeted, recent messages, and facts learned so far, such as a child's name. The classifier sees the last five messages plus that state, which is cheaper and more predictable than a whole transcript.

**Routing is code, with state-aware fallbacks:**

| Intent and state | Handler |
|---|---|
| greeting, not yet greeted | greeting |
| query / booking / faq / escalation | the matching handler |
| unknown, mid-booking | booking |
| unknown, already greeted | faq |

"March 20" classifies as *unknown* on its own, but mid-booking it's plainly an answer. Deterministic fallbacks keyed on state rescue the cases where a classifier has no context.

**The tool loop.** The system prompt carries the business's name, hours and tone, plus channel formatting rules (WhatsApp wants `*bold*` and `_italic_`, never Markdown headers). Then:

```python
while True:
    resp = call_model(system=system, messages=messages, tools=tools, max_tokens=1024)
    if resp.stop_reason == "tool_use":
        result = execute_tool(resp.tool_name, resp.tool_input, merchant_id)  # tenant-scoped DB query
        messages.append(tool_result(result))
        continue
    return resp.text
```

A booking spans several turns (product, date, time, confirm), and the state blob carries it between them.

**A fallback that's really a product decision.** If `create_booking` fails because the slot is full, the handler silently creates an ad-hoc booking, a lead capture. The customer sees "we'll confirm your booking shortly", never "no availability", and the business decides. It trades honesty about capacity for not losing the customer. That's debatable, so it's written down where the business can see it.

### Handing over to a human

On escalation the model responds with empathy, then calls `handoff_to_human` with a summary. The webhook layer injects the Chatwoot client, which makes four calls:

```text
POST /conversations/{id}/messages       { content: "[AI Summary] ...", private: true }
POST /conversations/{id}/labels         { labels: ["escalated"] }
POST /conversations/{id}/toggle_status  { status: "open" }        <- takes the bot out
POST /conversations/{id}/assignments    { team_id: <the business's team> }
```

The private note means staff open the conversation already holding the AI's summary, so the customer never repeats themselves.

The bot is attached **only to the WhatsApp inbox**. The website chat widget's inbox has no bot, so it's human-only by construction. Where the AI does *not* speak is as much a design decision as where it does.

### A number per business

Giving each business its own number, inbox and agent used to be a checklist across three dashboards. It became two endpoints.

`POST /provision-number` runs six steps:

```text
1. Twilio   create a subaccount              -> sub_sid, sub_auth_token
2. Twilio   buy a number on that subaccount  -> phone_number
3. Chatwoot create an account                -> account_id
4. Chatwoot create an agent bot pointing at our webhook -> bot_id, token
5. Chatwoot create a WhatsApp API inbox with the Twilio credentials -> inbox_id
6. Ours     save one row mapping all of it to the business
```

A **Twilio subaccount per business** isolates credentials, usage and billing, so a leaked token exposes one tenant. A **Chatwoot account per business** means each sees only its own conversations, and the bot is registered per account, so every webhook payload carries an ID that resolves to exactly one tenant.

Meta requires the business itself to authorise its WhatsApp Business Account, in its own browser, through embedded signup. That human step is its own endpoint, `POST /connect-wa`, which creates a Messaging Service and registers the number as a WhatsApp sender. `GET /chatwoot_link` then returns a time-limited SSO URL, so the business lands in its inbox signed in, with no second password.

One weakness I'd fix next: steps 1–5 create paid external resources and the mapping row is written only at step 6. If step 4 fails, a purchased number and a subaccount exist that the database doesn't know about. The right shape records each resource *as it is created*, with steps idempotent per business, so a retry resumes rather than duplicates.

### When I'd still use a framework

If the workflow is genuinely long-running, needs durable pause and resume, or has many cooperating agents, a framework earns its weight, and v1's queues and breakers would too. A chatbot that classifies, replies and calls a few tools isn't that. The skill was less in building the distributed version than in recognising when to delete it.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Rebuild without an agent framework | The workload is classify → query → reply; nothing long-running or multi-agent | Keep ADK and add tests around it |
| Collapse eight services into one process | The coordination existed for agents the job didn't need | Keep queues, breakers and DLQs |
| Classifier plus plain router | 200 ms, cheap, testable; fallbacks keyed on state | Letting one large model route everything |
| Chatwoot for inbox and takeover | Conversation history and human handoff were solved problems | Building an inbox |
| Return 200 before processing | Model latency must not become webhook timeouts and redeliveries | Synchronous handling |
| Behaviour as editable config pieces | Rule changes without deploys | Prompts in Python strings |
| Silent lead capture on a full slot | The business keeps the customer and decides | "No availability" |
| Subaccount and Chatwoot account per tenant | Credential and data isolation by construction | Shared accounts with filtering |
| Meta authorisation as its own endpoint | It's a human step in the business's browser | Hiding a wait inside provisioning |
