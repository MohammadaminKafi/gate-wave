import { createHashRouter } from 'react-router';
import AppShell from './components/layout/AppShell.jsx';
import RouteError from './components/common/RouteError.jsx';
import PageSkeleton from './components/common/PageSkeleton.jsx';

/** Code-split page: the route module's default export becomes the route component. */
const page = (load) => async () => ({ Component: (await load()).default });

export const routes = [
  {
    path: '/',
    Component: AppShell,
    ErrorBoundary: RouteError,
    HydrateFallback: PageSkeleton,
    children: [
      { index: true, lazy: page(() => import('./pages/Landing.jsx')), ErrorBoundary: RouteError },
      {
        path: 'simulate',
        lazy: page(() => import('./pages/Simulator.jsx')),
        ErrorBoundary: RouteError,
      },
      {
        path: 'samples',
        lazy: page(() => import('./pages/Samples.jsx')),
        ErrorBoundary: RouteError,
      },
      {
        path: 'help/:section?',
        lazy: page(() => import('./pages/Help.jsx')),
        ErrorBoundary: RouteError,
      },
      { path: '*', lazy: page(() => import('./pages/NotFound.jsx')) },
    ],
  },
];

export const router = createHashRouter(routes);
