import { createBrowserRouter } from 'react-router';
import { Landing } from './routes/Landing';
import { StudioHome } from './routes/StudioHome';

export const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/studio', element: <StudioHome /> },
  { path: '*', element: <Landing /> },
]);
