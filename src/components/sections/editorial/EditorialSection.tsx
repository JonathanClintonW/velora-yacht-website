import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type EditorialTone = 'navy' | 'midnight' | 'ivory' | 'sand';

const TONES: Record<EditorialTone, { section: string; eyebrow: string; intro: string; rule: string }> = {
  navy: { section: 'bg-navy-950 text-ivory-50', eyebrow: 'text-champagne-400', intro: 'text-ivory-300', rule: 'bg-champagne-500/70' },
  midnight: { section: 'bg-navy-900 text-ivory-50', eyebrow: 'text-champagne-400', intro: 'text-ivory-300', rule: 'bg-champagne-500/70' },
  ivory: { section: 'bg-ivory-50 text-navy-900', eyebrow: 'text-champagne-700', intro: 'text-navy-700', rule: 'bg-champagne-600' },
  sand: { section: 'bg-ivory-100 text-navy-900', eyebrow: 'text-champagne-700', intro: 'text-navy-700', rule: 'bg-champagne-600' },
};

export interface EditorialSectionProps {
  /** Section id; the heading receives `${id}-title`. */
  id: string;
  tone?: EditorialTone;
  /** Chapter numeral shown before the eyebrow, e.g. "01". */
  index?: string;
  eyebrow?: string;
  title: ReactNode;
  /** Lead paragraph under the heading (phrasing content only). */
  intro?: ReactNode;
  /** `split` keeps the heading in a sticky left column on large screens. */
  layout?: 'stacked' | 'split';
  children?: ReactNode;
  className?: string;
}

/** Full-bleed editorial section with a consistent heading block. */
export default function EditorialSection({ id, tone = 'ivory', index, eyebrow, title, intro, layout = 'stacked', children, className }: EditorialSectionProps) {
  const t = TONES[tone];
  const headingId = `${id}-title`;

  const heading = (
    <>
      {(index || eyebrow) && (
        <p className={cn('eyebrow flex items-center gap-4', t.eyebrow)}>
          {index && <span>{index}</span>}
          {index && eyebrow && <span aria-hidden="true" className={cn('h-px w-10', t.rule)} />}
          {eyebrow && <span>{eyebrow}</span>}
        </p>
      )}
      <h2 id={headingId} className="mt-6 font-display text-4xl leading-[1.05] font-light text-balance md:text-5xl lg:text-6xl">
        {title}
      </h2>
      {intro && <p className={cn('mt-6 text-base leading-relaxed text-pretty md:text-lg', t.intro)}>{intro}</p>}
    </>
  );

  return (
    <section id={id} aria-labelledby={headingId} className={cn('scroll-mt-20 py-20 md:py-28 lg:py-36', t.section, className)}>
      <div className="container-velora">
        {layout === 'split' ? (
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5 xl:col-span-4">
              <div className="lg:sticky lg:top-28">{heading}</div>
            </div>
            <div className="min-w-0 lg:col-span-7 xl:col-span-7 xl:col-start-6">{children}</div>
          </div>
        ) : (
          <>
            <div className="max-w-3xl">{heading}</div>
            {children && <div className="mt-14 md:mt-20">{children}</div>}
          </>
        )}
      </div>
    </section>
  );
}
