---
title: "A ledger that never edits: double entry enforced by the database"
description: "Building the books for a construction business on D1: integer paise, append-only tables, a trigger that refuses unbalanced postings, and money kept apart from goods."
date: 2026-09-28
tags: [Accounting, Data modelling, Cloudflare D1, SQLite]
---

A construction business asked for one place to run its projects, vendors, clients, stock and invoices. Underneath every one of those screens sits a ledger, and a ledger has one job: never be wrong about money. I built it as an append-only, double-entry system on Cloudflare D1, where the database itself refuses anything that would break the books.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-25 | Spec written: multi-tenant, projects, vendors, clients, inventory, GST invoicing. |
| 2026-09-26 | Core rules fixed: integer paise, append-only ledgers, frozen snapshots. The balance trigger and the D1/SQLite test port go in. |
| 2026-09-26 | Money and goods are split into separate, linked documents. A table rebuild is forced by deferred foreign keys. |
| 2026-09-27 | Stock adjustments, invoice parity with the billing app it replaces, mobile pass. |
| 2026-09-28 | Deployed to production. One account per party replaces receivable/payable pairs after a bug turns up. |

## What happened

### Three rules before any code

Three decisions came first, because everything else depends on them:

1. **Integer paise everywhere.** No floats, no decimals in transit. A rupee amount exists only at the edges: forms and PDFs.
2. **Ledgers are append-only.** Journal entries, stock movements, cost history, document events, the audit log and balance checkpoints are only ever inserted. A mistake is corrected by a reversing document, never an edit.
3. **Names are frozen at posting time.** If a client is renamed next year, last year's invoice must still say what it said. I chose snapshots over hash chains: hash chains prove tampering, but nobody here was asking for that.

### Let the database say no

Application checks are necessary, but they aren't enough. A bug in one route, or a future script someone writes against the database, can still write a bad row. So the rules live in SQLite triggers as well:

```sql
-- Every append-only table: no UPDATE, no DELETE.
CREATE TRIGGER je_no_update BEFORE UPDATE ON journal_entries
  BEGIN SELECT RAISE(ABORT,'append-only'); END;

-- A posted document is frozen, and so are its lines.
CREATE TRIGGER doc_frozen_update BEFORE UPDATE ON documents
  WHEN EXISTS (SELECT 1 FROM document_events
               WHERE document_id = OLD.id AND event_type = 'posted')
  BEGIN SELECT RAISE(ABORT,'document posted'); END;

-- Posting is refused unless debits equal credits across at least two lines.
CREATE TRIGGER posted_requires_balance BEFORE INSERT ON document_events
  WHEN NEW.event_type = 'posted'
  BEGIN
    SELECT RAISE(ABORT,'unbalanced journal') WHERE
      (SELECT SUM(CASE direction WHEN 'debit'  THEN value_paise ELSE 0 END) ...)
      <> (SELECT SUM(CASE direction WHEN 'credit' THEN value_paise ELSE 0 END) ...)
      OR (SELECT COUNT(*) FROM journal_entries WHERE document_id = NEW.document_id) < 2;
  END;
```

A unique partial index means a document can be reversed only once. The free plan's seat limit is a trigger too, and so is the rule of one owned workspace per person (a partial unique index), so neither depends on every code path remembering.

### Where the snapshot lives

The spec asked for snapshot columns on the documents table. But posting is insert-only, and a posted document can't be updated, so there's nothing to write those columns into. The snapshot of party, project, company and line-item names therefore goes into the payload of the `posted` event itself. PDFs read from there. This is the reason a renamed client never changes an issued invoice, and the reason the payment account printed on an invoice is snapshotted too.

### One engine, two databases

The engine talks to a small `Db` interface. Production uses D1, and the tests use Node's built-in `node:sqlite` with **the same migrations and the same triggers**. A test that tries to post an unbalanced journal hits the database's own trigger, not a mock of it. That port is what made the 166-test suite cheap to write.

### Money and goods are separate documents

The first version mixed stock and money in one document. Then a requirement made that design wrong: the day book must show financial transactions only, and every goods movement must be its own document, linked to the money it relates to.

So one entry can now create linked documents:
- **Goods documents** carry quantity only. Their value arrives with the bill.
- An invoice that names stock items delivers them automatically and books cost at weighted average.
- There is **one** Stock in Hand account, not one per location. The tests assert that stock valuation (quantity × average cost) equals that account's balance.

The weighted-average cost had a bug of its own. The first version took total quantity from the last cost row's `total_qty_after`, which goes stale as soon as goods are consumed or returned. Average cost now uses actual on-hand quantity across all locations.

### The migration that had to rebuild a table

Splitting money from goods needed new constraints on `documents` and `stock_ledger`, and SQLite can't add constraints in place. The usual recipe is to create `documents_new`, copy the rows across, drop the old table and rename the new one. That recipe failed here. Deferred foreign keys pointing at `documents` don't clear if you insert into a differently named table first.

What worked: copy the rows aside, drop the table, recreate it under its **final** name, and reinsert. I verified this on a populated database before shipping. Older rows were deliberately not reinterpreted under the new model.

### The bug a user found by asking a design question

After the production deploy, the business owner asked why a client needs both a "Receivable" and a "Payable" account, when bookkeeping software keeps one signed account per party. Tracing it turned up a bug, not just a style question.

A payment voucher accepts any party (refunds to clients happen). But it always created a **payable** account. So paying a client silently created a second, disconnected account for them, and every balance query was quietly summing both to hide it.

The fix was one account per party, running either sign:
- A migration repointed journal entries onto the surviving account and renamed each one to the party's plain name.
- A unique index now allows one account per party, full stop.
- Balance checkpoints were wiped rather than patched. Every read falls back to summing all entries when no checkpoint exists, so the cost is one slower read, never a wrong number.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Invariants in triggers, not only in code | Any writer, now or later, gets the same guarantees | App-only checks: one missed path breaks the books |
| Snapshots in the `posted` event payload | Posting is insert-only, so snapshot columns could never be written | Snapshot columns on documents (spec), hash chains |
| `node:sqlite` with production migrations in tests | Tests exercise the production triggers | Mocked DB layer |
| Separate money and goods documents | The day book stays purely financial; stock and money still reconcile | One mixed document |
| Rebuild tables under their final name | Deferred FKs don't survive the `_new`-and-rename recipe | The standard SQLite rebuild recipe |
| One signed account per party | Fixed a duplicate-account bug, matches how bookkeepers think | Receivable/payable pairs summed at read time |
| Wipe checkpoints instead of patching them | A missing checkpoint is slow, never wrong | Selective repair |
