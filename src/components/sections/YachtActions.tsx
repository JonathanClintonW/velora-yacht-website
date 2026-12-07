'use client';
/** Small client islands used on otherwise static pages. */
import { Check, Download, GitCompare, Heart, Share2 } from 'lucide-react';
import Link from '@/components/ui/AppLink';
import { useState } from 'react';
import { YACHTS } from '@/data/yachts';
import { useCompare } from '@/stores/compare';
import { useFavorites } from '@/stores/favorites';
import type { YachtSlug } from '@/types/yacht';
import { cn } from '@/utils/cn';
import { downloadText, shareLink, specificationSheetHtml } from '@/utils/exportSummary';

export function FavoriteButton({ slug, tone = 'light', withLabel = false }: { slug: YachtSlug; tone?: 'light' | 'dark'; withLabel?: boolean }) {
  const active = useFavorites((s) => s.slugs.includes(slug));
  const toggle = useFavorites((s) => s.toggle);
  const name = YACHTS[slug].name;
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove ${name} from favourites` : `Save ${name} to favourites`}
      onClick={() => toggle(slug)}
      className={cn(
        'inline-flex items-center gap-2 border px-3 py-2 text-[0.65rem] font-semibold tracking-[0.14em] uppercase transition-colors',
        tone === 'light' ? 'border-navy-900/20 text-navy-900 hover:border-navy-900' : 'border-ivory-100/25 text-ivory-100 hover:border-ivory-100',
        active && 'border-champagne-500 text-champagne-600',
        active && tone === 'dark' && 'text-champagne-300',
      )}
    >
      <Heart className={cn('size-3.5', active && 'fill-current')} aria-hidden />
      {withLabel && (active ? 'Saved' : 'Save')}
    </button>
  );
}

export function CompareToggle({ slug, tone = 'light' }: { slug: YachtSlug; tone?: 'light' | 'dark' }) {
  const active = useCompare((s) => s.selection.includes(slug));
  const toggle = useCompare((s) => s.toggle);
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => toggle(slug)}
      className={cn(
        'inline-flex items-center gap-2 border px-3 py-2 text-[0.65rem] font-semibold tracking-[0.14em] uppercase transition-colors',
        tone === 'light' ? 'border-navy-900/20 text-navy-900 hover:border-navy-900' : 'border-ivory-100/25 text-ivory-100 hover:border-ivory-100',
        active && 'border-champagne-500 bg-champagne-400/15',
      )}
    >
      {active ? <Check className="size-3.5" aria-hidden /> : <GitCompare className="size-3.5" aria-hidden />}
      Compare
    </button>
  );
}

export function CompareBar() {
  const selection = useCompare((s) => s.selection);
  const set = useCompare((s) => s.set);
  if (!selection.length) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-champagne-500/40 bg-navy-950/95 text-ivory-100 backdrop-blur print-hidden" role="region" aria-label="Comparison selection">
      <div className="container-velora flex flex-wrap items-center justify-between gap-3 py-3">
        <p className="text-sm">
          <span className="eyebrow mr-3 text-champagne-400">Compare</span>
          {selection.map((s) => YACHTS[s].model).join(' · ')} <span className="text-ivory-400">({selection.length}/3)</span>
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => set([])} className="px-3 py-2 text-[0.65rem] font-semibold tracking-[0.14em] text-ivory-300 uppercase hover:text-ivory-50">
            Clear
          </button>
          <Link href={`/compare/?y=${selection.join(',')}`} className="bg-champagne-400 px-4 py-2.5 text-[0.65rem] font-semibold tracking-[0.16em] text-navy-950 uppercase hover:bg-champagne-300">
            Compare now
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ShareAndDownload({ slug, tone = 'light' }: { slug: YachtSlug; tone?: 'light' | 'dark' }) {
  const [status, setStatus] = useState<string | null>(null);
  const yacht = YACHTS[slug];
  const cls = cn(
    'inline-flex items-center gap-2 border px-3 py-2 text-[0.65rem] font-semibold tracking-[0.14em] uppercase transition-colors',
    tone === 'light' ? 'border-navy-900/20 text-navy-900 hover:border-navy-900' : 'border-ivory-100/25 text-ivory-100 hover:border-ivory-100',
  );
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={cls}
        onClick={async () => {
          const r = await shareLink(`${yacht.name} — ${yacht.tagline}`, window.location.href.split('?')[0]!);
          setStatus(r === 'copied' ? 'Link copied' : r === 'shared' ? 'Shared' : 'Copy the address bar to share');
        }}
      >
        <Share2 className="size-3.5" aria-hidden /> Share
      </button>
      <button type="button" className={cls} onClick={() => downloadText(specificationSheetHtml(yacht, window.location.href), `velora-${slug}-specification.html`)}>
        <Download className="size-3.5" aria-hidden /> Specification
      </button>
      <span role="status" aria-live="polite" className={cn('text-xs', tone === 'light' ? 'text-navy-600' : 'text-ivory-300')}>
        {status}
      </span>
    </span>
  );
}
