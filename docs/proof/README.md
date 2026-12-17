# Proof artifacts

All items below are real runs from 2026-12-17 (UTC). Personal phone numbers and raw private audio are not committed.

## 1. Real outbound call pipeline

- Photon SIP → LiveKit Cloud → Fly worker (`chorus-worker-kiter.fly.dev`) → AssemblyAI streaming STT/TTS → Fireworks `auto` LLM.
- Real calls placed and answered (Twilio test number / clinic IVR): durations 20.9s, 95.9s, 79.8s; recordings and transcripts in `/tmp/opencode/voice-spike/` (local, not committed).
- Sanitized call log: `docs/spikes/voice-call.md`.
- Production app call (film "Mom"): recording stored in Convex storage; live transcript and completion visible in the calling board.

## 2. Real image generation (Treg)

- `scenes:submitScene` on prod → Treg `replicate.image-gen.flux-schnell` prediction `ct6xybgy65rzr0d2gqv90n3mhr` → PNG stored in Convex storage, scene `k97e5rgzc8gwjyfwp9yky4eg9x8m9fxe`, status `ready`, cost 1¢. Details: `docs/spikes/treg-media.md`.

## 3. Real film render

- Fly worker `POST /render` with a manifest built from the real call recording + Treg scene produced a 24.5s 1080p H.264/AAC MP4 (1.38 MB). A second run with real photo montage + real Treg Lyria score produced a 26.7s 1080p H.264/AAC MP4 (1.75 MB). Renderer code `worker/render/ffmpeg_plan.py`.

## 3b. Real Treg Lyria score

- `scenes:submitScene(kind=music)` on prod → Treg `google-ai.music-gen.lyria-3-clip` → MP3 stored in Convex storage; scene `k97c0d8783tegrzj5b6s8k1xcs8m8s3j`, status `ready`, cost 4¢. The second render mixed this track under the chapter audio.

## 4. Real memory (Supermemory)

- `memories:rememberFilm` stored film facts; `memories:recallForFilm` returned: `"Mom (son) — Birthday. Prompt: a favorite memory of Mom. Tone: warm. People: Clinic test line (friend)."`.

## 4b. Mastra SDK check

- Live `@mastra/core` `Agent.generate()` call against Fireworks `auto` returned valid JSON (`{"ok": true, "model": "test"}`). This verifies SDK connectivity; a real editorial plan still awaits a consented clip.

## 5. Monitoring (Sentry)

- Test event delivered to Sentry project `kiters-code / python-fastapi` from the worker SDK (`sentry_sdk.capture_message`).

## 6. Consent record status

See `docs/proof/consent-record.md` — the consent-first script was spoken on real calls; explicit human recording consent is **pending** (the answered line was an IVR; the forwarded personal call was unanswered). Recording is now gated in the worker and server: no audio is retained before explicit consent and unconsented uploads are rejected/deleted. No clip was approved without consent; the server rejects it.
