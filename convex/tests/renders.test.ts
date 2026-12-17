import { describe, expect, it } from 'vitest';
import { api, internal } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice' };
const bob = { subject: 'user_bob' };

describe('renders', () => {
  it('creates a render, marks it ready and only exposes it to the owner', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, {
      recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm',
      timezone: 'UTC', callWindow: 'afternoon',
    });
    const { renderId } = await t.mutation(internal.renders.createRender, {
      filmId,
      manifest: { chapters: [] },
    });
    const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(['mp4'], { type: 'video/mp4' })));
    await t.mutation(internal.renders.markRenderReady, { renderId, assetStorageId: storageId, durationMs: 45000 });
    const latest = await a.query(api.renders.getLatest, { filmId });
    expect(latest?.status).toBe('ready');
    expect(latest?.assetUrl).toBeTruthy();
    const film = await a.query(api.films.get, { filmId });
    expect(film.film.status).toBe('ready');
    const b = t.withIdentity(bob);
    await expect(b.query(api.renders.getLatest, { filmId })).rejects.toThrow('Film not found');
  });

  it('marks failed renders and restores the film status', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, {
      recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm',
      timezone: 'UTC', callWindow: 'afternoon',
    });
    const { renderId } = await t.mutation(internal.renders.createRender, { filmId, manifest: {} });
    await t.mutation(internal.renders.markRenderFailed, { renderId, error: 'boom' });
    const latest = await a.query(api.renders.getLatest, { filmId });
    expect(latest?.status).toBe('failed');
    const film = await a.query(api.films.get, { filmId });
    expect(film.film.status).toBe('ready_to_direct');
  });

  it('reports an active render so startRender can lock against double renders', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, {
      recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm',
      timezone: 'UTC', callWindow: 'afternoon',
    });
    const { renderId } = await t.mutation(internal.renders.createRender, { filmId, manifest: { chapters: [] } });
    const active = await t.query(internal.renders.getActiveRender, { filmId });
    expect(active?._id).toBe(renderId);
    const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(['mp4'], { type: 'video/mp4' })));
    await t.mutation(internal.renders.markRenderReady, { renderId, assetStorageId: storageId });
    expect(await t.query(internal.renders.getActiveRender, { filmId })).toBeNull();
  });
});
