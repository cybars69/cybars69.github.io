---
title: "Every product gets an MCP server: seven of them, and the OAuth bugs they shared"
description: "Making a store, a ledger, a CRM, a clinic platform, a kanban board, an ops system and a billing tool usable by AI assistants, and what broke between OAuth, Workers and the AI clients themselves."
date: 2026-10-22
tags: [MCP, OAuth, AI agents, Cloudflare Workers, Security]
---

Between July and October 2026, every product I built got an MCP server: a commerce platform, a ledger, a lead CRM, a clinic queue platform, an internal kanban, an ops system and a billing tracker. AI assistants became users of the product, not something bolted on. This post covers the design rules that kept that safe, and the OAuth bugs that only appeared with the AI clients themselves on Workers.

## Timeline

| Date | What happened |
|---|---|
| 2026-07-23 | The commerce platform gets an OAuth MCP for store owners. |
| 2026-09-04 | MCP tools are bound to plan entitlements. |
| 2026-09-26 | Ledger app: the MCP is a facade over the REST routes. Two interop fixes found by running the reference client. |
| 2026-09-29 | Commerce: a public shopper MCP and on-site WebMCP tools alongside the admin one. |
| 2026-10-08 | Kanban port: Claude's connector fails to sign in. Two bugs in client-metadata (CIMD) handling on Workers. |
| 2026-10-10 | Clinic platform: the same CIMD bug, a JWKS self-fetch failure, and a Better Auth instance that hung requests. |
| 2026-10-12 | Lead CRM: an MCP for platform admins, with leads read-only. |
| 2026-10-18 | Billing tracker: a local MCP with no auth, to cut a monthly invoicing chore. |
| 2026-10-21 | Ops system: contracts, proposals and invoices from any assistant. |

## What happened

### Rule 1: the MCP is a facade, never a second implementation

In the ledger app, every MCP tool calls the **same Hono routes in-process**. Identity is passed through a module-private `WeakMap`, so tools inherit every permission check, validation and trigger the web app has. There's no second authorization path to get wrong. The commerce platform and the CRM follow the same rule: if the UI can't do it, the assistant can't either.

### Rule 2: decide what an assistant may change

Each product drew the line differently, on purpose:

| Product | The assistant can | It can't |
|---|---|---|
| Clinic platform | Create and edit **draft** TV and slip designs; set up CRM integrations | Publish (a saved assigned design appears on TVs instantly); delete; see secrets or patient data |
| Lead CRM | Change configuration (`crm:write`) | Edit leads or contacts (read-only) |
| Ledger | Read and post documents within its `ledger:read` / `ledger:write` scopes | Use any other scope; the tool list is filtered by scope |
| Commerce | Store operations within the plan's entitlements | Anything the plan doesn't include |

Two details mattered everywhere:
- **Consent is checked on every call.** Access tokens are JWTs, which normally can't be revoked, so each request also confirms the consent row still exists. "Disconnect" takes effect immediately.
- **Tool results contain user-entered text.** The instructions tell the model to treat it as data, not instructions.

### Rule 3: files never go through the chat

MCP inputs are JSON. A model can't reproduce the bytes of a file it was shown, and base64 video is impractical. So `request_upload` returns a one-time signed PUT URL. An agent with a shell `curl`s the file to it, and a person can open the same URL and get an upload form. The ops system does the reverse for downloads: files come back as links fetched over the connection, not blobs pasted into the conversation.

<h3 id="the-bugs-only-real-clients-found">The bugs only AI clients found</h3>

**Native clients and refresh tokens (ledger).** Running the reference MCP SDK client against the server turned up two problems:
- a client registering only loopback redirect URIs must default to `application_type: native` (RFC 8252);
- without `offline_access` there's no refresh token, so sessions died after an hour.

**`redirect: "error"` doesn't exist on Workers (kanban, then the clinic platform).** Better Auth's CIMD plugin fetches a client's metadata document, the URL that *is* Claude's `client_id`, with `redirect: "error"`. The Workers runtime only supports `"follow"` and `"manual"`, so building the request threw. Claude showed it as *"Failed to fetch metadata document"*. The fix: fetch with `"manual"` and refuse any 3xx ourselves, which keeps the no-redirect rule.

**Tokens issued to URL-identified clients never resolved (kanban).** Tokens were checked with the original OAuth options, which lack the client discovery the CIMD plugin adds at startup. So `/mcp` answered `invalid_token`, and Claude refreshed until it gave up with "didn't respond". The fix was to validate with the plugin's current options. An end-to-end test now signs in with Claude's own `client_id`.

**A Worker can't fetch its own JWKS (clinic platform).** Token verification fetched the server's JWKS over HTTP from its own public hostname. In production, that self-fetch fails. Every `/mcp` call returned 500 right after a successful sign-in. Now the JWT is verified with `jose` against keys read in-process, and RFC 9728 challenges are returned by hand.

**A cached auth instance that hung requests (clinic platform).** `betterAuth()` starts database I/O as soon as it's created. The instance was cached per isolate, but Workers ties I/O to the request that started it. When that first request ended, every later request on the isolate waited on its promise forever: 7.5 seconds, then cancelled, with 1 ms of CPU. The instance is now created per request, with runtime schema introspection off so that costs no extra queries.

### Not everything needs OAuth

The billing tracker's MCP runs locally over stdio, with no auth at all: it's on my machine, used by my own Claude Code session. It exists because monthly invoicing took about four hours. Now an assistant plans the month's recurring invoices, I review them, and it generates the PDFs and drafts the emails. Every write still needs my confirmation.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| MCP tools call the REST routes in-process | One authorization path | Separate tool implementations |
| Drafts only where saving means publishing | A person stays in the loop for anything public | Full write access |
| Consent re-checked per call | Instant revocation with JWTs | Token expiry only |
| Signed upload URLs instead of file bytes in tools | Models can't round-trip binary data | Base64 tool inputs |
| Verify JWTs in-process | Workers can't reliably fetch their own hostname | Fetching our own JWKS |
| An auth instance per request | Workers binds I/O to the creating request | An isolate-wide singleton |
| A local, unauthenticated MCP for personal tools | It never leaves the machine | OAuth for a single user |
