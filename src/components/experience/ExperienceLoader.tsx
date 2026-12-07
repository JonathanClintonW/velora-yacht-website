'use client';
import { useScene } from '@/stores/scene';

/** Progress overlay shown while a yacht is generated. */
export default function ExperienceLoader({ label }: { label: string }) {
  const progress = useScene((s) => s.progress);
  if (!progress) return null;
  const pct = Math.round(progress.fraction * 100);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-navy-950/70" role="status" aria-live="polite">
      <div className="w-72 text-center">
        <p className="eyebrow text-champagne-400">{label}</p>
        <p className="mt-3 font-display text-2xl text-ivory-50">{progress.stage}</p>
        <div className="mt-5 h-px w-full bg-ivory-100/15" aria-hidden>
          <div className="h-px bg-champagne-400 transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-ivory-300 tabular-nums">{pct}%</p>
      </div>
    </div>
  );
}
