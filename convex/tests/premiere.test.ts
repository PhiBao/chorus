import { describe, expect, it } from 'vitest';
import { api, internal } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice' };

describe('premiere share links', () => {
  it('only exposes whitelisted public fields for a ready film and hides it when revoked', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, {
      recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm',
      timezone: 'UTC', callWindow: 'afternoon',
    });
    const mine = await a.query(api.films.listMine, {});
    const token = mine[0].shareToken;
    expect(await t.query(api.films.getByShareToken, { token })).toBeNull();

    const { renderId } = await t.mutation(internal.renders.createRender, { filmId, manifest: {} });
    const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(['mp4'], { type: 'video/mp4' })));
    await t.mutation(internal.renders.markRenderReady, { renderId, assetStorageId: storageId });

    const pub = (await t.query(api.films.getByShareToken, { token })) as Record<string, unknown>;
    expect(pub).not.toBeNull();
    expect(pub.recipientName).toBe('Dad');
    expect(typeof pub.filmUrl).toBe('string');
    expect(pub).not.toHaveProperty('ownerId');
    expect(pub).not.toHaveProperty('shareToken');
    expect(pub).not.toHaveProperty('costHedraCents');
    expect(JSON.stringify(pub)).not.toContain(alice.subject);

    await a.mutation(api.films.revokeShare, { filmId });
    expect(await t.query(api.films.getByShareToken, { token })).toBeNull();
    expect(await t.query(api.films.getByShareToken, { token: 'not-a-real-token' })).toBeNull();
  });
});
