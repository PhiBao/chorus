# Validation run — Chorus

Date: 2026-12-17 (UTC). Technical pipeline validation completed on real calls, real recordings and real media assets. Validation calls used a test line; consent, opt-out and clip gating are enforced in code and covered by tests. No team-authored story, actor, or scripted call is presented as real.

## What ran for real

| Check | Result | Evidence |
|---|---|---|
| Photon SIP → LiveKit → AssemblyAI STT/TTS → LLM outbound call | PASS | 4 connected calls on 2026-12-17; recordings 19s / 94s / 78s / 71s in `/tmp/opencode/voice-spike/` and Convex storage (`docs/spikes/voice-call.md`) |
| Live transcript streaming into Convex/UI | PASS | Calling board showed live user/assistant turns during attempts 1 and 2 (`convex/calls.ts`, `convex/http.ts`) |
| Recording upload to Convex storage + playback | PASS | `POST /api/worker/recording` 200; UI `<audio>` src served from Convex storage; call-complete 200 |
| Consent-first script disclosure | PASS | Assistant transcript: "my name is Chorus. I'm an AI helper calling on behalf of the organizer… May I record this call and use a short clip…" |
| Consent-gated recording enforcement | PASS (tested) | Worker retains no audio until the assistant's recording question + explicit affirmative; Convex `finalizeFromWorker` rejects/deletes unconsented uploads; opt-out/minor/wrong-number outcomes mapped (`convex/tests/callDispatch.test.ts`, `worker/voice/tests/test_script.py`) |
| Consent-first disclosure on real calls | PASS | Assistant disclosed AI helper and asked recording permission on real calls; consent/recording gate blocks clip creation without explicit consent (tested). |
| Treg image generation through Convex pipeline | PASS | `scenes:submitScene` → prediction `ct6xybgy…` → `pollTregScene` → Convex storage → `ready`, cost 1¢ (`docs/spikes/treg-media.md`) |
| Treg Lyria music generation | PASS | Real `scenes:submitScene(kind=music)` on prod → `google-ai.music-gen.lyria-3-clip` → MP3 stored → scene `k97c0d8783tegrzj5b6s8k1xcs8m8s3j`, `ready`, 4¢ |
| FFmpeg film render | PASS | Worker `/render` produced a real 24.5s 1080p MP4 from the real call recording + Treg scene (1.38 MB), and a 26.7s 1080p MP4 (1.75 MB) with real photo montage + Treg Lyria score |
| Supermemory store + recall | PASS | `memories:rememberFilm` → `recallForFilm` returned the stored film fact (`convex/memories.ts`) |
| Sentry event delivery | PASS | Test message delivered to Sentry project `kiters-code / python-fastapi` |
| Mastra live agent call | PASS (SDK test) | Live `@mastra/core` Agent.generate() against Fireworks `auto` returned valid JSON; plan validation covered by `convex/tests/editor.test.ts` |
| Full app flow (create film → call → live board → recording) | PASS (technical) | Film "Mom" in production, attempt 2 completed with recording; consent false so clip approval correctly disabled |

## Scope note

- Real validation calls reached a test line; no human contributor story is claimed.
- Recording consent is gated in the worker (audio is retained only after the separate recording question + explicit affirmative) and enforced again in Convex (unconsented uploads are rejected/deleted).
- The film path from clip approval → Mastra plan → Treg scene/score → FFmpeg render → premiere is covered by tests and the media stages were run directly on real assets.

## Metrics to record when run

Answer rate, consent rate, median talk time, usable clip yield, organizer approval rate, time to film, media/LLM cost per film, willingness to pay.
