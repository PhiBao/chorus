import { internalMutation, internalQuery, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireOwnerId, requireOwnedFilm } from './lib/authz';
import { internal } from './_generated/api';
import { validatePlan } from './lib/filmPlan';
import { isValidTimezone } from './lib/quietHours';
import {
  LIMITS,
  assert,
  cleanName,
  cleanText,
  normalizeOccasion,
  normalizeTone,
  normalizeWindow,
} from './lib/validation';

function generateShareToken(): string {
  const bytes = new Uint8Array(LIMITS.SHARE_TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const create = mutation({
  args: {
    recipientName: v.string(),
    relationship: v.string(),
    occasion: v.string(),
    prompt: v.string(),
    tone: v.string(),
    timezone: v.string(),
    callWindow: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireOwnerId(ctx);
    assert(isValidTimezone(args.timezone), 'Invalid timezone');
    const now = Date.now();
    const filmId = await ctx.db.insert('films', {
      ownerId,
      recipientName: cleanName(args.recipientName, 'Recipient name'),
      relationship: cleanName(args.relationship, 'Relationship'),
      occasion: normalizeOccasion(args.occasion),
      prompt: cleanText(args.prompt, 'Prompt', 300, 3),
      tone: normalizeTone(args.tone),
      status: 'draft',
      timezone: args.timezone,
      callWindow: normalizeWindow(args.callWindow),
      shareToken: generateShareToken(),
      shareRevoked: false,
      costHedraCents: 0,
      costLlmCents: 0,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.memories.rememberFilm, { filmId });
    return { filmId };
  },
});

export const update = mutation({
  args: {
    filmId: v.id('films'),
    recipientName: v.optional(v.string()),
    relationship: v.optional(v.string()),
    occasion: v.optional(v.string()),
    prompt: v.optional(v.string()),
    tone: v.optional(v.string()),
    timezone: v.optional(v.string()),
    callWindow: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { film } = await requireOwnedFilm(ctx, args.filmId);
    assert(film.status === 'draft', 'Film details can only be edited before calls start');
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.recipientName !== undefined) patch.recipientName = cleanName(args.recipientName, 'Recipient name');
    if (args.relationship !== undefined) patch.relationship = cleanName(args.relationship, 'Relationship');
    if (args.occasion !== undefined) patch.occasion = normalizeOccasionSafe(args.occasion);
    if (args.prompt !== undefined) patch.prompt = cleanText(args.prompt, 'Prompt', 300, 3);
    if (args.tone !== undefined) patch.tone = normalizeTone(args.tone);
    if (args.timezone !== undefined) {
      assert(isValidTimezone(args.timezone), 'Invalid timezone');
      patch.timezone = args.timezone;
    }
    if (args.callWindow !== undefined) patch.callWindow = normalizeWindow(args.callWindow);
    await ctx.db.patch(args.filmId, patch);
    return { ok: true };
  },
});

export const get = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    const { film } = await requireOwnedFilm(ctx, args.filmId);
    const photos = await ctx.db
      .query('filmPhotos')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    const photosWithUrls = await Promise.all(
      photos
        .sort((a, b) => a.order - b.order)
        .map(async (p) => ({ _id: p._id, order: p.order, url: await ctx.storage.getUrl(p.storageId) })),
    );
    return { film, photos: photosWithUrls };
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await requireOwnerId(ctx);
    const films = await ctx.db
      .query('films')
      .withIndex('by_owner', (q) => q.eq('ownerId', ownerId))
      .order('desc')
      .collect();
    return await Promise.all(
      films.map(async (film) => {
        const contributors = await ctx.db
          .query('contributors')
          .withIndex('by_film', (q) => q.eq('filmId', film._id))
          .collect();
        return { ...film, contributorCount: contributors.length };
      }),
    );
  },
});

export const remove = mutation({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    const filmId = args.filmId;
    const photos = await ctx.db.query('filmPhotos').withIndex('by_film', (q) => q.eq('filmId', filmId)).collect();
    for (const photo of photos) {
      await ctx.storage.delete(photo.storageId);
      await ctx.db.delete(photo._id);
    }
    const calls = await ctx.db.query('calls').withIndex('by_film', (q) => q.eq('filmId', filmId)).collect();
    for (const call of calls) {
      if (call.recordingStorageId) await ctx.storage.delete(call.recordingStorageId);
      const events = await ctx.db.query('callEvents').withIndex('by_call', (q) => q.eq('callId', call._id)).collect();
      for (const ev of events) await ctx.db.delete(ev._id);
      await ctx.db.delete(call._id);
    }
    const clips = await ctx.db.query('clips').withIndex('by_film', (q) => q.eq('filmId', filmId)).collect();
    for (const clip of clips) await ctx.db.delete(clip._id);
    const scenes = await ctx.db.query('scenes').withIndex('by_film', (q) => q.eq('filmId', filmId)).collect();
    for (const scene of scenes) {
      if (scene.assetStorageId) await ctx.storage.delete(scene.assetStorageId);
      await ctx.db.delete(scene._id);
    }
    const renders = await ctx.db.query('renders').withIndex('by_film', (q) => q.eq('filmId', filmId)).collect();
    for (const render of renders) {
      if (render.assetStorageId) await ctx.storage.delete(render.assetStorageId);
      await ctx.db.delete(render._id);
    }
    const contributors = await ctx.db.query('contributors').withIndex('by_film', (q) => q.eq('filmId', filmId)).collect();
    for (const contributor of contributors) await ctx.db.delete(contributor._id);
    const memories = await ctx.db.query('memories').withIndex('by_film', (q) => q.eq('filmId', filmId)).collect();
    if (memories.length > 0) {
      const byNamespace = new Map<string, string[]>();
      for (const memory of memories) {
        const list = byNamespace.get(memory.namespace) ?? [];
        list.push(memory.docId);
        byNamespace.set(memory.namespace, list);
      }
      for (const [namespace, docIds] of byNamespace) {
        await ctx.scheduler.runAfter(0, internal.memories.forgetFilm, { namespace, docIds });
      }
    }
    for (const memory of memories) await ctx.db.delete(memory._id);
    await ctx.db.delete(filmId);
    return { deleted: true };
  },
});

export const revokeShare = mutation({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    await ctx.db.patch(args.filmId, { shareRevoked: true, updatedAt: Date.now() });
    return { ok: true };
  },
});

export const rotateShare = mutation({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    const shareToken = generateShareToken();
    await ctx.db.patch(args.filmId, { shareToken, shareRevoked: false, updatedAt: Date.now() });
    return { shareToken };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireOwnerId(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const addPhoto = mutation({
  args: { filmId: v.id('films'), storageId: v.id('_storage') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    const url = await ctx.storage.getUrl(args.storageId);
    assert(url, 'Uploaded photo was not found');
    const meta = await ctx.db.system.get(args.storageId);
    assert(meta && meta.contentType?.startsWith('image/'), 'Only image uploads are allowed');
    assert(meta.size <= LIMITS.MAX_PHOTO_BYTES, 'Each photo must be under 5 MB');
    const existing = await ctx.db.query('filmPhotos').withIndex('by_film', (q) => q.eq('filmId', args.filmId)).collect();
    assert(existing.length < LIMITS.MAX_PHOTOS, `A film can have at most ${LIMITS.MAX_PHOTOS} photos`);
    const order = existing.reduce((max, p) => Math.max(max, p.order), -1) + 1;
    const photoId = await ctx.db.insert('filmPhotos', {
      filmId: args.filmId,
      storageId: args.storageId,
      order,
      createdAt: Date.now(),
    });
    return { photoId };
  },
});

export const removePhoto = mutation({
  args: { photoId: v.id('filmPhotos') },
  handler: async (ctx, args) => {
    const photo = await ctx.db.get(args.photoId);
    assert(photo, 'Photo not found');
    await requireOwnedFilm(ctx, photo.filmId);
    await ctx.storage.delete(photo.storageId);
    await ctx.db.delete(args.photoId);
    return { ok: true };
  },
});

/** Public premiere query: whitelisted fields only, no owner/contact/transcript data. */
export const getByShareToken = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const film = await ctx.db
      .query('films')
      .withIndex('by_shareToken', (q) => q.eq('shareToken', args.token))
      .unique();
    if (!film || film.shareRevoked || film.status !== 'ready') return null;
    const clips = await ctx.db.query('clips').withIndex('by_film', (q) => q.eq('filmId', film._id)).collect();
    const scenes = await ctx.db.query('scenes').withIndex('by_film', (q) => q.eq('filmId', film._id)).collect();
    const render = (
      await ctx.db.query('renders').withIndex('by_film', (q) => q.eq('filmId', film._id)).order('desc').collect()
    ).find((r) => r.status === 'ready');
    const sceneUrls: Record<string, string | null> = {};
    for (const scene of scenes) {
      if (scene.assetStorageId) sceneUrls[scene._id] = await ctx.storage.getUrl(scene.assetStorageId);
    }
    const planChapters = ((film.plan as { chapters?: Array<{ clipId: string; title?: string }> } | undefined)?.chapters ?? []);
    const titleByClip = new Map(planChapters.map((ch) => [ch.clipId, ch.title]));
    return {
      recipientName: film.recipientName,
      relationship: film.relationship,
      occasion: film.occasion,
      status: film.status,
      createdAt: film.createdAt,
      intro: (film.plan as { intro?: string } | undefined)?.intro ?? `${film.occasion} · ${film.recipientName}`,
      outro: (film.plan as { outro?: string } | undefined)?.outro ?? `Made with Chorus for ${film.recipientName}.`,
      filmUrl: render?.assetStorageId ? await ctx.storage.getUrl(render.assetStorageId) : null,
      chapters: clips
        .filter((c) => c.approved)
        .sort((a, b) => a.order - b.order)
        .map((clip) => ({
          title: titleByClip.get(clip._id) ?? `${clip.creditName} on ${film.recipientName}`,
          creditName: clip.creditName,
          creditRelationship: clip.creditRelationship,
          order: clip.order,
          durationSec: Math.round((clip.endMs - clip.startMs) / 1000),
          sceneUrl: clip.sceneId ? (sceneUrls[clip.sceneId] ?? null) : null,
        })),
    };
  },
});

function normalizeOccasionSafe(value: string): string {
  return normalizeOccasion(value);
}


export const setPlan = internalMutation({
  args: { filmId: v.id('films'), plan: v.any() },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    assert(film, 'Film not found');
    await ctx.db.patch(args.filmId, { plan: args.plan, status: 'ready_to_direct', updatedAt: Date.now() });
    return { ok: true };
  },
});


export const getOwnedForAction = internalQuery({
  args: { filmId: v.id('films'), ownerId: v.string() },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    if (!film || film.ownerId !== args.ownerId) return null;
    return film;
  },
});

export const updatePlan = mutation({
  args: { filmId: v.id('films'), plan: v.any() },
  handler: async (ctx, args) => {
    const { film } = await requireOwnedFilm(ctx, args.filmId);
    const clips = await ctx.db
      .query('clips')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    const approved = clips.filter((clip) => clip.approved).sort((a, b) => a.order - b.order);
    const planClips = await Promise.all(
      approved.map(async (clip) => {
        const call = await ctx.db.get(clip.callId);
        const durationSec = call
          ? Math.max(1, Math.round(call.recordingSeconds ?? call.durationSec ?? (clip.endMs - clip.startMs) / 1000))
          : Math.max(1, Math.round((clip.endMs - clip.startMs) / 1000));
        return {
          _id: clip._id,
          order: clip.order,
          creditName: clip.creditName,
          creditRelationship: clip.creditRelationship,
          startMs: clip.startMs,
          endMs: clip.endMs,
          transcriptExcerpt: clip.transcriptExcerpt,
          durationSec,
        };
      }),
    );
    const validated = validatePlan(args.plan, film, planClips);
    assert(validated, 'Invalid film plan');
    await ctx.db.patch(args.filmId, {
      plan: { ...validated, source: (args.plan as { source?: string }).source === 'agent' ? 'agent' : 'fallback' },
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});
