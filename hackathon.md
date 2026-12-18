# Hackathon log

- **Project:** Chorus
- **Event:** Build Break
- **What it does:** Calls contributors with an AI interviewer, collects one memory each with consent, and turns their voices into a chaptered film with scenes, captions, a real Lyria score, a photo montage and a private premiere.
- **Live app:** https://chorus-jet-tau.vercel.app
- **Repo:** https://github.com/PhiBao/chorus
- **Frontend:** Vercel
- **Convex deployment:** https://clean-yak-411.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/workflow
- **Partner stack:** convex, workos, treg, photon, mastra, assemblyai, supermemory, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP actions, scheduled functions, file storage, realtime queries, workflows
- **Auth:** WorkOS
- **AI models:** Fireworks `auto` router (OpenAI-compatible) for the call agent and Mastra editor; Treg `replicate.image-gen.flux-schnell` for scene images and `google-ai.music-gen.lyria-3-clip` for the score
- **Started:** 2026-12-17T20:22:05Z
- **Last updated:** 2026-12-18T21:13:04Z

## Partner evidence

- **Convex:** schema, auth-scoped queries/mutations, actions, HTTP worker callbacks, workflows, rate limiter, storage, realtime board (`convex/schema.ts`, `convex/films.ts`, `convex/calls.ts`, `convex/workflows.ts`, `convex/http.ts`, `convex/renders.ts`)
- **WorkOS:** AuthKit sign-in and Convex auth config (`convex/auth.config.ts`, `src/main.tsx`, `src/ConvexProviderWithAuthKit.tsx`)
- **Treg:** chapter scene generation (`replicate.image-gen.flux-schnell`) and score generation (`google-ai.music-gen.lyria-3-clip`) (`convex/lib/treg.ts`, `convex/scenes.ts`)
- **Photon:** outbound voice line and SIP credential used by LiveKit to dial contributors (`worker/voice/agent.py`, `docs/spikes/voice-call.md`)
- **Mastra:** editor agent that plans chapter order, trims, titles and scene prompts (`convex/editor.ts`, `convex/lib/filmPlan.ts`)
- **AssemblyAI:** streaming speech-to-text and text-to-speech in the live contributor call (`worker/voice/agent.py`)
- **Supermemory:** per-organizer memory for film facts, consented call stories and recall (`convex/lib/supermemory.ts`, `convex/memories.ts`)
- **Sentry:** error capture in frontend and worker (`src/lib/sentry.ts`, `worker/voice/agent.py`, `worker/render/server.py`)

## Log

### 2026-12-17 - 9845490
Scaffolded Chorus with Convex, Vite/React, Tailwind tokens and WorkOS AuthKit; deployed frontend to Vercel and backend to Convex production with health endpoint (`convex/http.ts`, `src/main.tsx`, `src/routes/Landing.tsx`).

### 2026-12-17 - f55b803
Built the data model and consent-first calling system: films, contributors, calls, events, clips, scenes, renders, memories and opt-outs; call state machine with quiet hours, opt-out and rate limits; durable workflow dispatching sequential calls to a Fly worker; signed worker callbacks and recording upload; Photon SIP → LiveKit → AssemblyAI → LLM outbound calls with real recordings; Treg scene image pipeline with ed25519 webhook verifier (`convex/schema.ts`, `convex/calls.ts`, `convex/workflows.ts`, `convex/http.ts`, `convex/scenes.ts`, `worker/voice/agent.py`).

### 2026-12-17 - 4a529d1
Shipped the studio: landing, new-film wizard with consent attestation and photo upload, realtime calling board with live transcripts and recording playback, clip approval with consent/trim gating, Director with Mastra plan and Treg scenes, Supermemory recall, FFmpeg 1080p render, dark-theater premiere page, Sentry monitoring, security review and honest validation record (`src/routes/FilmStudio.tsx`, `src/routes/Director.tsx`, `src/routes/Premiere.tsx`, `convex/editor.ts`, `convex/renders.ts`, `worker/render/ffmpeg_plan.py`, `docs/validation.md`).

### 2026-12-17 - 1755621
Wrote the submission-quality README with product, UX, innovation, sponsor map with file/line evidence, provenance, architecture, running, verification, security and honest limitations; audited `.env.example` to names only; refreshed `hackathon.md` with redaction scan (`README.md`, `.env.example`, `hackathon.md`).

### 2026-12-17 - 1dd2b6e
Created two product-palette SVG diagrams: system architecture with trust boundaries/secrets, and call-to-film flow with proof artifacts at each step; linked both from README (`docs/diagrams/architecture.svg`, `docs/diagrams/call-to-film-flow.svg`).

### 2026-12-17 - 4e2fd97
Designed the Chorus mark (three speech-wave bars in a rounded film gate), exported SVG/ICO/32px/180px/512px/maskable icons, made a 1200×630 OG image with a real Treg scene frame, added manifest and full metadata (`public/`, `index.html`, `src/components/Wordmark.tsx`).

### 2026-12-17 - 06369f2
Completed anti-slop and accessibility review: darkened muted text and primary CTAs for contrast, removed the fake landing quote and leftover Vite scaffold CSS/App, fixed the CallCard consent gate (requires `consentRecording === true` and ≥15s), restored focus rings, added labels/live regions, synced form defaults and duplicate-phone validation, added contributor counts; captured desktop/mobile screenshots and wrote `docs/frontend-review.md` (`src/routes/*`, `src/components/*`, `convex/films.ts`, `docs/review/`).

### 2026-12-17 - 58fc7b5
Wrote the timed 4-minute demo script, pre-warm checklist, primary/backup contributor plan, failure controls, two timed technical dry-run timings, and honest judge Q&A (`docs/demo.md`, `docs/qa.md`). Human-contributor rehearsals remain pending because no consented contributor was available during their local daytime; the consent gap is documented, not hidden.

### 2026-12-17 - 4639970
Prepared the Gate 3 draft submission package outside the repo (`build/submission/SUBMISSION.md`, `QA.md`, `CHECKLIST.md`), verified live form fields from the client bundle, ran logged-out access checks (all existing public links 200), scored the finalist bar honestly (7.0 average; WOW 6, demo 5) and redacted the SIP trunk identifier in the voice spike doc. Nothing submitted; final deploy/health/render verification run for T26.

### 2026-12-17 - 69b17a5
Hardened the consent contract: recording is gated on the assistant's separate recording question plus an explicit affirmative, audio is discarded/unlinked without consent, Convex rejects and deletes unconsented uploads, opt-out requests persist a phone hash, and minor/wrong-number/declined outcomes map to terminal call statuses (`worker/voice/script.py`, `worker/voice/agent.py`, `convex/calls.ts`, tests).

### 2026-12-17 - 661629b
Fixed film state and clip handling: film status rolls up to `calls_complete`/`ready_to_direct`, trims are bounded by actual recording length, `films.updatePlan` validates plans server-side, active renders are locked, and the calling board has accessible start/end trim sliders (`convex/calls.ts`, `convex/clips.ts`, `convex/films.ts`, `convex/renders.ts`, `src/components/CallCard.tsx`).

### 2026-12-17 - 3f22656
Wired the remaining media pipeline: uploaded photos become a rendered photo montage, Treg Lyria (`google-ai.music-gen.lyria-3-clip`, $0.04/30s) generates a real score from `musicPrompt`, Director has a Generate score button/audio preview, worker auth fails closed, and render temp dirs are cleaned (`convex/scenes.ts`, `convex/lib/treg.ts`, `src/routes/Director.tsx`, `worker/render/ffmpeg_plan.py`).

### 2026-12-17 - 9a1c7bc
Added an editorial `reason` to each Mastra/fallback chapter plan and surfaced it in the Director (`convex/lib/filmPlan.ts`, `src/routes/Director.tsx`). Real verification after deploy: Treg Lyria score stored on prod (scene `k97c0d8783tegrzj5b6s8k1xcs8m8s3j`, 4¢) and a 26.7s 1080p MP4 with photo montage + score rendered by the Fly worker (1.75 MB).

### 2026-12-17 - 8d199a4
Reframed README verification around technical proof, embedded diagram-design architecture and call-to-film diagrams (HTML source + exported SVG/PNG), and updated repo links after renaming the public repo to `PhiBao/chorus`.

### 2026-12-18 - d9a3bed
Brought the demo to the public page with zero setup: added the 26.7s real technical sample film (real validation-line call audio + Treg scene + Lyria score + FFmpeg render), a public `/demo` walkthrough with production screenshots and proof links, and a playable hero demo above the fold (`src/routes/Demo.tsx`, `src/routes/Landing.tsx`, `public/demo-film.mp4`, `public/demo-scene.jpg`).

### 2026-12-18 - 6fa4991
Highlighted the demo path: `Watch the 27s demo` is now the primary vermilion CTA with a play icon on the landing page, and a persistent `Watch demo` button appears in the header on every page (`src/routes/Landing.tsx`, `src/components/AppShell.tsx`).

### 2026-12-18 - a2f77e2
Refreshed desktop/mobile screenshots for the public demo player and highlighted CTA, and updated README with the no-signup demo link (`docs/screenshots/`, `README.md`).
