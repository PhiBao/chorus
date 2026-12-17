import { internalAction, internalMutation, internalQuery, query } from './_generated/server';
import { v } from 'convex/values';
import { RateLimiter, MINUTE } from '@convex-dev/rate-limiter';
import { components, internal } from './_generated/api';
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

async function recordOptOutForPhone(ctx: any, phone: string, reason?: string) {
  const hash = await phoneHash(phone);
  const existing = await ctx.db
    .query('optOuts')
    .withIndex('by_phoneHash', (q: any) => q.eq('phoneHash', hash))
    .unique();
  if (!existing) {
    await ctx.db.insert('optOuts', { phoneHash: hash, reason, createdAt: Date.now() });
  }
  const contributors = await ctx.db
    .query('contributors')
    .withIndex('by_phone', (q: any) => q.eq('phone', phone))
    .collect();
  for (const contributor of contributors) {
    await ctx.db.patch(contributor._id, { status: 'opted_out', updatedAt: Date.now() });
  }
  return { affected: contributors.length };
}

async function rollupFilmStatus(ctx: any, filmId: Id<'films'>) {
  const film = await ctx.db.get(filmId);
  if (!film || film.status !== 'calling') return;
  const calls = await ctx.db
    .query('calls')
    .withIndex('by_film', (q: any) => q.eq('filmId', filmId))
    .collect();
  const inProgress = calls.some((c: any) => c.status === 'queued' || c.status === 'calling' || c.status === 'connected');
  if (inProgress) return;
  const clips = await ctx.db
    .query('clips')
    .withIndex('by_film', (q: any) => q.eq('filmId', filmId))
    .collect();
  const status = clips.some((c: any) => c.approved) ? 'ready_to_direct' : 'calls_complete';
  await ctx.db.patch(filmId, { status, updatedAt: Date.now() });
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
    const nextFilmStatus = film.status === 'draft' || film.status === 'calls_complete' ? 'calling' : film.status;
    await ctx.db.patch(args.filmId, { status: nextFilmStatus, updatedAt: now });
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
    await rollupFilmStatus(ctx, call.filmId);
    return { ok: true };
  },
});

export const recordOptOut = internalMutation({
  args: { phone: v.string(), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { affected } = await recordOptOutForPhone(ctx, args.phone, args.reason);
    return { ok: true, affected };
  },
});

export const listByFilm = query({
  args: { filmId: v.id('films') },
  handler: async (ctx, args) => {
    await requireOwnedFilm(ctx, args.filmId);
    const calls = await ctx.db
      .query('calls')
      .withIndex('by_film', (q) => q.eq('filmId', args.filmId))
      .order('desc')
      .collect();
    return await Promise.all(
      calls.map(async (call) => ({
        ...call,
        recordingUrl: call.recordingStorageId ? await ctx.storage.getUrl(call.recordingStorageId) : null,
      })),
    );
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


export const getCallContext = internalQuery({
  args: { filmId: v.id('films'), contributorId: v.id('contributors') },
  handler: async (ctx, args) => {
    const film = await ctx.db.get(args.filmId);
    const contributor = await ctx.db.get(args.contributorId);
    if (!film || !contributor || contributor.filmId !== args.filmId) {
      throw new Error('Film or contributor not found');
    }
    const memories = await ctx.db
      .query('memories')
      .withIndex('by_contributor', (q) => q.eq('contributorId', args.contributorId))
      .order('desc')
      .take(3);
    return {
      phone: contributor.phone,
      contributorName: contributor.name,
      relationship: contributor.relationship,
      recipientName: film.recipientName,
      organizerName: 'the organizer',
      occasion: film.occasion,
      prompt: film.prompt,
      tone: film.tone,
      memories: memories.map((m) => m.summary),
    };
  },
});

/** Worker event ingestion (called from the signed HTTP endpoint). */
export const ingestWorkerEvent = internalMutation({
  args: {
    callId: v.string(),
    type: v.string(),
    data: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const callId = ctx.db.normalizeId('calls', args.callId);
    if (!callId) return { ok: false, error: 'unknown call' };
    const call = await ctx.db.get(callId);
    if (!call) return { ok: false, error: 'call not found' };
    const now = Date.now();
    const data = (args.data ?? {}) as Record<string, unknown>;
    await ctx.db.insert('callEvents', {
      callId,
      filmId: call.filmId,
      type: args.type,
      data: data,
      at: now,
    });
    if (args.type === 'call.dialing') {
      if (call.status === 'queued') {
        await applyStatus(ctx, call, 'calling', {
          providerCallId: typeof data.roomName === 'string' ? data.roomName : undefined,
        });
      }
    } else if (args.type === 'call.connected') {
      if (call.status === 'queued') {
        const updated = await ctx.db.get(callId);
        if (updated) await applyStatus(ctx, updated, 'calling', {});
        const after = await ctx.db.get(callId);
        if (after && after.status === 'calling') {
          await applyStatus(ctx, after, 'connected', {
            sipParticipantId: typeof data.sipParticipantId === 'string' ? data.sipParticipantId : undefined,
          });
        }
      } else if (call.status === 'calling') {
        await applyStatus(ctx, call, 'connected', {
          sipParticipantId: typeof data.sipParticipantId === 'string' ? data.sipParticipantId : undefined,
        });
      }
    } else if (args.type === 'transcript.turn') {
      if (typeof data.text === 'string') {
        const existing = call.transcript ?? [];
        await ctx.db.patch(callId, {
          transcript: [...existing, { role: String(data.role ?? 'user'), text: data.text, at: now }],
          updatedAt: now,
        });
      }
    } else if (args.type === 'consent.recorded') {
      await ctx.db.patch(callId, { consentRecording: true, updatedAt: now });
    } else if (args.type === 'consent.declined') {
      await ctx.db.patch(callId, { consentRecording: false, outcome: String(data.reason ?? 'declined'), updatedAt: now });
    } else if (args.type === 'optout.requested') {
      await ctx.db.patch(callId, { outcome: 'opt_out', updatedAt: now });
      const contributor = await ctx.db.get(call.contributorId);
      if (contributor) await recordOptOutForPhone(ctx, contributor.phone, String(data.reason ?? 'call_request'));
    } else if (args.type === 'wrong_number.detected') {
      await ctx.db.patch(callId, { outcome: 'wrong_number', updatedAt: now });
    }
    return { ok: true };
  },
});

export const finalizeFromWorker = internalMutation({
  args: {
    callId: v.string(),
    status: callStatusValidator,
    durationSec: v.optional(v.number()),
    recordingStorageId: v.optional(v.string()),
    recordingSeconds: v.optional(v.number()),
    transcript: v.optional(
      v.array(v.object({ role: v.string(), text: v.string(), at: v.number() })),
    ),
    transcriptText: v.optional(v.string()),
    consentRecording: v.optional(v.boolean()),
    error: v.optional(v.string()),
    outcome: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const callId = ctx.db.normalizeId('calls', args.callId);
    if (!callId) return { ok: false, error: 'unknown call' };
    let call = await ctx.db.get(callId);
    if (!call) return { ok: false, error: 'call not found' };
    if (TERMINAL.has(call.status)) return { ok: true, alreadyFinalized: true };
    assert(TERMINAL.has(args.status), 'finalize requires a terminal status');
    const effectiveConsent = args.consentRecording ?? call.consentRecording;
    let storageId: Id<'_storage'> | undefined;
    if (args.recordingStorageId) {
      const candidate = args.recordingStorageId as Id<'_storage'>;
      if (effectiveConsent !== true) {
        try {
          await ctx.storage.delete(candidate);
        } catch {
          // best-effort cleanup of an unconsented upload
        }
        return { ok: false, error: 'Recording without consent is not allowed' };
      }
      let url: string | null = null;
      try {
        url = await ctx.storage.getUrl(candidate);
      } catch {
        url = null;
      }
      if (!url) return { ok: false, error: 'recording not found' };
      storageId = candidate;
    }
    if (call.status === 'queued' && args.status !== 'failed') {
      await applyStatus(ctx, call, 'calling', {});
      call = await ctx.db.get(callId);
    }
    if (
      call &&
      call.status === 'calling' &&
      (args.status === 'completed' ||
        args.status === 'declined' ||
        args.status === 'wrong_number' ||
        args.status === 'minor_declined')
    ) {
      await applyStatus(ctx, call, 'connected', {});
      call = await ctx.db.get(callId);
    }
    if (call && call.status === 'queued' && args.status === 'failed') {
      await applyStatus(ctx, call, 'calling', {});
      call = await ctx.db.get(callId);
    }
    if (!call) return { ok: false, error: 'call not found' };
    const now = Date.now();
    const patch = await applyStatus(ctx, call, args.status, {
      error: args.error,
      outcome: args.outcome,
      endedAt: now,
    });
    await ctx.db.patch(callId, {
      ...patch,
      ...(args.durationSec !== undefined ? { durationSec: args.durationSec } : {}),
      ...(storageId ? { recordingStorageId: storageId } : {}),
      ...(args.recordingSeconds !== undefined ? { recordingSeconds: args.recordingSeconds } : {}),
      ...(args.transcript !== undefined ? { transcript: args.transcript } : {}),
      ...(args.transcriptText !== undefined ? { transcriptText: args.transcriptText } : {}),
      ...(args.consentRecording !== undefined ? { consentRecording: args.consentRecording } : {}),
      updatedAt: now,
    });
    await ctx.db.insert('callEvents', {
      callId,
      filmId: call.filmId,
      type: `call.${args.status}`,
      data: { durationSec: args.durationSec, recordingSeconds: args.recordingSeconds, error: args.error },
      at: now,
    });
    if (args.outcome === 'opt_out') {
      const contributor = await ctx.db.get(call.contributorId);
      if (contributor) await recordOptOutForPhone(ctx, contributor.phone, 'call_request');
    }
    await rollupFilmStatus(ctx, call.filmId);
    if (args.status === 'completed' && effectiveConsent === true) {
      await ctx.scheduler.runAfter(0, internal.memories.rememberCall, { callId });
    }
    return { ok: true };
  },
});

export const assertCallForUpload = internalQuery({
  args: { callId: v.string() },
  handler: async (ctx, args) => {
    const callId = ctx.db.normalizeId('calls', args.callId);
    if (!callId) return null;
    const call = await ctx.db.get(callId);
    return call ? { callId: call._id, filmId: call.filmId } : null;
  },
});

/** Runs one contributor call through the Fly worker. Called by the film workflow step. */
export const dialContributor = internalAction({
  args: { filmId: v.id('films'), contributorId: v.id('contributors') },
  handler: async (
    ctx,
    args,
  ): Promise<{ ok: boolean; status: string; callId?: string; error?: string; skipped?: boolean }> => {
    const contributor = await ctx.runQuery(internal.contributors.getInternal, { contributorId: args.contributorId });
    if (!contributor) return { ok: false, status: 'skipped', skipped: true, error: 'Contributor not found' };
    if (contributor.status !== 'active' || contributor.attempts >= LIMITS.MAX_ATTEMPTS) {
      return { ok: true, status: 'skipped', skipped: true };
    }
    let queued: { callId: Id<'calls'>; roomName: string; attempt: number };
    try {
      queued = await ctx.runMutation(internal.calls.createQueued, {
        filmId: args.filmId,
        contributorId: args.contributorId,
      });
    } catch (err) {
      return { ok: false, status: 'skipped', skipped: true, error: err instanceof Error ? err.message : 'Could not queue call' };
    }
    const context = await ctx.runQuery(internal.calls.getCallContext, {
      filmId: args.filmId,
      contributorId: args.contributorId,
    });
    let recalled: string[] = [];
    try {
      recalled = await ctx.runAction(internal.memories.recallForContributor, {
        contributorId: args.contributorId,
        recipientName: context.recipientName,
      });
    } catch {
      recalled = [];
    }
    context.memories = [...context.memories, ...recalled].slice(0, 4);
    const workerUrl = process.env.WORKER_URL;
    const workerSecret = process.env.WORKER_SHARED_SECRET;
    const callbackUrl = process.env.CONVEX_SITE_URL ?? 'https://clean-yak-411.convex.site';
    if (!workerUrl || !workerSecret) {
      await ctx.runMutation(internal.calls.finalizeFromWorker, {
        callId: queued.callId,
        status: 'failed',
        error: 'Worker is not configured',
      });
      return { ok: false, status: 'failed', callId: queued.callId, error: 'Worker is not configured' };
    }
    try {
      const res = await fetch(`${workerUrl.replace(/\/$/, '')}/call`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-worker-secret': workerSecret },
        body: JSON.stringify({
          callId: queued.callId,
          phone: context.phone,
          contributorName: context.contributorName,
          recipientName: context.recipientName,
          organizerName: context.organizerName,
          occasion: context.occasion,
          prompt: context.prompt,
          tone: context.tone,
          relationship: context.relationship,
          memories: context.memories,
          maxSeconds: Math.min(LIMITS.MAX_CALL_SECONDS, Number(process.env.CALL_MAX_SECONDS) || LIMITS.MAX_CALL_SECONDS),
          roomName: queued.roomName,
          callbackUrl,
          workerSecret,
        }),
        signal: AbortSignal.timeout(420_000),
      });
      if (!res.ok) {
        await ctx.runMutation(internal.calls.finalizeFromWorker, {
          callId: queued.callId,
          status: 'failed',
          error: `Worker returned ${res.status}`,
        });
        return { ok: false, status: 'failed', callId: queued.callId, error: `Worker returned ${res.status}` };
      }
      const body = (await res.json()) as { summary?: { status?: string } };
      return { ok: true, status: body.summary?.status ?? 'completed', callId: queued.callId };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Worker request failed';
      await ctx.runMutation(internal.calls.finalizeFromWorker, {
        callId: queued.callId,
        status: 'failed',
        error: message,
      });
      return { ok: false, status: 'failed', callId: queued.callId, error: message };
    }
  },
});
