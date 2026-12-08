---
title: "Custom domains for every tenant, and the bugs review found"
description: "Letting merchants connect their own domain to a per-tenant Worker, starting with not asking them who hosts their DNS."
date: 2026-08-15
tags: [DNS, Cloudflare Workers, Multi-tenancy, Security, UX]
---

Every store on a multi-tenant commerce platform starts on a platform subdomain. Merchants want their own. Connecting a domain sounds like one form and one DNS record. In practice it's a state machine that spans the merchant's DNS provider, Cloudflare, a control plane and the tenant's own Worker, and most of its bugs are silent.

## Stop asking who hosts the DNS

The first screen asked the merchant to pick their DNS provider from a list. That was the wrong question. Merchants answer with their **registrar**, but records live wherever the **nameservers** point. A domain bought at GoDaddy with DNS on Cloudflare got instructions for a panel that doesn't hold its records.

So the provider is detected from the nameservers, with a "Not right?" override. The table behind it grew from four providers to fourteen, each with the field names its panel uses ("Points to" at one host, "Is an alias of" at another). Verifying the table against DNS itself showed that five suffixes I'd written from memory could never have matched. For example, `netlify.com` where the correct suffix is `netlifydns.com`.

## Five stages, problems surfaced early

**Your domain → Choose your address → Add the record → Verifying → Live.** Two checks moved from "minutes later, in the reconciler" to stage 2, before any DNS is touched:
- **CAA records** that would block certificate issuance;
- **occupancy**: whether the chosen hostname already serves a site. If it does, an unused alternative is offered.

A claim used to hold its hostname forever. Now it expires after 72 hours, with a warning email first and an operator release route.

## The proof nobody could verify

The control plane proves domain ownership to the tenant with a signed challenge. The specification said to sign with the master ingest secret. But a tenant Worker never holds that secret: it gets a **per-store key derived from it** with HMAC. HMAC is one-way, so the store could never have verified a signature made with the master key. Every proof would have failed silently, and every domain would have sat at "route binding" forever, with nothing on screen to say so.

The mistake came out while implementing the tenant side, from working out which key a store holds. Signing per store is also stronger: a compromised store can't forge a challenge for another one.

## Seven defects from review

Two mattered on stores in production:

- **A lost update.** A release (from an operator or a second runner) and the reconciler both wrote status guarded only on the row id. Whoever wrote last won, and the reconciler's write never restored the claim's expiry. The row went back to mid-flight and could never expire again, which silently recreated the permanent claims that expiry was built to prevent. Every status write is now **guarded on the status it was planned against**.
- **A "Live" pill on a disconnected domain.** Retiring states sat under the stage labelled Live, so a merchant who'd disconnected a domain saw "Live" next to a message saying the address had been removed.

The other five:
- an expiry warning with no lower bound;
- a CAA lookup that collapsed to the apex and missed `www`;
- an occupancy check that never queried AAAA, so IPv6-only sites looked free;
- a release path that bypassed the transition guard;
- a domain prompt on the home card that permanently displaced the link to the store admin.

Separately, demo stores could still claim domains. Every other demo restriction had been listed, and this one was missed.

## The domain that outlived its removal

A cross-repo audit found one more. Removing a domain never cleared the tenant's list of custom hostnames. The deploy tool keeps any variable absent from a deploy, and the list was simply omitted when empty. So a tenant kept naming the removed hostname as canonical in the only places with no request to derive it from: **cron emails and scheduled jobs**. The route was already deleted, so those links were dead. And if the domain lapsed, they'd point at whoever registered it next. The variable is now emitted unconditionally, with an empty string meaning "none".

## Timeline

| Date | What happened |
|---|---|
| 2026-08-12 | Custom domains implemented behind a flag: claims, DNS validation and a reconciler. |
| 2026-08-12 | Onboarding rebuilt as five stages. The DNS host is detected from nameservers. Claims expire after 72 hours. |
| 2026-08-12 | Nameserver suffix table verified against DNS itself: five of the entries written from memory were wrong. |
| 2026-08-12 | Seven defects closed after review, two of them affecting stores in production. The domain proof is re-signed with the per-store key. |
| 2026-08-15 | Cross-repo audit: a removed domain still named as canonical in cron emails. |
| 2026-09-04 | Apex-domain eligibility shown up front. |
