import { internalMutation, internalQuery, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireOwnedFilm } from './lib/authz';
import { LIMITS, assert, cleanName } from './lib/validation';
import { Id } from './_generated/dataModel';

function recordingDurationMs(call: { recordingSeconds?: number; durationSec?: number }): number {
  return Math.max(0, (call.recordingSeconds ?? call.durationSec ?? 0) * 1000);
}

function validateTrim(startMs: number, endMs: number, callDurationMs: number) {
  assert(Number.isFinite(startMs) && Number.isFinite(endMs), 'Trim must be numbers');
  assert(startMs >= 0, 'Trim start must be at or after 0');
  assert(endMs > startMs, 'Trim end must be after start');
  const length = endMs - startMs;
  assert(length >= LIMITS.CLIP_MIN_MS, `Clip must be at least ${LIMITS.CLIP_MIN_MS / 1000}s`);
  assert(length <= LIMITS.CLIP_MAX_MS, `Clip must be at most ${LIMITS.CLIP_MAX_MS / 1000}s`);
  assert(endMs <= callDurationMs + 1000, 'Trim exceeds the call duration');
}

export const create = mutation({
  args: {
    callId: v.id('calls'),
    startMs: v.number(),
    endMs: v.number(),
    transcriptExcerpt: v.string(),
    creditName: v.optional(v.string()),
    creditRelationship: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    assert(call, 'Call not found');
    const { film } = await requireOwnedFilm(ctx, call.filmId);
    assert(call.status === 'completed', 'Only completed calls can become clips');
    assert(call.consentRecording === true, 'Recording consent is required before using a clip');
    const durationMs = recordingDurationMs(call);
    validateTrim(args.startMs, args.endMs, durationMs);
    const existing = await ctx.db.query('clips').withIndex('by_call', (q) => q.eq('callId', args.callId)).collect();
    assert(existing.length === 0, 'This call already has a clip');
    const allClips = await ctx.db.query('clips').withIndex('by_film', (q) => q.eq('filmId', call.filmId)).collect();
    assert(allClips.length < LIMITS.MAX_CLIPS, `A film can have at most ${LIMITS.MAX_CLIPS} clips`);
    const contributor = await ctx.db.get(call.contributorId);
    const order = allClips.reduce((max, c) => Math.max(max, c.order), -1) + 1;
    const now = Date.now();
    const clipId = await ctx.db.insert('clips', {
      filmId: call.filmId,
      callId: args.callId,
      contributorId: call.contributorId,
      startMs: args.startMs,
      endMs: args.endMs,
      transcriptExcerpt: args.transcriptExcerpt.slice(0, 1000),
      approved: true,
      order,
      creditName: args.creditName?.trim() ? cleanName(args.creditName, 'Credit name') : (contributor?.name ?? 'A voice'),
      creditRelationship: args.creditRelationship?.trim()
        ? cleanName(args.creditRelationship, 'Credit relationship')
        : (contributor?.relationship ?? ''),
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(call.filmId, { status: 'ready_to_direct', updatedAt: now });
    return { clipId, filmStatus: film.status };
  },
});

export const update = mutation({
  args: {
    clipId: v.id('clips'),
    startMs: v.optional(v.number()),
    endMs: v.optional(v.number()),
    creditName: v.optional(v.string()),
    creditRelationship: v.optional(v.string()),
    order: v.optional(v.number()),
    approved: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const clip = await ctx.db.get(args.clipId);
    assert(clip, 'Clip not found');
    await requireOwnedFilm(ctx, clip.filmId);
    const call = await ctx.db.get(clip.callId);
    assert(call, 'Call not found');
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.startMs !== undefined || args.endMs !== undefined) {
      const start = args.startMs ?? clip.startMs;
      const end = args.endMs ?? clip.endMs;
      const durationMs = recordingDurationMs(call);
      validateTrim(start, end, durationMs);
      patch.startMs = start;
      patch.endMs = end;
    }
    if (args.creditName !== undefined) patch.creditName = cleanName(args.creditName, 'Credit name');
    if (args.creditRelationship !== undefined) patch.creditRelationship = cleanName(args.creditRelationship, 'Credit relationship');
    if (args.order !== undefined) patch.order = Math.max(0, Math.round(args.order));
    if (args.approved !== undefined) patch.approved = args.approved;
    await ctx.db.patch(args.clipId, patch);
    return { ok: true };
  },
});

export const discard = mutation({
  args: { clipId: v.id('clips') },
  handler: async (ctx, args) => {
    const clip = await ctx.db.get(args.clipId);
    assert(clip, 'Clip not found');
    await requireOwnedFilm(ctx, clip.filmId);
    await ctx.db.delete(args.clipId);
    return { ok: true };
  },
});

export const listByFilm = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    const clips = await ctx.db.query('clips').withIndex('by_film', (q) => q.eq('filmId', args.filmId)).collect();
    return await Promise.all(
      clips
        .sort((a, b) => a.order - b.order)
        .map(async (clip) => {
          const scene = clip.sceneId ? await ctx.db.get(clip.sceneId) : null;
          return {
            ...clip,
            durationSec: Math.round((clip.endMs - clip.startMs) / 1000),
            sceneUrl: scene?.assetStorageId ? await ctx.storage.getUrl(scene.assetStorageId) : null,
          };
        }),
    );
  },
});

export type { Id };


export const getPlanInput = internalQuery({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    if (!film) return null;
    const clips = await ctx.db
      .query('clips')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    const approved = clips.filter((c) => c.approved).sort((a, b) => a.order - b.order);
    const withDurations = await Promise.all(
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
    return {
      film: {
        recipientName: film.recipientName,
        relationship: film.relationship,
        occasion: film.occasion,
        prompt: film.prompt,
        tone: film.tone,
      },
      clips: withDurations,
    };
  },
});


export const attachScene = internalMutation({
  args: { clipId: v.id('clips'), sceneId: v.id('scenes') },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.clipId, { sceneId: args.sceneId, updatedAt: Date.now() });
    return { ok: true };
  },
});


export const listApprovedInternal = internalQuery({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    const clips = await ctx.db
      .query('clips')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    return clips.filter((c) => c.approved).sort((a, b) => a.order - b.order);
  },
});
