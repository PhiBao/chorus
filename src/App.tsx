import { Authenticated, Unauthenticated, useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-react';
import { api } from '../convex/_generated/api';

export default function App() {
  return (
    <main className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between border-b border-paper-line px-6 py-4">
        <span className="font-display text-xl tracking-tight">Chorus</span>
        <AuthButton />
      </header>
      <section className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">Many voices. One film.</p>
        <h1 className="font-display text-5xl leading-[1.04] tracking-tight">
          Chorus calls everyone who loves them, collects one memory each, and turns their voices into a film
          they&apos;ll keep.
        </h1>
        <Authenticated>
          <HealthCheck />
        </Authenticated>
        <Unauthenticated>
          <p className="text-ink-soft">Sign in to start a film.</p>
        </Unauthenticated>
      </section>
    </main>
  );
}

function AuthButton() {
  const { user, signIn, signOut } = useAuth();
  if (user) {
    return (
      <button
        type="button"
        onClick={() => void signOut()}
        className="rounded-sm border border-paper-line px-4 py-2 text-sm hover:bg-paper-deep"
      >
        Sign out
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void signIn()}
      className="rounded-sm bg-vermilion px-4 py-2 text-sm text-paper hover:bg-vermilion-deep"
    >
      Sign in
    </button>
  );
}

function HealthCheck() {
  const health = useQuery(api.http.health, {});
  return (
    <p className="font-mono text-xs text-muted">
      Backend: {health ? health.status : 'checking…'}
    </p>
  );
}
