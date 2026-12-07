import { cn } from '@/utils/cn';

/** VELORA wordmark with a horizon mark. */
export default function Logo({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  return (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <svg viewBox="0 0 40 24" className="h-5 w-8" aria-hidden="true">
        <path d="M2 16 Q20 4 38 16" fill="none" stroke="currentColor" strokeWidth="1.2" className="text-champagne-400" />
        <path d="M6 19 H34" stroke="currentColor" strokeWidth="1" className={tone === 'light' ? 'text-ivory-100/70' : 'text-navy-900/60'} />
        <circle cx="20" cy="10" r="2.2" className="fill-champagne-400" />
      </svg>
      <span className={cn('font-display text-[1.45rem] leading-none tracking-[0.34em]', tone === 'light' ? 'text-ivory-50' : 'text-navy-900')}>VELORA</span>
    </span>
  );
}
