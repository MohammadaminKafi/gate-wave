import { lazy, Suspense } from 'react';
import { Outlet } from 'react-router';
import { Toast, useTheme } from '@heroui/react';
import AppHeader from './AppHeader.jsx';
import AppFooter from './AppFooter.jsx';
import { ThemeContext } from './theme.js';
import { useTour } from '../../state/tour.js';
import { t } from '../../i18n/en.js';

const Tour = lazy(() => import('../tour/Tour.jsx'));

function focusMain() {
  const main = document.getElementById('main');
  if (main) main.focus();
}

export default function AppShell() {
  const theme = useTheme('system');
  const touring = useTour((s) => s.active);
  return (
    <ThemeContext value={theme}>
      <div className="flex min-h-dvh flex-col bg-background text-foreground">
        <button
          type="button"
          onClick={focusMain}
          className="sr-only z-50 rounded-lg bg-accent px-3 py-2 text-accent-foreground focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
        >
          {t.nav.skip}
        </button>
        <AppHeader />
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <Outlet />
        </main>
        <AppFooter />
        {touring && (
          <Suspense fallback={null}>
            <Tour />
          </Suspense>
        )}
        <Toast.Provider placement="bottom end" />
      </div>
    </ThemeContext>
  );
}
