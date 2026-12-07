import Link from '@/components/ui/AppLink';

/** Accessible fallback shown when WebGL 2 is unavailable or disabled. */
export default function WebGLUnavailable({ title = '3D view unavailable on this device', compact = false }: { title?: string; compact?: boolean }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-navy-900 p-6 text-center text-ivory-100" role="status">
      <div className={compact ? 'max-w-xs' : 'max-w-md'}>
        <p className="eyebrow text-champagne-400">Lightweight experience</p>
        <p className="mt-3 font-display text-2xl text-balance sm:text-3xl">{title}</p>
        <p className="mt-3 text-sm leading-relaxed text-ivory-300">
          WebGL 2 is not available, so the interactive model cannot be shown. Every specification, deck plan and comparison remains available.
        </p>
        {!compact && (
          <ul className="mt-6 flex flex-wrap justify-center gap-3 text-xs font-semibold tracking-[0.16em] uppercase">
            <li>
              <Link className="inline-block border border-champagne-500/60 px-4 py-2.5 hover:bg-champagne-500/10" href="/deck-plans/">
                Deck plans
              </Link>
            </li>
            <li>
              <Link className="inline-block border border-champagne-500/60 px-4 py-2.5 hover:bg-champagne-500/10" href="/yachts/">
                Collection
              </Link>
            </li>
            <li>
              <Link className="inline-block border border-champagne-500/60 px-4 py-2.5 hover:bg-champagne-500/10" href="/compare/">
                Compare
              </Link>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
