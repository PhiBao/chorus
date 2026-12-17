import { describe, expect, it } from 'vitest';
import { api } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice', email: 'alice@example.com', name: 'Alice' };
const bob = { subject: 'user_bob', email: 'bob@example.com', name: 'Bob' };

function filmArgs() {
  return {
    recipientName: 'Dad',
    relationship: 'father',
    occasion: 'Birthday',
    prompt: 'a favorite memory of Dad',
    tone: 'warm',
    timezone: 'America/Los_Angeles',
    callWindow: 'afternoon',
  };
}

describe('films and contributors', () => {
  it('creates a film for the authenticated owner and lists it only for them', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const b = t.withIdentity(bob);
    const created = await a.mutation(api.films.create, filmArgs());
    const mine = await a.query(api.films.listMine, {});
    expect(mine).toHaveLength(1);
    expect(mine[0]._id).toBe(created.filmId);
    expect(mine[0].ownerId).toBe(alice.subject);
    expect(await b.query(api.films.listMine, {})).toHaveLength(0);
    await expect(b.query(api.films.get, { filmId: created.filmId })).rejects.toThrow('Film not found');
  });

  it('requires authentication', async () => {
    const t = newTest();
    await expect(t.mutation(api.films.create, filmArgs())).rejects.toThrow('Not authenticated');
    await expect(t.query(api.films.listMine, {})).rejects.toThrow('Not authenticated');
  });

  it('validates phone numbers and requires consent attestation', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    const base = {
      filmId,
      name: 'Aunt Mai',
      phone: '+1 (781) 555-0101',
      relationship: 'sister',
      timezone: 'America/Los_Angeles',
      window: 'afternoon',
    };
    await expect(a.mutation(api.contributors.add, { ...base, attestConsent: false })).rejects.toThrow('Consent attestation');
    await expect(a.mutation(api.contributors.add, { ...base, phone: '911', attestConsent: true })).rejects.toThrow();
    await expect(a.mutation(api.contributors.add, { ...base, phone: '12345', attestConsent: true })).rejects.toThrow();
    const res = await a.mutation(api.contributors.add, { ...base, attestConsent: true });
    const list = await a.query(api.contributors.listByFilm, { filmId });
    expect(list).toHaveLength(1);
    expect(list[0].phone).toBe('+17815550101');
    expect(list[0].consentVersion).toBe('v1');
    expect(res.contributorId).toBe(list[0]._id);
  });

  it('enforces ownership on contributor mutations and duplicate phones', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const b = t.withIdentity(bob);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    const args = {
      filmId,
      name: 'Aunt Mai',
      phone: '+17815550101',
      relationship: 'sister',
      timezone: 'America/Los_Angeles',
      window: 'afternoon',
      attestConsent: true,
    };
    const { contributorId } = await a.mutation(api.contributors.add, args);
    await expect(a.mutation(api.contributors.add, args)).rejects.toThrow('already on this film');
    await expect(b.mutation(api.contributors.remove, { contributorId })).rejects.toThrow('Film not found');
    await expect(b.query(api.contributors.listByFilm, { filmId })).rejects.toThrow('Film not found');
  });

  it('enforces the 15 contributor limit', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    for (let i = 0; i < 15; i++) {
      await a.mutation(api.contributors.add, {
        filmId,
        name: `Person ${i}`,
        phone: `+1781555${String(1000 + i)}`,
        relationship: 'friend',
        timezone: 'America/Los_Angeles',
        window: 'afternoon',
        attestConsent: true,
      });
    }
    await expect(
      a.mutation(api.contributors.add, {
        filmId,
        name: 'Person 16',
        phone: '+17815559999',
        relationship: 'friend',
        timezone: 'America/Los_Angeles',
        window: 'afternoon',
        attestConsent: true,
      }),
    ).rejects.toThrow('at most 15 contributors');
  });

  it('revokes and rotates share tokens, and the public query whitelists fields', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    const mine = await a.query(api.films.listMine, {});
    const token = mine[0].shareToken;
    expect(token).toHaveLength(32);

    // Draft film is not public yet.
    expect(await t.query(api.films.getByShareToken, { token })).toBeNull();

    // Force ready for whitelist check (no owner/contact fields leak).
    await t.run(async (ctx) => {
      await ctx.db.patch(filmId, { status: 'ready' });
    });
    const pub = await t.query(api.films.getByShareToken, { token });
    expect(pub).not.toBeNull();
    expect(pub).not.toHaveProperty('ownerId');
    expect(pub).not.toHaveProperty('shareToken');
    expect(pub).not.toHaveProperty('costHedraCents');
    expect(JSON.stringify(pub)).not.toContain(alice.subject);

    await a.mutation(api.films.revokeShare, { filmId });
    expect(await t.query(api.films.getByShareToken, { token })).toBeNull();

    const rotated = await a.mutation(api.films.rotateShare, { filmId });
    expect(rotated.shareToken).not.toBe(token);
    expect(await t.query(api.films.getByShareToken, { token })).toBeNull();
    expect(await t.query(api.films.getByShareToken, { token: rotated.shareToken })).not.toBeNull();
  });

  it('deletes a film and its children for the owner only', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const b = t.withIdentity(bob);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    await a.mutation(api.contributors.add, {
      filmId,
      name: 'Aunt Mai',
      phone: '+17815550101',
      relationship: 'sister',
      timezone: 'America/Los_Angeles',
      window: 'afternoon',
      attestConsent: true,
    });
    await expect(b.mutation(api.films.remove, { filmId })).rejects.toThrow('Film not found');
    await a.mutation(api.films.remove, { filmId });
    expect(await a.query(api.films.listMine, {})).toHaveLength(0);
    const remaining = await t.run(async (ctx) => {
      return await ctx.db.query('contributors').collect();
    });
    expect(remaining).toHaveLength(0);
  });

  it('rejects invalid film plan edits server-side', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, filmArgs());
    await expect(a.mutation(api.films.updatePlan, { filmId, plan: { chapters: [] } })).rejects.toThrow('Invalid film plan');
  });
});
