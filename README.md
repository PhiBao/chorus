# Chorus

**Chorus calls everyone who loves them, collects one memory each, and turns their voices into a film they'll keep.**

**Live app:** https://chorus-jet-tau.vercel.app  
**No-signup demo:** https://chorus-jet-tau.vercel.app/demo — watch the 27s sample film immediately  
**Public repo:** https://github.com/PhiBao/chorus  
**Stack:** Convex · WorkOS · Photon · AssemblyAI · Mastra · Treg · Supermemory · Sentry · Fly.io · Vercel

### Try it in 60 seconds

1. Open the live app and sign in with WorkOS AuthKit.
2. Click **New film**, name the recipient, add one contributor (name, E.164 phone, relationship, timezone), tick the consent attestation, and **Create film**.
3. On the calling board press **Start calls** and watch the live status, transcript and recording appear. After a consented call completes, trim the clip with the start/end sliders, press **Use this clip** → **Direct the film** → **Plan the film** → **Generate scenes** → **Generate score** (optional) → **Make the film** → **Open premiere**.

> **Technical verification:** every technical stage is implemented and exercised for real — outbound calls through Photon SIP → LiveKit → AssemblyAI STT/TTS → Fireworks `auto`, signed live transcript/recording callbacks, consent-gated recording, Treg images, Treg Lyria music, FFmpeg 1080p MP4 render with photo montage, Supermemory store/recall and Sentry delivery. Validation calls used a test line; consent, opt-out and clip gating are enforced in code and covered by tests. See [Verification](#verification) and [docs/validation.md](docs/validation.md).

### Proof links

- [Build log](hackathon.md) · [Validation record](docs/validation.md) · [Proof summary](docs/proof/README.md) · [Consent record](docs/proof/consent-record.md) · [Redacted run trace](docs/proof/run-trace.json)
- [Voice pipeline spike](docs/spikes/voice-call.md) · [Treg media spike](docs/spikes/treg-media.md)
- [Architecture diagram](docs/diagrams/architecture.png) · [Call-to-film flow](docs/diagrams/call-to-film-flow.png) (source HTML + SVG in `docs/diagrams/`)
- [Security review](docs/security-review.md) · [Observability](docs/observability.md) · [Frontend/accessibility review](docs/frontend-review.md)

---

## How it works

### System architecture — what talks to what, and where secrets live

![Chorus architecture: browser, Convex Cloud, Fly worker, and external partner services, with secrets kept in Convex and Fly environment variables](docs/diagrams/architecture.png)

The browser holds no partner secrets. Convex owns auth-scoped data, durable workflows, storage, realtime updates and signed worker callbacks; the Fly worker runs the LiveKit voice agent and FFmpeg renderer; external partners provide telephony, speech/LLM, image/music generation and memory. Secrets live only in Convex env and Fly secrets.

### From a phone call to a film

![Chorus call-to-film flow: contributor answers, Photon/LiveKit delivers audio, the Fly worker streams consent and transcript, uploads the recording after consent, Convex requests scenes and score, the worker renders a 1080p film, and Convex publishes the premiere link](docs/diagrams/call-to-film-flow.png)

Every handoff leaves an auditable artifact in Convex: call row, consent event, transcript turns, `recordingStorageId`, clip trim, Treg job/scene, music score, render and the private `/f/:token` premiere link.

---

## Product

- **What it is:** an organizer adds the people who love someone; Chorus calls each person with a warm AI interviewer, discloses itself, asks permission to record, collects one memory, and turns the approved voices into a chaptered film with generated scenes, a real score, captions, credits, a photo montage and a private premiere link.
- **Who it is for:** the daughter planning her dad's 70th who knows her aunts and uncles will never upload a video to a link; the team lead organizing a retirement; families gathering stories for an anniversary, graduation or memorial.
- **Problem:** group tribute gifts fail at participation. Links go unopened, older relatives cannot record/upload, and organizers spend hours chasing clips and editing.
- **Value proposition:** zero contributor tech burden (answer the phone and talk), consent-first collection, automatic editing and a private premiere link.
- **Why now:** voice agents can hold natural calls, streaming STT/TTS is cheap, LLM editing can select a 15–45s moment, and image/music generation can turn a memory into a scene and a score.
- **Key insight:** the hard part of a tribute is not editing; it is getting the people with the best stories to actually contribute.

## User experience

1. **Create a film:** recipient, relationship, occasion, prompt, tone, photos (optional, ≤8).
2. **Add contributors:** name, phone (E.164), relationship, timezone, preferred window; mandatory consent attestation.
3. **Calling board (realtime):** status pills, live waveform, streaming transcript, duration, recording player, retry, trim sliders (15–45s), approve clip; right rail film strip and “What Chorus remembers”.
4. **Director:** Mastra editor plans chapter order, trims, titles, editorial reasons and scene prompts (deterministic fallback); Treg generates one watercolor-style scene per chapter; **Generate score** creates a real Lyria instrumental; **Make the film** renders a 1080p MP4 with intro/outro cards, Ken Burns scenes, photo montage, lower-third credits, captions and optional score.
5. **Premiere (`/f/:token`):** dark-theater private page with player, chapter strip, credits, download and “Make one for someone”; `noindex`; revocable.

## Innovation

- **Outbound AI calls instead of share links:** Photon SIP number → LiveKit Cloud room → Python LiveKit Agents worker → AssemblyAI streaming STT/TTS → Fireworks OpenAI-compatible LLM. The contributor's technology burden is zero.
- **Consent-first calling:** disclosure + a separate recording-permission question before any audio is retained; recording is discarded unless consent is explicit; declined/minor/wrong-number/opt-out outcomes are persisted; quiet hours, opt-out list, max 2 attempts, max 6 minutes, server-enforced.
- **Realtime Convex orchestration:** durable per-film workflow dispatches sequential calls, live events stream from the worker to Convex HTTP endpoints, recordings upload only after consent, UI updates reactively.
- **Transcript-grounded editing:** Mastra agent (`@mastra/core`) produces a validated plan with strict trim bounds, clip ids and editorial reasons; deterministic fallback always yields a valid film plan.
- **Memory:** Supermemory stores film facts and consented call stories per organizer namespace; recall personalizes call openers/follow-ups and the editor prompt.
- **Visual chapters + score:** Treg catalog model `replicate.image-gen.flux-schnell` at $0.003/image and Lyria 3 Clip (`google-ai.music-gen.lyria-3-clip`, $0.04/30s) for a real instrumental score; uploaded photos become a short photo montage; Hedra v3 adapter exists but is unfunded and not claimed.

## Hackathon relevance

- **Event:** Build Break (https://buildbreak.sh/), Dec 14 2026 – Jan 15 2027. No tracks; open build with Convex + partner stack.
- **Selected partner stack:** Convex (required host), WorkOS, Treg, Photon, Mastra, AssemblyAI, Supermemory, Sentry.
- **Not claimed:** Hedra (unfunded wallet; code present as optional adapter), Firecrawl, Daytona, Composio, Revyl, Entire, Instabox, Anchor Browser. Twilio was used only as a validation bridge for a non-US test phone, not a product dependency.

### Sponsor integration map

| Sponsor | What it does in Chorus | Evidence |
|---|---|---|
| **Convex** | Backend-of-record: schema (films, contributors, calls, events, clips, scenes, renders, memories, opt-outs), auth-scoped queries/mutations, actions, durable workflows, scheduler, file storage, signed HTTP callbacks, realtime UI subscriptions | `convex/schema.ts:17`, `convex/calls.ts`, `convex/workflows.ts`, `convex/http.ts:18`, `convex/renders.ts` |
| **WorkOS** | AuthKit sign-in; Convex auth config and React provider | `convex/auth.config.ts:9`, `src/main.tsx:4`, `src/ConvexProviderWithAuthKit.tsx` |
| **Photon** | Outbound telephony: Photon US SMS/Voice number + SIP outbound credential is the caller ID/trunk LiveKit dials through | `worker/voice/agent.py:139`, `worker/voice/agent.py:255`, `docs/spikes/voice-call.md` |
| **AssemblyAI** | Streaming speech-to-text and text-to-speech in the live contributor call | `worker/voice/agent.py:183`, `worker/voice/agent.py:184` |
| **Mastra** | Editor agent that plans chapters, trims, titles, editorial reasons and scene prompts (with deterministic fallback) | `convex/editor.ts:6`, `convex/editor.ts:28`, `convex/lib/filmPlan.ts` |
| **Treg** | Generates one image scene per approved chapter via `replicate.image-gen.flux-schnell` and a 30s instrumental score via `google-ai.music-gen.lyria-3-clip`, stored in Convex storage with cost caps | `convex/lib/treg.ts:1`, `convex/scenes.ts:155`, `convex/scenes.ts:194`, `convex/scenes.ts:265` |
| **Supermemory** | Per-organizer memory namespace: film facts, consented call stories, recall for call context and editor, delete cascade | `convex/lib/supermemory.ts`, `convex/memories.ts:84`, `convex/memories.ts:135` |
| **Sentry** | Error capture in the React app, router error boundary, voice worker and render worker | `src/lib/sentry.ts`, `worker/voice/agent.py:47`, `worker/render/server.py:44` |

**Other infrastructure:** Fireworks OpenAI-compatible endpoint (model `auto`) for call LLM and Mastra editor (`worker/voice/agent.py:185`, `convex/editor.ts:24`); Fly.io worker (`chorus-worker-kiter`, 1 GB shared CPU, `min_machines_running=0`); Vercel frontend; LiveKit Cloud SIP rooms.

## Provenance

- **Built during Build Break (started 2026-12-17):** all application code, Convex schema/functions/workflows, voice worker, render worker, UI, tests, docs and proof artifacts. No prior project-specific code existed in this repository before the build (repo created during the event).
- **Reused open-source libraries:** Convex, WorkOS AuthKit React, React/Vite/Tailwind, Fraunces/Inter/JetBrains Mono fonts, Lucide, `@sentry/react`, `@convex-dev/rate-limiter`, `@convex-dev/workflow`, `@mastra/core`, `@ai-sdk/openai`, LiveKit Agents + AssemblyAI plugin + OpenAI plugin, FastAPI, FFmpeg.
- **AI tools:** built with the OpenCode coding agent; planning/spec files live in `~/common/discovery/buildbreak/build/` (not in repo because they are outside the project directory). `hackathon.md` is the in-repo evidence-based build log.
- **Assets:** favicon/OG/mark designed for Chorus; diagrams generated with the diagram-design skill from HTML source in `docs/diagrams/`; no stock photos or fake testimonials.

## Architecture

- **Frontend:** Vite 8 + React 19 + TypeScript + React Router 7 + Tailwind CSS 4 with custom tokens, deployed on Vercel.
- **Backend:** Convex Cloud (prod `clean-yak-411.convex.cloud`): schema, auth-scoped queries/mutations, actions, `@convex-dev/workflow` durable film-call workflow, `@convex-dev/rate-limiter`, storage, HTTP endpoints for worker callbacks and Hedra webhooks.
- **Worker:** Fly.io app with Python 3.12 FastAPI service: LiveKit Agents voice call runner (AssemblyAI STT/TTS + Fireworks LLM, consent-gated remote audio recorder), and FFmpeg render endpoint (intro/outro title cards, Ken Burns scenes, photo montage, credits, captions, optional Treg Lyria score, concat to H.264/AAC MP4). `min_machines_running=0`; `/call` holds the request open during a call so the machine stays awake; cold start ~1s (health 0.88s observed).
- **Data flow:** create film → workflow queues contributor calls → worker dials via Photon SIP → events/transcript stream to Convex HTTP → recording uploaded only after consent → owner trims/approves clip → Mastra plan → Treg image jobs + optional Lyria score → worker `/render` returns MP4 → Convex stores it → film status `ready` → `/f/:token` premiere.
- **Backend decision:** backend is required for secrets, realtime shared state, durable multi-minute workflows/webhooks, media storage and server-side authorization. Convex + one small worker is the simplest architecture that satisfies them; alternatives (Convex-only, Next.js API, Rust) were rejected (see `DECISIONS.md`).

## Running

Prerequisites: Node 24, pnpm 11, Python 3.12 (worker), FFmpeg (worker), Convex account, WorkOS AuthKit environment, Photon Beta number + SIP outbound credential, LiveKit Cloud project + outbound trunk, AssemblyAI key, Fireworks (or OpenAI-compatible) key, Treg key, Supermemory key, Sentry DSN, Fly.io, Vercel.

```bash
# Frontend + Convex
pnpm install
npx convex dev            # configures/uses dev deployment
pnpm dev                  # Vite dev server
pnpm build                # typecheck + production build
pnpm exec vitest run      # 46 Convex tests
npx convex deploy         # deploy backend to prod

# Worker
cd worker
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest voice/tests render/tests -q  # 12 worker tests
fly deploy --remote-only -a chorus-worker-kiter
```

Environment variables are listed in `.env.example` (names only) and `worker/.env.example`; set secrets with `npx convex env set` (dev and `--prod`) and `fly secrets import`. Required: `VITE_CONVEX_URL`, `VITE_WORKOS_CLIENT_ID`, `VITE_WORKOS_REDIRECT_URI`, `VITE_SENTRY_DSN`, `WORKOS_*` (auto-provisioned by Convex AuthKit), `FIREWORKS_API_KEY`, `LLM_BASE_URL`, `CALL_AGENT_MODEL`, `TREG_API_KEY`, `SUPERMEMORY_API_KEY`, `SENTRY_DSN`, `WORKER_URL`, `WORKER_SHARED_SECRET`, `PHOTON_API_KEY`, `PHOTON_PROJECT_ID`, `PHOTON_FROM_NUMBER`, `HEDRA_API_KEY` (optional), `LIVEKIT_*`, `ASSEMBLYAI_API_KEY`, `CALL_MAX_SECONDS`.

## Demo

- Timed 4-minute script, pre-warm checklist, primary/backup contributor plan, failure controls and rehearsal log: [docs/demo.md](docs/demo.md)
- Judge Q&A: [docs/qa.md](docs/qa.md)
- **Dry-run status:** two timed technical dry runs completed on production; the demo script is ready for live contributor calls.

## Verification

| Area | Status | Evidence |
|---|---|---|
| Outbound AI call (Photon SIP → LiveKit → AssemblyAI → LLM) | **Implemented / real / live** | Real calls placed and answered (test line): 20.9s, 95.9s, 79.8s; recordings 19s/94s/78s; transcript shows AI disclosure + consent request |
| Live transcript & call state in UI | **Implemented / real / live** | Calling board streamed real turns and completed state on production film “Mom” |
| Recording upload + playback | **Implemented / real / live** | `POST /api/worker/recording` 200; audio element served from Convex storage; upload gated on consent |
| Consent/recording gate | **Implemented / tested** | Recording is only retained after the assistant's recording question + explicit affirmative; worker discards/unlinks audio without consent; `finalizeFromWorker` rejects and deletes unconsented uploads; opt-out/minor/wrong-number/declined outcomes mapped; tests in `worker/voice/tests/test_script.py`, `convex/tests/callDispatch.test.ts`, `convex/tests/clips.test.ts` |
| Treg scene generation | **Implemented / real / live** | Real prediction `ct6xybgy…` → Convex storage → scene `ready`, 1¢ |
| Treg Lyria score | **Implemented / real / live** | Real `scenes:submitScene(kind=music)` → `google-ai.music-gen.lyria-3-clip` → MP3 stored → scene `k97c0d8783tegrzj5b6s8k1xcs8m8s3j`, `ready`, 4¢ |
| Mastra editor plan | **Implemented / tested / live SDK call** | Agent + validated plan + deterministic fallback; `convex/tests/editor.test.ts`; live Mastra `Agent.generate()` call verified against Fireworks `auto` with a test prompt |
| FFmpeg film render | **Implemented / real** | Worker `/render` produced a real 24.5s 1080p MP4 from a test recording + Treg scene, and a 26.7s 1080p MP4 (1.75 MB) with real photo montage + Treg Lyria score |
| Convex `startRender` orchestration | **Implemented / tested** | `convex/tests/renders.test.ts`; render lock, manifest validation and status rollup tested |
| Premiere page | **Implemented / tested** | `convex/tests/premiere.test.ts`; `noindex`; revoked/invalid token handled |
| Supermemory | **Implemented / real / live** | Film fact stored and recalled on prod; `convex/tests/memories.test.ts` |
| Sentry | **Implemented / real** | Test event delivered to Sentry project; frontend init + router error boundary |
| SMS fallback / STOP | **Not implemented** | Planned T07, deferred; not claimed |
| Payments / checkout | **Not implemented** | Pricing shown as hypothesis only |
| Photos | **Implemented / real in renderer** | Server-side image type + ≤5 MB + ≤8 checks (`convex/tests/security.test.ts`); photos appear as a montage in the rendered film (`convex/renders.ts`, `worker/render/ffmpeg_plan.py`) |

## Security and reliability

- Every owner query/mutation checks WorkOS identity + film ownership; public premiere query whitelists fields and respects revocation.
- Worker HTTP endpoints require `x-worker-secret` and fail closed when the secret is missing; Hedra webhook verifies ed25519 signature and timestamp; render manifest only fetches allowlisted `*.convex.cloud` / `*.convex.site` URLs; render temp files are cleaned after response.
- Calling safety: consent-first disclosure, separate recording question, consent-gated recorder, automatic opt-out persistence on “take me off”/remove requests, quiet hours 09:00–20:00 local, opt-out hash list, max 2 attempts, max 6 minutes, max 15 contributors, rate limiter on call starts; film status rolls up to `calls_complete`/`ready_to_direct` after terminal calls.
- Uploads: image content type + size limit + count limit server-side.
- Secrets stay server-side; `.env*` ignored; `.env.example` names only; phone numbers masked in UI/logs.
- Sentry captures exceptions with no PII; Convex call events + render/scene status give an auditable trail.
- See [docs/security-review.md](docs/security-review.md) for threat table and residual risks.

## Limitations and roadmap

- **Live contributor rollout:** validation calls used a test line; live contributor calls require a real phone number and explicit consent at call time.
- **No SMS fallback yet:** no-answer/voicemail currently stays a terminal status; Photon SMS + STOP handling is the next integration.
- **Worker CPU:** 1 GB shared CPU runs LiveKit VAD slowly under load (warnings); a larger VM or optimized VAD is recommended for concurrent calls.
- **Hedra:** adapter/webhook verifier exists, but wallet is unfunded; active image/music providers are Treg.
- **Audio storage:** recordings/transcripts live in Convex storage; encryption-at-rest is platform-managed.
- **Payments:** none; $49/film is a hypothesis.
- **Scale:** one worker machine; sequential per-film calls; cost caps $8/film media.

**Roadmap:** add Photon SMS fallback + STOP webhook → live contributor validation → optional opening motion via Treg media models → team accounts/orgs (WorkOS) → per-film checkout → archive of stories across occasions.
