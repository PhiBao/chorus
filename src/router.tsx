import { useEffect } from 'react';
import { createBrowserRouter, useNavigate } from 'react-router';
import { useAuth } from '@workos-inc/authkit-react';
import { Landing } from './routes/Landing';
import { StudioHome } from './routes/StudioHome';
import { NewFilm } from './routes/NewFilm';
import { FilmStudio } from './routes/FilmStudio';
import { Director } from './routes/Director';
import { Premiere } from './routes/Premiere';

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

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/callback', element: <Callback /> },
  { path: '/studio', element: <StudioHome /> },
  { path: '/studio/new', element: <NewFilm /> },
  { path: '/studio/film/:filmId', element: <FilmStudio /> },
  { path: '/studio/film/:filmId/direct', element: <Director /> },
  { path: '/f/:token', element: <Premiere /> },
  { path: '*', element: <Landing /> },
]);
