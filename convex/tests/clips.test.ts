import { describe, expect, it } from 'vitest';
import { api, internal } from '../_generated/api';
import { newTest } from './test.setup';

const alice = { subject: 'user_alice' };
const bob = { subject: 'user_bob' };

const TIMEZONES = ['Pacific/Honolulu','America/Los_Angeles','America/Denver','America/Chicago','America/New_York','UTC','Europe/Berlin','Asia/Kolkata','Asia/Singapore','Asia/Tokyo','Australia/Sydney','Pacific/Auckland'];
function localHour(tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).formatToParts(new Date());
  const h = parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
  return h === 24 ? 0 : h;
}
function allowedTz() { return TIMEZONES.find((z) => { const h = localHour(z); return h >= 9 && h < 20; })!; }

async function completedCall(consent = true) {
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
  await t.mutation(internal.calls.ingestWorkerEvent, { callId: queued.callId, type: 'call.dialing' });
  await t.mutation(internal.calls.ingestWorkerEvent, { callId: queued.callId, type: 'call.connected' });
  await t.mutation(internal.calls.finalizeFromWorker, {
    callId: queued.callId,
    status: 'completed',
    durationSec: 120,
    recordingSeconds: 119,
    consentRecording: consent,
    transcript: [{ role: 'user', text: 'He fixed my bike.', at: Date.now() }],
    transcriptText: 'He fixed my bike.',
  });
  return { t, a, filmId, callId: queued.callId as string };
}

describe('clips', () => {
  it('creates a clip from a consented completed call with valid trim and adds to film', async () => {
    const { t, a, filmId, callId } = await completedCall(true);
    const { clipId } = await a.mutation(api.clips.create, {
      callId: callId as never,
      startMs: 5000,
      endMs: 35_000,
      transcriptExcerpt: 'He fixed my bike.',
    });
    const clips = await a.query(api.clips.listByFilm, { filmId });
    expect(clips).toHaveLength(1);
    expect(clips[0]._id).toBe(clipId);
    expect(clips[0].creditName).toBe('Aunt Mai');
    expect(clips[0].durationSec).toBe(30);
    const film = await a.query(api.films.get, { filmId });
    expect(film.film.status).toBe('ready_to_direct');
  });

  it('rejects clips without recording consent', async () => {
    const { a, callId } = await completedCall(false);
    await expect(
      a.mutation(api.clips.create, { callId: callId as never, startMs: 0, endMs: 20_000, transcriptExcerpt: 'x' }),
    ).rejects.toThrow('Recording consent is required');
  });

  it('rejects trims shorter than 15s, longer than 45s, or past the call end', async () => {
    const { a, callId } = await completedCall(true);
    await expect(
      a.mutation(api.clips.create, { callId: callId as never, startMs: 0, endMs: 10_000, transcriptExcerpt: 'x' }),
    ).rejects.toThrow('at least 15s');
    await expect(
      a.mutation(api.clips.create, { callId: callId as never, startMs: 0, endMs: 50_000, transcriptExcerpt: 'x' }),
    ).rejects.toThrow('at most 45s');
    await expect(
      a.mutation(api.clips.create, { callId: callId as never, startMs: 100_000, endMs: 130_000, transcriptExcerpt: 'x' }),
    ).rejects.toThrow('exceeds the call duration');
  });

  it('rejects duplicate clips for the same call and enforces ownership', async () => {
    const { t, a, callId } = await completedCall(true);
    const created = await a.mutation(api.clips.create, { callId: callId as never, startMs: 0, endMs: 20_000, transcriptExcerpt: 'x' });
    await expect(
      a.mutation(api.clips.create, { callId: callId as never, startMs: 0, endMs: 20_000, transcriptExcerpt: 'x' }),
    ).rejects.toThrow('already has a clip');
    const b = t.withIdentity(bob);
    await expect(b.mutation(api.clips.update, { clipId: created.clipId, creditName: 'Mallory' })).rejects.toThrow('Film not found');
    await expect(b.mutation(api.clips.discard, { clipId: created.clipId })).rejects.toThrow('Film not found');
  });

  it('updates trim and credits, and discards a clip without deleting the call', async () => {
    const { a, filmId, callId } = await completedCall(true);
    const { clipId } = await a.mutation(api.clips.create, { callId: callId as never, startMs: 0, endMs: 20_000, transcriptExcerpt: 'x' });
    await a.mutation(api.clips.update, { clipId, startMs: 2000, endMs: 27_000, creditName: 'Aunt Mai', creditRelationship: 'sister' });
    let clips = await a.query(api.clips.listByFilm, { filmId });
    expect(clips[0].durationSec).toBe(25);
    await a.mutation(api.clips.discard, { clipId });
    clips = await a.query(api.clips.listByFilm, { filmId });
    expect(clips).toHaveLength(0);
    const calls = await a.query(api.calls.listByFilm, { filmId });
    expect(calls).toHaveLength(1);
  });

  it('bounds clip trims by the actual recording length, not ringing-inclusive call duration', async () => {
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
    await t.mutation(internal.calls.finalizeFromWorker, {
      callId: queued.callId, status: 'completed', durationSec: 120, recordingSeconds: 30, consentRecording: true,
      transcript: [{ role: 'user', text: 'He fixed my bike.', at: Date.now() }], transcriptText: 'He fixed my bike.',
    });
    await expect(
      a.mutation(api.clips.create, { callId: queued.callId, startMs: 0, endMs: 40_000, transcriptExcerpt: 'x' }),
    ).rejects.toThrow('exceeds the call duration');
    const { clipId } = await a.mutation(api.clips.create, { callId: queued.callId, startMs: 0, endMs: 30_000, transcriptExcerpt: 'x' });
    expect(clipId).toBeTruthy();
  });
});
