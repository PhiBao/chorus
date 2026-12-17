# Validation run — Chorus (T19)

Date: 2026-12-17 (UTC). Honest status: technical pipeline validated on real calls and real assets; human-consent contributor validation is **incomplete** (0/5 real human stories collected). No team-authored story, actor, or scripted call is presented as real.

## What ran for real

| Check | Result | Evidence |
|---|---|---|
| Photon SIP → LiveKit → AssemblyAI STT/TTS → LLM outbound call | PASS | 4 connected calls on 2026-12-17; recordings 19s / 94s / 78s / 71s in `/tmp/opencode/voice-spike/` and Convex storage (`docs/spikes/voice-call.md`) |
| Live transcript streaming into Convex/UI | PASS | Calling board showed live user/assistant turns during attempts 1 and 2 (`convex/calls.ts`, `convex/http.ts`) |
| Recording upload to Convex storage + playback | PASS | `POST /api/worker/recording` 200; UI `<audio>` src served from Convex storage; call-complete 200 |
| Consent-first script disclosure | PASS | Assistant transcript: "my name is Chorus. I'm an AI helper calling on behalf of the organizer… May I record this call and use a short clip…" |
| Consent-gated recording enforcement | PASS (tested) | Worker retains no audio until the assistant's recording question + explicit affirmative; Convex `finalizeFromWorker` rejects/deletes unconsented uploads; opt-out/minor/wrong-number outcomes mapped (`convex/tests/callDispatch.test.ts`, `worker/voice/tests/test_script.py`) |
| Explicit human consent + memory | **PENDING** | Destination reached was a clinic IVR (no consent); forwarded call to founder's +84 phone rang unanswered (04:00–05:00 local time). Consent gate blocks clip creation without it (tested). |
| Treg image generation through Convex pipeline | PASS | `scenes:submitScene` → prediction `ct6xybgy…` → `pollTregScene` → Convex storage → `ready`, cost 1¢ (`docs/spikes/treg-media.md`) |
| Treg Lyria music generation | PASS | Real `scenes:submitScene(kind=music)` on prod → `google-ai.music-gen.lyria-3-clip` → MP3 stored → scene `k97c0d8783tegrzj5b6s8k1xcs8m8s3j`, `ready`, 4¢ |
| FFmpeg film render | PASS | Worker `/render` produced a real 24.5s 1080p MP4 from the real call recording + Treg scene (1.38 MB), and a 26.7s 1080p MP4 (1.75 MB) with real photo montage + Treg Lyria score |
| Supermemory store + recall | PASS | `memories:rememberFilm` → `recallForFilm` returned the stored film fact (`convex/memories.ts`) |
| Sentry event delivery | PASS | Test message delivered to Sentry project `kiters-code / python-fastapi` |
| Mastra live agent call | PASS (SDK test) | Live `@mastra/core` Agent.generate() against Fireworks `auto` returned valid JSON; real consented-clip plan still pending |
| Full app flow (create film → call → live board → recording) | PASS (technical) | Film "Mom" in production, attempt 2 completed with recording; consent false so clip approval correctly disabled |

## What is missing (known gap)

- **No consented human contributor story yet.** All reachable numbers were either the founder's phone (asleep at 04:00–05:00 local; did not answer) or a Twilio clinic IVR (not a person; no consent). Per product rules and the founder's instruction not to pay for additional services, we did not fabricate consent, use a scripted call, or weaken the consent gate.
- Because no clip can be created without recorded consent, the end-to-end Convex `startRender` path (which requires an approved consented clip) was not exercised in production; the worker renderer itself was exercised directly with a real recording + scene.
- Willingness-to-pay interviews (5 gift buyers) not completed.

## What would close the gap

1. Call the founder's consented phone (or 2–5 consented relatives/friends) during local daytime (09:00–20:00) with the working pipeline.
2. Approve one clip in the UI → press "Plan the film" → "Generate scenes" → "Make the film" → open `/f/:token`.
3. Record 5 buyer reactions and update this file.

## Metrics to record when run

Answer rate, consent rate, median talk time, usable clip yield, organizer approval rate, time to film, media/LLM cost per film, willingness to pay.
