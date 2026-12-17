import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAction, useMutation, useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-react';
import { api } from '../../convex/_generated/api';
import { AppShell } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingBlock } from '../components/States';
import { StatusPill } from '../components/StatusPill';
import { SceneFrame } from '../components/ClipCard';
import { Toast, useToast } from '../components/PhotoUploader';

type Plan = {
  chapters: Array<{ clipId: string; order: number; title: string; startMs: number; endMs: number; scenePrompt: string; reason?: string }>;
  intro: string;
  outro: string;
  musicPrompt: string;
  source: string;
};

type Clip = { _id: string; order: number; creditName: string; durationSec: number; startMs: number; endMs: number };
type Scene = { _id: string; kind?: string; clipId?: string; status: string; assetUrl?: string | null; error?: string; prompt?: string };

export function Director() {
  const { filmId } = useParams();
  const { user, signIn } = useAuth();
  const { toast, show } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filmQuery = useQuery(api.films.get, filmId && user ? { filmId: filmId as never } : 'skip');
  const clipsQuery = useQuery(api.clips.listByFilm, filmId && user ? { filmId: filmId as never } : 'skip');
  const scenesQuery = useQuery(api.scenes.listByFilm, filmId && user ? { filmId: filmId as never } : 'skip');
  const renderQuery = useQuery(api.renders.getLatest, filmId && user ? { filmId: filmId as never } : 'skip');

  const planAction = useAction(api.editor.planFilmForOwner);
  const scenesAction = useAction(api.scenes.generateForFilm);
  const musicAction = useAction(api.scenes.generateMusicForFilm);
  const updatePlan = useMutation(api.films.updatePlan);
  const renderAction = useAction(api.renders.startRender);

  const film = filmQuery?.film as (Record<string, unknown> & { plan?: Plan; recipientName: string; occasion: string; status: string; costHedraCents: number; shareToken?: string }) | undefined;
  const render = renderQuery as { status: string; assetUrl?: string | null; error?: string } | null | undefined;
  const clips = (clipsQuery ?? []) as unknown as Clip[];
  const scenes = (scenesQuery ?? []) as unknown as Scene[];

  const [draft, setDraft] = useState<Plan | null>(null);
  useEffect(() => {
    if (film?.plan && !draft) setDraft(film.plan);
  }, [film, draft]);

  const musicScene = scenes.find((scene) => scene.kind === 'music');

  const sceneByClip = useMemo(() => {
    const map = new Map<string, Scene>();
    for (const scene of scenes) if (scene.clipId) map.set(scene.clipId, scene);
    return map;
  }, [scenes]);

  if (!user) {
    return (
      <AppShell>
        <main className="mx-auto max-w-xl px-5 py-16">
          <EmptyState
            title="Sign in to direct this film"
            action={
              <button type="button" onClick={() => void signIn()} className="rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm text-paper">
                Sign in
              </button>
            }
          />
        </main>
      </AppShell>
    );
  }
  if (!filmId) return null;
  if (filmQuery === undefined || clipsQuery === undefined || scenesQuery === undefined) {
    return (
      <AppShell>
        <main className="mx-auto max-w-5xl px-5 py-10">
          <LoadingBlock label="Loading director" />
        </main>
      </AppShell>
    );
  }
  if (filmQuery === null || !film) {
    return (
      <AppShell>
        <main className="mx-auto max-w-xl px-5 py-16">
          <ErrorState title="Film not found" message="This film does not exist or belongs to another account." />
        </main>
      </AppShell>
    );
  }

  const plan = draft ?? film.plan ?? null;

  async function onPlan() {
    setError(null);
    setBusy(true);
    try {
      const res = await planAction({ filmId: filmId as never });
      show(res.error ? `Plan ready (${res.source}): ${res.error}` : `Plan ready (${res.source}).`, res.error ? 'error' : 'info');
      setDraft(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not plan the film';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onGenerateScenes() {
    setError(null);
    setBusy(true);
    try {
      const res = await scenesAction({ filmId: filmId as never });
      show(
        res.errors.length > 0
          ? `Submitted ${res.submitted} scene${res.submitted === 1 ? '' : 's'}; ${res.errors[0]}`
          : `Generating ${res.submitted} scene${res.submitted === 1 ? '' : 's'}.`,
        res.errors.length > 0 && res.submitted === 0 ? 'error' : 'info',
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not generate scenes';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onGenerateMusic() {
    setError(null);
    setBusy(true);
    try {
      const res = await musicAction({ filmId: filmId as never });
      show(res.ok ? 'Score ready.' : res.error ?? 'Could not generate music', res.ok ? 'info' : 'error');
      if (!res.ok) setError(res.error ?? 'Could not generate music');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not generate music';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function savePlan(next: Plan) {
    setDraft(next);
    try {
      await updatePlan({ filmId: filmId as never, plan: next });
    } catch {
      show('Could not save plan changes', 'error');
    }
  }

  const totalSeconds = plan ? plan.chapters.reduce((sum, ch) => sum + (ch.endMs - ch.startMs) / 1000, 0) : 0;

  async function onRender() {
    setError(null);
    setBusy(true);
    try {
      const res = await renderAction({ filmId: filmId as never });
      show(res.ok ? 'Film rendered.' : res.error ?? 'Render failed', res.ok ? 'info' : 'error');
      if (!res.ok) setError(res.error ?? 'Render failed');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Render failed';
      setError(message);
      show(message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-5 py-10 md:px-8 md:py-14">
        <Link to={`/studio/film/${filmId}`} className="text-sm text-muted underline decoration-paper-line underline-offset-4 hover:text-ink">
          ← Calling board
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted">Director</p>
            <h1 className="mt-1 font-display text-4xl tracking-tight md:text-5xl">{film.recipientName}</h1>
            <p className="mt-1 text-ink-soft">{film.occasion} · {clips.length} approved clips</p>
          </div>
          <StatusPill status={film.status} />
        </div>

        {error ? (
          <div className="mt-6">
            <ErrorState message={error} retry={() => setError(null)} />
          </div>
        ) : null}

        {clips.length === 0 ? (
          <div className="mt-10">
            <EmptyState title="No approved clips yet">
              Approve at least one clip on the <Link className="underline" to={`/studio/film/${filmId}`}>calling board</Link> first.
            </EmptyState>
          </div>
        ) : (
          <div className="mt-10 grid gap-8 lg:grid-cols-12">
            <section className="space-y-5 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onPlan()}
                  className="rounded-sm bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink-soft disabled:opacity-50"
                >
                  {busy ? 'Working…' : plan ? 'Re-plan the film' : 'Plan the film'}
                </button>
                {plan ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onGenerateScenes()}
                      className="rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press disabled:opacity-50"
                    >
                      Generate scenes
                    </button>
                    <button
                      type="button"
                      disabled={busy || musicScene?.status === 'ready' || musicScene?.status === 'generating' || musicScene?.status === 'queued'}
                      onClick={() => void onGenerateMusic()}
                      className="rounded-sm border border-paper-line bg-paper px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper-deep disabled:opacity-50"
                    >
                      {musicScene?.status === 'ready' ? 'Score ready' : musicScene?.status === 'generating' || musicScene?.status === 'queued' ? 'Composing…' : busy ? 'Working…' : 'Generate score'}
                    </button>
                  </>
                ) : null}
                <span className="text-sm text-muted">
                  {plan ? `Plan: ${plan.source === 'agent' ? 'Mastra editor' : 'deterministic fallback'}` : 'No plan yet'}
                </span>
              </div>

              {!plan ? (
                <EmptyState title="Let the editor read the transcripts">
                  Press “Plan the film” to order the chapters, pick each trim, and write a scene prompt for every memory.
                </EmptyState>
              ) : (
                <ol className="space-y-4">
                  {plan.chapters.map((chapter, index) => {
                    const clip = clips.find((c) => c._id === chapter.clipId);
                    const scene = sceneByClip.get(chapter.clipId);
                    return (
                      <li key={chapter.clipId} className="rounded-md border border-paper-line bg-paper p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
                              Chapter {String(index + 1).padStart(2, '0')} · {clip?.creditName ?? 'Contributor'} ·{' '}
                              {Math.round((chapter.endMs - chapter.startMs) / 1000)}s
                            </p>
                            <input
                              aria-label={`Chapter ${index + 1} title`}
                              value={chapter.title}
                              onChange={(e) => {
                                const next = { ...plan, chapters: plan.chapters.map((c, i) => (i === index ? { ...c, title: e.target.value } : c)) };
                                setDraft(next);
                              }}
                              onBlur={() => draft && void savePlan(draft)}
                              className="mt-2 w-full border-b-0 bg-transparent font-display text-2xl tracking-tight focus:bg-paper-deep/50"
                            />
                          </div>
                          {scene ? <StatusPill status={scene.status} label={scene.status} /> : <StatusPill status="queued" label="no scene yet" />}
                        </div>
                        <div className="mt-4 grid gap-4 md:grid-cols-5">
                          <div className="md:col-span-2">
                            <SceneFrame src={scene?.assetUrl ?? null} alt={chapter.title} />
                          </div>
                          <div className="md:col-span-3">
                            <label className="text-xs font-medium uppercase tracking-wider text-muted">Scene prompt</label>
                            <textarea
                              aria-label={`Chapter ${index + 1} scene prompt`}
                              value={chapter.scenePrompt}
                              rows={4}
                              onChange={(e) => {
                                const next = { ...plan, chapters: plan.chapters.map((c, i) => (i === index ? { ...c, scenePrompt: e.target.value } : c)) };
                                setDraft(next);
                              }}
                              onBlur={() => draft && void savePlan(draft)}
                              className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2 text-sm focus:border-vermilion"
                            />
                            {chapter.reason ? <p className="mt-2 text-xs italic text-muted">Editor: {chapter.reason}</p> : null}
                            {scene?.error ? <p className="mt-1 text-xs text-error">{scene.error}</p> : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            <aside className="space-y-4 lg:col-span-4">
              <div className="rounded-md border border-paper-line bg-paper-deep/50 p-5">
                <p className="font-mono text-xs uppercase tracking-wider text-muted">Plan summary</p>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Chapters</dt>
                    <dd className="font-mono">{plan?.chapters.length ?? 0}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Runtime</dt>
                    <dd className="font-mono">{Math.round(totalSeconds)}s</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Media spend so far</dt>
                    <dd className="font-mono">${(film.costHedraCents / 100).toFixed(2)}</dd>
                  </div>
                </dl>
                {plan ? (
                  <div className="mt-4 border-t border-paper-line pt-4 text-sm text-ink-soft">
                    <p><span className="font-mono text-[11px] uppercase text-muted">Intro</span><br />{plan.intro}</p>
                    <p className="mt-3"><span className="font-mono text-[11px] uppercase text-muted">Outro</span><br />{plan.outro}</p>
                    <div className="mt-3">
                      <span className="font-mono text-[11px] uppercase text-muted">Score</span>
                      <div className="mt-1 flex items-center gap-2">
                        <StatusPill status={musicScene?.status ?? 'queued'} label={musicScene ? musicScene.status : 'not generated'} />
                        {musicScene?.error ? <span className="text-xs text-error">{musicScene.error}</span> : null}
                      </div>
                      {musicScene?.assetUrl ? (
                        <audio controls src={musicScene.assetUrl} aria-label="Generated film score" className="mt-2 w-full" preload="metadata" />
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="rounded-md border border-paper-line bg-paper p-5">
                <p className="font-mono text-xs uppercase tracking-wider text-muted">Make the film</p>
                {render ? (
                  <div className="mt-2 flex items-center gap-2" aria-live="polite">
                    <StatusPill status={render.status === 'ready' ? 'ready' : render.status === 'failed' ? 'failed' : 'rendering'} label={render.status} />
                    {render.error ? <span className="text-xs text-error">{render.error}</span> : null}
                  </div>
                ) : null}
                {render?.assetUrl ? (
                  <div className="mt-4 space-y-3">
                    <video
                      controls
                      src={render.assetUrl}
                      aria-label={`Rendered film preview for ${film.recipientName}`}
                      className="w-full rounded-sm bg-theater"
                      preload="metadata"
                    />
                    <div className="flex flex-wrap gap-2">
                      <a href={render.assetUrl} download className="rounded-sm border border-paper-line px-3 py-2 text-sm hover:bg-paper-deep">
                        Download MP4
                      </a>
                      {film.shareToken ? (
                        <Link to={`/f/${film.shareToken}`} className="rounded-sm bg-ink px-3 py-2 text-sm text-paper hover:bg-ink-soft">
                          Open premiere
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-ink-soft">
                      Assemble the approved voices, generated scenes, captions and credits into a 1080p film.
                    </p>
                    <button
                      type="button"
                      disabled={busy || !plan}
                      onClick={() => void onRender()}
                      className="mt-4 w-full rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press disabled:opacity-50"
                    >
                      {busy ? 'Rendering…' : render?.status === 'failed' ? 'Retry render' : 'Make the film'}
                    </button>
                  </>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>
      {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </AppShell>
  );
}
