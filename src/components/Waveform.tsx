export function Waveform({ active = false, seed = 1, bars = 28 }: { active?: boolean; seed?: number; bars?: number }) {
  const heights = Array.from({ length: bars }, (_, i) => {
    const v = Math.abs(Math.sin((i + seed) * 1.7) * Math.cos((i + seed) * 0.6));
    return 20 + Math.round(v * 80);
  });
  return (
    <div className="flex h-8 items-center gap-[2px]" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full ${active ? 'bg-vermilion' : 'bg-paper-line'}`}
          style={{
            height: `${active ? h : Math.max(12, h * 0.5)}%`,
            animation: active ? `chorus-wave 2.4s ${(i % 5) * 0.18}s ease-in-out infinite` : undefined,
          }}
        />
      ))}
      <style>{`@keyframes chorus-wave { 0%,100% { transform: scaleY(0.55); } 50% { transform: scaleY(1); } }`}</style>
    </div>
  );
}
