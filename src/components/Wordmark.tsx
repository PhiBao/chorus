export function Mark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Chorus mark"
    >
      <rect x="2" y="2" width="60" height="60" rx="13" fill="var(--ink)" />
      <rect x="18" y="21" width="6" height="22" rx="3" fill="var(--vermilion)" />
      <rect x="29" y="13" width="6" height="38" rx="3" fill="var(--vermilion)" />
      <rect x="40" y="19" width="6" height="26" rx="3" fill="var(--vermilion)" />
    </svg>
  );
}

export function Wordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={26} />
      <span className={`font-display text-[22px] tracking-tight ${dark ? 'text-theater-ink' : 'text-ink'}`}>
        Chorus
      </span>
    </span>
  );
}
