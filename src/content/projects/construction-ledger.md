---
title: "Construction operations ledger"
blurb: "Projects, vendors, clients, stock and GST invoicing for a construction business, on a double-entry ledger the database itself refuses to corrupt. Spec to production in four days."
era: recent
order: 10
year: 2026
image: /images/projects/construction-ledger.png
alt: "Diagram: documents posting to an append-only journal guarded by SQLite triggers, with goods and money as linked documents"
tags: [Cloudflare Workers, D1, SQLite, Double-entry accounting, TypeScript]
kind: "Client work · anonymized"
featured: false
---

A construction business wanted one place to run projects, vendors, clients, stock and invoices. Underneath every screen is a ledger, and a ledger has one job: never be wrong about money. The spec was written on 25 September 2026 and the system was in production on the 28th.

## The database says no

Three rules came before any code: integer paise everywhere, append-only ledgers, and names frozen at posting time. The rules don't live only in application code. SQLite triggers refuse any update or delete on append-only tables, any change to a posted document, and any posting whose debits and credits don't balance across at least two lines. A bug in a route, or a script written against the database next year, still can't write a bad row.

## One engine, two databases

Production runs on D1. Tests run on Node's built-in SQLite with the same migrations and the same triggers, so a test that posts an unbalanced journal hits the database's own trigger, not a mock. The suite has 166 tests.

## Money and goods, separated

A requirement that the day book show only financial transactions forced a redesign: goods movements became their own documents, linked to the money, with cost booked at weighted average. Tests assert that stock valuation equals the Stock in Hand balance.

## Stack

TypeScript, Cloudflare Workers, D1, SQLite triggers, Vitest, Vite.

## Deep dives

- [A ledger that never edits](/blog/a-ledger-that-never-edits/): triggers, frozen snapshots and the bugs that shaped the model.
