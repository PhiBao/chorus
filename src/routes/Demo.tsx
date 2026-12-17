import { useEffect } from 'react';
import { Link } from 'react-router';
import { AppShell } from '../components/AppShell';

export function Demo() {
  useEffect(() => {
    document.title = 'See the Chorus demo · Chorus';
  }, []);

  return (
    <AppShell>
      <main>
        <section className="bg-theater text-theater-ink">
          <div className="mx-auto max-w-6xl px-5 py-12 md:px-8 md:py-16">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-theater-muted">Public demo · no sign-in</p>
            <h1 className="mt-3 max-w-3xl font-display text-4xl leading-[1.02] tracking-tight md:text-6xl">
              See a Chorus film in 27 seconds.
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-theater-muted">
              A real technical sample: validation-line call audio, a Treg-generated scene, a real Lyria score and a
              1080p FFmpeg render. No setup, no account, no staged human testimonial.
            </p>

            <div className="mt-10 grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <div className="overflow-hidden rounded-md border border-theater-panel bg-black">
                  <video
                    controls
                    playsInline
                    poster="/demo-scene.jpg"
                    src="/demo-film.mp4"
                    aria-label="Chorus sample film"
                    className="aspect-video w-full"
                    preload="metadata"
                  />
                </div>
                <p className="mt-3 font-mono text-[11px] uppercase tracking-wider text-theater-muted">
                  26.7s · 1080p · H.264/AAC · test call + Treg scene + Lyria score + photo montage
                </p>
              </div>

              <aside className="space-y-4 lg:col-span-4">
                <div className="rounded-md border border-theater-panel bg-theater-panel p-5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-theater-muted">What you&apos;re seeing</p>
                  <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-relaxed text-theater-muted">
                    <li>Real outbound call audio from a validation line.</li>
                    <li>A real Treg scene image and a real Treg Lyria instrumental score.</li>
                    <li>A real FFmpeg render with title cards, captions, credits and a photo montage.</li>
                  </ol>
                </div>
                <Link
                  to="/studio/new"
                  className="block w-full rounded-sm bg-vermilion-deep px-4 py-3 text-center text-sm font-medium text-paper hover:bg-vermilion-press"
                >
                  Start a film
                </Link>
                <a
                  href="https://github.com/PhiBao/chorus/blob/main/docs/proof/README.md"
                  target="_blank"
                  rel="noreferrer"
                  className="block w-full rounded-sm border border-theater-panel px-4 py-3 text-center text-sm text-theater-muted hover:text-theater-ink"
                >
                  Proof &amp; run trace
                </a>
              </aside>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12 md:px-8 md:py-16">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-muted">01 · Call</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight">They answer the phone.</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                Chorus discloses it is an AI helper, asks permission to record, and collects one memory with a warm
                follow-up or two. Quiet hours, opt-out and attempt limits are enforced server-side.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-muted">02 · Direct</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight">The editor shapes the film.</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                Mastra plans chapter order, trims, titles and scene prompts with deterministic fallback. Treg
                generates each scene and an optional Lyria score; you can trim and approve every clip.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-muted">03 · Premiere</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight">They get a private film.</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                FFmpeg renders a 1080p MP4 with captions, credits, scenes and music. Convex stores the film behind a
                revocable share link with a dark-theater premiere page.
              </p>
            </div>
          </div>

          <div className="mt-14 border-t border-paper-line pt-10">
            <p className="font-mono text-xs uppercase tracking-wider text-muted">The studio behind it</p>
            <h2 className="mt-2 font-display text-4xl tracking-tight">Real production screens, no login required.</h2>
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <figure>
                <img
                  src="/demo-board.png"
                  alt="Chorus calling board showing a completed real test call, live transcript, recording player and memory panel"
                  className="w-full rounded-md border border-paper-line"
                />
                <figcaption className="mt-2 text-sm text-muted">
                  Calling board — real test call transcript, recording and memory panel.
                </figcaption>
              </figure>
              <figure>
                <img
                  src="/demo-studio.png"
                  alt="Chorus Studio home showing film cards with status and contributor counts"
                  className="w-full rounded-md border border-paper-line"
                />
                <figcaption className="mt-2 text-sm text-muted">Studio — your films and their production state.</figcaption>
              </figure>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center gap-3">
            <Link
              to="/studio/new"
              className="rounded-sm bg-vermilion-deep px-5 py-3 text-sm font-medium text-paper hover:bg-vermilion-press"
            >
              Make one for someone
            </Link>
            <a
              href="https://github.com/PhiBao/chorus"
              target="_blank"
              rel="noreferrer"
              className="rounded-sm border border-paper-line px-5 py-3 text-sm text-ink-soft hover:bg-paper-deep"
            >
              Read the repo
            </a>
            <Link to="/" className="px-2 py-3 text-sm text-ink-soft underline decoration-paper-line underline-offset-4">
              Back to Chorus
            </Link>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
