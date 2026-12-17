# Spike: Treg media generation (replaces unfunded Hedra for chapter images)

Date: 2026-12-17 (UTC).

- **Fact:** Hedra API key works for catalog/estimate calls but wallet is $0.00; job submit returned `INSUFFICIENT_BALANCE`. Founder confirmed no Hedra credits will be purchased.
- **Fact:** Treg (Build Break partner) catalog exposes `replicate.image-gen.flux-schnell` at **$0.003/image** (documented cost table in `treg catalog get`).
- **Real call verified:** `POST https://treg.to/call/replicate.image-gen.flux-schnell` with body `{"input":{"prompt":"Warm watercolor illustration of a family kitchen table with morning light, soft paper texture, no text, no faces","num_outputs":1,"aspect_ratio":"16:9","output_format":"png"}}` returned a Replicate prediction (HTTP 201, `_treg.async=true`, reserved 3000 micro-USD). Polling `GET https://treg.to/call/replicate/predictions/<id>` returned `status: succeeded` with a PNG output URL. Image generated successfully.
- **Implementation:** `convex/lib/treg.ts`, `convex/scenes.ts` (`submitScene` routes image scenes to Treg; `pollTregScene` polls and stores the PNG in Convex storage; cost ledger 1¢/scene, cap $8/film). Hedra v3 code remains as an optional path for video/music if ever funded; not claimed in partner stack unless used.
- **Balance:** Treg team balance ~$0.92 (≈300 images at $0.003); enough for build + validation films (~5 images/film).

## Pipeline verified (Convex + Treg)

`npx convex run --prod scenes:submitScene` created scene `k97e5rgz...` for the test film: Treg submitted prediction `ct6xybgy...`, `pollTregScene` downloaded the PNG into Convex storage (`kg20ne5x...`), scene status became `ready`, cost ledger 1 cent. End-to-end image generation + storage works.
