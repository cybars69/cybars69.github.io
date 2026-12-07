---
title: "From one channel, one patient to a batch pipeline: scaling a sleep-EEG analysis"
description: "Taking a research prototype that analysed one channel of one overnight recording at a time, with a file picker, to a pipeline that processes a folder of patients without prompts and degrades gracefully."
date: 2026-08-27
tags: [Python, Research software, EEG, Data pipelines]
---

A researcher studying sleep had a working prototype: pick one EEG file, pick one channel, pick the scoring file, get sleep statistics and detected events. It was correct, and it was useless at the scale of a study, where every patient has a multi-channel overnight recording and there are many patients. I rebuilt it to run a whole folder unattended.

## Timeline

| Date | What happened |
|---|---|
| 2026-07-27 | Starting point: the researcher's single-channel, single-patient prototype with interactive pickers. |
| 2026-07-27 → 31 | Batch discovery by patient ID; every channel analysed; per-(patient, channel) results appended to a master workbook. |
| 2026-08-16 | A consolidation step merges results across runs. |
| 2026-08-27 | Combined figures, scalp topoplots per patient, an optional topoplot time-lapse; config with no prompts. |

## What happened

### What each recording gets

For every patient: sleep statistics from the scoring file (total sleep time, stage percentages, transitions) via YASA. Then, **per channel**:
- automated spindle and slow-wave detection;
- optionally, "loop gain" features from an external Windows tool.

### Patients, not files

The prototype asked a person to pair files by hand. In a study, the EEG export and the scoring export for the same patient never have quite the same name. Export tools add `(1)` or `(v2)`, one uses underscores and the other spaces, one is CamelCase. So file pairing became one function, `get_patient_id()`, that normalises names:
- drop bracketed segments;
- treat underscores as spaces;
- collapse whitespace;
- match ignoring spaces and case.

It supports both shapes a study produces: one multi-channel file per patient, or one file per channel sharing a scoring file. A patient with EEG but no scoring file, or the reverse, is **skipped with a warning**, never a crash halfway through the night's batch. If a lab's convention is different (IDs in folder names or EDF headers), that one function is the only thing to change.

### Outputs a researcher can use

- **One summary figure per EEG file**, with a panel per channel (hypnogram, detected events, loop gain), instead of a PNG per channel.
- **Scalp topoplots per patient**, and optionally a time-lapse video of them across the night, but only when it's enabled **and** `ffmpeg` is installed.
- **One row per (patient, channel)** appended to a master workbook, with a consolidation step across runs, so the statistics are ready for analysis.

### No prompts, graceful degradation

Everything comes from `config.json`; there are no interactive prompts on any platform.
- The input folder is required, and the run exits immediately if it's missing.
- The loop-gain tool is a Windows executable. If its path is empty or wrong, or the machine can't run it, that step is skipped with a warning and the rest of the analysis still runs.
- Relative paths resolve against the project folder, not wherever the command is launched from.
- A Windows path pasted with single backslashes into JSON is repaired automatically where possible.
- The pipeline never rewrites the config.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Group files by a normalised patient ID | Export tools never name files consistently | Manual pairing |
| One function owns ID resolution | Other labs' conventions are a one-function change | ID logic spread through the code |
| Skip mismatched patients with warnings | A batch shouldn't die on one bad pair | Failing fast |
| Optional steps degrade, not fail | Windows-only tools and ffmpeg aren't always there | Hard requirements |
| Results as rows per (patient, channel) | Ready for statistics | Per-file outputs to collate by hand |
