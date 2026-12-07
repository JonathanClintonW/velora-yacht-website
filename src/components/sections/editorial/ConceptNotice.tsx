import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { SITE } from '@/data/site/site';
import { cn } from '@/utils/cn';

/**
 * Clearly visible reminder that VELORA is fictional and that any figures on
 * the page are concept data. Defaults to the site-wide disclaimer.
 */
export default function ConceptNotice({ tone = 'dark', children, className }: { tone?: 'dark' | 'light'; children?: ReactNode; className?: string }) {
  const dark = tone === 'dark';
  return (
    <p
      className={cn(
        'flex max-w-3xl gap-3 border-l-2 py-1 pl-4 text-xs leading-relaxed sm:text-[0.8125rem]',
        dark ? 'border-champagne-500/70 text-ivory-300' : 'border-champagne-600 text-navy-700',
        className,
      )}
    >
      <Info aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', dark ? 'text-champagne-400' : 'text-champagne-700')} />
      <span>
        <strong className={cn('font-semibold', dark ? 'text-ivory-100' : 'text-navy-900')}>Concept notice.</strong> {children ?? SITE.disclaimer}
      </span>
    </p>
  );
}
