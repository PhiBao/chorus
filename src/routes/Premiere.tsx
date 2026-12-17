import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Mark, Wordmark } from '../components/Wordmark';
import { SceneFrame } from '../components/ClipCard';
import { LoadingBlock } from '../components/States';

type PremiereData = {
  recipientName: string;
  relationship: string;
  occasion: string;
  intro: string;
  outro: string;
  filmUrl: string | null;
  chapters: Array<{
    title: string;
    creditName: string;
    creditRelationship: string;
    order: number;
    durationSec: number;
    sceneUrl: string | null;
  }>;
};

export function Premiere() {
  const { token } = useParams();
  const data = useQuery(api.films.getByShareToken, token ? { token } : 'skip') as PremiereData | null | undefined;
  const [active, setActive] = useState(0);

  useEffect(() => {
    document.title = data ? `For ${data.recipientName} · Chorus` : 'Chorus';
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex, nofollow');
    return () => {
      meta?.setAttribute('content', 'index, follow');
    };
  }, [data]);

  if (data === undefined) {
    return (
      <main className="min-h-screen bg-theater px-5 py-16 text-theater-ink">
        <div className="mx-auto max-w-4xl">
          <LoadingBlock label="Opening the film" />
        </div>
      </main>
    );
  }

  if (data === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-theater px-6 text-center text-theater-ink">
        <Mark size={36} />
        <h1 className="mt-6 font-display text-4xl tracking-tight">This film link isn&apos;t available</h1>
        <p className="mt-3 max-w-md text-sm text-theater-muted">
          The link may have been turned off, or the film is still being made. Ask the person who sent it for a fresh
          link.
        </p>
        <Link to="/" className="mt-6 rounded-sm border border-theater-panel px-4 py-2 text-sm text-theater-muted hover:text-theater-ink">
          Chorus
        </Link>
      </main>
    );
  }

  const activeChapter = data.chapters[active];

  return (
    <div className="min-h-screen bg-theater text-theater-ink">
      <header className="flex items-center justify-between border-b border-theater-panel px-5 py-4 md:px-10">
        <Link to="/" aria-label="Chorus home">
          <Wordmark dark />
        </Link>
        <span className="font-mono text-[11px] uppercase tracking-wider text-theater-muted">Private premiere</span>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-theater-muted">{data.occasion}</p>
        <h1 className="mt-2 font-display text-5xl leading-[1.02] tracking-tight md:text-7xl">For {data.recipientName}</h1>
        <p className="mt-3 max-w-xl text-theater-muted">{data.intro}</p>

        <div className="mt-10 overflow-hidden rounded-md border border-theater-panel bg-black">
          {data.filmUrl ? (
            <video
              key={data.filmUrl}
              controls
              playsInline
              poster={data.chapters[0]?.sceneUrl ?? undefined}
              src={data.filmUrl}
              className="aspect-video w-full"
            />
          ) : (
            <div className="grid aspect-video place-items-center p-8 text-center">
              <div>
                <p className="font-display text-3xl">The film is being finished</p>
                <p className="mt-2 text-sm text-theater-muted">Chapters are ready below while the final cut renders.</p>
              </div>
            </div>
          )}
        </div>

        {data.chapters.length > 0 ? (
          <section className="mt-10" aria-label="Chapters">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-theater-muted">Chapters</h2>
              <span className="font-mono text-xs text-theater-muted">{data.chapters.length} chapters</span>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {data.chapters.map((chapter, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setActive(index)}
                  aria-pressed={index === active}
                  className={`rounded-md border p-3 text-left transition-colors ${
                    index === active ? 'border-vermilion bg-theater-panel' : 'border-theater-panel hover:border-theater-muted/40'
                  }`}
                >
                  <div className="flex gap-3">
                    <div className="w-28 shrink-0">
                      <SceneFrame src={chapter.sceneUrl} alt={chapter.title} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] text-theater-muted">
                        {String(index + 1).padStart(2, '0')} · {chapter.durationSec}s
                      </p>
                      <p className="mt-1 font-display text-lg leading-tight">{chapter.title}</p>
                      <p className="mt-1 truncate text-xs text-theater-muted">
                        {chapter.creditName}
                        {chapter.creditRelationship ? ` · ${chapter.creditRelationship}` : ''}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
            {activeChapter ? (
              <p className="mt-4 text-sm text-theater-muted" aria-live="polite">
                Selected chapter: <span className="text-theater-ink">{activeChapter.title}</span> — {activeChapter.creditName}
                {activeChapter.creditRelationship ? `, ${activeChapter.creditRelationship}` : ''}.
              </p>
            ) : null}
          </section>
        ) : null}

        <section className="mt-12 border-t border-theater-panel pt-8" aria-label="Credits">
          <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-theater-muted">Voices</h2>
          <ul className="mt-4 grid gap-2 md:grid-cols-2">
            {data.chapters.map((chapter, index) => (
              <li key={index} className="flex items-baseline justify-between gap-4 border-b border-theater-panel py-2">
                <span className="font-display text-xl">{chapter.creditName}</span>
                <span className="text-sm text-theater-muted">{chapter.creditRelationship}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 max-w-xl font-display text-2xl leading-snug text-theater-muted">{data.outro}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {data.filmUrl ? (
              <a
                href={data.filmUrl}
                download
                className="rounded-sm border border-theater-panel px-4 py-2.5 text-sm text-theater-muted hover:text-theater-ink"
              >
                Download the film
              </a>
            ) : null}
            <Link to="/" className="rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press">
              Make one for someone
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
