import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Play } from 'lucide-react';
import { useAuth } from '@workos-inc/authkit-react';
import { Wordmark } from './Wordmark';

export function AppShell({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  const { user, signIn, signOut } = useAuth();
  return (
    <div className={dark ? 'min-h-screen bg-theater text-theater-ink' : 'min-h-screen bg-paper text-ink'}>
      <header
        className={`flex items-center justify-between border-b px-5 py-3.5 md:px-8 ${
          dark ? 'border-theater-panel' : 'border-paper-line'
        }`}
      >
        <Link to="/" className="focus-visible:outline-offset-4" aria-label="Chorus home">
          <Wordmark dark={dark} />
        </Link>
        <nav className="flex items-center gap-3 text-sm md:gap-4">
          <Link
            to="/demo"
            className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium ${
              dark
                ? 'bg-vermilion-deep text-paper hover:bg-vermilion-press'
                : 'bg-vermilion-deep text-paper hover:bg-vermilion-press'
            }`}
          >
            <Play size={14} fill="currentColor" aria-hidden="true" />
            <span className="hidden sm:inline">Watch demo</span>
            <span className="sm:hidden">Demo</span>
          </Link>
          {user ? (
            <>
              <Link
                to="/studio"
                className={dark ? 'text-theater-muted hover:text-theater-ink' : 'text-ink-soft hover:text-ink'}
              >
                Studio
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className={`rounded-sm border px-3 py-1.5 ${
                  dark
                    ? 'border-theater-panel text-theater-muted hover:text-theater-ink'
                    : 'border-paper-line text-ink-soft hover:bg-paper-deep'
                }`}
              >
                Sign out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void signIn()}
              className="rounded-sm bg-vermilion-deep px-4 py-2 text-sm text-paper hover:bg-vermilion-press"
            >
              Sign in
            </button>
          )}
        </nav>
      </header>
      {children}
    </div>
  );
}
