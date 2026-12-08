---
title: "Packaging two reviews as agent skills"
description: "Two open-source agent skills: one scores whether answer engines can lift a page's answer, the other teaches coding agents how sidebars should work."
date: 2026-09-24
tags: [AI agents, Agent Skills, AEO, UX, Open source]
---

When the same review happens a dozen times (audit this page for answer engines, fix this sidebar), it's worth writing down as an **Agent Skill**: a folder of instructions and references that coding agents like Claude Code, Codex and Cursor load when they need it. I published two in September 2026: [aeo-skills](https://github.com/cybars69/aeo-skills) and [nonslop-sidebar](https://github.com/cybars69/nonslop-sidebar).

## AEO is not GEO

The first decision was scope. **GEO** asks whether a generative engine will *cite* your site: crawler access, entity strength, `llms.txt`. **AEO** asks whether an engine can *extract and serve a passage* as the answer: a 40–60 word definition, a numbered procedure, a comparison table, a dated statistic. They fail differently, so they're scored separately, and the suite is AEO only.

<h2 id="a-score-you-can-argue-with">How the score is built</h2>

`aeo-audit` returns a composite 0–100:

| Dimension | Weight |
|---|---|
| Answer extractability | 35% |
| Question coverage | 25% |
| Answer schema | 20% |
| Evidence and freshness | 20% |

Two things sit **outside** the formula:
- **A snippet-eligibility gate.** If Googlebot is blocked, the page is `noindex`, or `nosnippet` is set, the other scores have no practical value until that's fixed. Averaging it in would hide it.
- **Agent readiness** (crawl policy, Markdown content negotiation, API catalogues, MCP and OAuth discovery) is reported as its own number. A brochure site can be excellent for AEO and rightly have no agent surface.

The scoring guide separates **research** (generative-engine optimisation results from Princeton/Georgia Tech, Google's documentation) from **practitioner heuristics** (for example, 30–50 word FAQ answers), and labels the heuristics as such, because agents repeat what they're told as fact.

The fixing skills share one rule: **never invent data.** `aeo-fix-answers` rewrites passages into self-contained answers using only facts already on the page. `aeo-fix-schema` generates JSON-LD that **matches visible content**, because markup that claims what the page doesn't say is worse than none.

## A sidebar skill that starts with questions

Most sidebar guidance starts with styling. This one starts with whether navigation works:
- can people tell where they are?
- do labels match the user's language?
- are frequent destinations visible without burying the rest?
- does the hierarchy survive the product growing?
- does it work by keyboard, touch, screen reader, zoom, and right to left?

The references cover responsive and platform patterns (internal tools vs public products, Apple platform conventions), an audit checklist, and a source map that ties each rule to where it came from. The README's case study is a redesign from our LMS: a flat feature inventory became task-based groups with progressive disclosure and an unmistakable current location.

## What a skill is good for

A skill won't make an agent an expert, but it does make it **consistent**. Every review uses the same checklist, refuses to invent data and keeps fact apart from heuristic, which is most of what a reviewer adds anyway.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-16 | aeo-skills published: audit, fix-answers, fix-questions, fix-schema, compare, monitor. Its own homepage on GitHub Pages. |
| 2026-09-18 → 23 | The same checks applied to a client site, alongside a GEO audit. |
| 2026-09-24 | nonslop-sidebar published, then its README rewritten around a before/after case study. |
| 2026-10-10 | The sidebar rules used in a clinic platform's staff console. |
