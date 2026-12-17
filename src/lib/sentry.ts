import * as Sentry from '@sentry/react';

let initialized = false;

export function initSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn || initialized) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    sendDefaultPii: false,
    tracesSampleRate: 0,
  });
  initialized = true;
}

export function captureError(error: unknown, context?: Record<string, string>) {
  if (context) {
    Sentry.withScope((scope) => {
      for (const [key, value] of Object.entries(context)) scope.setTag(key, value);
      Sentry.captureException(error);
    });
  } else {
    Sentry.captureException(error);
  }
}
