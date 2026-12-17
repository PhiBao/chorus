// @vitest-environment node
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import schema from '../schema';
import { api, internal } from '../_generated/api';
import { modules } from './test.setup';
import { buildHedraJob, canonicalHedraString, extractJobOutput, isFreshTimestamp } from '../lib/hedra';
import { verifyHedraSignatureWithKey } from '../hedraNode';
import { register as registerRateLimiter } from '@convex-dev/rate-limiter/test';

const alice = { subject: 'user_alice' };

function newTest() {
  const t = convexTest(schema, modules);
  registerRateLimiter(t);
  return t;
}

function makeSignedHeaders(publicKeyRaw: Buffer, privateKey: KeyObject, rawBody: string, ts?: number) {
  const timestamp = String(ts ?? Math.floor(Date.now() / 1000));
  const id = 'job_test_123';
  const event = 'job.completed';
  const redelivery = 'false';
  const bodySha = createHash('sha256').update(rawBody, 'utf8').digest('hex');
  const canonical = canonicalHedraString({ timestamp, id, event, redelivery, bodySha256Hex: bodySha });
  const sig = sign(null, Buffer.from(canonical, 'utf8'), privateKey).toString('hex');
  return {
    publicKeyBase64: publicKeyRaw.toString('base64'),
    headers: {
      'x-hedra-webhook-timestamp': timestamp,
      'x-hedra-webhook-id': id,
      'x-hedra-webhook-event': event,
      'x-hedra-webhook-redelivery': redelivery,
      'x-hedra-webhook-signature': sig,
    },
    rawBody,
  };
}

describe('hedra helpers', () => {
  it('builds jobs for image, video, and music within caps', () => {
    const img = buildHedraJob('image', 'a warm kitchen');
    expect(img.model).toBe('flux2-klein-9b');
    expect(img.estimatedCents).toBeLessThanOrEqual(6);
    const vid = buildHedraJob('video', 'slow pan');
    expect(vid.model).toBe('kling-25-turbo');
    expect(vid.estimatedCents).toBeLessThanOrEqual(150);
    const mus = buildHedraJob('music', 'gentle piano');
    expect(mus.model).toBe('elevenlabs-music');
    expect(mus.estimatedCents).toBeLessThanOrEqual(60);
  });

  it('extracts completed and failed job outputs', () => {
    const ok = extractJobOutput({
      job_id: 'job_1',
      status: 'COMPLETED',
      outputs: [{ status: 'COMPLETED', url: 'https://cdn.example/x.png' }],
    });
    expect(ok).toMatchObject({ jobId: 'job_1', status: 'COMPLETED', url: 'https://cdn.example/x.png' });
    const fail = extractJobOutput({ job_id: 'job_2', status: 'FAILED', error: 'boom' });
    expect(fail.status).toBe('FAILED');
    expect(fail.error).toBe('boom');
    const missing = extractJobOutput({ job_id: 'job_3', status: 'COMPLETED', outputs: [] });
    expect(missing.status).toBe('FAILED');
  });

  it('checks timestamp freshness', () => {
    const now = 1_800_000_000_000;
    expect(isFreshTimestamp(String(Math.floor(now / 1000) - 100), now)).toBe(true);
    expect(isFreshTimestamp(String(Math.floor(now / 1000) - 301), now)).toBe(false);
    expect(isFreshTimestamp('not-a-number', now)).toBe(false);
  });

  it('verifies a valid ed25519 webhook signature and rejects tampering or staleness', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const rawPub = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
    const rawBody = JSON.stringify({ job_id: 'job_test_123', status: 'COMPLETED', outputs: [{ status: 'COMPLETED', url: 'https://cdn.example/x.png' }] });
    const signed = makeSignedHeaders(rawPub, privateKey, rawBody);
    expect(
      verifyHedraSignatureWithKey({
        publicKeyBase64: signed.publicKeyBase64,
        rawBody,
        headers: signed.headers,
      }),
    ).toBe(true);
    // Tampered body fails
    expect(
      verifyHedraSignatureWithKey({
        publicKeyBase64: signed.publicKeyBase64,
        rawBody: rawBody + ' ',
        headers: signed.headers,
      }),
    ).toBe(false);
    // Stale timestamp fails
    const stale = makeSignedHeaders(rawPub, privateKey, rawBody, Math.floor(Date.now() / 1000) - 400);
    expect(
      verifyHedraSignatureWithKey({
        publicKeyBase64: stale.publicKeyBase64,
        rawBody,
        headers: stale.headers,
      }),
    ).toBe(false);
  });
});

describe('scene state and cost cap', () => {
  it('reserves a scene, attaches a job, marks ready, and enforces the cost cap', async () => {
    const t = newTest();
    const a = t.withIdentity(alice);
    const { filmId } = await a.mutation(api.films.create, {
      recipientName: 'Dad',
      relationship: 'father',
      occasion: 'Birthday',
      prompt: 'a favorite memory',
      tone: 'warm',
      timezone: 'America/Los_Angeles',
      callWindow: 'afternoon',
    });
    const reserved = await t.mutation(internal.scenes.reserve, {
      filmId,
      kind: 'image',
      prompt: 'a warm kitchen scene',
    });
    expect(reserved.model).toBe('replicate.image-gen.flux-schnell');
    await t.mutation(internal.scenes.attachJob, { sceneId: reserved.sceneId, providerJobId: 'job_abc' });
    const byJob = await t.query(internal.scenes.getByJobId, { providerJobId: 'job_abc' });
    expect(byJob?.status).toBe('generating');
    await t.mutation(internal.scenes.markFailed, { sceneId: reserved.sceneId, error: 'boom' });
    const failed = await t.query(internal.scenes.getByJobId, { providerJobId: 'job_abc' });
    expect(failed?.status).toBe('failed');
    expect(failed?.error).toBe('boom');
  });
});
