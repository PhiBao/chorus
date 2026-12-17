import { describe, expect, it } from 'vitest';
import { api, internal } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice' };
const bob = { subject: 'user_bob' };

describe('memories', () => {
  it('stores a memory row idempotently and lists it only for the film owner', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, {
      recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm',
      timezone: 'UTC', callWindow: 'afternoon',
    });
    const args = { filmId, namespace: 'user_user_alice', docId: 'film_1', summary: 'Dad — Birthday' };
    await t.mutation(internal.memories.storeMemoryRow, args);
    await t.mutation(internal.memories.storeMemoryRow, { ...args, summary: 'Dad — updated' });
    const rows = await a.query(api.memories.listByFilm, { filmId });
    expect(rows).toHaveLength(1);
    expect(rows[0].summary).toBe('Dad — updated');
    const b = t.withIdentity(bob);
    await expect(b.query(api.memories.listByFilm, { filmId })).rejects.toThrow('Film not found');
  });
});
