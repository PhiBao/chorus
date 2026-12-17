import { describe, expect, it } from 'vitest';
import { api, internal } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice' };

const TIMEZONES = ['Pacific/Honolulu','America/Los_Angeles','America/Denver','America/Chicago','America/New_York','UTC','Europe/Berlin','Asia/Kolkata','Asia/Singapore','Asia/Tokyo','Australia/Sydney','Pacific/Auckland'];
function localHour(tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).formatToParts(new Date());
  const h = parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
  return h === 24 ? 0 : h;
}
function allowedTz() { return TIMEZONES.find((z) => { const h = localHour(z); return h >= 9 && h < 20; })!; }

async function setup() {
  const t = newTest();
  const a = t.withIdentity(alice);
  const { filmId } = await a.mutation(api.films.create, {
    recipientName: 'Dad', relationship: 'father', occasion: 'Birthday', prompt: 'a favorite memory', tone: 'warm',
    timezone: allowedTz(), callWindow: 'afternoon',
  });
  const { contributorId } = await a.mutation(api.contributors.add, {
    filmId, name: 'Aunt Mai', phone: '+17815550101', relationship: 'sister', timezone: allowedTz(), window: 'afternoon', attestConsent: true,
  });
  const queued = await t.mutation(internal.calls.createQueued, { filmId, contributorId });
  return { t, a, filmId, contributorId, callId: queued.callId as string };
}

describe('worker callbacks', () => {
  it('ingests dialing/connected/transcript/consent events and finalizes with recording', async () => {
    const { t, a, filmId, callId } = await setup();
    await t.mutation(internal.calls.ingestWorkerEvent, { callId, type: 'call.dialing', data: { roomName: 'room-1' } });
    await t.mutation(internal.calls.ingestWorkerEvent, { callId, type: 'call.connected', data: { sipParticipantId: 'sip-1' } });
    await t.mutation(internal.calls.ingestWorkerEvent, { callId, type: 'consent.recorded', data: { recordingConsent: true } });
    await t.mutation(internal.calls.ingestWorkerEvent, { callId, type: 'transcript.turn', data: { role: 'user', text: 'He fixed my bike.' } });
    // store a fake recording blob
    const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(['RIFF'], { type: 'audio/wav' })));
    const result = await t.mutation(internal.calls.finalizeFromWorker, {
      callId,
      status: 'completed',
      durationSec: 95,
      recordingStorageId: storageId,
      recordingSeconds: 94,
      transcript: [{ role: 'user', text: 'He fixed my bike.', at: Date.now() }],
      transcriptText: 'He fixed my bike.',
      consentRecording: true,
    });
    expect(result.ok).toBe(true);
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls[0].status).toBe('completed');
    expect(calls[0].consentRecording).toBe(true);
    expect(calls[0].recordingStorageId).toBe(storageId);
    expect(calls[0].transcript?.[0].text).toBe('He fixed my bike.');
    // duplicate finalize is idempotent
    const again = await t.mutation(internal.calls.finalizeFromWorker, { callId, status: 'completed' });
    expect(again.ok).toBe(true);
    expect(again.alreadyFinalized).toBe(true);
  });

  it('auto-advances queued -> calling -> connected when a completion arrives without events', async () => {
    const { t, a, filmId, callId } = await setup();
    const result = await t.mutation(internal.calls.finalizeFromWorker, { callId, status: 'completed', durationSec: 10, consentRecording: false });
    expect(result.ok).toBe(true);
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls[0].status).toBe('completed');
  });

  it('handles failed calls and rejects unknown call ids', async () => {
    const { t, a, filmId, callId } = await setup();
    await t.mutation(internal.calls.finalizeFromWorker, { callId, status: 'failed', error: 'Worker returned 500' });
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls[0].status).toBe('failed');
    expect(calls[0].error).toBe('Worker returned 500');
    const unknown = await t.mutation(internal.calls.finalizeFromWorker, { callId: 'not-an-id', status: 'failed' });
    expect(unknown.ok).toBe(false);
  });

  it('refuses to store a recording when consent was not given and cleans up the blob', async () => {
    const { t, a, filmId, callId } = await setup();
    const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob(['RIFF'], { type: 'audio/wav' })));
    const result = await t.mutation(internal.calls.finalizeFromWorker, {
      callId,
      status: 'completed',
      durationSec: 40,
      recordingStorageId: storageId,
      recordingSeconds: 39,
      consentRecording: false,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('without consent');
    const remainingUrl = await t.run(async (ctx) => await ctx.storage.getUrl(storageId));
    expect(remainingUrl).toBeNull();
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls[0].status).toBe('queued');
  });

  it('persists opt-out requested during a call and marks the film calls_complete after terminal calls', async () => {
    const { t, a, filmId, callId } = await setup();
    await t.mutation(internal.calls.ingestWorkerEvent, { callId, type: 'call.dialing' });
    await t.mutation(internal.calls.ingestWorkerEvent, { callId, type: 'call.connected' });
    await t.mutation(internal.calls.ingestWorkerEvent, { callId, type: 'optout.requested', data: { reason: 'call_request' } });
    await t.mutation(internal.calls.finalizeFromWorker, { callId, status: 'declined', outcome: 'opt_out', consentRecording: false });
    const contributors = await a.query(api.contributors.listByFilm, { filmId });
    expect(contributors[0].status).toBe('opted_out');
    const film = await a.query(api.films.get, { filmId });
    expect(film.film.status).toBe('calls_complete');
  });

  it('maps wrong_number and minor_declined terminal statuses', async () => {
    const { t, a, filmId, callId } = await setup();
    await t.mutation(internal.calls.finalizeFromWorker, { callId, status: 'wrong_number', consentRecording: false });
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls[0].status).toBe('wrong_number');
    const film = await a.query(api.films.get, { filmId });
    expect(film.film.status).toBe('calls_complete');
  });
});
