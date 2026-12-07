---
title: "Tender authorisation portal"
blurb: "A portal that takes a tender authorisation request, routes the approvals and issues a digitally signed letter."
era: recent
order: 2
year: 2026
image: /images/projects/tender-authorisation-portal.png
alt: "Diagram: request to checks to approvals to signed letter, with an audit trail and outcome tracking"
tags: [Python, FastAPI, PostgreSQL]
kind: "Full-time role · Gruve, at Bio-Rad"
---

A company bidding on a public tender with someone else's products often needs a signed authorisation letter from the manufacturer. This portal handles that letter from request to signature.

## One path from request to letter

A request comes in, gets checked and goes for approval. Approvers can sign off from their phones. Once it's approved, the letter is generated as a PDF, digitally signed and sent out with a full audit trail.

## Approvals the team can change

Approval rules change. Admins configure the levels themselves, so a change in the rules doesn't need a developer.

## After the letter

The portal also tracks how each tender turned out, so the record doesn't stop at the moment the letter is sent. It's in production.
