---
title: "Transparent review, private drafts and pen names"
description: "Turning WhatsApp voice notes into requirements, then designing a review queue where reviewers think in private but submitters see everything once a decision is released."
date: 2026-10-22
tags: [Product, Data modelling, RBAC, Requirements]
---

A client wanted a platform where people contribute articles, videos and audio, staff vet them against ten published guidelines, and only what passes goes into a public library. The client wanted to stay in the background: "People come, they contribute, they showcase." The requirements arrived as a proposal, a signed agreement, an idea document, a hand-drawn flowchart, a WhatsApp chat and twelve voice notes.

## Requirements from voice notes

The source material conflicted. The signed agreement described one scope; a later recap kept vetting outside the website; the voice notes described a people's platform where anyone can submit. I transcribed the audio on the Mac itself, then wrote one requirements document that cites each source and says which one wins where they disagree. The eight open questions went to the client as a single WhatsApp message. The final scope changed one important thing: **members submit on the website**, which reversed the earlier recap.

<h2 id="vetting-thats-transparent-but-not-live">Vetting that's transparent, but not instant</h2>

Submitters should see why a piece was accepted or rejected, but reviewers need room to think without every half-ticked checkbox notifying someone. So a review has two states of visibility:

```text
Pending ──► In review ──► (reviewer ticks the 10-item checklist, writes comments: PRIVATE DRAFT)
                │
                └─ release with one decision ──► Approved  ──► admin publishes
                                             ──► Changes requested ──► submitter resubmits
                                             ──► Rejected (final, with reason)
```

Nothing a reviewer does is visible until they **release** the review. Then the submitter sees the full checklist, the comments and the decision, and gets an email. The ten guidelines appear in only two places: the submit flow, where the member confirms them before sending, and the review checklist.

## Roles as permission sets

| Role | Can | Can't |
|---|---|---|
| Contributor (any member) | Submit under a display or pen name; see released reviews; reply and resubmit | Publish |
| Reviewer | Work the queue, tick the checklist, comment, release a decision | Publish, manage users |
| Admin | Everything a reviewer can, plus publish, edit, schedule, set access, analytics | Manage roles |
| Superadmin | Create roles and regroup permissions | |

Roles are starting sets of permissions, not hard-coded checks, so the client can reshape them later without a deploy.

## Authorship

- Every piece is published under a **display name**. A pen name is fine; empty or "anonymous" isn't.
- Contributors get public profiles, with credit on every piece.
- The superadmin can publish on someone's behalf, for pieces that arrived offline, with a **claim email**. When that person signs up and verifies that address, the author profile and its pieces become theirs.
- Email verification is required before an account can submit or claim anything. Otherwise anyone could claim a profile by typing an address.

## Timeline

| Date | What happened |
|---|---|
| 2026-10-13 → 21 | Voice notes, meetings and a chat define the idea. Vetting is first planned outside the website. |
| 2026-10-22 | Voice notes transcribed on-device; a requirements document is written from every source. |
| 2026-10-22 | Eight open questions go to the client as one message. Internal decisions: transparent vetting on the website, pen names, roles. |
| 2026-10-22 | The schema is scaffolded: auth, roles, content, media, authors, submissions, reviews. |
