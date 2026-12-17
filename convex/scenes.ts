import { action, internalAction, internalMutation, internalQuery, query } from './_generated/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { Id } from './_generated/dataModel';
import { requireOwnedFilm } from './lib/authz';
import { LIMITS, assert } from './lib/validation';
import { HEDRA_API_BASE, buildHedraJob, hedraAuthHeader, type HedraKind } from './lib/hedra';
import {
  TREG_API_BASE,
  TREG_COSTS_CENTS,
  TREG_MODELS,
  buildTregImageBody,
  buildTregMusicBody,
  parseReplicatePrediction,
  parseTregMusicResponse,
  tregAuthHeaders,
} from './lib/treg';

const sceneKind = v.union(v.literal('image'), v.literal('video'), v.literal('music'));

export const reserve = internalMutation({
  args: {
    filmId: v.id('films'),
    clipId: v.optional(v.id('clips')),
    kind: sceneKind,
    prompt: v.string(),
  },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    assert(film, 'Film not found');
    const useTreg = args.kind === 'image' || args.kind === 'music';
    const job = useTreg ? null : buildHedraJob(args.kind as HedraKind, args.prompt);
    const estimatedCents = args.kind === 'image'
      ? TREG_COSTS_CENTS.image
      : args.kind === 'music'
        ? TREG_COSTS_CENTS.music
        : job!.estimatedCents;
    const model = args.kind === 'image'
      ? TREG_MODELS.image
      : args.kind === 'music'
        ? TREG_MODELS.music
        : job!.model;
    assert(
      film.costHedraCents + estimatedCents <= LIMITS.HEDRA_COST_CAP_CENTS,
      'Media cost cap reached for this film',
    );
    const now = Date.now();
    const sceneId = await ctx.db.insert('scenes', {
      filmId: args.filmId,
      clipId: args.clipId,
      kind: args.kind,
      status: 'queued',
      model,
      prompt: args.prompt,
      costCents: estimatedCents,
      attempt: 1,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(args.filmId, {
      costHedraCents: film.costHedraCents + estimatedCents,
      updatedAt: now,
    });
    const input = job
      ? job.input
      : args.kind === 'music'
        ? buildTregMusicBody(args.prompt)
        : buildTregImageBody(args.prompt);
    return { sceneId, model, input, estimatedCents };
  },
});

export const attachJob = internalMutation({
  args: { sceneId: v.id('scenes'), providerJobId: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.sceneId, {
      providerJobId: args.providerJobId,
      status: 'generating',
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});

export const markReady = internalMutation({
  args: {
    sceneId: v.id('scenes'),
    assetStorageId: v.id('_storage'),
    providerJobId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const scene = await ctx.db.get(args.sceneId);
    assert(scene, 'Scene not found');
    await ctx.db.patch(args.sceneId, {
      status: 'ready',
      assetStorageId: args.assetStorageId,
      ...(args.providerJobId ? { providerJobId: args.providerJobId } : {}),
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});

export const markFailed = internalMutation({
  args: { sceneId: v.id('scenes'), error: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.sceneId, {
      status: 'failed',
      error: args.error.slice(0, 500),
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});

export const getByJobId = internalQuery({
  args: { providerJobId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('scenes')
      .withIndex('by_job', (q) => q.eq('providerJobId', args.providerJobId))
      .unique();
  },
});

export const submitScene = internalAction({
  args: {
    filmId: v.id('films'),
    clipId: v.optional(v.id('clips')),
    kind: sceneKind,
    prompt: v.string(),
    webhookUrl: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ ok: boolean; sceneId: Id<'scenes'>; providerJobId?: string; model?: string; error?: string }> => {
    const reserved: { sceneId: Id<'scenes'>; model: string; input: Record<string, unknown>; estimatedCents: number } =
      await ctx.runMutation(internal.scenes.reserve, {
        filmId: args.filmId,
        clipId: args.clipId,
        kind: args.kind,
        prompt: args.prompt,
      });
    if (args.clipId) {
      await ctx.runMutation(internal.clips.attachScene, { clipId: args.clipId, sceneId: reserved.sceneId });
    }
    if (args.kind === 'image') {
      const apiKey = process.env.TREG_API_KEY;
      if (!apiKey) {
        await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: 'TREG_API_KEY not set' });
        return { ok: false, sceneId: reserved.sceneId, error: 'TREG_API_KEY not set' };
      }
      try {
        const res = await fetch(`${TREG_API_BASE}/call/${TREG_MODELS.image}`, {
          method: 'POST',
          headers: tregAuthHeaders(apiKey),
          body: JSON.stringify(buildTregImageBody(args.prompt)),
        });
        const body = await res.json();
        const prediction = parseReplicatePrediction(body?.result ?? body);
        if (!res.ok || !prediction.id) {
          const message = `Treg image submit failed (${res.status})`;
          await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: message });
          return { ok: false, sceneId: reserved.sceneId, error: message };
        }
        await ctx.runMutation(internal.scenes.attachJob, {
          sceneId: reserved.sceneId,
          providerJobId: prediction.id,
        });
        await ctx.scheduler.runAfter(2500, internal.scenes.pollTregScene, {
          sceneId: reserved.sceneId,
          predictionId: prediction.id,
          attempts: 0,
        });
        return { ok: true, sceneId: reserved.sceneId, providerJobId: prediction.id, model: reserved.model };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Treg request failed';
        await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: message });
        return { ok: false, sceneId: reserved.sceneId, error: message };
      }
    }
    if (args.kind === 'music') {
      const apiKey = process.env.TREG_API_KEY;
      if (!apiKey) {
        await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: 'TREG_API_KEY not set' });
        return { ok: false, sceneId: reserved.sceneId, error: 'TREG_API_KEY not set' };
      }
      await ctx.runMutation(internal.scenes.attachJob, {
        sceneId: reserved.sceneId,
        providerJobId: TREG_MODELS.musicModel,
      });
      try {
        const url = `${TREG_API_BASE}/call/${TREG_MODELS.music}?model=${encodeURIComponent(TREG_MODELS.musicModel)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: tregAuthHeaders(apiKey),
          body: JSON.stringify(buildTregMusicBody(args.prompt)),
          signal: AbortSignal.timeout(150_000),
        });
        const body = await res.json();
        const audio = parseTregMusicResponse(body?.result ?? body);
        if (!res.ok || !audio.base64) {
          const message = `Treg music failed (${res.status})`;
          await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: message });
          return { ok: false, sceneId: reserved.sceneId, error: message };
        }
        const bytes = Uint8Array.from(atob(audio.base64), (char) => char.charCodeAt(0));
        const storageId = await ctx.storage.store(new Blob([bytes], { type: audio.mimeType ?? 'audio/mpeg' }));
        await ctx.runMutation(internal.scenes.markReady, {
          sceneId: reserved.sceneId,
          assetStorageId: storageId,
        });
        return { ok: true, sceneId: reserved.sceneId, model: reserved.model };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Treg music request failed';
        await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: message });
        return { ok: false, sceneId: reserved.sceneId, error: message };
      }
    }
    const apiKey = process.env.HEDRA_API_KEY;
    if (!apiKey) {
      await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: 'HEDRA_API_KEY not set' });
      return { ok: false, sceneId: reserved.sceneId, error: 'HEDRA_API_KEY not set' };
    }
    const webhookUrl =
      args.webhookUrl ?? process.env.HEDRA_WEBHOOK_URL ?? 'https://clean-yak-411.convex.site/hedra/webhook';
    try {
      const res = await fetch(`${HEDRA_API_BASE}/models/${reserved.model}`, {
        method: 'POST',
        headers: {
          Authorization: hedraAuthHeader(apiKey),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ input: reserved.input, webhook: webhookUrl }),
      });
      const body = (await res.json()) as { job_id?: string; error?: { message?: string } };
      if (!res.ok || !body.job_id) {
        const message = body.error?.message ?? `Hedra submit failed (${res.status})`;
        await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: message });
        return { ok: false, sceneId: reserved.sceneId, error: message };
      }
      await ctx.runMutation(internal.scenes.attachJob, {
        sceneId: reserved.sceneId,
        providerJobId: body.job_id,
      });
      return { ok: true, sceneId: reserved.sceneId, providerJobId: body.job_id, model: reserved.model };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Hedra request failed';
      await ctx.runMutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: message });
      return { ok: false, sceneId: reserved.sceneId, error: message };
    }
  },
});

export const pollTregScene = internalAction({
  args: { sceneId: v.id('scenes'), predictionId: v.string(), attempts: v.number() },
  handler: async (ctx, args): Promise<{ ok: boolean; status: string }> => {
    const apiKey = process.env.TREG_API_KEY;
    if (!apiKey) {
      await ctx.runMutation(internal.scenes.markFailed, { sceneId: args.sceneId, error: 'TREG_API_KEY not set' });
      return { ok: false, status: 'failed' };
    }
    try {
      const res = await fetch(`${TREG_API_BASE}/call/${TREG_MODELS.imagePredictionsPath}/${args.predictionId}`, {
        headers: tregAuthHeaders(apiKey),
      });
      const body = await res.json();
      const prediction = parseReplicatePrediction(body?.result ?? body);
      if (prediction.status === 'succeeded' && prediction.outputUrls.length > 0) {
        const imgRes = await fetch(prediction.outputUrls[0], { signal: AbortSignal.timeout(60_000) });
        if (!imgRes.ok) throw new Error(`Image download failed (${imgRes.status})`);
        const blob = await imgRes.blob();
        const storageId = await ctx.storage.store(blob);
        await ctx.runMutation(internal.scenes.markReady, {
          sceneId: args.sceneId,
          assetStorageId: storageId,
          providerJobId: args.predictionId,
        });
        return { ok: true, status: 'ready' };
      }
      if (prediction.status === 'failed' || prediction.status === 'canceled') {
        await ctx.runMutation(internal.scenes.markFailed, {
          sceneId: args.sceneId,
          error: prediction.error ?? `Prediction ${prediction.status}`,
        });
        return { ok: false, status: 'failed' };
      }
      if (args.attempts >= 30) {
        await ctx.runMutation(internal.scenes.markFailed, { sceneId: args.sceneId, error: 'Treg image timed out' });
        return { ok: false, status: 'failed' };
      }
      await ctx.scheduler.runAfter(3000, internal.scenes.pollTregScene, {
        sceneId: args.sceneId,
        predictionId: args.predictionId,
        attempts: args.attempts + 1,
      });
      return { ok: true, status: 'processing' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Treg poll failed';
      await ctx.runMutation(internal.scenes.markFailed, { sceneId: args.sceneId, error: message });
      return { ok: false, status: 'failed' };
    }
  },
});

/** Spike entry point for T03: run via `npx convex run scenes:spikeGenerate '{"kind":"image","prompt":"..."}'`. */
export const spikeGenerate = internalAction({
  args: {
    kind: sceneKind,
    prompt: v.string(),
    filmId: v.optional(v.id('films')),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ ok: boolean; sceneId: Id<'scenes'>; providerJobId?: string; model?: string; error?: string }> => {
    if (!args.filmId) {
      throw new Error('Pass an existing filmId to run the spike against the cost-cap ledger');
    }
    return await ctx.runAction(internal.scenes.submitScene, {
      filmId: args.filmId,
      kind: args.kind,
      prompt: args.prompt,
    });
  },
});

export const listByFilm = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    const scenes = await ctx.db.query('scenes').withIndex('by_film', (q) => q.eq('filmId', args.filmId)).collect();
    return await Promise.all(
      scenes.map(async (scene) => ({
        ...scene,
        assetUrl: scene.assetStorageId ? await ctx.storage.getUrl(scene.assetStorageId) : null,
      })),
    );
  },
});

export type { Id };


/** Owner-facing action: submit one Treg image per approved clip using the film plan's scene prompts. */
export const generateForFilm = action({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<{ ok: boolean; submitted: number; errors: string[] }> => {
    const ownerId = await ctx.auth.getUserIdentity();
    if (!ownerId) throw new Error('Not authenticated');
    const film = await ctx.runQuery(internal.films.getOwnedForAction, {
      filmId: args.filmId,
      ownerId: ownerId.subject,
    });
    if (!film) throw new Error('Film not found');
    const clips = await ctx.runQuery(internal.clips.listApprovedInternal, { filmId: args.filmId });
    if (clips.length === 0) return { ok: false, submitted: 0, errors: ['No approved clips'] };
    const plan = film.plan as { chapters?: Array<{ clipId: string; scenePrompt: string }> } | undefined;
    const promptByClip = new Map((plan?.chapters ?? []).map((ch) => [ch.clipId, ch.scenePrompt]));
    const existingScenes = await ctx.runQuery(internal.scenes.listInternal, { filmId: args.filmId });
    const busyClipIds = new Set(
      existingScenes.filter((s) => s.clipId && s.status !== 'failed').map((s) => s.clipId as string),
    );
    let submitted = 0;
    const errors: string[] = [];
    for (const clip of clips) {
      if (busyClipIds.has(clip._id)) continue;
      const prompt =
        promptByClip.get(clip._id) ??
        `Soft watercolor illustration inspired by this memory: ${clip.transcriptExcerpt.slice(0, 160)}. Warm paper texture, gentle light, no text, no faces.`;
      const res = await ctx.runAction(internal.scenes.submitScene, {
        filmId: args.filmId,
        clipId: clip._id,
        kind: 'image',
        prompt,
      });
      if (res.ok) submitted += 1;
      else errors.push(res.error ?? 'Scene submit failed');
    }
    return { ok: submitted > 0 || errors.length === 0, submitted, errors };
  },
});


/** Owner-facing action: generate a 30s score with Treg Lyria and store it for the renderer. */
export const generateMusicForFilm = action({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<{ ok: boolean; status: string; error?: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error('Not authenticated');
    const film = await ctx.runQuery(internal.films.getOwnedForAction, {
      filmId: args.filmId,
      ownerId: identity.subject,
    });
    if (!film) throw new Error('Film not found');
    const plan = film.plan as { musicPrompt?: string } | undefined;
    const prompt = plan?.musicPrompt?.trim() || 'Gentle, warm solo piano with soft strings, slow and hopeful, instrumental';
    const existing = await ctx.runQuery(internal.scenes.listInternal, { filmId: args.filmId });
    const ready = existing.find((s) => s.kind === 'music' && s.status === 'ready' && s.assetStorageId);
    if (ready) return { ok: true, status: 'ready' };
    const inProgress = existing.find((s) => s.kind === 'music' && (s.status === 'queued' || s.status === 'generating'));
    if (inProgress) return { ok: true, status: 'generating' };
    const res = await ctx.runAction(internal.scenes.submitScene, {
      filmId: args.filmId,
      kind: 'music',
      prompt,
    });
    if (!res.ok) return { ok: false, status: 'failed', error: res.error };
    return { ok: true, status: 'ready' };
  },
});

export const listInternal = internalQuery({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    const scenes = await ctx.db.query('scenes').withIndex('by_film', (q) => q.eq('filmId', args.filmId)).collect();
    return await Promise.all(
      scenes.map(async (scene) => ({
        ...scene,
        assetUrl: scene.assetStorageId ? await ctx.storage.getUrl(scene.assetStorageId) : null,
      })),
    );
  },
});
