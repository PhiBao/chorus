const STYLES: Record<string, string> = {
  queued: 'bg-paper-deep text-ink-soft border-paper-line',
  calling: 'bg-vermilion/10 text-vermilion-deep border-vermilion/40',
  connected: 'bg-moss/10 text-moss border-moss/40',
  completed: 'bg-moss/15 text-moss border-moss/50',
  no_answer: 'bg-paper-deep text-muted border-paper-line',
  voicemail: 'bg-paper-deep text-muted border-paper-line',
  declined: 'bg-ochre/15 text-ink-soft border-ochre/50',
  failed: 'bg-error/10 text-error border-error/40',
  wrong_number: 'bg-paper-deep text-muted border-paper-line',
  minor_declined: 'bg-ochre/15 text-ink-soft border-ochre/50',
  draft: 'bg-paper-deep text-ink-soft border-paper-line',
  calls_complete: 'bg-paper-deep text-ink-soft border-paper-line',
  ready_to_direct: 'bg-ochre/15 text-ink-soft border-ochre/50',
  rendering: 'bg-vermilion/10 text-vermilion-deep border-vermilion/40',
  ready: 'bg-moss/15 text-moss border-moss/50',
  active: 'bg-paper-deep text-ink-soft border-paper-line',
  opted_out: 'bg-error/10 text-error border-error/40',
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const cls = STYLES[status] ?? STYLES.queued;
  return (
    <span
      className={`inline-flex items-center rounded-[999px] border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider ${cls}`}
    >
      {label ?? status.replace(/_/g, ' ')}
    </span>
  );
}
