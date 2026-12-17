export function SceneFrame({ src, alt, className = '' }: { src?: string | null; alt: string; className?: string }) {
  if (!src) {
    return (
      <div
        className={`flex aspect-video items-center justify-center rounded-sm border border-paper-line bg-paper-deep ${className}`}
      >
        <span className="font-display text-2xl text-muted">{alt.slice(0, 1).toUpperCase()}</span>
      </div>
    );
  }
  return <img src={src} alt={alt} className={`aspect-video w-full rounded-sm object-cover ${className}`} />;
}

export function ClipCard({
  order,
  creditName,
  creditRelationship,
  durationSec,
  sceneUrl,
}: {
  order: number;
  creditName: string;
  creditRelationship?: string;
  durationSec: number;
  sceneUrl?: string | null;
}) {
  return (
    <div className="flex gap-3 rounded-sm border border-paper-line bg-paper p-2">
      <div className="w-24 shrink-0">
        <SceneFrame src={sceneUrl} alt={creditName} />
      </div>
      <div className="min-w-0">
        <p className="font-mono text-[11px] text-muted">CH {String(order + 1).padStart(2, '0')}</p>
        <p className="truncate font-display text-lg leading-tight">{creditName}</p>
        {creditRelationship ? <p className="truncate text-xs text-muted">{creditRelationship}</p> : null}
        <p className="mt-1 font-mono text-[11px] text-muted">{Math.round(durationSec)}s</p>
      </div>
    </div>
  );
}
