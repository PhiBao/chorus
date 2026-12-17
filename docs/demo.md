# Demo script + rehearsal log — Chorus (T24)

## Status (honest)

**Two timed technical dry runs completed** on the production app on 2026-12-17. **Human-contributor rehearsals are not completed** because no consented contributor was available during their daytime window (the only reachable personal phone was asleep at 04:00–05:00 local; the answered US test line is a clinic IVR and cannot consent). The script below is ready to run; it must be rehearsed twice with a confirmed consented contributor before it is presented as a live demo. Nothing in this file is a submission video or voiceover.

## 4-minute live demo script

Total target: **3:55**, leaving 5 seconds buffer. No phone numbers or personal data on screen.

| Time | Beat | What to show / say | Proof on screen |
|---|---|---|---|
| 0:00–0:10 | Identity | Landing page. “Chorus calls everyone who loves them, collects one memory each, and turns their voices into a film they’ll keep.” Point at the mark and the three steps. | Live app landing; custom mark/OG identity |
| 0:10–0:45 | A real film chapter | Open the pre-warmed film (signed-in Studio tab). Show the calling board: contributor card, real recording player, live transcript with AI disclosure + consent question, and the approved clip in the film strip. Say what the contributor actually said (one sentence). | Convex call row, recording URL, transcript, approved clip |
| 0:45–1:45 | Live call on a real contributor | Press **Call now** on the primary contributor (already consented to participate and attested by organizer). On speaker: Chorus discloses it is an AI helper, asks permission to record, collects one memory, follows up once, ends. Show live transcript and waveform updating in the board. | Real outbound call via Photon SIP → LiveKit → AssemblyAI → LLM; live Convex events |
| 1:45–2:20 | Review + approve | Recording appears. Play 3–5 seconds, then press **Use this clip**. Show the clip appear in the film strip and **Direct the film** enable. Point out the server-side consent gate. | `clips.create` consent check; film strip update |
| 2:20–3:00 | Direct + scenes | In Director press **Plan the film** (Mastra editor or deterministic fallback) and **Generate scenes**. Show chapter order, trim, title and a real Treg scene appearing. | `editor.ts` plan; Treg prediction id; Convex storage scene |
| 3:00–3:35 | Film + premiere | Press **Make the film**. Show rendered 1080p MP4 in the preview, then open the dark-theater premiere link `/f/:token`: player, chapter strip, credits, download. | `renders.ts` + Fly FFmpeg worker; premiere query whitelist |
| 3:35–3:50 | Proof + partner stack | Briefly show README proof links / Convex dashboard row counts: calls, events, clips, scenes, renders, memories. Name the stack: Convex, WorkOS, Photon, AssemblyAI, Mastra, Treg, Supermemory, Sentry. | `README.md`, `docs/proof/`, Convex tables |
| 3:50–4:00 | Close | “The hard part of a tribute is participation. Chorus makes it one phone call. Today it runs end to end; next we validate 5 consented contributors and add SMS fallback.” | Honest status |

## Primary + backup contributor plan

- **Primary contributor:** a consented adult who has agreed to be recorded and to hear from Chorus; available in their local 09:00–20:00 window. Must be confirmed before the demo; **not yet confirmed** (0 confirmed as of 2026-12-17).
- **Backup contributor:** a second consented adult, also confirmed and awake in their local calling window; used if the primary does not answer or the call drops. **Not yet confirmed.**
- Both must be added to the pre-warmed demo film with the organizer attestation checked; no phone numbers are written in this doc.
- Do not use a scripted call, replayed audio, actor or synthetic callee as the live demo. If neither real contributor answers, stop the live-call beat and show the existing real call board + proof links honestly, stating that the consented human call is pending.

## Pre-warm checklist (do 10–15 minutes before)

1. Open and keep signed in: landing tab, Studio tab, demo film board tab, Director tab, README proof tab, Convex dashboard tab. Avoid a hard reload after sign-in (AuthKit session persistence is a known limitation in our test browser).
2. Confirm primary + backup contributors are awake and expecting the call; test speaker volume; silence notifications.
3. Verify worker health: `GET https://chorus-worker-kiter.fly.dev/health` and `/render/health`; verify `GET https://clean-yak-411.convex.site/health`.
4. Verify Treg balance covers at least 2–3 images; verify the demo film has a consented approved clip for the 0:10–0:45 beat (or use the 0:10–0:45 beat to show a real call from the pre-warm if no prior clip exists).
5. Confirm the demo film timezone/call window includes the contributor’s local time; confirm no opt-out and attempts remaining.
6. Pre-warm the Fly worker with a harmless health request; keep the tab focused.
7. Have a backup plan if the live call fails (below).

## Failure controls

| Failure | Control |
|---|---|
| Primary call no-answer / failed / voicemail | Use **Retry call** once if attempts remain; if it fails again, switch to the confirmed backup contributor and press **Call now** in the same session. Never play a recording as a fake live call. |
| Both real contributors unavailable | Say plainly that the live human call is pending; show the real test-call board and proof artifacts; reschedule the demo. |
| Quiet hours rejection | Fix the contributor timezone/window to their local daytime before the demo; the server correctly enforces 09:00–20:00. |
| Worker cold start / call connect delay | `/call` holds the request open; wait up to ~15s while narrating the architecture. Do not press Call now twice. |
| Scene generation slow or fails | Continue narrating; if still pending after ~20s, show the fallback path: the renderer uses a typographic chapter card when no scene asset exists (`worker/render/ffmpeg_plan.py`), and the Director shows the scene error. Re-run scenes after the demo if needed. |
| Render fails / slow | Show the error state and retry; if it fails again, show the worker `/render` proof MP4 and explain the renderer path. Do not claim it is a consented film. |
| Auth session drops on hard reload | Stay in the pre-warmed SPA tab; do not hard-refresh. If it drops, click Sign in (fast re-auth) and continue. |
| Treg balance exhausted | Stop scene generation; show existing scene or fallback card; note cost cap/balance. |

## Rehearsal log

### Run 1 — cold technical dry run (2026-12-17 UTC)

- Fresh browser tab → landing load: **2.2s**.
- Click **Start a film** → WorkOS AuthKit sign-in → Studio shell: **2.5s**; films loaded **0.8s**.
- Open film “Mom” calling board: **~0.3s** after films loaded (cold total landing → board **~5.8s**).
- Observed: live call board shows two completed real test calls, recording players, transcripts, consent-not-given explanation, memory panel; **Use this clip** correctly hidden because consent was not given.
- Issues: the first timing loop used a case-sensitive text wait and over-counted (CSS uppercase); re-measured with case-insensitive waits. AuthKit session can drop on a hard reload; SPA navigation stays signed in.

### Run 2 — pre-warmed technical dry run (2026-12-17 UTC)

- Film board → Studio → film board: **0.6s** total (0.3s + 0.3s).
- Film board → Director (empty state): **0.2s**.
- Director shows honest “No approved clips yet” because no consented clip exists; populated Director and Premiere screens are covered by tests but not yet exercised in prod.
- Issues: no human contributor available at 05:00 local; live-call + approve → scenes → render → premiere beats could not be rehearsed with a real contributor. **Human-contributor rehearsals: 0/2 completed.** Blocker is the same consent gap documented in `docs/validation.md`; it must be closed before Gate 3 submission/demo.

## Before presenting

- [ ] Primary contributor confirmed and consented (local daytime).
- [ ] Backup contributor confirmed and consented.
- [ ] Two full end-to-end rehearsals completed with real contributors; timings recorded and script trimmed to ≤4:00.
- [ ] Demo film has at least one approved consented clip for the 0:10–0:45 beat (or the live call fills that beat).
- [ ] No secrets, phone numbers, emails or private transcripts visible on screen.
