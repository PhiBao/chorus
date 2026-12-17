/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { register as registerRateLimiter } from '@convex-dev/rate-limiter/test';
import schema from '../schema';

export const modules = import.meta.glob(['../**/*.js', '../**/*.ts', '!../tests/**', '!../**/*.test.ts']);

export function newTest() {
  const t = convexTest(schema, modules);
  registerRateLimiter(t);
  return t;
}
