import { internalQuery, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { requireOwnedFilm } from './lib/authz';
import { internal } from './_generated/api';
import { isValidTimezone } from './lib/quietHours';
import { phoneHash } from './lib/optOut';
import { normalizePhone } from './lib/phone';
import {
  LIMITS,
  assert,
  cleanName,
  cleanText,
  normalizeWindow,
} from './lib/validation';

export const add = mutation({
  args: {
    filmId: v.id('films'),
    name: v.string(),
    phone: v.string(),
    relationship: v.string(),
    timezone: v.string(),
    window: v.string(),
    attestConsent: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { film, ownerId } = await requireOwnedFilm(ctx, args.filmId);
    assert(args.attestConsent === true, 'Consent attestation is required before adding contributors');
    assert(film.status === 'draft', 'Contributors can only be added before calls start');
    assert(isValidTimezone(args.timezone), 'Invalid timezone');
    const phone = normalizePhone(args.phone);
    const existing = await ctx.db
      .query('contributors')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    assert(existing.length < LIMITS.MAX_CONTRIBUTORS, `A film can have at most ${LIMITS.MAX_CONTRIBUTORS} contributors`);
    assert(
      !existing.some((c) => c.phone === phone),
      'This phone number is already on this film',
    );
    const hash = await phoneHash(phone);
    const optedOut = await ctx.db
      .query('optOuts')
      .withIndex('by_phoneHash', (q) => q.eq('phoneHash', hash))
      .unique();
    assert(!optedOut, 'This number has opted out of Chorus calls');
    const now = Date.now();
    const contributorId = await ctx.db.insert('contributors', {
      filmId: args.filmId,
      name: cleanName(args.name, 'Contributor name'),
      phone,
      relationship: cleanText(args.relationship, 'Relationship', 80, 1),
      timezone: args.timezone,
      window: normalizeWindow(args.window),
      consentAttestedAt: now,
      consentVersion: LIMITS.CONSENT_VERSION,
      status: 'active',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(args.filmId, { updatedAt: now });
    await ctx.scheduler.runAfter(0, internal.memories.rememberFilm, { filmId: args.filmId });
    return { contributorId, ownerId };
  },
});

export const update = mutation({
  args: {
    contributorId: v.id('contributors'),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    relationship: v.optional(v.string()),
    timezone: v.optional(v.string()),
    window: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const contributor = await ctx.db.get(args.contributorId);
    assert(contributor, 'Contributor not found');
    const { film } = await requireOwnedFilm(ctx, contributor.filmId);
    assert(film.status === 'draft', 'Contributors can only be edited before calls start');
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined) patch.name = cleanName(args.name, 'Contributor name');
    if (args.relationship !== undefined) patch.relationship = cleanText(args.relationship, 'Relationship', 80, 1);
    if (args.timezone !== undefined) {
      assert(isValidTimezone(args.timezone), 'Invalid timezone');
      patch.timezone = args.timezone;
    }
    if (args.window !== undefined) patch.window = normalizeWindow(args.window);
    if (args.phone !== undefined) {
      const phone = normalizePhone(args.phone);
      const siblings = await ctx.db
        .query('contributors')
        .withIndex('by_film', (q) => q.eq('filmId', contributor.filmId))
        .collect();
      assert(!siblings.some((c) => c._id !== contributor._id && c.phone === phone), 'This phone number is already on this film');
      const hash = await phoneHash(phone);
      const optedOut = await ctx.db.query('optOuts').withIndex('by_phoneHash', (q) => q.eq('phoneHash', hash)).unique();
      assert(!optedOut, 'This number has opted out of Chorus calls');
      patch.phone = phone;
    }
    await ctx.db.patch(args.contributorId, patch);
    return { ok: true };
  },
});

export const remove = mutation({
  args: { contributorId: v.id('contributors') },
  handler: async (ctx, args) => {
    const contributor = await ctx.db.get(args.contributorId);
    assert(contributor, 'Contributor not found');
    await requireOwnedFilm(ctx, contributor.filmId);
    const calls = await ctx.db
      .query('calls')
      .withIndex('by_contributor', (q) => q.eq('contributorId', args.contributorId))
      .collect();
    assert(calls.length === 0, 'Cannot remove a contributor who already has calls');
    await ctx.db.delete(args.contributorId);
    return { ok: true };
  },
});

export const listByFilm = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    return await ctx.db
      .query('contributors')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .order('asc')
      .collect();
  },
});


export const getInternal = internalQuery({
  args: { contributorId: v.id('contributors') },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.contributorId);
  },
});
