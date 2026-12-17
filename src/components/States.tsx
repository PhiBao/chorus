import type { ReactNode } from 'react';

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-md border border-dashed border-paper-line bg-paper-deep/40 px-6 py-8">
      <h3 className="font-display text-2xl tracking-tight text-ink">{title}</h3>
      {children ? <div className="mt-2 max-w-prose text-[15px] text-ink-soft">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', message, retry }: { title?: string; message: string; retry?: () => void }) {
  return (
    <div role="alert" className="rounded-md border border-error/40 bg-error/5 px-5 py-4">
      <p className="font-medium text-error">{title}</p>
      <p className="mt-1 text-sm text-ink-soft">{message}</p>
      {retry ? (
        <button
          type="button"
          onClick={retry}
          className="mt-3 rounded-sm border border-error/50 px-3 py-1.5 text-sm text-error hover:bg-error/10"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="animate-pulse space-y-3" role="status" aria-live="polite">
      <div className="h-4 w-32 rounded-xs bg-paper-deep" />
      <div className="h-24 w-full rounded-md bg-paper-deep" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
