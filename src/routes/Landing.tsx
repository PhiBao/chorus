import { Link } from 'react-router';
import { Play } from 'lucide-react';
import { useAuth } from '@workos-inc/authkit-react';
import { AppShell } from '../components/AppShell';
import { Mark } from '../components/Wordmark';

export function Landing() {
  const { user, signIn } = useAuth();
  return (
    <AppShell>
      <main>
        <section className="mx-auto grid max-w-6xl gap-12 px-5 py-12 md:grid-cols-12 md:gap-8 md:px-8 md:py-20">
          <div className="md:col-span-7">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted">Many voices. One film.</p>
            <h1 className="mt-4 font-display text-[44px] leading-[1.02] tracking-tight text-ink md:text-[64px]">
              Chorus calls everyone who loves them, collects one memory each, and turns their voices into a film
              they&apos;ll keep.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
              No links to click. No videos to upload. Add the people who love them, press start, and Chorus calls
              each person, asks permission to record, and listens for one story.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/demo"
                className="inline-flex items-center gap-2 rounded-sm bg-vermilion-deep px-5 py-3 text-sm font-semibold text-paper shadow-sm ring-2 ring-vermilion/20 transition-colors hover:bg-vermilion-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
              >
                <Play size={16} fill="currentColor" aria-hidden="true" />
                Watch the 27s demo
              </Link>
              {user ? (
                <Link
                  to="/studio"
                  className="rounded-sm border border-ink/30 px-5 py-3 text-sm font-medium text-ink hover:bg-paper-deep"
                >
                  Open your studio
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => void signIn()}
                  className="rounded-sm border border-ink/30 px-5 py-3 text-sm font-medium text-ink hover:bg-paper-deep"
                >
                  Start a film
                </button>
              )}
              <a href="#why-phone" className="px-2 py-3 text-sm text-ink-soft underline decoration-paper-line underline-offset-4 hover:text-ink">
                Why the phone
              </a>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-paper-line pt-5 font-mono text-[11px] uppercase tracking-wider text-muted">
              <div>
                <dt>01</dt>
                <dd className="mt-1 normal-case tracking-normal text-ink-soft">Name them</dd>
              </div>
              <div>
                <dt>02</dt>
                <dd className="mt-1 normal-case tracking-normal text-ink-soft">We call them</dd>
              </div>
              <div>
                <dt>03</dt>
                <dd className="mt-1 normal-case tracking-normal text-ink-soft">Premiere the film</dd>
              </div>
            </dl>
          </div>
          <aside className="md:col-span-5" aria-label="Chorus public demo film">
            <div className="rounded-md border border-paper-line bg-paper-deep/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Mark size={26} />
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted">Public demo · no sign-in</p>
                    <p className="font-display text-2xl tracking-tight">A real call, becoming a chapter</p>
                  </div>
                </div>
              </div>
              <video
                controls
                playsInline
                poster="/demo-scene.jpg"
                src="/demo-film.mp4"
                aria-label="Chorus sample film"
                className="mt-4 aspect-video w-full rounded-sm border border-paper-line bg-theater"
                preload="metadata"
              />
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                A 27-second technical sample: real validation-line call audio, a Treg-generated scene, a real Lyria
                score and a 1080p FFmpeg render. No setup, no account, no staged human testimonial.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                <Link to="/demo" className="rounded-sm border border-paper-line px-3 py-1.5 text-ink-soft hover:bg-paper">
                  How it was made
                </Link>
                <span className="font-mono text-muted">26.7s · 1080p · H.264/AAC</span>
              </div>
            </div>
          </aside>
        </section>

        <section id="why-phone" className="border-y border-paper-line bg-paper-deep/30">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 md:grid-cols-3 md:px-8">
            <div>
              <h2 className="font-display text-3xl tracking-tight">Links fail.</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                Group tribute links sit unopened. The people with the best stories are often the least likely to
                record a clip and upload it.
              </p>
            </div>
            <div>
              <h2 className="font-display text-3xl tracking-tight">The phone works.</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                A short, warm call gets a story no one has heard. Chorus listens, asks one or two gentle follow-ups,
                and keeps the best moment.
              </p>
            </div>
            <div>
              <h2 className="font-display text-3xl tracking-tight">Consent first.</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                Chorus says it is an AI helper, asks permission to record, honors no, respects quiet hours, and
                never calls a number that opted out.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-14 md:px-8">
          <div className="flex flex-col gap-6 rounded-md border border-paper-line p-6 md:flex-row md:items-end md:justify-between md:p-8">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-muted">Pricing hypothesis</p>
              <p className="mt-2 font-display text-4xl tracking-tight">$49 per film</p>
              <p className="mt-2 max-w-md text-sm text-ink-soft">
                Free to start and preview. No checkout yet — during Build Break we are validating the film with
                real families before taking payment.
              </p>
            </div>
            {user ? (
              <Link to="/studio/new" className="rounded-sm bg-vermilion-deep px-5 py-3 text-center text-sm font-medium text-paper hover:bg-vermilion-press">
                Start a film
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void signIn()}
                className="rounded-sm bg-vermilion-deep px-5 py-3 text-sm font-medium text-paper hover:bg-vermilion-press"
              >
                Start a film
              </button>
            )}
          </div>
          <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
            <span>Chorus · Many voices. One film.</span>
            <span className="flex flex-wrap items-center gap-4">
              <span>No analytics. Recordings stay in your studio.</span>
              <a className="underline decoration-paper-line underline-offset-4" href="https://github.com/PhiBao/chorus" target="_blank" rel="noreferrer">
                GitHub
              </a>
              <a className="underline decoration-paper-line underline-offset-4" href="https://github.com/PhiBao/chorus/blob/main/docs/proof/README.md" target="_blank" rel="noreferrer">
                Proof
              </a>
              <Link className="underline decoration-paper-line underline-offset-4" to="/demo">
                Demo
              </Link>
              <Link className="underline decoration-paper-line underline-offset-4" to="/studio">
                Studio
              </Link>
            </span>
          </footer>
        </section>
      </main>
    </AppShell>
  );
}
