import { EmptyState } from '@heroui/react';

/** Empty state: a title, an optional explanation and an optional action. */
export function Empty({ title, children, action, icon = null, className = '' }) {
  return (
    <EmptyState className={`flex flex-col items-center gap-2 py-10 text-center ${className}`}>
      {icon}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-md text-sm text-muted">{children}</div>}
      {action}
    </EmptyState>
  );
}
