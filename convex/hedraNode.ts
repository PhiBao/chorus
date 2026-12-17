'use node';

import { internalAction } from './_generated/server';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { createHash, createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { canonicalHedraString, extractJobOutput, isFreshTimestamp } from './lib/hedra';

const SPKI_ED25519_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

let cachedPublicKey: string | null = null;

async function getPublicKey(): Promise<string> {
  if (process.env.HEDRA_WEBHOOK_PUBLIC_KEY) return process.env.HEDRA_WEBHOOK_PUBLIC_KEY;
  if (cachedPublicKey) return cachedPublicKey;
  const apiKey = process.env.HEDRA_API_KEY;
  if (!apiKey) throw new Error('HEDRA_API_KEY is not set');
  const res = await fetch('https://api.hedra.com/v3/webhooks/public-key', {
    headers: { Authorization: `Key ${apiKey}` },
  });
  if (!res.ok) throw new Error(`Failed to fetch Hedra public key: ${res.status}`);
  const data = (await res.json()) as { public_key?: string };
  if (!data.public_key) throw new Error('Hedra public key missing');
  cachedPublicKey = data.public_key;
  return cachedPublicKey;
}

export function verifyHedraSignatureWithKey(params: {
  publicKeyBase64: string;
  rawBody: string;
  headers: Record<string, string>;
  nowMs?: number;
}): boolean {
  const headers = params.headers;
  const timestamp = headers['x-hedra-webhook-timestamp'] ?? '';
  const id = headers['x-hedra-webhook-id'] ?? '';
  const event = headers['x-hedra-webhook-event'] ?? '';
  const redelivery = headers['x-hedra-webhook-redelivery'] ?? '';
  const signatureHex = headers['x-hedra-webhook-signature'] ?? '';
  if (!timestamp || !id || !event || !signatureHex) return false;
  if (!isFreshTimestamp(timestamp, params.nowMs ?? Date.now())) return false;
  const bodyHash = createHash('sha256').update(params.rawBody, 'utf8').digest('hex');
  const canonical = canonicalHedraString({ timestamp, id, event, redelivery, bodySha256Hex: bodyHash });
  try {
    const rawKey = Buffer.from(params.publicKeyBase64, 'base64');
    const spki = Buffer.concat([SPKI_ED25519_PREFIX, rawKey]);
    const keyObj = createPublicKey({ key: spki, format: 'der', type: 'spki' });
    return cryptoVerify(null, Buffer.from(canonical, 'utf8'), keyObj, Buffer.from(signatureHex, 'hex'));
  } catch {
    return false;
  }
}



export const verifyAndHandleWebhook = internalAction({
  args: {
    rawBody: v.string(),
    headers: v.record(v.string(), v.string()),
  },
  handler: async (ctx, args): Promise<{ ok: boolean; status: number; error?: string }> => {
    const publicKey = await getPublicKey();
    const valid = verifyHedraSignatureWithKey({ publicKeyBase64: publicKey, rawBody: args.rawBody, headers: args.headers });
    if (!valid) {
      return { ok: false, status: 401, error: 'invalid signature' };
    }
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(args.rawBody) as Record<string, unknown>;
    } catch {
      return { ok: false, status: 400, error: 'invalid json' };
    }
    const result = extractJobOutput(payload as never);
    if (!result.jobId) {
      return { ok: false, status: 400, error: 'missing job_id' };
    }
    const scene = await ctx.runQuery(internal.scenes.getByJobId, { providerJobId: result.jobId });
    if (!scene) {
      return { ok: true, status: 200 };
    }
    if (scene.status === 'ready') {
      return { ok: true, status: 200 };
    }
    if (result.status === 'COMPLETED' && result.url) {
      const res = await fetch(result.url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) {
        await ctx.runMutation(internal.scenes.markFailed, {
          sceneId: scene._id,
          error: `Download failed: ${res.status}`,
        });
        return { ok: true, status: 200 };
      }
      const blob = await res.blob();
      const storageId = await ctx.storage.store(blob);
      await ctx.runMutation(internal.scenes.markReady, {
        sceneId: scene._id,
        assetStorageId: storageId,
        providerJobId: result.jobId,
      });
    } else {
      await ctx.runMutation(internal.scenes.markFailed, {
        sceneId: scene._id,
        error: result.error ?? 'Hedra job failed',
      });
    }
    return { ok: true, status: 200 };
  },
});
