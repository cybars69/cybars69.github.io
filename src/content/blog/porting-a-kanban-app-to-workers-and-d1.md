---
title: "Porting an open-source kanban app from Postgres to Workers and D1 in two days"
description: "Rewriting 15 transactions for a database without interactive transactions, self-healing card order, and three app bugs that only Workers exposed."
date: 2026-10-13
tags: [Cloudflare D1, Cloudflare Workers, SQLite, Open source, Next.js]
---

We wanted an internal Trello replacement that we wouldn't have to run servers for. Kan, an open-source kanban app, was close: Next.js, Postgres, S3, SMTP and Redis. I forked it as [kan-flare](https://github.com/cybars69/kan-flare) and moved every piece onto Cloudflare: Workers via OpenNext, D1, R2, Cloudflare Images, Email Service and the Rate Limiting binding. The core port took a day after planning; the extras (push notifications, an MCP server, an Android widget) took a few more.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-07 | Licences and dependencies reviewed. Plan finalised: D1 over Hyperdrive, so no external Postgres. |
| 2026-10-08 | Schema rewritten to SQLite, repositories ported, transactions rewritten as batches. |
| 2026-10-08 | R2 storage, Email Service, Images with R2 variants, the Rate Limiting binding, a console logger. |
| 2026-10-08 | Playwright end-to-end tests against the Workers build find three app bugs. |
| 2026-10-08 | One-click deploy button, notifications, push, an OAuth 2.1 server and MCP. Two OAuth bugs fixed for Claude. |
| 2026-10-13 | Android home-screen widget for open tasks, signing in as a native OAuth client. |

## What happened

### No converter, just Drizzle

No tool reliably translates Postgres queries to SQLite at runtime, and we didn't need one. About 5,800 lines of repository code already used Drizzle's query builder, which writes SQLite once the schema is declared with `sqliteTable`. So:
- **17 schema files** were moved with a codemod and then reviewed: enums become checked `text`, 34 UUIDs become `text` defaulting to `crypto.randomUUID()`, 39 serials become autoincrement integers, and 77 timestamps become millisecond integers.
- **The 36 Postgres migrations** weren't translated. They went to a legacy folder, and one fresh SQLite baseline creates all 31 tables.
- **What needed work:** 15 `db.transaction()` blocks, 27 raw SQL snippets and the `pg_trgm` fuzzy search.

### Transactions without interactive transactions

D1 can't read, decide and then write inside one transaction. `db.batch()` runs a list of statements atomically, and writes are serialised, so only the gap between a read and the batch after it can race. Each transaction was rewritten by one of three rules:

1. **Writes only:** one batch, with the same guarantees.
2. **Read, then write:** move the read into SQL. A new card's number comes from a subquery in the same batch:
   ```sql
   INSERT INTO card (…, "number")
   VALUES (…, (SELECT "cardCounter" FROM workspace WHERE id = ?))
   ```
3. **Self-healing order:** every move or delete batch ends by renumbering the affected list, so even a race can't leave gaps or duplicate positions:
   ```sql
   UPDATE card SET "index" = r.n - 1
   FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY "index", id) AS n
         FROM card WHERE "listId" = ? AND "deletedAt" IS NULL) r
   WHERE card.id = r.id
   ```

Bulk inserts in Trello import and board copy were split under D1's limit of roughly 100 bound parameters per query. Integration tests assert that every list's indexes are exactly 0…n−1 after moves, copies and bulk inserts.

Fuzzy search became: every word of the query (up to 8) must appear in the text, with `LIKE … ESCAPE` so `%` and `_` are literal. Results are ranked exact, then prefix, then substring, then most recent.

### Three bugs only Workers showed

A Playwright suite running against the Workers build found app bugs:

1. **tRPC lost its error status codes.** UNAUTHORIZED and FORBIDDEN came back as 200, because tRPC only sets the status when `res.statusCode === 200` and OpenNext's response object starts without one.
2. **OpenNext dropped percent-encoding** when it rebuilt `req.url`. Any `%26`, `%3D` or `%23` inside a parameter split it, which broke invite links.
3. **Deleting a workspace failed on a foreign key.** A `RESTRICT` on members' roles is checked by SQLite as soon as the cascade reaches a role, even though the same cascade deletes the members.

Two test bugs were lessons as well:
- On Workers, an aborted request can be cancelled before it writes, so tests now wait for saves before navigating.
- A due-date test used the UTC date and failed between midnight and 05:30 IST.

### One-click deploy

Nothing is provisioned by hand. The D1 binding has no `database_id`, so `wrangler deploy` creates the database on first deploy and reuses it afterwards. Secrets ship with the version from a temporary file that's always deleted, even when the deploy fails. Sign-up is private by default: the first account becomes admin, and everyone else needs an invite.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| D1, not Hyperdrive | No Postgres host to run at all | Hyperdrive with external Postgres |
| One fresh SQLite baseline | Translating 36 migrations adds nothing | Converting migration history |
| Three rewrite rules for transactions | Atomic batches cover every case | Emulating interactive transactions |
| Renumber lists at the end of every move | Positions self-heal even under races | Trusting incremental index updates |
| E2E against the Workers build | Runtime differences only show there | Testing under Node |
| No PRs upstream for the port | Don't undercut the upstream project's hosted business | Pushing Cloudflare changes upstream |
