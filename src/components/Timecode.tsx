export function formatTimecode(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || Number.isNaN(seconds)) return '--:--';
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function Timecode({ seconds, className = '' }: { seconds?: number | null; className?: string }) {
  return <span className={`font-mono text-xs text-muted ${className}`}>{formatTimecode(seconds)}</span>;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***';
  return `+${digits.slice(0, 1)}***${digits.slice(-4)}`;
}
