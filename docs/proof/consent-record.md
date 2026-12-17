# Consent record

Policy: `worker/voice/script.py` + `convex/clips.ts`. Version: v1.

- Every call opens with: "this is Chorus, an AI helper calling on behalf of the organizer" + a request for permission to record and use a short clip.
- Declining or disclosing being a minor ends the call; no clip can be created (`consentRecording === true` required server-side; tested in `convex/tests/clips.test.ts`).
- Quiet hours (9:00–20:00 local), opt-out list, max 2 attempts, max 6 minutes, max 15 contributors enforced server-side (`convex/calls.ts`).

Recorded calls on 2026-12-17:
- Calls to Twilio test number (answered by a clinic IVR): assistant disclosed AI + asked consent; no consent was given; `consentRecording=false`; no clip approved.
- Call forwarded to founder's personal phone: rang unanswered; no recording content used.
- **No human recording consent has been recorded yet.** The first consented human call is pending; the product remains gated until then.
