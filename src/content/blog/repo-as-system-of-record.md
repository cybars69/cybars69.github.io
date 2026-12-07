---
title: "The repo is the system of record: project memory for coding agents in plain Markdown"
description: "One project worked on by Codex, Claude Code and Cursor across several accounts, and every session starting cold. A Git-tracked .ai-context folder, thin adapters for each tool, and an append-only decision log fixed that without a vector store or a cloud service."
date: 2026-09-15
tags: [Coding agents, Engineering, Documentation]
---

By September 2026 I was building with coding agents, and not just one. A project might move between Claude Code, Codex and Cursor in a week, and between accounts. Every switch started cold: the new session didn't know what had been decided, what was half-done, or why the odd-looking code was odd on purpose. Chat history doesn't travel between tools. The repository does.

So I made the repository carry the memory.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-12 | `.ai-context/` added to the lead CRM: ten files, a validation script, and adapters for three tools. |
| 2026-09-14 | The same system adopted by the LMS, recorded as its own decision: "local Git Markdown AI memory, no vector DB yet". |
| 2026-09-15 | The LMS's first big handoff: its scope decisions and a full parity handoff committed into the context folder. |
| 2026-09 → 10 | Carried into the ledger app and the studio's content repo. |

## What happened

### One folder, read in a fixed order

`.ai-context/` is plain Markdown, tracked by Git. Each file has one job, and its README says when to read it and when to update it:

| File | Holds | Updated |
|---|---|---|
| `PROJECT_OVERVIEW.md` | What the project is and who it's for | Rarely |
| `CURRENT_STATE.md` | What's true right now: built, in progress, broken | End of every meaningful session |
| `TASKS.md` | The work queue | Whenever it changes |
| `DECISIONS.md` | Why things are the way they are | Whenever a decision is made |
| `ARCHITECTURE.md`, `CONVENTIONS.md` | Structure and house style | When they change |
| `ENVIRONMENT.md`, `COMMANDS.md` | How to set up, and the exact commands | When they change |
| `HANDOFF.md` | Where an unfinished task stopped | Before switching tool or account |
| `sessions/`, `archive/` | Optional history, retired content | Rarely |

An agent reads the README, the overview, the current state and the task list. It reads the handoff only if it looks recent. After that it reads only what the task touches. Nothing has to be read in full every time.

### Adapters, not copies

Each tool looks for its own instructions file. `AGENTS.md`, `CLAUDE.md` and a Cursor rule are short and nearly identical: they point at `.ai-context/README.md` and state the hard rules. None of them repeats project knowledge. Three copies of the same facts would drift apart within a week, and the agent would believe whichever one it read first.

### Rules that keep it honest

The format is easy. The rules are what make it last:

- **Decisions are append-only.** A past entry is never edited, even when it turns out to be wrong. A reversal is a new entry that names the old one and says why. The same debate doesn't happen twice, and the record shows how a choice changed.
- **Current state is rewritten, not appended to.** It should read in under two minutes, like a fresh status report. Anything about *why* belongs in the decision log.
- **A handoff is a snapshot.** It's overwritten each time, with the exact next step ("continue working on X" doesn't count) and the gotchas the next session would otherwise rediscover. It's cleared once picked up.
- **Archive, don't delete.** Stale sections move to a dated file in `archive/` with one line on what replaced them.
- **Secrets by name, never by value.** "`RESEND_API_KEY` is set in `.dev.vars` locally and as a Worker secret in production" is useful. The key itself never goes in.

A small script checks that every required file and folder exists, and exits non-zero if one doesn't. Its README says plainly what it **doesn't** do: it doesn't scan for leaked secrets. That stays a human and agent judgement call.

### What it caught

The decision log turned out to be the most useful file, because agents write into it at the moment they know the most.

- **A bug held for sign-off.** In the lead CRM, a verification-only pass confirmed that two overlapping syncs could create a duplicate lead. The agent recorded it as a confirmed bug and didn't fix it, because the fix changed the send and insert ordering and the pass had been scoped as verification only. I asked for the fix the same day. The fix went in as a new entry that supersedes the first, with the test that proves it, and a note on a second, smaller race it had found and deliberately left for a schema migration.
- **Incidents in the same place as decisions.** The write-up of a 10.5-hour production stall sits in that log, next to the decisions it forced. A later session reading "why are these two passes independent?" finds the outage that answers it.
- **Gaps named, not implied.** In the ledger app, rebuilding a competitor's billing flow from a screen recording, the log lists the features seen in the recording that were *not* built. Nobody can later assume "parity" meant those too.
- **Lessons where the commands are.** In the content repo, `COMMANDS.md` records that the renderer cuts from one file and not the one you'd edit, with the evidence: a dog bark that survived three renders that way.

By mid-October the lead CRM's log had 46 entries from one month of work, the LMS had 40 numbered decisions and the ledger app 36. That isn't bureaucracy. It's the context a new session would otherwise spend its first hour reconstructing, or worse, guess at.

### What it costs

Someone has to keep it up. The LMS's own decision record says so: humans and agents must update Markdown, and there are no embeddings yet. The instructions file tells every agent to update the context after any meaningful change, so the upkeep happens as part of the work instead of after it. Keeping those updates surgical, editing the one file that changed rather than regenerating the folder, is a rule in that file too.

There's no database, cloud service or vector store: just Markdown and one shell script, so it works offline, survives any tool change and lives in the same pull request as the code it explains.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Memory in the repo, in Markdown | Travels with the code, across every tool and account | Per-tool chat memory, cloud memory services |
| Thin adapters per tool | One source of truth | Copying context into each tool's file |
| Append-only decision log | Reversals stay visible; debates don't repeat | Editing past entries |
| Current state rewritten each time | Readable in two minutes | An ever-growing changelog |
| Handoff as an overwritten snapshot | The next session gets one exact next step | A running log of sessions |
| Archive instead of delete | Old reasoning stays recoverable | Deleting stale sections |
| No vector store yet | Plain files are enough at this size | Embeddings and retrieval |
