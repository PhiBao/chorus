import { httpRouter } from 'convex/server';
import { httpAction, query } from './_generated/server';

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

export default http;

export const health = query({
  args: {},
  handler: async () => {
    return { status: 'ok', at: Date.now() };
  },
});
