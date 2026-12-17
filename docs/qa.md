# Judge Q&A — Chorus

Short, honest answers. Where something is not finished or not validated, say so.

## What did you build vs reuse?

**Built during Build Break:** the Chorus product and application code — Convex schema and functions (films, contributors, calls, call events, clips, scenes, renders, memories, opt-outs), consent-first call state machine, durable call workflow, signed worker callbacks, Mastra editor integration with validated film plan + deterministic fallback, Treg scene pipeline with cost caps, Supermemory store/recall/forget, FFmpeg render worker and orchestration, the React studio/calling board/director/premiere, tests, docs and proof artifacts.

**Reused open-source/platform pieces:** Convex, WorkOS AuthKit, LiveKit Agents/Cloud, AssemblyAI SDK, Fireworks OpenAI-compatible endpoint (model `auto`), `@mastra/core` + `@ai-sdk/openai`, Treg catalog model `replicate.image-gen.flux-schnell`, Supermemory, Sentry, FastAPI, FFmpeg, React/Vite/Tailwind/fonts. See README Provenance for the full list.

## Why is each partner necessary? Could you swap it?

- **Convex (required host):** backend-of-record with realtime queries for the live calling board, durable workflows for sequential calls, scheduler for async jobs, file storage for recordings/scenes/renders, and HTTP actions for signed worker callbacks. Swapping it would mean rebuilding realtime + workflow + storage + auth-scoped functions.
- **WorkOS:** AuthKit sign-in and Convex JWT verification; organizer identity scopes every query/mutation. Swappable with another OIDC provider, but AuthKit gave hosted sign-in fast.
- **Photon:** US voice number + SIP outbound credential; LiveKit dials out through it. It is the product’s telephony identity. (Twilio was used only as a validation bridge for a non-US test phone, not a product dependency and not claimed.)
- **AssemblyAI:** streaming STT and TTS inside the live call. Swappable, but it is the speech layer that makes the phone call feel natural.
- **Mastra:** editor agent that turns transcripts into a structured film plan (order, trims, titles, scene prompts). We validate its output and fall back deterministically if the model fails; it is the “director” layer.
- **Treg:** active image-generation provider (`replicate.image-gen.flux-schnell`) for chapter scenes, polled and stored in Convex storage with a per-film cost cap. Swappable; Hedra adapter exists but its wallet was unfunded, so Hedra is not claimed.
- **Supermemory:** per-organizer memory namespace for film facts and consented call stories; recalled for call context/editor and deleted on film delete.
- **Sentry:** error capture in the React app, router error boundary, voice worker and render worker. Operational necessity, not a gimmick.

## What breaks first at scale?

1. **Voice worker capacity:** one Fly machine, 1 GB shared CPU, `min_machines_running=0`; concurrent calls will queue or hit CPU/VAD limits. Next: larger VM or autoscaling worker pool with concurrency limits.
2. **Sequential per-film calling:** the durable workflow dispatches calls one at a time; many films at once need queueing/rate-limit tuning.
3. **Telephony deliverability:** outbound calls to some countries returned 403 from Photon SIP (e.g. the founder’s +84 number); US/Canada worked. SMS fallback is planned (T07) but **not implemented**.
4. **LLM/editor latency or provider outage:** deterministic fallback keeps the film plan valid; call agent would fail gracefully to a failed call with retry.
5. **Treg balance/rate limits:** prepaid balance and per-film cost cap ($8) protect spend; exhaustion surfaces as scene error.
6. **Render worker CPU/time:** FFmpeg renders sequentially in the worker; longer films/concurrency need a render queue or separate service.
7. **Auth session persistence:** in our test browser AuthKit session can drop on hard reload; SPA navigation stays signed in.

## Why you / why this idea?

The hard part of a group tribute is not editing — it is participation. Share links sit unopened, and older relatives will not record and upload. Chorus removes the contributor’s tech burden (answer the phone and talk), asks consent first, and still gives the organizer a finished chaptered film with scenes, captions, credits and a private premiere. We built the whole path with real calls, real transcripts, real recordings, real generated scenes, a real 1080p MP4 render, real memory and real error monitoring.

## What is genuinely real vs not finished?

**Real and verified:** outbound calls through Photon SIP → LiveKit → AssemblyAI → Fireworks; live transcripts in Convex/UI; recording upload and playback; consent-first script and server-side consent gate; Treg scene generation stored in Convex; FFmpeg 24.5s 1080p MP4 from a real test recording + Treg scene; Supermemory store/recall on prod; Sentry test event delivered; 38 Convex tests + 9 worker tests passing.

**Not finished / honest gaps:**
- **No consented human contributor story yet.** The answered test line was a clinic IVR; the personal phone was asleep at 04:00–05:00 local. The consent gate correctly blocks clip approval without recorded consent. This also means the full prod path approve clip → `startRender` → premiere has not been exercised with a real consented call yet (unit/integration tests cover it; worker renderer was run directly with a real recording + scene).
- **No SMS fallback / STOP handler** (planned T07; Photon voice is live and load-bearing, SMS is not claimed). Call-time “take me off”/remove requests now persist an opt-out hash.
- **No payments/checkout**; $49/film is a pricing hypothesis.
- **Trim UI** has start/end sliders (15–45s, bounded by recording length); the editor can still re-trim within the call plan.
- **Hedra not active** (unfunded wallet); code adapter exists as optional provider, not claimed. Treg is active for images and Lyria score; photos are used in the render montage.

## How do you handle consent and privacy?

Every call opens with disclosure: Chorus is an AI helper calling for the organizer, then asks permission to record and use a short clip. Declining or being a minor ends the call; `clips.create` rejects calls without `consentRecording === true`. Organizer must attest each contributor is known, 18+, and glad to hear from them. Server enforces quiet hours 09:00–20:00 local, opt-out hash list, max 2 attempts, max 6 minutes, max 15 contributors, and rate limiting on call starts. Public premiere links return only whitelisted fields, are revocable/rotatable, and are `noindex`. Film delete removes DB rows, Convex storage assets and schedules Supermemory deletion. No analytics; Sentry payloads omit phone numbers/transcripts/secrets.

## Why phone calls instead of a web form or WhatsApp?

The people with the best stories are often the least likely to click a link, record a video and upload it. A short warm phone call has near-zero tech burden and lets Chorus ask one gentle follow-up. The tradeoff is telephony cost and compliance work, which is why consent, quiet hours and opt-out are built in from the start.

## Why Mastra + deterministic fallback?

Mastra turns messy transcripts into a structured plan (chapter order, trims, titles, scene prompts) without hand-written heuristics. We never trust model output blindly: `filmPlan.ts` validates clip ids, trim bounds, counts and text lengths, and a deterministic fallback always produces a valid plan if the agent errors or returns invalid JSON.

## Why Treg instead of Hedra?

Hedra’s wallet was $0 (`INSUFFICIENT_BALANCE`) and the founder chose not to fund it. Treg is a Build Break partner and exposes `replicate.image-gen.flux-schnell` at $0.003/image; the pipeline submits, polls and stores real scenes with a cost cap. Hedra’s adapter/webhook verifier remains in code as optional; we do not claim Hedra in the partner stack.

## What did you use AI tools for?

Built with the OpenCode coding agent; planning/spec files live outside the repo in `~/common/discovery/buildbreak/build/`. `hackathon.md` is the evidence-based in-repo log. All product claims are backed by code and real run records in `docs/proof/`.

## What happens after the hackathon?

1. Run consented daytime validation with 5 real contributors (family/friends) and record metrics: answer rate, consent rate, talk time, usable clip yield, approval rate, time to film, cost, willingness to pay.
2. Close the consent gap and rehearse the 4-minute demo twice with real contributors.
3. Add Photon SMS fallback + STOP handler.
4. Add adjust-trim UI and share revoke/rotate controls in the UI.
5. Harden worker scaling/queueing and telephony deliverability; consider Treg music/opening motion if budget allows.
6. Decide pricing/checkout after buyer interviews; keep the consent-first model.

## If the live call fails during the demo?

Use the confirmed backup contributor in the same session; if both fail, show the real call board and proof artifacts and say plainly that the live human call is pending. We will not play a recording or scripted call as a live demo. See `docs/demo.md` failure controls.

## Can you show a film right now?

Only the real test-call board + renderer proof MP4 are available today; there is **no consented contributor film** yet, so we will not present a test/IVR clip or synthetic audio as a finished Chorus film. The populated premiere layout is covered by tests (`convex/tests/premiere.test.ts`) and ready for the first consented clip.
