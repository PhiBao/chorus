# Security review — Chorus (T17)

Date: 2026-12-17. Scope: Convex functions/HTTP endpoints, worker endpoints, public premiere links, calling/consent abuse, uploads, secrets.

## Threat review

| Threat | Status | Evidence / control |
|---|---|---|
| Cross-user film/contributor/clip/scene/render access (IDOR) | Mitigated | Every owner query/mutation calls `requireOwnedFilm`/`requireOwnerId`; actions check `getOwnedForAction` with WorkOS subject. Tests: `security.test.ts`, `clips.test.ts`, `renders.test.ts`, `premiere.test.ts`. |
| Public share link leaking private data | Mitigated | `films.getByShareToken` returns only whitelisted recipient/occasion/intro/outro/filmUrl/chapters (no ownerId, phone, transcript, cost, token); revoked/invalid returns null; `noindex` on premiere. Tests in `premiere.test.ts` + `films.test.ts`. |
| Unsigned worker callbacks / forged call results | Mitigated | `/api/worker/call-event`, `/api/worker/recording`, `/api/worker/call-complete` require `x-worker-secret`; verified 401 without header. Worker secret stored only in Convex/Fly env. |
| Forged Hedra webhook | Mitigated | `hedraNode.verifyAndHandleWebhook` verifies ed25519 over 5-field canonical string, rejects >5 min old timestamps, idempotent by job id; tamper/stale tests in `hedra.test.ts`. (Hedra not active provider.) |
| Unconsented recording / clip use | Mitigated | Call script discloses AI + asks recording consent before interview; `clips.create` requires `call.status === 'completed'` and `consentRecording === true`; declined calls are terminal with no retry. Tests in `clips.test.ts`, `calls.test.ts`. |
| Calling opted-out numbers / quiet hours / retries | Mitigated | Server-side `isQuietHours` (9:00–20:00 local), opt-out hash list, max 2 attempts, max 6 min call, max 15 contributors; rate limiter on call starts. Tests in `calls.test.ts`, `security.test.ts`. |
| Minors | Mitigated | UI attestation 18+; call script ends politely on minor disclosure and marks `minor_declined`; consent required for any clip. |
| Malicious uploads (non-image / oversized) | Mitigated | `films.addPhoto` checks Convex storage metadata content type `image/*` and ≤5 MB, max 8 photos; server-side checks tested in `security.test.ts`. |
| SSRF in render worker | Mitigated | `validate_manifest` allows only `https://*.convex.cloud` and `*.convex.site` asset URLs; rejects private hosts/schemes; tests in `worker/render/tests`. |
| Prompt injection from contributor speech | Partly mitigated | Call agent has no tools or data access beyond the conversation; editor agent receives transcripts as data and outputs are validated against clip ids/trim bounds with deterministic fallback; no code execution from model output. Residual: model could repeat a manipulative phrase in a scene prompt (image model only). |
| Secret exposure | Mitigated | Keys only in Convex/Fly/Vercel env and gitignored `.env*`; `.env.example` names only; no secrets in client bundle (`grep` check) or docs; logs mask phones. |
| Cost abuse (media/LLM) | Mitigated | Per-film media cost cap ($8) and per-call/attempt limits; rate limiter on call starts; Treg balance is prepaid and limited. |
| Data deletion | Mitigated | `films.remove` deletes DB rows, storage assets, and schedules Supermemory document deletion for film/call docs. |
| Worker cold start / OOM | Mitigated | Fly VM 1 GB, `min_machines_running=0` with long-lived `/call` request; OOM observed at 512 MB and fixed. Residual: shared CPU VAD warnings under load. |

## Post-review hardening (2026-12-17)

- **Consent-gated recording:** worker recorder discards audio until explicit recording consent; Convex `finalizeFromWorker` rejects and deletes unconsented uploads; consent requires the assistant's recording question + explicit affirmative (no substring `ok`/`yes` matches). Tests: `worker/voice/tests/test_script.py`, `convex/tests/callDispatch.test.ts`.
- **Opt-out/outcomes:** `optout.requested` persists an opt-out hash and marks contributors `opted_out`; wrong-number/minor/declined statuses are terminal; `recordOptOut` shares the same helper.
- **State/validation:** film status rolls up to `calls_complete`/`ready_to_direct`; trim bounds use `recordingSeconds`; `films.updatePlan` validates plans server-side; active render lock prevents double renders.
- **Worker auth:** `/call` and `/render` fail closed if `WORKER_SHARED_SECRET` is missing; render temp dirs cleaned after response.

## Residual risks (known)

- No user-facing opt-out page or SMS STOP handler yet (call-time “take me off”/remove requests now persist opt-out; SMS STOP arrives with T07 Photon component work).
- Transcripts/recordings are stored unencrypted at rest in Convex storage (platform-managed); documented in README.
- WorkOS AuthKit session is per-tab in our testing flow; users sign in once per browser tab (AuthKit behavior).
- Convex function-level Sentry exception reporting requires Pro; we use Sentry in frontend and worker.

## Verification commands

- `pnpm exec vitest run convex/tests` → 38 tests pass.
- `python -m pytest worker/voice/tests worker/render/tests -q` → 9 tests pass.
- Unsigned worker call check: `curl -s -o /dev/null -w "%{http_code}" -X POST https://clean-yak-411.convex.site/api/worker/call-complete -H 'content-type: application/json' -d '{}'` → 401.
