import { createBrowserRouter } from 'react-router';
import { Landing } from './routes/Landing';
import { StudioHome } from './routes/StudioHome';
import { NewFilm } from './routes/NewFilm';

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/studio', element: <StudioHome /> },
  { path: '/studio/new', element: <NewFilm /> },
  { path: '*', element: <Landing /> },
]);
