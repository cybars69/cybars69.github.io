---
title: "Diagnosing someone else's outage from the outside: a pending DNS zone, thirty vantage points and a retracted theory"
description: "A shop that 403s for us, the night before a call, with no access to anything. Cache headers, a pending DNS zone, thirty vantage points and an nginx fingerprint, and keeping every claim labelled fact or inference."
date: 2026-10-15
tags: [Debugging, DNS, HTTP, Cloudflare, Incident response]
---

An acquaintance in marketing asked for help: a UK wholesale shop "had moved to Cloudflare and was having WAF issues", the images were broken, and could I be on a call with them tomorrow? I had no access to anything: no hosting panel, no DNS account, no logs. Everything had to come from what the site returns to a stranger. I worked it the evening before with an AI agent running the probes, and the most useful discipline was labelling every claim as fact, inference or gap, because two early claims had to be corrected: when the site broke, and why.

## Timeline

| Date (UTC) | What happened |
|---|---|
| 13 Oct, 14:51 | The domain's registry record is modified (public WHOIS). |
| 14 Oct, 11:01 | The homepage's cached copy is stored; the server was healthy at this point. |
| 14 Oct, 18:00 | First look: almost every URL returns 403, including paths that don't exist. |
| 14 Oct, 18:36 | Theory 1: a half-finished Cloudflare migration locked the origin to Cloudflare IPs. |
| 14 Oct, 18:59 | Cloudflare's nameservers answer for the domain: a **pending** zone, never activated. |
| 14 Oct, 19:10 | Thirty vantage points: London 200, Mumbai 403. Theory 1 retracted. |
| 14 Oct, 19:16 | London vs Mumbai page by page: the block sits after the cache. Bot or IP-reputation protection becomes the lead theory. |
| 15 Oct, 04:28 | The 403 is fingerprinted as the web node's nginx, not Magento and not the network. |

## What happened

### First, what's actually failing

Every request got **403**, with or without cookies, referrer or a browser user agent: images, `robots.txt`, the login page, and **made-up paths that should 404**. A missing file returning 403 means something denies the request before looking for the file, so this was an access layer, not missing images. Only the homepage loaded.

### Dating it from a cache header

The homepage's response carried `date: 14 Oct 11:01:30 GMT` and a cache-hit header whose count kept rising. The date never moved, so the homepage was a **cached copy**, and a cache only stores successful responses. That proves the server was healthy at 11:01 on the 14th. It doesn't prove when it broke, and I corrected my own first draft to say exactly that.

It also produced one urgent instruction for the call: **don't let anyone flush the cache.** That copy was the only page still working, until it expired around the 21st.

### Theory 1: the half-finished migration (wrong)

The facts:
- the nameservers were still the managed host's;
- there was no `cf-ray` header;
- the certificate was the origin's own.

So Cloudflare wasn't in the path. But asking a Cloudflare nameserver directly about the domain returned the origin's address, while asking about a made-up domain returned `REFUSED`, which was my control check. Someone had **added the zone to a Cloudflare account and never switched the nameservers**: a pending zone.

The tidy story was that someone locked the origin to Cloudflare's IP ranges, then never moved DNS, so everyone hitting the origin directly gets 403. It fitted almost everything.

### Thirty vantage points

Every test so far came from one place: my Indian ISP. So the next step was to test from 30 locations. London, Frankfurt, Paris, Los Angeles, Sydney and Tokyo got **200**; Mumbai, Singapore, Hong Kong, São Paulo, Madrid and Atlanta got **403**. Each location got the same answer every time.

London isn't Cloudflare, and London got in, so **Theory 1 was wrong**, and the checklist said so in as many words. The site wasn't down; it was refusing some networks, and ours was one of them. It might have been like that for weeks.

### Where the block sits

Requesting the same nine pages from London and Mumbai narrowed it further:

| Page | London | Mumbai |
|---|---|---|
| Homepage (cached) | 200 | 200 |
| Homepage, built fresh | 200 (1.6 s) | 403 |
| Login, cart | 200 (1.6–1.8 s) | 403 |
| CSS and JS | 200 | 200 |

Blocked visitors still got anything already cached, so the block sits **after the cache**, on the server that builds pages. The London timings showed Magento building pages, so checkout works from the UK.

### Fingerprinting the 403

Was it the network, the app, or the web server?
- **Not the network:** a firewall drop never sends an HTTP response at all.
- **Not Magento:** the 403 carried none of Magento's headers, came back in about 0.5 s on every page against 1.6 s for rendered pages, and its body had the padding comments nginx adds to its own error pages.

So it was nginx on the web node, after the cache: almost certainly the host's bot or IP-reputation protection. That's consistent with the client's "WAF issues" without involving Cloudflare at all.

### What the call was for

The checklist ended up as access requests, not technical questions for a non-technical contact:
- a Cloudflare member invite, plus the hosting panel and registrar logins;
- who receives the 2FA codes;
- written consent to make changes.

Each open question pointed to where its answer lives: the Cloudflare audit log, the host's support tickets, the registrar history. Three read-only audit scripts were ready to run on the call. I also noted that the rule might be **deliberate**: a shop selling to UK businesses could block whole regions to cut fraud. So the plan was to find it, screenshot it, and change it only once the client said who should get in.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Label every claim fact / inferred / gap | Two early claims were wrong, and the labels made that cheap to admit | Presenting a narrative |
| Use a control query for every DNS check | A `NOERROR` means nothing without a `REFUSED` to compare | Trusting one answer |
| Test from many vantage points before blaming the server | A single network had produced a false "site down" | Testing only from where I sat |
| Protect the cached homepage | It was the only working page | Letting anyone flush caches |
| Ask a non-technical contact for access, not answers | They couldn't know; the accounts do | A technical questionnaire |
| Don't remove the block without the client's say-so | It may be deliberate fraud protection | Fixing what looks broken |
