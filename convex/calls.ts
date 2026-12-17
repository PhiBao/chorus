import { internalMutation, query } from './_generated/server';
import { v } from 'convex/values';
import { RateLimiter, MINUTE } from '@convex-dev/rate-limiter';
import { components } from './_generated/api';
import { Doc, Id } from './_generated/dataModel';
import { requireOwnedFilm } from './lib/authz';
import { isQuietHours } from './lib/quietHours';
import { phoneHash } from './lib/optOut';
import { LIMITS, assert } from './lib/validation';
import { callStatusValidator } from './schema';

type CallStatus = Doc<'calls'>['status'];

const rateLimiter = new RateLimiter(components.rateLimiter, {
  startCall: { kind: 'token bucket', rate: 20, period: MINUTE, capacity: 10 },
});

const TERMINAL: ReadonlySet<CallStatus> = new Set([
  'completed',
  'no_answer',
  'voicemail',
  'declined',
  'failed',
  'wrong_number',
  'minor_declined',
]);

const ALLOWED_TRANSITIONS: Record<CallStatus, readonly CallStatus[]> = {
  queued: ['calling', 'failed'],
  calling: ['connected', 'no_answer', 'voicemail', 'failed'],
  connected: ['completed', 'declined', 'failed', 'wrong_number', 'minor_declined'],
  completed: [],
  no_answer: [],
  voicemail: [],
  declined: [],
  failed: [],
  wrong_number: [],
  minor_declined: [],
};

function assertTransition(from: CallStatus, to: CallStatus) {
  assert(from !== to, `Call is already ${to}`);
  assert(ALLOWED_TRANSITIONS[from].includes(to), `Invalid call transition ${from} -> ${to}`);
}

async function applyStatus(
  ctx: { db: any },
  call: Doc<'calls'>,
  to: CallStatus,
  extra: {
    startedAt?: number;
    answeredAt?: number;
    endedAt?: number;
    providerCallId?: string;
    sipParticipantId?: string;
    error?: string;
    outcome?: string;
  },
) {
  assertTransition(call.status, to);
  const now = Date.now();
  const patch: Record<string, unknown> = { status: to, updatedAt: now };
  if (extra.startedAt !== undefined) patch.startedAt = extra.startedAt;
  if (extra.answeredAt !== undefined) patch.answeredAt = extra.answeredAt;
  if (extra.endedAt !== undefined) patch.endedAt = extra.endedAt;
  if (extra.providerCallId !== undefined) patch.providerCallId = extra.providerCallId;
  if (extra.sipParticipantId !== undefined) patch.sipParticipantId = extra.sipParticipantId;
  if (extra.error !== undefined) patch.error = extra.error;
  if (extra.outcome !== undefined) patch.outcome = extra.outcome;
  if (to === 'calling' && extra.startedAt === undefined) patch.startedAt = now;
  if (to === 'connected' && extra.answeredAt === undefined) patch.answeredAt = now;
  if (TERMINAL.has(to) && extra.endedAt === undefined) patch.endedAt = now;
  await ctx.db.patch(call._id, patch);
  if (to === 'declined' || to === 'minor_declined') {
    await ctx.db.patch(call.contributorId, {
      status: to === 'minor_declined' ? 'minor_declined' : 'active',
      updatedAt: now,
    });
  }
  return patch;
}

export const createQueued = internalMutation({
  args: { filmId: v.id('films'), contributorId: v.id('contributors') },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    assert(film, 'Film not found');
    const contributor = await ctx.db.get(args.contributorId);
    assert(contributor && contributor.filmId === args.filmId, 'Contributor not found on this film');
    assert(contributor.status === 'active', 'Contributor is not eligible for a call');
    assert(contributor.attempts < LIMITS.MAX_ATTEMPTS, `Maximum of ${LIMITS.MAX_ATTEMPTS} call attempts reached`);
    assert(contributor.consentAttestedAt > 0, 'Consent attestation is missing');

    const hash = await phoneHash(contributor.phone);
    const optedOut = await ctx.db
      .query('optOuts')
      .withIndex('by_phoneHash', (q) => q.eq('phoneHash', hash))
      .unique();
    assert(!optedOut, 'This number has opted out of Chorus calls');
    assert(!isQuietHours(contributor.timezone), 'Quiet hours: calls are only placed between 9:00 and 20:00 local time');

    const limit = await rateLimiter.limit(ctx, 'startCall', { key: film.ownerId });
    assert(limit.ok, 'Too many calls started; try again shortly');

    const active = await ctx.db
      .query('calls')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .collect();
    assert(
      !active.some((c) => c.contributorId === args.contributorId && (c.status === 'queued' || c.status === 'calling' || c.status === 'connected')),
      'A call is already in progress for this contributor',
    );

    const attempt = contributor.attempts + 1;
    const now = Date.now();
    const roomName = `chorus-${args.filmId}-${args.contributorId}-${attempt}-${Math.floor(Math.random() * 1e6)}`;
    const callId = await ctx.db.insert('calls', {
      filmId: args.filmId,
      contributorId: args.contributorId,
      status: 'queued',
      attempt,
      roomName,
      consentRecording: false,
      consentVersion: LIMITS.CONSENT_VERSION,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(args.contributorId, { attempts: attempt, updatedAt: now });
    await ctx.db.patch(args.filmId, { status: film.status === 'draft' ? 'calling' : film.status, updatedAt: now });
    return { callId, roomName, attempt };
  },
});

export const transition = internalMutation({
  args: {
    callId: v.id('calls'),
    status: callStatusValidator,
    startedAt: v.optional(v.number()),
    answeredAt: v.optional(v.number()),
    endedAt: v.optional(v.number()),
    providerCallId: v.optional(v.string()),
    sipParticipantId: v.optional(v.string()),
    error: v.optional(v.string()),
    outcome: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    assert(call, 'Call not found');
    const { callId, status, ...extra } = args;
    const patch = await applyStatus(ctx, call, status, extra);
    return { ok: true, callId, status, patch };
  },
});

export const appendEvent = internalMutation({
  args: {
    callId: v.id('calls'),
    type: v.string(),
    data: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    assert(call, 'Call not found');
    const eventId = await ctx.db.insert('callEvents', {
      callId: args.callId,
      filmId: call.filmId,
      type: args.type,
      data: args.data,
      at: Date.now(),
    });
    return { eventId };
  },
});

export const recordConsent = internalMutation({
  args: {
    callId: v.id('calls'),
    recordingConsent: v.boolean(),
    version: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    assert(call, 'Call not found');
    await ctx.db.patch(args.callId, {
      consentRecording: args.recordingConsent,
      consentVersion: args.version ?? call.consentVersion,
      updatedAt: Date.now(),
    });
    await ctx.db.insert('callEvents', {
      callId: args.callId,
      filmId: call.filmId,
      type: args.recordingConsent ? 'consent.recorded' : 'consent.declined',
      data: { recordingConsent: args.recordingConsent },
      at: Date.now(),
    });
    return { ok: true };
  },
});

export const finalize = internalMutation({
  args: {
    callId: v.id('calls'),
    status: callStatusValidator,
    durationSec: v.optional(v.number()),
    recordingStorageId: v.optional(v.id('_storage')),
    recordingSeconds: v.optional(v.number()),
    transcript: v.optional(
      v.array(
        v.object({
          role: v.string(),
          text: v.string(),
          at: v.number(),
        }),
      ),
    ),
    transcriptText: v.optional(v.string()),
    consentRecording: v.optional(v.boolean()),
    error: v.optional(v.string()),
    outcome: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    assert(call, 'Call not found');
    assert(TERMINAL.has(args.status), `finalize requires a terminal status, got ${args.status}`);
    const now = Date.now();
    const patch = await applyStatus(ctx, call, args.status, {
      error: args.error,
      outcome: args.outcome,
      endedAt: now,
    });
    const finalPatch: Record<string, unknown> = {
      ...patch,
      ...(args.durationSec !== undefined ? { durationSec: args.durationSec } : {}),
      ...(args.recordingStorageId !== undefined ? { recordingStorageId: args.recordingStorageId } : {}),
      ...(args.recordingSeconds !== undefined ? { recordingSeconds: args.recordingSeconds } : {}),
      ...(args.transcript !== undefined ? { transcript: args.transcript } : {}),
      ...(args.transcriptText !== undefined ? { transcriptText: args.transcriptText } : {}),
      ...(args.consentRecording !== undefined ? { consentRecording: args.consentRecording } : {}),
      updatedAt: now,
    };
    await ctx.db.patch(args.callId, finalPatch);
    await ctx.db.insert('callEvents', {
      callId: args.callId,
      filmId: call.filmId,
      type: `call.${args.status}`,
      data: {
        durationSec: args.durationSec,
        recordingSeconds: args.recordingSeconds,
        consentRecording: args.consentRecording ?? call.consentRecording,
        error: args.error,
      },
      at: now,
    });
    return { ok: true };
  },
});

export const recordOptOut = internalMutation({
  args: { phone: v.string(), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const hash = await phoneHash(args.phone);
    const existing = await ctx.db
      .query('optOuts')
      .withIndex('by_phoneHash', (q) => q.eq('phoneHash', hash))
      .unique();
    if (!existing) {
      await ctx.db.insert('optOuts', { phoneHash: hash, reason: args.reason, createdAt: Date.now() });
    }
    const contributors = await ctx.db
      .query('contributors')
      .withIndex('by_phone', (q) => q.eq('phone', args.phone))
      .collect();
    for (const contributor of contributors) {
      await ctx.db.patch(contributor._id, { status: 'opted_out', updatedAt: Date.now() });
    }
    return { ok: true, affected: contributors.length };
  },
});

export const listByFilm = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    return await ctx.db
      .query('calls')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .order('desc')
      .collect();
  },
});

export const listEvents = query({
  args: { callId: v.id('calls') },
  handler: async (ctx, args) => {
    const call = await ctx.db.get(args.callId);
    assert(call, 'Call not found');
    await requireOwnedFilm(ctx, call.filmId);
    return await ctx.db
      .query('callEvents')
      .withIndex('by_call', (q) => q.eq('callId', args.callId))
      .order('asc')
      .collect();
  },
});

export const _internalTypes = { callStatusValidator } as const;
export type { Id };
