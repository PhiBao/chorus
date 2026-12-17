import { httpRouter } from 'convex/server';
import { httpAction, query } from './_generated/server';
import { internal } from './_generated/api';

const http = httpRouter();

http.route({
  path: '/health',
  method: 'GET',
  handler: httpAction(async () => {
    return new Response(JSON.stringify({ ok: true, service: 'chorus' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }),
});

http.route({
  path: '/hedra/webhook',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const headers: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const result = await ctx.runAction(internal.hedraNode.verifyAndHandleWebhook, { rawBody, headers });
    return new Response(JSON.stringify({ ok: result.ok, error: result.error }), {
      status: result.status,
      headers: { 'content-type': 'application/json' },
    });
  }),
});


async function checkWorkerSecret(request: Request): Promise<boolean> {
  const expected = process.env.WORKER_SHARED_SECRET;
  if (!expected) return false;
  const provided = request.headers.get('x-worker-secret');
  return provided === expected;
}

http.route({
  path: '/api/worker/call-event',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    if (!(await checkWorkerSecret(request))) {
      return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), { status: 401 });
    }
    const body = (await request.json()) as { type?: string; callId?: string; data?: unknown };
    if (!body.type || !body.callId) {
      return new Response(JSON.stringify({ ok: false, error: 'type and callId required' }), { status: 400 });
    }
    const result = await ctx.runMutation(internal.calls.ingestWorkerEvent, {
      callId: body.callId,
      type: body.type,
      data: body.data,
    });
    return new Response(JSON.stringify(result), { status: result.ok ? 200 : 400, headers: { 'content-type': 'application/json' } });
  }),
});

http.route({
  path: '/api/worker/recording',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    if (!(await checkWorkerSecret(request))) {
      return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), { status: 401 });
    }
    const callId = request.headers.get('x-call-id');
    if (!callId) return new Response(JSON.stringify({ ok: false, error: 'x-call-id required' }), { status: 400 });
    const call = await ctx.runQuery(internal.calls.assertCallForUpload, { callId });
    if (!call) return new Response(JSON.stringify({ ok: false, error: 'unknown call' }), { status: 404 });
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength === 0) return new Response(JSON.stringify({ ok: false, error: 'empty body' }), { status: 400 });
    const storageId = await ctx.storage.store(new Blob([bytes], { type: request.headers.get('content-type') ?? 'audio/wav' }));
    return new Response(JSON.stringify({ ok: true, storageId }), { status: 200, headers: { 'content-type': 'application/json' } });
  }),
});

http.route({
  path: '/api/worker/call-complete',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    if (!(await checkWorkerSecret(request))) {
      return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), { status: 401 });
    }
    const body = (await request.json()) as {
      callId?: string;
      status?: 'completed' | 'failed' | 'declined' | 'no_answer' | 'voicemail' | 'wrong_number' | 'minor_declined';
      durationSec?: number;
      recordingStorageId?: string;
      recordingSeconds?: number;
      transcript?: Array<{ role: string; text: string; at: number }>;
      transcriptText?: string;
      consentRecording?: boolean;
      error?: string;
      outcome?: string;
    };
    if (!body.callId || !body.status) {
      return new Response(JSON.stringify({ ok: false, error: 'callId and status required' }), { status: 400 });
    }
    const result = await ctx.runMutation(internal.calls.finalizeFromWorker, {
      callId: body.callId,
      status: body.status,
      durationSec: body.durationSec,
      recordingStorageId: body.recordingStorageId,
      recordingSeconds: body.recordingSeconds,
      transcript: body.transcript,
      transcriptText: body.transcriptText,
      consentRecording: body.consentRecording,
      error: body.error,
      outcome: body.outcome,
    });
    return new Response(JSON.stringify(result), { status: result.ok ? 200 : 400, headers: { 'content-type': 'application/json' } });
  }),
});

export default http;

export const health = query({
  args: {},
  handler: async () => {
    return { status: 'ok', at: Date.now() };
  },
});
