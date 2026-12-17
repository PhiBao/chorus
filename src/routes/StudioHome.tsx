import { Link } from 'react-router';
import { useQuery } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-react';
import { api } from '../../convex/_generated/api';
import { AppShell } from '../components/AppShell';
import { EmptyState, LoadingBlock } from '../components/States';
import { StatusPill } from '../components/StatusPill';

export function StudioHome() {
  const { user, signIn } = useAuth();
  const films = useQuery(api.films.listMine, user ? {} : 'skip');

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-5 py-10 md:px-8 md:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted">Studio</p>
            <h1 className="mt-2 font-display text-4xl tracking-tight md:text-5xl">Your films</h1>
          </div>
          {user ? (
            <Link
              to="/studio/new"
              className="rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press"
            >
              New film
            </Link>
          ) : null}
        </div>

        {!user ? (
          <div className="mt-10 max-w-lg">
            <EmptyState
              title="Sign in to start a film"
              action={
                <button
                  type="button"
                  onClick={() => void signIn()}
                  className="rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press"
                >
                  Sign in
                </button>
              }
            >
              Your films live in your studio. Contributors only ever receive a phone call from Chorus.
            </EmptyState>
          </div>
        ) : films === undefined ? (
          <div className="mt-10">
            <LoadingBlock label="Loading your films" />
          </div>
        ) : films.length === 0 ? (
          <div className="mt-10 max-w-2xl">
            <EmptyState
              title="No films yet"
              action={
                <Link
                  to="/studio/new"
                  className="inline-block rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press"
                >
                  Start your first film
                </Link>
              }
            >
              Name someone you love, add a few people who know them, and Chorus calls each person for one memory.
            </EmptyState>
          </div>
        ) : (
          <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {films.map((film) => (
              <li key={film._id}>
                <Link
                  to={`/studio/film/${film._id}`}
                  className="group block rounded-md border border-paper-line bg-paper p-5 transition-colors hover:border-ink/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted">{film.occasion}</p>
                    <StatusPill status={film.status} label={film.status.replace(/_/g, ' ')} />
                  </div>
                  <h2 className="mt-3 font-display text-3xl leading-tight tracking-tight group-hover:text-vermilion-deep">
                    {film.recipientName}
                  </h2>
                  <p className="mt-1 text-sm text-ink-soft">{film.relationship}</p>
                  <p className="mt-4 line-clamp-2 text-sm text-muted">{film.prompt}</p>
                  <p className="mt-4 border-t border-paper-line pt-3 font-mono text-[11px] uppercase tracking-wider text-muted">
                    {film.contributorCount} {film.contributorCount === 1 ? 'person' : 'people'} · updated{' '}
                    {new Date(film.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </AppShell>
  );
}
