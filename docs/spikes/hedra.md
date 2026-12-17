# Spike: Hedra v3 scenes, motion, music (T03)

Date: 2026-12-17 (UTC).

## API verification (real, with project key)

- Auth format `Authorization: Key <key_id>:<secret>` confirmed against `GET https://api.hedra.com/v3/models/<id>`.
- Catalog prices checked live:
  - `flux2-klein-9b` (image): 1.1¢/generation (+1.1¢ per reference image) → chosen for chapter scenes (cap ≤ $0.06/job).
  - `kling-25-turbo` (video): 1080p 7¢/second → 5s opening clip = 35¢ (cap ≤ $1.50).
  - `elevenlabs-music`: 60¢/minute, partial minute bills whole → 30s instrumental = 30¢ (cap ≤ $0.60).
- `POST /v3/models/gpt-image-2/estimate` returned `{"cost":0.0285,"currency":"USD"}` for a 16:9 1K medium image.
- Job submit was attempted with `flux2-klein-9b`; API validated the input, then returned:
  `INSUFFICIENT_BALANCE — "Your API wallet balance is $0.00 and this request costs $0.01"` (funding URL `https://www.hedra.com/develop/billing?add_funds=true`).

## What is built (tested without network)

- `convex/lib/hedra.ts`: model IDs, cost estimates, input builders (image 16:9 PNG, video 16:9 1080p 5s, music 30s instrumental), webhook canonical string, freshness check, output extractor.
- `convex/scenes.ts`: `reserve` (cost-cap ledger, ≤ $8/film), `submitScene` internal action (POST job + per-job webhook), `attachJob`, `markReady`, `markFailed`, `getByJobId`, `listByFilm`; `spikeGenerate` entry point.
- `convex/hedraNode.ts` + `convex/lib/hedraVerify.ts`: Node-runtime webhook handler verifies Hedra ed25519 signature over the 5-field canonical string, rejects >5 min old timestamps, downloads completed output to Convex storage, marks failed jobs.
- `convex/http.ts`: `POST /hedra/webhook` route.
- Tests (`convex/tests/hedra.test.ts`, 5 passing): job builders/caps, output extraction, freshness, valid signature accepted, tampered body rejected, stale timestamp rejected, scene reserve/attach/fail state.

## Pass/fail

- Webhook signature verification: **PASS** (unit-tested with generated ed25519 keys; real public key fetch wired).
- Real generated image/video/music stored in Convex storage: **BLOCKED on Hedra API wallet funding ($0.00)**. Code is complete; retry with a real film once the wallet has funds (~$20 covers many films at ~$0.70/film).
- Fallback for films while unfunded: recipient photo / typographic card per chapter (documented product fallback), never a fake Hedra asset.
