# Spike: outbound AI call (T02)

Date: 2026-12-17 (UTC). Evidence: real call summaries in `/tmp/opencode/voice-spike/` (not committed; contains private audio).

## What was set up

- **Photon Beta 2.0** project `chorus`, US SMS/Voice number (masked in docs), default Voice profile with SIP outbound credential (digest rotated to MD5 for LiveKit compatibility), LiveKit cookbook followed.
- **LiveKit Cloud** project `chorus` (region US East), outbound SIP trunk `ST_xXa5QBxjiCWx` → `sip.photon.codes:5061` (TLS, SRTP allowed), caller ID = Photon number, username/password auth.
- **Worker** `chorus-worker-kiter` on Fly.io (1 machine, shared-cpu-1x, `min_machines_running = 0`, `auto_stop_machines = stop`); `/call` holds the request open for the duration of the call so the machine stays awake; `/health` cold-starts in ~1s; `/twiml/forward` is a temporary Twilio bridge for validation.
- **Voice agent** (Python 3.12, `livekit-agents` 1.9.5 + `livekit-plugins-assemblyai` 1.9.5 + `livekit-plugins-openai` 1.9.5):
  - AssemblyAI streaming STT (`assemblyai-stt-3-7-realtime-agent` default) + AssemblyAI TTS.
  - LLM: **Fireworks OpenAI-compatible endpoint** `https://api.fireworks.ai/inference/v1`, model `auto` (amendment D29 — AssemblyAI LLM Gateway is not enabled on the free account and no OpenAI key was available; the existing founder Fireworks/Nexus key is used).
  - Consent-first instructions in `worker/voice/script.py` (AI disclosure, recording permission before interview, wrong-number/minor/decline handling, ≤6 min).
  - Remote (phone) audio recorded to 16k mono WAV by `RemoteAudioRecorder`.
  - Events posted to Convex when a callback URL is supplied (T06).

## Real call log (sanitized)

| Time (UTC) | Destination | Outcome | Duration | Recording | Notes |
|---|---|---|---:|---:|---|
| 2026-12-17 20:50 | +84 (Vietnam) | SIP 403 Forbidden | 0s | — | Photon blocks/denies this destination; not an auth failure |
| 2026-12-17 20:54 | Photon number itself | SIP 404 Not Found | 0s | — | Self-call has no inbound route (expected) |
| 2026-12-17 21:03 | US number (Twilio, answered by clinic IVR) | connected → completed | 20.9s | 19s WAV | Agent disclosed AI helper for Kiter, heard IVR greeting, correctly ended as wrong number |
| 2026-12-17 21:09 | US number (Twilio, clinic IVR still attached) | connected → completed | 95.9s | 94s WAV | Agent handled IVR confusion and ended politely; 13 transcript turns |
| 2026-12-17 21:11 | US number (Twilio forwarded to +84) | connected → completed | 79.8s | 78s WAV | Forwarded call rang; assistant spoke disclosure; no human answer |

## Pass/fail against T02 criteria

- Call connects: **PASS** (Photon SIP → LiveKit room → agent; multiple real calls).
- Discloses AI: **PASS** (transcripts show "I'm an AI helper calling for Kiter…").
- Gets explicit consent + ≥60s of real human speech: **PENDING** — the first connected human destination answered was an IVR, and the forwarded call was not answered (04:00 local time at destination). The consent gate is implemented and unit-tested; the human consent call is scheduled for a reasonable local hour during T19 validation.
- Transcribes speech + responds naturally: **PASS** (AssemblyAI streaming transcript + LLM replies on IVR speech).
- Recording available: **PASS** (real WAV files, 19s / 94s / 78s).

## Decisions/notes

- Photon outbound to US/Canada works; +84 was denied with 403. Product target contributors are US/Canada numbers, so Photon remains the primary voice channel.
- Twilio (founder-provided account) is used only as a validation bridge for the founder's non-US phone; it is not a product dependency or claimed sponsor.
- `ringing_timeout` / `max_call_duration` require protobuf `Duration` (timedelta); `AgentSession` plugins require `livekit.agents.utils.http_context.open()` outside the worker runtime (both fixed).
- Cold start: Fly `min_machines_running = 0`; first request wakes the machine (~1s observed); `/call` is a long-lived request so the machine does not stop mid-call. Convex dispatch must allow a 10-minute HTTP timeout and retry once on connect failure (T06).
