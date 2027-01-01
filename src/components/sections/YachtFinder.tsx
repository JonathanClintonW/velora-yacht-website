'use client';
import Link from '@/components/ui/AppLink';
import { useMemo, useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { YACHT_LIST } from '@/data/yachts';
import type { UsageProfile } from '@/types/yacht';
import { cn } from '@/utils/cn';
import { formatEuro } from '@/utils/format';
import { recommend, usageLabel, type Preferences } from '@/utils/recommend';
import { FavoriteButton } from './YachtActions';

const USAGES: UsageProfile[] = ['day', 'weekend', 'family', 'entertaining', 'expedition', 'charter', 'performance'];
const PRIORITIES: { id: Preferences['priority']; label: string }[] = [
  { id: 'space', label: 'Space' },
  { id: 'speed', label: 'Speed' },
  { id: 'range', label: 'Range' },
  { id: 'wellness', label: 'Wellness' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'efficiency', label: 'Efficiency' },
];
const BUDGETS = [0, 5_000_000, 20_000_000, 50_000_000, 120_000_000, 300_000_000];
/** Below this score a yacht is listed without a percentage: it does not fit the brief. */
const MIN_MATCH = 20;

function Choice<T extends string | number>({ legend, value, options, onChange }: { legend: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="field-label text-navy-800">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={String(o.value)} className={cn('cursor-pointer border px-3 py-2 text-sm transition-colors', value === o.value ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-navy-900/20 text-navy-800 hover:border-navy-900/50')}>
            <input type="radio" name={legend} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function YachtFinder() {
  const [prefs, setPrefs] = useState<Preferences>({ guests: 8, usage: 'family', budget: 0, priority: 'space', crewed: 'small-crew' });
  const results = useMemo(() => recommend(YACHT_LIST, prefs), [prefs]);
  const set = <K extends keyof Preferences>(k: K, v: Preferences[K]) => setPrefs((p) => ({ ...p, [k]: v }));
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_1.3fr]">
      <form className="space-y-7" onSubmit={(e) => e.preventDefault()} aria-label="Your preferences">
        <div>
          <label htmlFor="guests" className="field-label text-navy-800">
            Guests aboard: <span className="text-champagne-700">{prefs.guests}</span>
          </label>
          <input id="guests" type="range" min={2} max={16} value={prefs.guests} onChange={(e) => set('guests', Number(e.target.value))} className="range-velora" />
        </div>
        <Choice legend="Primary use" value={prefs.usage} onChange={(v) => set('usage', v)} options={USAGES.map((u) => ({ value: u, label: usageLabel(u)[0]!.toUpperCase() + usageLabel(u).slice(1) }))} />
        <Choice legend="What matters most" value={prefs.priority} onChange={(v) => set('priority', v)} options={PRIORITIES.map((p) => ({ value: p.id, label: p.label }))} />
        <Choice
          legend="Crew"
          value={prefs.crewed}
          onChange={(v) => set('crewed', v)}
          options={[
            { value: 'owner-operated', label: 'Owner-operated' },
            { value: 'small-crew', label: 'Small crew' },
            { value: 'full-crew', label: 'Full crew' },
          ]}
        />
        <Choice legend="Indicative budget (fictional pricing)" value={prefs.budget} onChange={(v) => set('budget', v)} options={BUDGETS.map((b) => ({ value: b, label: b ? `Up to ${formatEuro(b, true)}` : 'No limit' }))} />
      </form>
      <div aria-live="polite">
        <h2 className="eyebrow text-champagne-700">Your recommendations</h2>
        <ol className="mt-4 space-y-3">
          {results.map((r, i) => (
            <li key={r.yacht.slug} className={cn('border p-5', i === 0 ? 'border-navy-900 bg-white' : 'border-navy-900/10 bg-ivory-50')}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-display text-3xl text-navy-900">
                  {i + 1}. {r.yacht.name}
                </p>
                {r.score >= MIN_MATCH ? (
                  <p className="shrink-0 text-sm font-semibold text-navy-700" aria-label={`Match ${r.score} out of 100`}>
                    {r.score}% match
                  </p>
                ) : (
                  <p className="shrink-0 text-sm text-navy-500">Outside this brief</p>
                )}
              </div>
              <div className="mt-2 h-px bg-navy-900/15" aria-hidden>
                <div className="-mt-px h-0.5 bg-champagne-500" style={{ width: `${r.score}%` }} />
              </div>
              <ul className="mt-4 space-y-1.5 text-sm text-navy-700">
                {r.reasons.map((x) => (
                  <li key={x} className="flex gap-3">
                    <span aria-hidden className="mt-[0.6rem] h-px w-3 shrink-0 bg-champagne-600" />
                    {x}
                  </li>
                ))}
                {r.caveats.map((x) => (
                  <li key={x} className="flex gap-3 text-navy-500">
                    <span aria-hidden className="mt-[0.6rem] h-px w-3 shrink-0 bg-navy-400" />
                    <span>
                      <span className="sr-only">Consider: </span>
                      {x}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={`/yachts/${r.yacht.slug}/`} className={buttonClass('light', 'sm')} aria-label={`Discover the ${r.yacht.name}`}>
                  Discover
                </Link>
                <Link href={`/walkthrough/?yacht=${r.yacht.slug}&mode=tour`} className={buttonClass('outline-dark', 'sm')} aria-label={`Guided tour of the ${r.yacht.name}`}>
                  Guided tour
                </Link>
                <FavoriteButton slug={r.yacht.slug} />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
