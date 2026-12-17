# Observability — Chorus

- **Sentry (frontend):** `src/lib/sentry.ts` initializes `@sentry/react` when `VITE_SENTRY_DSN` is set (production Vercel env); root `ErrorBoundary` and router `RouteError` capture exceptions with no PII (`sendDefaultPii: false`, traces off).
- **Sentry (worker):** `worker/voice/agent.py` initializes `sentry-sdk` when `SENTRY_DSN` is set; `run_call` exceptions and render exceptions are captured. Sentry project `kiters-code / python-fastapi`; DSN validated with a test message (T18).
- **Convex events:** `callEvents` records call lifecycle (`call.dialing`, `call.connected`, transcript turns, consent, `call.<terminal>`), exposed to owners via `calls.listEvents`; `scenes` and `renders` rows carry status/error/cost fields; worker HTTP logs show callback status codes.
- **Privacy:** Sentry payloads contain no phone numbers, transcripts, or secrets; worker logs mask phone numbers and never log API keys.
- **Health:** `GET https://clean-yak-411.convex.site/health`, `GET https://chorus-worker-kiter.fly.dev/health`, `GET https://chorus-worker-kiter.fly.dev/render/health`.
- **What to watch:** call callback failures, render failures, Treg `INSUFFICIENT_BALANCE`/rate limits, Fly OOM restarts, quiet-hours/opt-out rejections.
