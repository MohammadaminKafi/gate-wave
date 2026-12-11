import { Link as RouterLink } from 'react-router';
import { t } from '../i18n/en.js';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 text-center">
      <p className="font-mono text-6xl font-semibold text-accent">404</p>
      <h1 className="mt-4 text-2xl font-semibold">{t.errors.notFoundTitle}</h1>
      <p className="mt-2 text-muted">{t.errors.notFoundBody}</p>
      <RouterLink
        to="/"
        className="mt-6 inline-block rounded-lg bg-accent px-4 py-2 font-medium text-accent-foreground outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        {t.errors.goHome}
      </RouterLink>
    </div>
  );
}
