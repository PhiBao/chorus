import { internalAction, internalMutation, internalQuery, query } from './_generated/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { requireOwnedFilm } from './lib/authz';
import { memoryNamespace, smAddDocument, smDeleteDocument, smSearch } from './lib/supermemory';

export const storeMemoryRow = internalMutation({
  args: {
    filmId: v.id('films'),
    contributorId: v.optional(v.id('contributors')),
    namespace: v.string(),
    docId: v.string(),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('memories')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    const match = existing.find((m) => m.docId === args.docId);
    if (match) {
      await ctx.db.patch(match._id, { summary: args.summary.slice(0, 500) });
      return { memoryId: match._id };
    }
    const memoryId = await ctx.db.insert('memories', {
      filmId: args.filmId,
      contributorId: args.contributorId,
      namespace: args.namespace,
      docId: args.docId,
      summary: args.summary.slice(0, 500),
      createdAt: Date.now(),
    });
    return { memoryId };
  },
});

export const getFilmForMemory = internalQuery({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    if (!film) return null;
    const contributors = await ctx.db
      .query('contributors')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    return { film, contributors };
  },
});

export const getCallForMemory = internalQuery({
  args: { callId: v.id('calls') },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    if (!call) return null;
    const contributor = await ctx.db.get(call.contributorId);
    const film = await ctx.db.get(call.filmId);
    if (!contributor || !film) return null;
    return { call, contributor, film };
  },
});

export const getContributorForRecall = internalQuery({
  args: { contributorId: v.id('contributors') },
  handler: async (ctx, args) => {
    const contributor = await ctx.db.get(args.contributorId);
    if (!contributor) return null;
    const film = await ctx.db.get(contributor.filmId);
    if (!film) return null;
    return { contributor, film };
  },
});

export const rememberFilm = internalAction({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<{ ok: boolean }> => {
    const apiKey = process.env.SUPERMEMORY_API_KEY;
    if (!apiKey) return { ok: false };
    const data = await ctx.runQuery(internal.memories.getFilmForMemory, { filmId: args.filmId });
    if (!data) return { ok: false };
    const { film, contributors } = data;
    const namespace = memoryNamespace(film.ownerId);
    const people = contributors.map((c) => `${c.name} (${c.relationship})`).join(', ') || 'no contributors yet';
    const summary = `${film.recipientName} (${film.relationship}) — ${film.occasion}. Prompt: ${film.prompt}. Tone: ${film.tone}. People: ${people}.`;
    const ok = await smAddDocument(apiKey, namespace, {
      id: `film_${args.filmId}`,
      content: summary,
      metadata: { filmId: args.filmId, kind: 'film' },
    });
    await ctx.runMutation(internal.memories.storeMemoryRow, {
      filmId: args.filmId,
      namespace,
      docId: `film_${args.filmId}`,
      summary,
    });
    return { ok };
  },
});

export const rememberCall = internalAction({
  args: { callId: v.id('calls') },
  handler: async (ctx, args): Promise<{ ok: boolean }> => {
    const apiKey = process.env.SUPERMEMORY_API_KEY;
    if (!apiKey) return { ok: false };
    const data = await ctx.runQuery(internal.memories.getCallForMemory, { callId: args.callId });
    if (!data) return { ok: false };
    const { call, contributor, film } = data;
    if (call.status !== 'completed' || call.consentRecording !== true) return { ok: false };
    const namespace = memoryNamespace(film.ownerId);
    const transcript = (call.transcriptText ?? '').slice(0, 1800);
    const summary = `${contributor.name} (${contributor.relationship}) told a memory of ${film.recipientName} for ${film.occasion}: ${transcript.slice(0, 300)}`;
    const ok = await smAddDocument(apiKey, namespace, {
      id: `call_${args.callId}`,
      content: `Film: ${film.recipientName} (${film.occasion}). Contributor: ${contributor.name}, ${contributor.relationship}. Call transcript: ${transcript}`,
      metadata: { filmId: film._id, contributorId: contributor._id, kind: 'call' },
    });
    await ctx.runMutation(internal.memories.storeMemoryRow, {
      filmId: film._id,
      contributorId: contributor._id,
      namespace,
      docId: `call_${args.callId}`,
      summary,
    });
    return { ok };
  },
});

export const recallForContributor = internalAction({
  args: { contributorId: v.id('contributors'), recipientName: v.string() },
  handler: async (ctx, args): Promise<string[]> => {
    const apiKey = process.env.SUPERMEMORY_API_KEY;
    if (!apiKey) return [];
    const data = await ctx.runQuery(internal.memories.getContributorForRecall, { contributorId: args.contributorId });
    if (!data) return [];
    const namespace = memoryNamespace(data.film.ownerId);
    return await smSearch(
      apiKey,
      namespace,
      `What has ${data.contributor.name} (${data.contributor.relationship}) said before about ${args.recipientName} or ${data.film.recipientName}?`,
      3,
    );
  },
});

export const recallForFilm = internalAction({
  args: { filmId: v.id('films') },
  handler: async (ctx, args): Promise<string[]> => {
    const apiKey = process.env.SUPERMEMORY_API_KEY;
    if (!apiKey) return [];
    const data = await ctx.runQuery(internal.memories.getFilmForMemory, { filmId: args.filmId });
    if (!data) return [];
    const namespace = memoryNamespace(data.film.ownerId);
    return await smSearch(
      apiKey,
      namespace,
      `Earlier stories about ${data.film.recipientName} (${data.film.occasion})`,
      4,
    );
  },
});

export const forgetFilm = internalAction({
  args: { namespace: v.string(), docIds: v.array(v.string()) },
  handler: async (_ctx, args): Promise<{ ok: boolean }> => {
    const apiKey = process.env.SUPERMEMORY_API_KEY;
    if (!apiKey) return { ok: false };
    for (const id of args.docIds) {
      await smDeleteDocument(apiKey, args.namespace, id);
    }
    return { ok: true };
  },
});

export const listByFilm = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    return await ctx.db
      .query('memories')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .order('desc')
      .collect();
  },
});
