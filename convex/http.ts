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

export default http;

export const health = query({
  args: {},
  handler: async () => {
    return { status: 'ok', at: Date.now() };
  },
});
