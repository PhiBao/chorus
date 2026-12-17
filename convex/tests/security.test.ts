import { describe, expect, it } from 'vitest';
import { api, internal } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice' };
const bob = { subject: 'user_bob' };

function filmArgs() {
  return {
    recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm',
    timezone: 'UTC', callWindow: 'afternoon',
  };
}

describe('security and abuse cases', () => {
  it('blocks cross-user film mutation, photo upload and contributor edits', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const b = t.withIdentity(bob);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    await expect(b.mutation(api.films.update, { filmId, recipientName: 'Hacked' })).rejects.toThrow('Film not found');
    await expect(b.mutation(api.films.revokeShare, { filmId })).rejects.toThrow('Film not found');
    await expect(b.mutation(api.films.rotateShare, { filmId })).rejects.toThrow('Film not found');
    const { contributorId } = await a.mutation(api.contributors.add, {
      filmId, name: 'Aunt Mai', phone: '+17815550101', relationship: 'sister', timezone: 'UTC', window: 'afternoon', attestConsent: true,
    });
    await expect(b.mutation(api.contributors.update, { contributorId, name: 'Mallory' })).rejects.toThrow('Film not found');
    await expect(b.mutation(api.films.addPhoto, { filmId, storageId: (await t.run(async (ctx) => await ctx.storage.store(new Blob(['x'], { type: 'image/png' })))) })).rejects.toThrow('Film not found');
  });

  it('rejects non-image and oversized photo uploads', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    const textId = await t.run(async (ctx) => await ctx.storage.store(new Blob(['hello'], { type: 'text/plain' })));
    await expect(a.mutation(api.films.addPhoto, { filmId, storageId: textId })).rejects.toThrow('Only image uploads are allowed');
    const big = new Uint8Array(5 * 1024 * 1024 + 10);
    const bigId = await t.run(async (ctx) => await ctx.storage.store(new Blob([big], { type: 'image/png' })));
    await expect(a.mutation(api.films.addPhoto, { filmId, storageId: bigId })).rejects.toThrow('under 5 MB');
    const okId = await t.run(async (ctx) => await ctx.storage.store(new Blob(['png'], { type: 'image/png' })));
    const res = await a.mutation(api.films.addPhoto, { filmId, storageId: okId });
    expect(res.photoId).toBeTruthy();
  });

  it('blocks adding or calling an opted-out number', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    await t.mutation(internal.calls.recordOptOut, { phone: '+17815550101', reason: 'stop' });
    await expect(
      a.mutation(api.contributors.add, {
        filmId, name: 'Aunt Mai', phone: '+17815550101', relationship: 'sister', timezone: 'UTC', window: 'afternoon', attestConsent: true,
      }),
    ).rejects.toThrow('opted out');
  });

  it('refuses unauthenticated mutations', async () => {
    const t = newTest();
    await expect(t.mutation(api.films.create, filmArgs())).rejects.toThrow('Not authenticated');
    await expect(t.mutation(api.films.generateUploadUrl, {})).rejects.toThrow('Not authenticated');
    await expect(t.mutation(api.workflows.startFilmCalls, { filmId: 'not-valid' as never })).rejects.toThrow();
  });
});
