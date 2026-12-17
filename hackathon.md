# Hackathon log

- **Project:** Chorus
- **Event:** Build Break
- **What it does:** Calls contributors with an AI interviewer, collects one memory each with consent, and turns their voices into a film.
- **Live app:** https://chorus-jet-tau.vercel.app
- **Repo:** https://github.com/PhiBao/buildbreak
- **Frontend:** Vercel
- **Convex deployment:** https://clean-yak-411.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/workflow
- **Partner stack:** convex, workos, treg, photon, mastra, assemblyai, supermemory, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP actions, scheduled functions, file storage, realtime queries, workflows
- **Auth:** WorkOS
- **AI models:** Fireworks `auto` router (OpenAI-compatible) for the call agent and Mastra editor; Treg `replicate.image-gen.flux-schnell` for scene images
- **Started:** 2026-12-17T20:22:05Z
- **Last updated:** 2026-12-17T22:02:26Z

## Partner evidence

- **Convex:** schema, auth-scoped queries/mutations, actions, HTTP worker callbacks, workflows, rate limiter, storage, realtime board (`convex/schema.ts`, `convex/films.ts`, `convex/calls.ts`, `convex/workflows.ts`, `convex/http.ts`, `convex/renders.ts`)
- **WorkOS:** AuthKit sign-in and Convex auth config (`convex/auth.config.ts`, `src/main.tsx`, `src/ConvexProviderWithAuthKit.tsx`)
- **Treg:** chapter scene generation through Treg catalog model `replicate.image-gen.flux-schnell` (`convex/lib/treg.ts`, `convex/scenes.ts`)
- **Photon:** outbound voice line and SIP credential used by LiveKit to dial contributors (`worker/voice/agent.py`, `docs/spikes/voice-call.md`)
- **Mastra:** editor agent that plans chapter order, trims, titles and scene prompts (`convex/editor.ts`, `convex/lib/filmPlan.ts`)
- **AssemblyAI:** streaming speech-to-text and text-to-speech in the live contributor call (`worker/voice/agent.py`)
- **Supermemory:** per-organizer memory for film facts, consented call stories and recall (`convex/lib/supermemory.ts`, `convex/memories.ts`)
- **Sentry:** error capture in frontend and worker (`src/lib/sentry.ts`, `worker/voice/agent.py`, `worker/render/server.py`)

## Log

### 2026-12-17 - 9845490
Scaffolded Chorus with Convex, Vite/React, Tailwind tokens and WorkOS AuthKit; deployed frontend to Vercel and backend to Convex production with health endpoint (`convex/http.ts`, `src/App.tsx`).

### 2026-12-17 - f55b803
Built the data model and consent-first calling system: films, contributors, calls, events, clips, scenes, renders, memories and opt-outs; call state machine with quiet hours, opt-out and rate limits; durable workflow dispatching sequential calls to a Fly worker; signed worker callbacks and recording upload; Photon SIP → LiveKit → AssemblyAI → LLM outbound calls with real recordings; Treg scene image pipeline with ed25519 webhook verifier (`convex/schema.ts`, `convex/calls.ts`, `convex/workflows.ts`, `convex/http.ts`, `convex/scenes.ts`, `worker/voice/agent.py`).

### 2026-12-17 - 4a529d1
Shipped the studio: landing, new-film wizard with consent attestation and photo upload, realtime calling board with live transcripts and recording playback, clip approval with consent/trim gating, Director with Mastra plan and Treg scenes, Supermemory recall, FFmpeg 1080p render, dark-theater premiere page, Sentry monitoring, security review and honest validation record (`src/routes/FilmStudio.tsx`, `src/routes/Director.tsx`, `src/routes/Premiere.tsx`, `convex/editor.ts`, `convex/renders.ts`, `worker/render/ffmpeg_plan.py`, `docs/validation.md`).
