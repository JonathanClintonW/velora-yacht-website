'use client';
/** Small, accessible form controls used across the experience UIs. */
import { useId, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  tone = 'dark',
  size = 'md',
  hideLabel = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  tone?: 'dark' | 'light';
  size?: 'sm' | 'md';
  hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={id} className="min-w-0">
      <p id={id} className={cn('eyebrow mb-2', hideLabel && 'sr-only', tone === 'dark' ? 'text-ivory-300' : 'text-navy-500')}>
        {label}
      </p>
      <div className={cn('flex flex-wrap gap-1', tone === 'dark' ? '' : '')}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={cn(
                'inline-flex items-center gap-1.5 border font-semibold tracking-[0.12em] uppercase transition-colors',
                size === 'sm' ? 'px-2.5 py-1.5 text-[0.62rem]' : 'px-3 py-2 text-[0.66rem]',
                tone === 'dark'
                  ? active
                    ? 'border-champagne-400 bg-champagne-400 text-navy-950'
                    : 'border-ivory-100/20 text-ivory-200 hover:border-ivory-100/60'
                  : active
                    ? 'border-navy-900 bg-navy-900 text-ivory-50'
                    : 'border-navy-900/20 text-navy-800 hover:border-navy-900/60',
              )}
            >
              {o.icon}
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange, description, tone = 'dark' }: { label: string; checked: boolean; onChange: (v: boolean) => void; description?: string; tone?: 'dark' | 'light' }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {description && <p className={cn('mt-0.5 text-xs', tone === 'dark' ? 'text-ivory-300' : 'text-navy-500')}>{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors',
          checked ? 'border-champagne-400 bg-champagne-400' : tone === 'dark' ? 'border-ivory-100/30 bg-navy-700' : 'border-navy-900/30 bg-ivory-200',
        )}
      >
        <span className={cn('absolute top-0.5 size-4.5 rounded-full transition-all', checked ? 'left-[1.35rem] bg-navy-950' : 'left-0.5', !checked && (tone === 'dark' ? 'bg-ivory-200' : 'bg-navy-700'))} />
      </button>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
  tone = 'dark',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  tone?: 'dark' | 'light';
}) {
  const id = useId();
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={cn('eyebrow', tone === 'dark' ? 'text-ivory-300' : 'text-navy-500')}>
          {label}
        </label>
        <output htmlFor={id} className="text-xs tabular-nums opacity-80">
          {format ? format(value) : value.toFixed(2)}
        </output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="range-velora" />
    </div>
  );
}
