import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-react';
import { api } from '../../convex/_generated/api';
import { AppShell } from '../components/AppShell';
import { CallCard, type CallDoc, type ContributorDoc } from '../components/CallCard';
import { ClipCard } from '../components/ClipCard';
import { EmptyState, ErrorState, LoadingBlock } from '../components/States';
import { Toast, useToast } from '../components/PhotoUploader';
import { StatusPill } from '../components/StatusPill';

type FilmDoc = {
  _id: string;
  recipientName: string;
  relationship: string;
  occasion: string;
  prompt: string;
  tone: string;
  status: string;
  timezone: string;
  callWindow: string;
};

type ClipDoc = {
  _id: string;
  order: number;
  creditName: string;
  creditRelationship: string;
  durationSec: number;
  sceneUrl?: string | null;
};

export function FilmStudio() {
  const { filmId } = useParams();
  const { user, signIn } = useAuth();
  const { toast, show } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filmQuery = useQuery(api.films.get, filmId && user ? { filmId: filmId as never } : 'skip');
  const contributorsQuery = useQuery(api.contributors.listByFilm, filmId && user ? { filmId: filmId as never } : 'skip');
  const callsQuery = useQuery(api.calls.listByFilm, filmId && user ? { filmId: filmId as never } : 'skip');
  const clipsQuery = useQuery(api.clips.listByFilm, filmId && user ? { filmId: filmId as never } : 'skip');
  const memoriesQuery = useQuery(api.memories.listByFilm, filmId && user ? { filmId: filmId as never } : 'skip');

  const startFilmCalls = useMutation(api.workflows.startFilmCalls);
  const startContributorCall = useMutation(api.workflows.startContributorCall);
  const createClip = useMutation(api.clips.create);

  if (!user) {
    return (
      <AppShell>
        <main className="mx-auto max-w-xl px-5 py-16">
          <EmptyState
            title="Sign in to open this film"
            action={
              <button
                type="button"
                onClick={() => void signIn()}
                className="rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press"
              >
                Sign in
              </button>
            }
          />
        </main>
      </AppShell>
    );
  }

  if (!filmId) return null;

  if (filmQuery === undefined || contributorsQuery === undefined || callsQuery === undefined || clipsQuery === undefined) {
    return (
      <AppShell>
        <main className="mx-auto max-w-6xl px-5 py-10 md:px-8">
          <LoadingBlock label="Loading film" />
        </main>
      </AppShell>
    );
  }

  if (filmQuery === null) {
    return (
      <AppShell>
        <main className="mx-auto max-w-xl px-5 py-16">
          <ErrorState title="Film not found" message="This film does not exist or belongs to another account." />
        </main>
      </AppShell>
    );
  }

  const film = filmQuery.film as FilmDoc;
  const contributors = contributorsQuery as unknown as ContributorDoc[];
  const calls = callsQuery as unknown as CallDoc[];
  const clips = clipsQuery as unknown as ClipDoc[];
  const memories = (memoriesQuery ?? []) as Array<{ _id: string; summary: string }>;

  const callsByContributor = new Map<string, CallDoc[]>();
  for (const call of calls) {
    const list = callsByContributor.get(call.contributorId) ?? [];
    list.push(call);
    callsByContributor.set(call.contributorId, list);
  }
  const eligible = contributors.filter((c) => c.status === 'active' && c.attempts < 2);
  const canStart = film.status === 'draft' || film.status === 'calling' || film.status === 'calls_complete';

  async function onStartCalls() {
    setError(null);
    setBusy(true);
    try {
      const res = await startFilmCalls({ filmId: filmId as never });
      show(`Queued ${res.queued} call${res.queued === 1 ? '' : 's'}. Watch the board below.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not start calls';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onRetry(contributorId: string) {
    setError(null);
    setBusy(true);
    try {
      await startContributorCall({ filmId: filmId as never, contributorId: contributorId as never });
      show('Call queued.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not retry the call';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onApprove(call: CallDoc, startMs: number, endMs: number, excerpt: string) {
    setError(null);
    setBusy(true);
    try {
      await createClip({
        callId: call._id as never,
        startMs,
        endMs,
        transcriptExcerpt: excerpt,
      });
      show('Clip added to the film strip.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not approve clip';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-7xl px-5 py-8 md:px-8 md:py-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link to="/studio" className="text-sm text-muted underline decoration-paper-line underline-offset-4 hover:text-ink">
              ← Your films
            </Link>
            <h1 className="mt-3 font-display text-4xl tracking-tight md:text-5xl">{film.recipientName}</h1>
            <p className="mt-1 text-ink-soft">
              {film.occasion} · {film.relationship} · prompt: “{film.prompt}”
            </p>
          </div>
          <div className="flex items-center gap-3">
            <StatusPill status={film.status} />
          </div>
        </div>

        {error ? (
          <div className="mt-6">
            <ErrorState message={error} />
          </div>
        ) : null}

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <aside className="space-y-5 lg:col-span-3">
            <div className="rounded-md border border-paper-line bg-paper p-5">
              <p className="font-mono text-xs uppercase tracking-wider text-muted">Call window</p>
              <p className="mt-2 text-sm text-ink-soft">
                {film.timezone} · {film.callWindow}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Calls only go out between 9:00 and 20:00 local time. Quiet hours are enforced on the server.
              </p>
              <button
                type="button"
                disabled={busy || !canStart || eligible.length === 0}
                onClick={() => void onStartCalls()}
                aria-label={eligible.length > 0 ? `Start calls for ${eligible.length} ${eligible.length === 1 ? 'person' : 'people'}` : 'No calls to start'}
                className="mt-4 w-full rounded-sm bg-vermilion-deep px-4 py-3 text-sm font-medium text-paper hover:bg-vermilion-press disabled:opacity-50"
              >
                {busy ? 'Working…' : eligible.length > 0 ? `Start calls (${eligible.length})` : 'No calls to start'}
              </button>
              {eligible.length === 0 && contributors.length > 0 ? (
                <p className="mt-2 text-xs text-muted">Everyone has either been called twice, declined, or opted out.</p>
              ) : null}
            </div>
            <div className="rounded-md border border-paper-line bg-paper-deep/40 p-5">
              <p className="font-mono text-xs uppercase tracking-wider text-muted">What Chorus remembers</p>
              {memories.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">
                  Chorus remembers relationships and past stories so the next call feels personal. Memories appear
                  here as calls complete.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm text-ink-soft">
                  {memories.slice(0, 6).map((m) => (
                    <li key={m._id} className="border-l-2 border-ochre pl-2">
                      {m.summary}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          <section className="space-y-4 lg:col-span-6" aria-label="Calling board">
            <h2 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">Calling board</h2>
            {contributors.length === 0 ? (
              <EmptyState title="No one to call yet">
                Contributors can only be added before calls start. Create a new film to add people.
              </EmptyState>
            ) : (
              contributors.map((contributor) => {
                const contributorCalls = callsByContributor.get(contributor._id) ?? [];
                if (contributorCalls.length === 0) {
                  return (
                    <article key={contributor._id} className="rounded-md border border-dashed border-paper-line bg-paper/60 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display text-xl tracking-tight">{contributor.name}</h3>
                          <p className="text-sm text-muted">
                            {contributor.relationship} · {contributor.status}
                          </p>
                        </div>
                        <StatusPill status="queued" label="not called yet" />
                      </div>
                    </article>
                  );
                }
                return contributorCalls.map((call) => (
                  <CallCard
                    key={call._id}
                    call={call}
                    contributor={contributor}
                    busy={busy}
                    onRetry={
                      contributor.status === 'active' && contributor.attempts < 2
                        ? () => void onRetry(contributor._id)
                        : undefined
                    }
                    onApprove={(startMs, endMs, excerpt) => void onApprove(call, startMs, endMs, excerpt)}
                  />
                ));
              })
            )}
            {calls.length === 0 ? (
              <p className="text-sm text-muted">
                When you press Start calls, Chorus calls each person one at a time. You&apos;ll hear the transcript
                appear here.
              </p>
            ) : null}
          </section>

          <aside className="space-y-4 lg:col-span-3" aria-label="Film strip">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">Film strip</h2>
              <span className="font-mono text-xs text-muted">{clips.length} clips</span>
            </div>
            {clips.length === 0 ? (
              <EmptyState title="No approved clips yet">
                Approve a call&apos;s clip to add a chapter to the film strip.
              </EmptyState>
            ) : (
              <div className="space-y-3">
                {clips.map((clip) => (
                  <ClipCard
                    key={clip._id}
                    order={clip.order}
                    creditName={clip.creditName}
                    creditRelationship={clip.creditRelationship}
                    durationSec={clip.durationSec}
                    sceneUrl={clip.sceneUrl}
                  />
                ))}
              </div>
            )}
            {clips.length > 0 ? (
              <Link
                to={`/studio/film/${filmId}/direct`}
                className="block w-full rounded-sm bg-ink px-4 py-2.5 text-center text-sm font-medium text-paper hover:bg-ink-soft"
              >
                Direct the film
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="w-full rounded-sm border border-paper-line px-4 py-2.5 text-sm text-ink-soft opacity-50"
              >
                Direct the film
              </button>
            )}
          </aside>
        </div>
      </main>
      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </AppShell>
  );
}
