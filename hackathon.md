# Hackathon log

- **Project:** Chorus
- **Event:** Build Break
- **What it does:** Calls contributors with an AI interviewer, collects one memory each, and turns their voices into a film.
- **Live app:** https://chorus-jet-tau.vercel.app
- **Repo:** https://github.com/PhiBao/buildbreak
- **Frontend:** Vercel
- **Convex deployment:** https://clean-yak-411.convex.cloud
- **Components:** none
- **Partner stack:** convex, workos
- **Convex features:** queries, HTTP actions
- **Auth:** WorkOS
- **AI models:** none
- **Started:** 2026-12-17T20:22:05Z
- **Last updated:** 2026-12-17T20:22:05Z

## Partner evidence

- **Convex:** health query and HTTP health endpoint (`convex/http.ts`), empty schema placeholder (`convex/schema.ts`)
- **WorkOS:** AuthKit sign-in wired in the client and Convex auth config (`convex/auth.config.ts`, `src/main.tsx`)

## Log

### 2026-12-17 - 2026-12-17T20:22:05Z
Scaffolded the Chorus app with Convex, Vite/React, Tailwind tokens, and WorkOS AuthKit; deployed the frontend to Vercel and the Convex backend to production with a health endpoint (`convex/http.ts`, `src/App.tsx`).
