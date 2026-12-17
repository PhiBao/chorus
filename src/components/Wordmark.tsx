export function Mark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      role="img"
      aria-label="Chorus mark"
    >
      <rect x="2" y="3" width="28" height="26" rx="6" fill="var(--ink)" />
      <rect x="8" y="10" width="3" height="12" rx="1.5" fill="var(--vermilion)" />
      <rect x="14.5" y="7" width="3" height="18" rx="1.5" fill="var(--paper)" />
      <rect x="21" y="12" width="3" height="8" rx="1.5" fill="var(--ochre)" />
    </svg>
  );
}

export function Wordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={24} />
      <span className={`font-display text-[22px] tracking-tight ${dark ? 'text-theater-ink' : 'text-ink'}`}>
        Chorus
      </span>
    </span>
  );
}
