import { useEffect } from 'react';
import { createBrowserRouter, useNavigate, useRouteError } from 'react-router';
import { useAuth } from '@workos-inc/authkit-react';
import { Landing } from './routes/Landing';
import { StudioHome } from './routes/StudioHome';
import { NewFilm } from './routes/NewFilm';
import { FilmStudio } from './routes/FilmStudio';
import { Director } from './routes/Director';
import { Premiere } from './routes/Premiere';
import { Demo } from './routes/Demo';

function Callback() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!isLoading) navigate(user ? '/studio' : '/', { replace: true });
  }, [user, isLoading, navigate]);
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper font-mono text-xs uppercase tracking-widest text-muted">
      Signing in…
    </main>
  );
}

function RouteError() {
  const err = useRouteError();
  const message = err instanceof Error ? err.message : 'Something went wrong while loading this page.';
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-6 text-ink">
      <div className="max-w-md rounded-md border border-error/40 bg-paper p-6">
        <h1 className="font-display text-3xl tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-sm text-ink-soft">We could not load this page. Your films and calls are safe.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 rounded-sm bg-vermilion-deep px-4 py-2 text-sm text-paper hover:bg-vermilion-press"
        >
          Reload
        </button>
        <p className="mt-3 font-mono text-[11px] text-muted">{message.slice(0, 160)}</p>
      </div>
    </main>
  );
}

export const router = createBrowserRouter([
  { path: '/', element: <Landing />, errorElement: <RouteError /> },
  { path: '/callback', element: <Callback /> },
  { path: '/demo', element: <Demo />, errorElement: <RouteError /> },
  { path: '/studio', element: <StudioHome />, errorElement: <RouteError /> },
  { path: '/studio/new', element: <NewFilm />, errorElement: <RouteError /> },
  { path: '/studio/film/:filmId', element: <FilmStudio />, errorElement: <RouteError /> },
  { path: '/studio/film/:filmId/direct', element: <Director />, errorElement: <RouteError /> },
  { path: '/f/:token', element: <Premiere />, errorElement: <RouteError /> },
  { path: '*', element: <Landing /> },
]);
