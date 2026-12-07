---
title: "A voice interview simulator: two days to build, three weeks to make it keep up"
description: "Speech in, LLM, speech out, working end to end in two days. Then the hard part: a blocked event loop killing WebSocket pings, a frontend memory leak, and three attempts at streaming microphone audio intact."
date: 2026-01-03
tags: [Voice AI, Audio, WebAudio, Socket.IO, asyncio, Debugging]
---

I built a voice interview simulator. You upload a résumé, then talk. A backend transcribes you, an LLM plays the interviewer, and a voice speaks its reply. The whole loop (speech-to-text, LLM, text-to-speech) worked end to end in two days.

Making it behave like a conversation took another three weeks. None of it was AI work. It was the streaming plumbing around the models: an event loop, a socket, browser audio APIs. Each bug looked like a configuration problem and turned out to be a wrong assumption.

## Timeline

| Date | What happened |
|---|---|
| 2025-12-14 | A deliberately non-scalable MVP running. |
| 2025-12-15 | Text-to-speech, speech-to-text and the LLM working end to end. |
| 2025-12-16 | Résumé upload fixed. |
| 2026-01-01 | Blocking calls moved off the event loop; sessions survive reconnects; frontend memory leaks fixed. |
| 2026-01-03 | Streaming microphone audio, on the third attempt; transcripts stream to the page. |
| 2026-01-05 | Audio and transcript saved even when an interview ends abruptly. |

## What happened

### The shape

```text
browser mic ──Socket.IO──> FastAPI + python-socketio
                             ├─ speech-to-text
                             ├─ LLM (interviewer, with the résumé as context)
                             └─ text-to-speech ──> audio back to the browser
```

Socket.IO carries everything: session start, audio, transcript updates and the reply audio. The MVP was a single process with in-memory sessions, which was the right call for two days of work and set up most of what followed.

### Bug 1: the socket that kept dropping

Three symptoms looked unrelated:

1. The interview **restarted from the greeting** whenever the socket reconnected.
2. The server log showed connections opening and closing rapidly before one stuck.
3. Disconnects arrived with no reason in the logs.

The first pass treated symptoms, sensibly: emit `start_interview` only once; set ping interval and timeout explicitly (25 s and 60 s); reconnect with a 1–5 s backoff; force the WebSocket transport; and log every connect, disconnect (with reason) and reconnect attempt. The restart bug stayed fixed. The disconnects didn't.

The cause: speech-to-text and text-to-speech calls took **10 to 20 seconds**, and I was calling them directly inside async handlers. An async handler that calls a blocking function doesn't yield. The event loop froze, the server couldn't answer pings, and the client declared the connection dead. Tuning the ping timeout only moved where the failure showed up.

```python
transcript = await asyncio.to_thread(speech_to_text, audio)
reply_audio = await asyncio.to_thread(text_to_speech, reply)
```

Blocking work runs on a thread pool, the loop keeps answering heartbeats, and the disconnects stop.

Behind it was a second bug. On disconnect the server deleted the session immediately, so a client returning after a network blip got "Invalid session". Sessions are now marked disconnected and kept, and a `reconnect_session` event attaches the surviving session to the new socket ID. State tied to a socket ID is state tied to a connection. A session needs an identity of its own.

### Bug 2: the page that got slower

Long interviews made the page progressively heavier. Every leak was the same mistake: a resource created in a React effect with nothing to release it.

- **Audio graph nodes.** The visualiser called `createMediaElementSource` on the reply's `<audio>` element during setup, and setup re-ran on re-renders. An element can be wired to a source only once, so re-runs either threw or left orphaned contexts and analysers behind. The fix keeps one source per element in a `WeakMap`, reuses it, and guards setup with a ref.
- **Animation frames.** The visualiser's draw loop was never cancelled on unmount. Every mount added another loop.
- **Polling intervals and timeouts.** The interview room polled a playback queue with intervals that outlived the component. They're now tracked in a `Set` and cleared on unmount, along with a pending "latest transcript" timeout.

### Bug 3: audio that arrived corrupt

The next feature was streaming: send audio while the candidate speaks, so the reply can start sooner and the page can show the transcript as they speak.

**The naive version.** `MediaRecorder` with a 500 ms timeslice, each chunk sent over the socket and concatenated on the server. It produced corrupt or silent audio, because WebM is a container: only the **first** chunk carries the header (the EBML metadata). Later chunks are bare cluster data, and none of them can be decoded on its own.

**Attempt 1: record WAV.** WAV is one header plus raw samples, so chunks concatenate trivially. I wrote it up with a RIFF layout table and a bandwidth estimate (16 kHz mono for 10 s is about 320 KB, against 50–80 KB for Opus: negligible). It failed because browsers don't support recording `audio/wav` through `MediaRecorder`. The "fallback" (WebM again, with only a console warning) was the path that actually ran.

**Attempt 2: decode each chunk to PCM in the browser.** Keep WebM and decode every chunk with `decodeAudioData`. That write-up was titled "Final Solution" and listed six green ticks. It failed for the original reason in a new costume: `decodeAudioData` needs a decodable file, and a headerless chunk isn't one.

**Attempt 3: skip the codec.** Stop encoding something that immediately needs decoding. An **AudioWorklet** delivers raw microphone samples as they arrive, so there is never a container to reassemble:

```js
// pcm-capture-processor.js (runs on the audio thread)
class PcmCapture extends AudioWorkletProcessor {
  buffer = [];
  process(inputs) {
    const channel = inputs[0][0];
    if (channel) this.buffer.push(...channel);
    if (this.buffer.length >= 1600) {          // about 100 ms at 16 kHz
      const pcm = new Int16Array(this.buffer.length);
      this.buffer.forEach((s, i) => {
        const c = Math.max(-1, Math.min(1, s));
        pcm[i] = c < 0 ? c * 32768 : c * 32767;
      });
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
      this.buffer = [];
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCapture);
```

The page runs a dedicated 16 kHz `AudioContext`, which is what speech-to-text wants anyway. **No backend change was needed:** the server already stored PCM chunks and prepended a WAV header when the answer was complete. Attempt 2's backend half was right all along. Only the capture half was wrong.

The last fix came two days later: audio and transcript are now saved when an interview ends abruptly, not only on a clean finish.

### What the three weeks taught

- **Verify the platform before writing the design.** One `MediaRecorder.isTypeSupported('audio/wav')` call in a console would have killed attempt 1 in ten seconds.
- **A doc that says "final solution" before it has run is a liability.** It should say "proposed" until a run produces the log line it promises.
- **If pings time out, look for blocking code** before touching timeout values.
- **Every effect that creates something must release it.** Audio nodes, animation frames and intervals are all resources.
- **Keep the contract stable and swap the implementation.** "PCM chunks in, WAV out" was the right boundary, which is why the final fix was frontend-only.

## Decisions

| Decision | Why | Alternative rejected |
|---|---|---|
| Single-process MVP with in-memory sessions | End to end in two days; scale wasn't the question yet | Designing for scale up front |
| `asyncio.to_thread` for STT and TTS | Keeps the loop free to answer heartbeats | Longer ping timeouts |
| Sessions outlive sockets | Network blips are normal | Deleting the session on disconnect |
| One `MediaElementSource` per element, in a `WeakMap` | The browser allows only one; reuse is the only safe path | Recreating on every render |
| AudioWorklet raw PCM | No container, nothing to reassemble or decode | WAV recording; per-chunk decoding |
| Backend contract unchanged: PCM in, WAV out | The fix stayed in one place | Re-architecting both ends |
