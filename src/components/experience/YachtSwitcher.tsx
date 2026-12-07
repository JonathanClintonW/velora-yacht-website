'use client';
import { YACHT_LIST } from '@/data/yachts';
import type { YachtSlug } from '@/types/yacht';
import { cn } from '@/utils/cn';

export default function YachtSwitcher({ value, onChange, className }: { value: YachtSlug; onChange: (slug: YachtSlug) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="Choose a yacht" className={cn('flex gap-1 overflow-x-auto scrollbar-thin', className)}>
      {YACHT_LIST.map((y) => {
        const active = y.slug === value;
        return (
          <button
            key={y.slug}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(y.slug)}
            className={cn(
              'shrink-0 border px-3 py-2 text-left transition-colors',
              active ? 'border-champagne-400 bg-champagne-400 text-navy-950' : 'border-ivory-100/20 bg-navy-950/60 text-ivory-100 hover:border-ivory-100/60',
            )}
          >
            <span className="block font-display text-lg leading-none">{y.model}</span>
            <span className="mt-1 block text-[0.58rem] font-semibold tracking-[0.14em] uppercase opacity-80">{y.category.replace(' Yacht', '')}</span>
          </button>
        );
      })}
    </div>
  );
}
