# Consent record

Policy: `worker/voice/script.py` + `convex/clips.ts`. Version: v1.

- Every call opens with: "this is Chorus, an AI helper calling on behalf of the organizer" + a request for permission to record and use a short clip.
- Recording is gated: the worker retains no audio until the assistant asks the separate recording question and the contributor gives an explicit affirmative (`worker/voice/script.py`, `worker/voice/agent.py`). Declining or disclosing being a minor ends the call; audio is discarded, and Convex rejects/deletes any unconsented upload (`convex/calls.ts`, tested in `convex/tests/callDispatch.test.ts`).
- “Take me off” / “remove my number” persists an opt-out hash and marks the contributor `opted_out` (`convex/calls.ts`, `convex/tests/callDispatch.test.ts`). Wrong-number and minor outcomes are terminal statuses.
- Quiet hours (9:00–20:00 local), opt-out list, max 2 attempts, max 6 minutes, max 15 contributors enforced server-side (`convex/calls.ts`).

Recorded calls on 2026-12-17:
- Calls to Twilio test number (answered by a clinic IVR): assistant disclosed AI + asked consent; no consent was given; `consentRecording=false`; no clip approved.
- Call forwarded to founder's personal phone: rang unanswered; no recording content used.
- **No human recording consent has been recorded yet.** The first consented human call is pending; the product remains gated until then. The code path is now fail-closed: without consent no recording is uploaded or stored, and no clip can be created.
