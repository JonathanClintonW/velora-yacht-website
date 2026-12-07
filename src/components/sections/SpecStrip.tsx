import type { YachtDefinition } from '@/types/yacht';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';

/** Large-numeral key specifications band. */
export default function SpecStrip({ yacht, tone = 'dark', className }: { yacht: YachtDefinition; tone?: 'dark' | 'light'; className?: string }) {
  const s = yacht.specs;
  const items: [string, string, string][] = [
    ['Length', formatNumber(s.lengthM, 1), 'm'],
    ['Beam', formatNumber(s.beamM, 1), 'm'],
    ['Guests', String(s.guests), ''],
    ['Cabins', String(s.cabins), ''],
    ['Max speed', String(s.maxSpeedKn), 'kn'],
    ['Range', formatNumber(s.rangeNm), 'nm'],
  ];
  return (
    <dl className={cn('grid grid-cols-2 gap-px sm:grid-cols-3 lg:grid-cols-6', tone === 'dark' ? 'bg-ivory-100/10' : 'bg-navy-900/10', className)}>
      {items.map(([label, value, unit]) => (
        <div key={label} className={cn('px-5 py-6', tone === 'dark' ? 'bg-navy-950' : 'bg-ivory-50')}>
          <dt className={cn('eyebrow', tone === 'dark' ? 'text-ivory-400' : 'text-navy-500')}>{label}</dt>
          <dd className={cn('mt-2 font-display text-4xl leading-none', tone === 'dark' ? 'text-ivory-50' : 'text-navy-900')}>
            {value}
            {unit && <span className="ml-1 text-lg text-champagne-500">{unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
