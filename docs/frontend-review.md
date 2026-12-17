# Frontend + accessibility review — Chorus (T23)

Date: 2026-12-17. Reviewed against `DESIGN.md` §1–§6, `AGENTS.md` §4–§8, and a browser pass at 1440×900 and 390×844. Screenshots in `docs/review/`.

## Checklist

| Area | Result | Notes / fixes |
|---|---|---|
| Identity & mark | **Pass** | Custom three-bar film-gate mark; new SVG/ICO/PNG icon set, manifest and OG image (T22). Wordmark now matches the favicon mark (three vermilion bars on ink). |
| Typography | **Pass** | Fraunces display / Inter body / JetBrains Mono meta throughout; no default system/Arial override. Removed leftover Vite `src/index.css` (dark/light Arial scaffold) and unused `src/App.tsx`. |
| Hierarchy & composition | **Pass** | Editorial two-column landing; film-slip aside on New film; three-zone calling board; Director plan list + summary rail; dark theater premiere. |
| Whitespace & density | **Pass** | Consistent 4/8/12/16/24/32/48 spacing; cards use 1px hairlines and restrained radius. |
| Color & contrast | **Fix** | `--muted` darkened `#7A6E60 → #6E6255` (contrast 5.27 on paper, 4.69 on paper-deep). Primary CTA buttons moved from `#D9482B` (3.8:1 with paper text) to `--vermilion-deep` `#B2351C` (5.46:1) with a darker `--vermilion-press` hover; vermilion stays for the mark, live dot, waveform and focus ring. |
| Shape & elevation | **Pass** | 2px tags, 6px inputs/buttons, 12px cards, pills only for status; one soft shadow on toast/dialog only. |
| Loading / empty / error states | **Pass** | Loading blocks with `role=status`; honest empty states for no films, no clips, no approved clips; error state on film/call/render failures; router error boundary + Sentry. |
| Fake/placeholder content | **Fix** | Removed the invented “fixed my bike in the rain” quote from the Landing “First film in production” card. It now shows a real assistant line from a real test call and states plainly that the first consented contributor story is still pending. No stock photos, actors or fake testimonials. |
| Consent UI correctness | **Fix** | `CallCard` now requires `consentRecording === true` (not `!== false`) and ≥15s duration before showing “Use this clip”; calls without consent show a plain explanation. Default clip trim now clamps to the actual call duration. |
| Responsive / mobile | **Pass** | No horizontal overflow at 390px on Landing, Studio, New film, Film studio, Director and Premiere unavailable (`scrollWidth === innerWidth`). Grids collapse cleanly; film slip moves below the form on mobile. |
| Hover / active / focus | **Fix** | Removed `outline-none` from inputs/textareas that suppressed the global 2px vermilion focus ring; added focus-within ring to the photo picker; buttons keep hover/pressed tokens. Keyboard tab pass on Landing and New film shows `outline-style: solid` on every control. |
| Labels & ARIA | **Fix** | Added `aria-label` to audio recording, Start calls, rendered video preview and scene-prompt textarea; chapter buttons expose `aria-pressed`; live transcript/chapter/status regions use `aria-live="polite"`; decorative waveform is `aria-hidden`. |
| Motion & reduced motion | **Pass** | Live waveform/pulse use the documented durations; global `prefers-reduced-motion` rule collapses animations/transitions to near-zero. Static labels/statuses remain readable with motion off. |
| Form validation | **Fix** | Added duplicate-phone check before creating a film; default timezone/call-window selects now sync contributor rows; validation messages announced with `role=alert`; create button shows saving state. |
| Studio cards | **Fix** | `films.listMine` now includes contributor count; Studio cards show people count and updated date (plus existing occasion/status/relationship/prompt). |
| Audio playback | **Fix** | Call recordings use `preload="metadata"` so the player shows duration before play. |
| Footer / privacy | **Fix** | Landing footer now links GitHub, proof and Studio, and states “No analytics. Recordings stay in your studio.” |

## Screenshots (record only, not submission assets)

Desktop 1440×900:
- `docs/review/landing-desktop.png`
- `docs/review/studio-desktop.png`
- `docs/review/newfilm-desktop.png`
- `docs/review/filmstudio-desktop.png`
- `docs/review/director-desktop.png` (honest empty state: no approved clips)
- `docs/review/premiere-unavailable-desktop.png`

Mobile 390×844:
- `docs/review/landing-mobile.png`
- `docs/review/studio-mobile.png`
- `docs/review/newfilm-mobile.png`
- `docs/review/filmstudio-mobile.png`
- `docs/review/director-mobile.png`
- `docs/review/premiere-unavailable-mobile.png`

## Keyboard-only pass

- Landing: Tab order `Chorus home → Sign in → Start a film → Why the phone → Start a film → GitHub`; every stop has a solid focus outline.
- New film: Tab order `Chorus home → Studio → Sign out → ← Studio → Recipient name → Relationship → Occasion → Tone`; every stop has a solid focus outline. Native select controls remain operable with arrow keys.
- Studio / Film studio / Director: links and buttons are native `<a>`/`<button>` elements in DOM order; disabled “Direct the film” and “No calls to start” are skipped as expected.

## Post-review fixes (2026-12-17)

- CallCard now requires `consentRecording === true` and recording length ≥15s before showing “Use this clip”; added accessible start/end trim sliders (15–45s) with live timecode and recording-length bounds.
- Film status supports `calls_complete`; Studio/FilmStudio status pills and Director render lock updated.
- Director shows the Mastra/fallback editorial reason per chapter and a Score panel with generate button/audio preview.
- Photos are now used in the rendered film montage; Treg Lyria score is real.
- Landing/test gaps unchanged until a consented human film exists.

## Known gaps (honest)

- **Populated Director and Premiere screenshots are not captured** because production has no consented approved clip yet; those layouts were reviewed in code and covered by `convex/tests/editor.test.ts`, `renders.test.ts` and `premiere.test.ts`. The Premiere unavailable state is captured at both widths.
- **AuthKit session drops on a hard reload in the test browser** (SPA navigation stays signed in; clicking Sign in re-authenticates). This is tracked as a WorkOS/AuthKit session-persistence limitation, not hidden.
- **Trim UI** now has start/end sliders (15–45s, bounded by recording length); populated Director/premiere still need a consented clip to visually verify.
- **Studio thumbnails** use the typographic card rather than the first uploaded photo.
- **Film status pill** can still read “Calling” after all calls are terminal with no clips; status advances to “Ready to direct” on first clip approval.
- **Photo thumbnails / previews** in the wizard list filename chips only (upload works, is validated server-side, and photos now appear in the rendered montage).

## Verification

- `pnpm build` passes.
- `pnpm exec vitest run convex/tests` passes (38 tests).
- `python -m pytest worker/voice/tests worker/render/tests -q` passes (9 tests).
- Screenshots re-captured after the final Vercel deploy; landing metadata/icons served 200.
