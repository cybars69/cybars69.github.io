---
title: "Call transcription from 10 seconds to under 1"
description: "Transcripts reached contact-center agents 10 seconds late, and the vendor called that the best possible. Transcription was starting late and reading at playback speed, so it could never catch up."
date: 2023-12-01
tags: [Voice AI, Streaming, AWS, Amazon Connect, Latency]
---

In December 2023, six months into my first full-time job at an enterprise conversational-AI company, I took on the latency problem in our agent-assist product. While a customer talks to a contact-center agent, the platform transcribes the call as it happens and suggests answers on the agent's screen. Our transcripts arrived about 10 seconds behind the speech, which made the suggestions useless: by the time one appeared, the conversation had moved on.

The pipeline came from a reference solution the cloud provider's own team had designed for us, and their position was that 10 seconds was the best it could do. I owned the project end to end and got it under one second, measured from the end of speech to the text on the agent's screen.

## The shape

The calls ran on Amazon Connect. Each call's audio was published to a media stream (Kinesis Video Streams). A consumer on AWS Lambda read the stream, forwarded audio to a speech-recognition service, and pushed transcript events to the agent's screen over a WebSocket, one session per call. Everything was serverless, so capacity scaled with the number of active calls, down to zero, and the recognition service carried its own SLA.

## What didn't work

The obvious suspect was the recogniser, so the first attempt was swapping the transcription provider. The second was changing the system architecture around it. Both took effort, and neither changed the number much. In hindsight that was the clue that the time was being spent somewhere else.

## The actual cause

Two things combined, and neither was in the speech recognition.

1. **A late trigger.** Transcription started on the event "both participants have joined the call". In practice that came 10–15 seconds after the first participant joined, and the stream had been recording since then.
2. **Reading from the start at playback speed.** When the consumer started, it read the stream from its beginning and moved through the audio at playback speed, rather than seeking to the latest timestamp. Audio read at playback speed can never catch up with audio arriving at that same speed, so every second of trigger delay became a permanent second of lag for the rest of the call.

The pipeline was keeping up perfectly, 10 to 15 seconds in the past.

## The fix

The consumer now starts reading at the **latest point of the stream** when a session begins, instead of replaying what was recorded before it existed. Transcription keeps pace from the moment the conversation starts, and the trigger delay no longer accumulates as lag.

Around that, two properties kept it current under load:

- **Backpressure.** When recognition or the agent's socket slowed down, the consumer slowed its reads instead of queueing without bound, which would have brought the lag back.
- **A WebSocket session per call.** Each call's transcript had its own channel to the agent's screen, so one slow call couldn't delay another's events.

## What I took from it

I made two expensive attempts before asking one cheap question: what timestamp is the consumer reading right now? Reading from the beginning is correct for an archive and wrong for a call in progress. And when the provider's team said 10 seconds was the best possible, they were describing their design.

## Timeline

| Date | What happened |
|---|---|
| 2023-06 | Joined; the agent-assist product runs on the provider's reference transcription pipeline. |
| 2023-12 | Took on the latency project. |
| 2023-12 | First attempts: a different transcription provider, then a different architecture. Neither moved the number. |
| 2023-12 | Root cause found in when and where the consumer started reading the stream. |
| 2023-12 | Shipped: under 1 s, end of speech to agent screen. |
