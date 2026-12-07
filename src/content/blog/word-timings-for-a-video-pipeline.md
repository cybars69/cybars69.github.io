---
title: "Word timings are the timeline: forced alignment, word edges and ducking a prayer call"
description: "An agent-driven video pipeline where everything is cut from word timestamps: synthetic narration aligned by transcribing it back, Whisper's clipped word ends, and hiding background sound only between words."
date: 2026-10-06
tags: [Audio, Speech, Video, Workers AI, Python]
---

Our studio makes explainer and talking-head videos. Most of the editing (cutting retakes, tightening pauses, pacing animations to the voice) is mechanical once you know exactly when each word starts and ends. So I built the pipeline around word timestamps and let an AI agent drive the edits. Most of the engineering went into making those timestamps trustworthy.

## Timeline

| Date | What happened |
|---|---|
| 2026-09-22 | The narrated-explainer skill becomes multi-brand; it confirms the brand every run instead of assuming one. |
| 2026-10-05 | A TTS/STT Worker: narration with word timings in one call. Recording script with mains-hum and crackle cleanup. |
| 2026-10-06 | Talking-head series: segment-by-segment edits from word timings. Silences cut by 25–40%. A dog bark silenced. |
| 2026-10-06 | The declicker is questioned, switched off, and switched back on once clicks are counted properly. |
| 2026-10-06 | A prayer call from outside, audible in the pauses of one segment, is hidden by ducking the gaps between words. |

## What happened

### Forced alignment without an aligner

Animated explainers need the visuals to land on the words. The usual approach is a dedicated forced aligner. Instead, a small Worker does both directions with one Workers AI binding:

```text
POST /tts   text ─► Aura-2 (speech) ─► MP3 ─► Nova-3 (transcription) ─► MP3 + words[{word, start, end}]
POST /stt   audio ─► Nova-3 ─► transcript + words[]
```

`/tts` synthesises the narration, then immediately transcribes its own output to recover word timings. It's the same provider, one call, and no separate aligner. One rule matters: **take the words from the transcription, not from splitting the script.** The speech model expands numbers and abbreviations ("10%" becomes "ten percent"), so the script's tokens don't match what was said.

### Whisper clips word ends

For recorded takes, word timings come from Whisper, and Whisper labels a word as ending **before its soft tail**: sibilants, decays. The next label then starts where the last one ended, swallowing that tail. Cutting at those labels clipped the ends of words.

`refine_word_edges.py` fixes the labels against the audio itself:
1. Widen each word's start and end through contiguous sound (above a dB floor), never into a neighbouring word.
2. When a label opens with sound, then a clear silence (longer than a plosive closure, 120 ms), then the word, hand that opening sound back to the previous word, and start this one at its actual onset.

The edit's pause-tightening and retake cuts then work from honest edges.

### Measure the right thing

Processing one long take was slow, and the breakdown showed a declicker running on every segment. My question was: **why de-click without checking whether there are clicks?** The declicker had been added for an older microphone that crackled on loud words, and nobody had checked whether the new takes needed it.

So it became opt-in, and one segment went through without it. The A/B said it made no difference: pause levels differed by at most 3 dB. But by ear, the version without it was worse. The measurement was wrong, not my ear. Averaging the pause levels hid individual clicks. Counted properly, the pauses had **65 clicks without the declicker and 3 with it**, and the noise floor dropped from −67 to −72 dB.

The declicker went back on by default, with the un-declicked copy kept for comparison. What survived is the question: takes from a wireless microphone, which has no crackle, now skip it.

### Ducking a prayer call

In one segment, a call to prayer from outside was audible in the pauses: a melodic voice around 340–600 Hz that came and went. A denoiser can't learn noise like that. While I'm speaking it sits about 30 dB under my voice and is masked, so it's only audible **between words**.

`duck_gaps.py` lowers every gap by 25 dB, using the word timings:
- each word is kept whole, plus a 60 ms margin where soft onsets and tails live;
- 25 ms fades at each join, so nothing clicks;
- the original audio is kept beside it, so the step can be undone.

The video stream is copied untouched.

### Faster pacing, same words

Silences between sentences were where I glanced at the screen, so they were cut by 25–40%, and trailing and leading silence was trimmed at every cut. Content was never changed. When the agent's checks flagged a passage, I made the call on whether the meaning had changed.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Word timings as the editing timeline | Cuts, pacing and animation all follow speech | Manual timeline editing |
| Align TTS by transcribing it back | One provider, no aligner | A separate forced-alignment tool |
| Words from the transcript, not the script | The speech model rewrites numbers and abbreviations | Splitting the script |
| Refine word edges against audio levels | Whisper clips soft tails | Trusting label boundaries |
| Count clicks, don't average levels | An average hid 65 clicks | Trusting the first A/B |
| Duck gaps instead of denoising | Intermittent noise is only audible between words | Broadband denoising |
