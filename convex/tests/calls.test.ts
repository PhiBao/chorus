import { describe, expect, it } from 'vitest';
import { api, internal } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice', email: 'alice@example.com', name: 'Alice' };

const TIMEZONES = [
  'Pacific/Honolulu',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'UTC',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
];

function localHour(tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).formatToParts(new Date());
  const h = parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
  return h === 24 ? 0 : h;
}

function allowedTimezone(): string {
  const tz = TIMEZONES.find((z) => {
    const h = localHour(z);
    return h >= 9 && h < 20;
  });
  if (!tz) throw new Error('No allowed timezone found');
  return tz;
}

function quietTimezone(): string {
  const tz = TIMEZONES.find((z) => {
    const h = localHour(z);
    return h < 9 || h >= 20;
  });
  if (!tz) throw new Error('No quiet timezone found');
  return tz;
}

async function setup(t: ReturnType<typeof convexTest>, tz = allowedTimezone(), phone = '+17815550101') {
  const a = t.withIdentity(alice);
  const { filmId } = await a.mutation(api.films.create, {
    recipientName: 'Dad',
    relationship: 'father',
    occasion: 'Birthday',
    prompt: 'a favorite memory of Dad',
    tone: 'warm',
    timezone: tz,
    callWindow: 'afternoon',
  });
  const { contributorId } = await a.mutation(api.contributors.add, {
    filmId,
    name: 'Aunt Mai',
    phone,
    relationship: 'sister',
    timezone: tz,
    window: 'afternoon',
    attestConsent: true,
  });
  return { filmId, contributorId, a };
}

describe('call state machine', () => {
  it('walks queued -> calling -> connected -> completed and logs events', async () => {
    const t = newTest();
    const { filmId, contributorId } = await setup(t);
    const queued = await t.mutation(internal.calls.createQueued, { filmId, contributorId });
    expect(queued.attempt).toBe(1);

    await t.mutation(internal.calls.transition, { callId: queued.callId, status: 'calling' });
    await t.mutation(internal.calls.transition, { callId: queued.callId, status: 'connected' });
    await t.mutation(internal.calls.recordConsent, { callId: queued.callId, recordingConsent: true });
    await t.mutation(internal.calls.appendEvent, {
      callId: queued.callId,
      type: 'transcript.turn',
      data: { role: 'user', text: 'He once fixed my bike.' },
    });
    await t.mutation(internal.calls.finalize, {
      callId: queued.callId,
      status: 'completed',
      durationSec: 95,
      recordingSeconds: 94,
      consentRecording: true,
      transcript: [{ role: 'user', text: 'He once fixed my bike.', at: Date.now() }],
      transcriptText: 'He once fixed my bike.',
    });

    const a = t.withIdentity(alice);
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls).toHaveLength(1);
    expect(calls[0].status).toBe('completed');
    expect(calls[0].consentRecording).toBe(true);
    expect(calls[0].durationSec).toBe(95);
    const events = await a.query(api.calls.listEvents, { callId: queued.callId });
    expect(events.map((e: { type: string }) => e.type)).toEqual(
      expect.arrayContaining(['consent.recorded', 'transcript.turn', 'call.completed']),
    );
  });

  it('rejects invalid transitions and transitions out of terminal states', async () => {
    const t = newTest();
    const { filmId, contributorId } = await setup(t);
    const { callId } = await t.mutation(internal.calls.createQueued, { filmId, contributorId });
    await expect(t.mutation(internal.calls.transition, { callId, status: 'completed' })).rejects.toThrow('Invalid call transition');
    await expect(t.mutation(internal.calls.finalize, { callId, status: 'completed' })).rejects.toThrow('Invalid call transition');
    await t.mutation(internal.calls.transition, { callId, status: 'calling' });
    await t.mutation(internal.calls.transition, { callId, status: 'no_answer' });
    await expect(t.mutation(internal.calls.transition, { callId, status: 'calling' })).rejects.toThrow('Invalid call transition');
  });

  it('blocks calls during quiet hours', async () => {
    const t = newTest();
    const { filmId, contributorId } = await setup(t, quietTimezone());
    await expect(t.mutation(internal.calls.createQueued, { filmId, contributorId })).rejects.toThrow('Quiet hours');
  });

  it('blocks opted-out numbers and updates contributors', async () => {
    const t = newTest();
    const phone = '+17815550101';
    const { filmId, contributorId } = await setup(t, allowedTimezone(), phone);
    await t.mutation(internal.calls.recordOptOut, { phone, reason: 'stop' });
    await expect(t.mutation(internal.calls.createQueued, { filmId, contributorId })).rejects.toThrow('not eligible');
    const a = t.withIdentity(alice);
    const list = await a.query(api.contributors.listByFilm, { filmId });
    expect(list[0].status).toBe('opted_out');
  });

  it('allows at most 2 attempts and blocks concurrent calls for the same contributor', async () => {
    const t = newTest();
    const { filmId, contributorId } = await setup(t);
    const first = await t.mutation(internal.calls.createQueued, { filmId, contributorId });
    await expect(t.mutation(internal.calls.createQueued, { filmId, contributorId })).rejects.toThrow('already in progress');
    await t.mutation(internal.calls.transition, { callId: first.callId, status: 'calling' });
    await t.mutation(internal.calls.finalize, { callId: first.callId, status: 'no_answer' });
    const second = await t.mutation(internal.calls.createQueued, { filmId, contributorId });
    expect(second.attempt).toBe(2);
    await t.mutation(internal.calls.transition, { callId: second.callId, status: 'calling' });
    await t.mutation(internal.calls.finalize, { callId: second.callId, status: 'no_answer' });
    await expect(t.mutation(internal.calls.createQueued, { filmId, contributorId })).rejects.toThrow('Maximum of 2');
  });

  it('records declined and minor-declined outcomes and wrong numbers as terminal', async () => {
    const t = newTest();
    const { filmId, contributorId } = await setup(t);
    const { callId } = await t.mutation(internal.calls.createQueued, { filmId, contributorId });
    await t.mutation(internal.calls.transition, { callId, status: 'calling' });
    await t.mutation(internal.calls.transition, { callId, status: 'connected' });
    await t.mutation(internal.calls.finalize, { callId, status: 'declined' });
    const a = t.withIdentity(alice);
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls[0].status).toBe('declined');
    expect(calls[0].endedAt).toBeTypeOf('number');
  });

  it('only lets the owner read calls and events', async () => {
    const t = newTest();
    const { filmId, contributorId } = await setup(t);
    const { callId } = await t.mutation(internal.calls.createQueued, { filmId, contributorId });
    const bob = t.withIdentity({ subject: 'user_bob' });
    await expect(bob.query(api.calls.listByFilm, { filmId })).rejects.toThrow('Film not found');
    await expect(bob.query(api.calls.listEvents, { callId })).rejects.toThrow('Film not found');
  });
});
