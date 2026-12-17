import { action, internalMutation, internalQuery, query } from './_generated/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { Id } from './_generated/dataModel';
import { requireOwnedFilm } from './lib/authz';
import { assert } from './lib/validation';

export const buildManifest = internalQuery({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    if (!film) throw new Error('Film not found');
    const clips = await ctx.db.query('clips').withIndex('by_film', (q) => q.eq('filmId', args.filmId)).collect();
    const approved = clips.filter((c) => c.approved).sort((a, b) => a.order - b.order);
    const plan = film.plan as
      | {
          chapters?: Array<{ clipId: string; title: string; startMs: number; endMs: number; scenePrompt: string }>;
          intro?: string;
          outro?: string;
        }
      | undefined;
    const planById = new Map((plan?.chapters ?? []).map((ch) => [ch.clipId, ch]));
    const chapters = [];
    for (const clip of approved) {
      const call = await ctx.db.get(clip.callId);
      if (!call || !call.recordingStorageId || call.consentRecording !== true) continue;
      const audioUrl = await ctx.storage.getUrl(call.recordingStorageId);
      if (!audioUrl) continue;
      let sceneUrl: string | null = null;
      if (clip.sceneId) {
        const scene = await ctx.db.get(clip.sceneId);
        if (scene?.assetStorageId) sceneUrl = await ctx.storage.getUrl(scene.assetStorageId);
      }
      const planned = planById.get(clip._id);
      chapters.push({
        clipId: clip._id,
        title: planned?.title ?? clip.creditName,
        creditName: clip.creditName,
        creditRelationship: clip.creditRelationship,
        audioUrl,
        audioStartMs: planned?.startMs ?? clip.startMs,
        audioEndMs: planned?.endMs ?? clip.endMs,
        sceneUrl,
        caption: clip.transcriptExcerpt.slice(0, 180),
      });
    }
    const music = (
      await ctx.db.query('scenes').withIndex('by_film', (q) => q.eq('filmId', args.filmId)).collect()
    ).find((s) => s.kind === 'music' && s.status === 'ready' && s.assetStorageId);
    const musicUrl = music?.assetStorageId ? await ctx.storage.getUrl(music.assetStorageId) : null;
    const photos = await ctx.db
      .query('filmPhotos')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    const photoUrls: string[] = [];
    for (const photo of photos.sort((a, b) => a.order - b.order)) {
      const url = await ctx.storage.getUrl(photo.storageId);
      if (url) photoUrls.push(url);
    }
    return {
      filmId: args.filmId,
      title: `For ${film.recipientName}`,
      intro: plan?.intro ?? `${film.occasion} · ${film.recipientName}`,
      outro: plan?.outro ?? `Made with Chorus for ${film.recipientName}.`,
      musicUrl,
      photos: photoUrls,
      chapters,
    };
  },
});

export const getActiveRender = internalQuery({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    const renders = await ctx.db
      .query('renders')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    return renders.find((r) => r.status === 'queued' || r.status === 'rendering') ?? null;
  },
});

export const createRender = internalMutation({
  args: { filmId: v.id('films'), manifest: v.any() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const renderId = await ctx.db.insert('renders', {
      filmId: args.filmId,
      status: 'queued',
      manifest: args.manifest,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(args.filmId, { status: 'rendering', updatedAt: now });
    return { renderId };
  },
});

export const markRenderReady = internalMutation({
  args: { renderId: v.id('renders'), assetStorageId: v.id('_storage'), durationMs: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const render = await ctx.db.get(args.renderId);
    assert(render, 'Render not found');
    await ctx.db.patch(args.renderId, {
      status: 'ready',
      assetStorageId: args.assetStorageId,
      durationMs: args.durationMs,
      updatedAt: Date.now(),
    });
    await ctx.db.patch(render.filmId, { status: 'ready', updatedAt: Date.now() });
    return { ok: true };
  },
});

export const markRenderFailed = internalMutation({
  args: { renderId: v.id('renders'), error: v.string() },
  handler: async (ctx, args) => {
    const render = await ctx.db.get(args.renderId);
    assert(render, 'Render not found');
    await ctx.db.patch(args.renderId, {
      status: 'failed',
      error: args.error.slice(0, 500),
      updatedAt: Date.now(),
    });
    const film = await ctx.db.get(render.filmId);
    if (film && film.status === 'rendering') {
      await ctx.db.patch(render.filmId, { status: 'ready_to_direct', updatedAt: Date.now() });
    }
    return { ok: true };
  },
});

export const startRender = action({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<{ ok: boolean; renderId?: Id<'renders'>; error?: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error('Not authenticated');
    const film = await ctx.runQuery(internal.films.getOwnedForAction, {
      filmId: args.filmId,
      ownerId: identity.subject,
    });
    if (!film) throw new Error('Film not found');
    const active = await ctx.runQuery(internal.renders.getActiveRender, { filmId: args.filmId });
    if (active) return { ok: false, error: 'A render is already in progress' };
    const manifest = await ctx.runQuery(internal.renders.buildManifest, { filmId: args.filmId });
    if (manifest.chapters.length === 0) {
      return { ok: false, error: 'No consented approved clips to render' };
    }
    const { renderId } = await ctx.runMutation(internal.renders.createRender, {
      filmId: args.filmId,
      manifest,
    });
    const workerUrl = process.env.WORKER_URL;
    const workerSecret = process.env.WORKER_SHARED_SECRET;
    if (!workerUrl || !workerSecret) {
      await ctx.runMutation(internal.renders.markRenderFailed, { renderId, error: 'Worker not configured' });
      return { ok: false, renderId, error: 'Worker not configured' };
    }
    try {
      const res = await fetch(`${workerUrl.replace(/\/$/, '')}/render`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-worker-secret': workerSecret },
        body: JSON.stringify({ manifest }),
        signal: AbortSignal.timeout(480_000),
      });
      if (!res.ok) {
        const text = await res.text();
        const error = `Render worker failed (${res.status}): ${text.slice(0, 300)}`;
        await ctx.runMutation(internal.renders.markRenderFailed, { renderId, error });
        return { ok: false, renderId, error };
      }
      const bytes = await res.arrayBuffer();
      const blob = new Blob([bytes], { type: 'video/mp4' });
      const storageId = await ctx.storage.store(blob);
      const estimatedMs = Math.round(
        (manifest.chapters.reduce((s: number, c: { audioEndMs: number; audioStartMs: number }) => s + (c.audioEndMs - c.audioStartMs), 0) +
          6500),
      );
      await ctx.runMutation(internal.renders.markRenderReady, {
        renderId,
        assetStorageId: storageId,
        durationMs: estimatedMs,
      });
      return { ok: true, renderId };
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Render failed';
      await ctx.runMutation(internal.renders.markRenderFailed, { renderId, error });
      return { ok: false, renderId, error };
    }
  },
});

export const getLatest = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    const renders = await ctx.db
      .query('renders')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .order('desc')
      .collect();
    const latest = renders[0];
    if (!latest) return null;
    return {
      ...latest,
      assetUrl: latest.assetStorageId ? await ctx.storage.getUrl(latest.assetStorageId) : null,
    };
  },
});
