import { Skeleton } from '@heroui/react';
import { t } from '../../i18n/en.js';

export default function PageSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-10" aria-busy="true">
      <span className="sr-only">{t.common.loading}</span>
      <Skeleton className="h-8 w-1/3 rounded-lg" />
      <Skeleton className="h-4 w-2/3 rounded-lg" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}
