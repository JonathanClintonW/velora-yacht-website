import { ArrowUpRight } from 'lucide-react';
import Link from '@/components/ui/AppLink';
import { STORY_NAV } from '@/data/site/navigation';
import { cn } from '@/utils/cn';

/** Links to the other brand pages, shown near the end of each editorial page. */
export default function ContinueReading({ current, title = 'Continue the story', tone = 'sand' }: { current: string; title?: string; tone?: 'ivory' | 'sand' }) {
  const items = STORY_NAV.filter((item) => item.href !== current);
  return (
    <nav aria-labelledby="continue-reading-title" className={cn('text-navy-900', tone === 'sand' ? 'bg-ivory-100' : 'bg-ivory-50')}>
      <div className="container-velora py-16 md:py-24">
        <h2 id="continue-reading-title" className="eyebrow text-champagne-700">
          {title}
        </h2>
        <ul className={cn('mt-10 grid gap-x-10 md:grid-cols-2', items.length > 3 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
          {items.map((item) => (
            <li key={item.href} className="border-t border-navy-900/15">
              <Link href={item.href} className="group flex h-full items-start justify-between gap-6 py-8">
                <span>
                  <span className="block font-display text-3xl leading-tight font-light group-hover:text-champagne-700 md:text-4xl">{item.label}</span>
                  {item.description && <span className="mt-3 block text-sm text-navy-700">{item.description}</span>}
                </span>
                <ArrowUpRight aria-hidden="true" className="mt-2 size-5 shrink-0 text-champagne-700 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
