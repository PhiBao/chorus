import { useState } from 'react';

export function Toast({ message, tone = 'info' }: { message: string; tone?: 'info' | 'error' }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`fixed bottom-5 left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-sm border px-4 py-2 text-center text-sm shadow-sm ${
        tone === 'error' ? 'border-error/40 bg-paper text-error' : 'border-paper-line bg-ink text-paper'
      }`}
    >
      {message}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: React.ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-md rounded-md border border-paper-line bg-paper p-6">
        <h2 className="font-display text-2xl tracking-tight">{title}</h2>
        {children ? <div className="mt-2 text-sm text-ink-soft">{children}</div> : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-sm border border-paper-line px-3 py-1.5 text-sm hover:bg-paper-deep">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="rounded-sm bg-vermilion-deep px-3 py-1.5 text-sm text-paper hover:bg-vermilion-press">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useToast() {
  const [toast, setToast] = useState<{ message: string; tone?: 'info' | 'error' } | null>(null);
  const show = (message: string, tone: 'info' | 'error' = 'info') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3500);
  };
  return { toast, show };
}
