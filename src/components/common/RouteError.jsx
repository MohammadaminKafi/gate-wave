import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Alert, Button } from '@heroui/react';
import { clearAllLocalData } from '../../config/storage.js';
import { t } from '../../i18n/en.js';

/** Route-level error boundary: malformed input must never leave a blank page. */
export default function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : String(error);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Alert status="danger">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{t.errors.title}</Alert.Title>
          <Alert.Description>{message}</Alert.Description>
        </Alert.Content>
      </Alert>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onPress={() => window.location.reload()}>{t.errors.reload}</Button>
        <Button variant="secondary" onPress={() => (window.location.hash = '#/')}>
          {t.errors.goHome}
        </Button>
        <Button
          variant="danger-soft"
          onPress={async () => {
            await clearAllLocalData();
            window.location.reload();
          }}
        >
          {t.errors.clearData}
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted">{t.errors.clearDataHint}</p>
      {error instanceof Error && error.stack && (
        <details className="mt-6 text-xs text-muted">
          <summary className="cursor-pointer">{t.errors.details}</summary>
          <pre className="mt-2 overflow-auto rounded-lg bg-surface-secondary p-3 font-mono">
            {error.stack}
          </pre>
        </details>
      )}
    </div>
  );
}
