'use client';
/**
 * Side-by-side comparison of up to three yachts. Uses static, data-derived
 * previews; a single interactive 3D view is created only on request.
 */
import dynamic from 'next/dynamic';
import Link from '@/components/ui/AppLink';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import DeckPlanSvg from '@/components/plans/DeckPlanSvg';
import YachtProfileSvg from '@/components/plans/YachtProfileSvg';
import { buttonClass } from '@/components/ui/Button';
import Dialog from '@/components/ui/Dialog';
import { YACHT_LIST, YACHTS, isYachtSlug } from '@/data/yachts';
import { buildPlanModel, type PlanModel } from '@/engine/interiors/deckPlan';
import type { CompiledYacht } from '@/engine/interiors/types';
import { loadCompiledYacht } from '@/engine/yachts/registry';
import { useLocationSearch } from '@/hooks/useLocationSearch';
import { defaultConfiguration } from '@/stores/configurator';
import type { YachtSlug } from '@/types/yacht';
import { cn } from '@/utils/cn';
import { formatEuro, formatNumber } from '@/utils/format';
import type { ShowroomApi } from '@/components/three/scenes/ShowroomScene';

const ShowroomScene = dynamic(() => import('@/components/three/scenes/ShowroomScene'), { ssr: false });

const DEFAULT: YachtSlug[] = ['s18', 'm32', 'g60'];

export default function CompareTool() {
  const pathname = usePathname();
  // Pre-rendered with the default trio; the ?y= selection applies after hydration.
  const search = useLocationSearch();
  const fromUrl = useMemo(() => {
    const raw = (new URLSearchParams(search).get('y') ?? '').split(',').filter(isYachtSlug) as YachtSlug[];
    return raw.length ? Array.from(new Set(raw)).slice(0, 3) : DEFAULT;
  }, [search]);
  const [picked, setPicked] = useState<YachtSlug[] | null>(null);
  const selection = picked ?? fromUrl;
  const [data, setData] = useState<Partial<Record<YachtSlug, { compiled: CompiledYacht; plan: PlanModel }>>>({});
  const [viewer, setViewer] = useState<YachtSlug | null>(null);
  const api = useRef<ShowroomApi | null>(null);

  useEffect(() => {
    let alive = true;
    for (const slug of selection) {
      if (data[slug]) continue;
      void loadCompiledYacht(slug, true).then((compiled) => {
        if (alive) setData((d) => ({ ...d, [slug]: { compiled, plan: buildPlanModel(compiled) } }));
      });
    }
    return () => {
      alive = false;
    };
  }, [selection, data]);

  const toggle = (slug: YachtSlug) => {
    let next = selection.includes(slug) ? selection.filter((s) => s !== slug) : [...selection, slug];
    if (next.length > 3) next = next.slice(-3);
    if (!next.length) return;
    setPicked(next);
    window.history.replaceState(null, '', `${pathname}?y=${next.join(',')}`);
  };

  const yachts = selection.map((s) => YACHTS[s]);
  const maxLen = Math.max(...yachts.map((y) => y.specs.lengthM)) + 6;
  const rows: { label: string; value: (s: YachtSlug) => string; best?: 'max' | 'min'; num?: (s: YachtSlug) => number }[] = [
    { label: 'Category', value: (s) => YACHTS[s].category },
    { label: 'Length', value: (s) => `${formatNumber(YACHTS[s].specs.lengthM, 1)} m`, num: (s) => YACHTS[s].specs.lengthM, best: 'max' },
    { label: 'Beam', value: (s) => `${formatNumber(YACHTS[s].specs.beamM, 1)} m`, num: (s) => YACHTS[s].specs.beamM, best: 'max' },
    { label: 'Guests', value: (s) => String(YACHTS[s].specs.guests), num: (s) => YACHTS[s].specs.guests, best: 'max' },
    { label: 'Crew', value: (s) => String(YACHTS[s].specs.crew) },
    { label: 'Cabins', value: (s) => String(YACHTS[s].specs.cabins), num: (s) => YACHTS[s].specs.cabins, best: 'max' },
    { label: 'Decks', value: (s) => String(YACHTS[s].specs.decks), num: (s) => YACHTS[s].specs.decks, best: 'max' },
    { label: 'Cruising speed (concept)', value: (s) => `${YACHTS[s].specs.cruisingSpeedKn} kn`, num: (s) => YACHTS[s].specs.cruisingSpeedKn, best: 'max' },
    { label: 'Maximum speed (concept)', value: (s) => `${YACHTS[s].specs.maxSpeedKn} kn`, num: (s) => YACHTS[s].specs.maxSpeedKn, best: 'max' },
    { label: 'Range', value: (s) => `${formatNumber(YACHTS[s].specs.rangeNm)} nm`, num: (s) => YACHTS[s].specs.rangeNm, best: 'max' },
    { label: 'Interior amenities', value: (s) => YACHTS[s].amenities.interior.join(' · ') },
    { label: 'Outdoor amenities', value: (s) => YACHTS[s].amenities.outdoor.join(' · ') },
    { label: 'Entertainment', value: (s) => YACHTS[s].amenities.entertainment.join(' · ') },
    { label: 'Indicative price (fictional)', value: (s) => formatEuro(YACHTS[s].specs.indicativePriceEur), num: (s) => YACHTS[s].specs.indicativePriceEur, best: 'min' },
    { label: 'Weekly charter (fictional)', value: (s) => formatEuro(YACHTS[s].specs.charterWeekEur), num: (s) => YACHTS[s].specs.charterWeekEur, best: 'min' },
  ];

  return (
    <div className="space-y-14">
      <fieldset>
        <legend className="field-label text-navy-800">Choose up to three yachts</legend>
        <div className="flex flex-wrap gap-2">
          {YACHT_LIST.map((y) => {
            const on = selection.includes(y.slug);
            return (
              <label key={y.slug} className={cn('cursor-pointer border px-3 py-2 text-sm', on ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-navy-900/20 hover:border-navy-900/50')}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(y.slug)} />
                {y.name}
              </label>
            );
          })}
        </div>
      </fieldset>

      <section aria-labelledby="scale">
        <h2 id="scale" className="eyebrow text-champagne-700">
          Visual scale comparison
        </h2>
        <ul className="mt-4 bg-navy-950 px-5 py-2 md:px-8 md:py-4">
          {selection.map((s) => (
            <li key={s} className="grid grid-cols-[3.5rem_1fr] items-end gap-4 border-b border-ivory-100/10 py-5 last:border-b-0 md:grid-cols-[5rem_1fr] md:gap-6">
              <span className="font-display text-xl leading-none text-ivory-50 md:text-2xl">
                {YACHTS[s].model}
                <span className="mt-2 block font-sans text-xs text-ivory-400">{formatNumber(YACHTS[s].specs.lengthM, 1)} m</span>
              </span>
              {data[s] ? (
                <YachtProfileSvg yacht={data[s]!.compiled} tone="dark" scaleLength={maxLen} align="stern" showWater={false} fitHeight title={`${YACHTS[s].name} to scale`} className="h-auto w-full" />
              ) : (
                <span className="block h-16 animate-pulse bg-navy-800" aria-hidden />
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* `relative` keeps visually hidden labels inside the scroll container. */}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[42rem] border-collapse text-sm">
          <caption className="sr-only">Specification comparison</caption>
          <thead>
            <tr>
              <th scope="col" className="w-48 p-3 text-left align-bottom">
                <span className="sr-only">Specification</span>
              </th>
              {selection.map((s) => (
                <th key={s} scope="col" className="p-3 text-left align-bottom">
                  <Link href={`/yachts/${s}/`} className="block font-display text-2xl leading-tight font-normal text-navy-900 hover:text-champagne-700">
                    {YACHTS[s].name}
                  </Link>
                  <button type="button" onClick={() => setViewer(s)} className={cn(buttonClass('outline-dark', 'sm'), 'mt-3')}>
                    View in 3D<span className="sr-only">: {YACHTS[s].name}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const nums = r.num ? selection.map(r.num) : null;
              const bestVal = nums && r.best ? (r.best === 'max' ? Math.max(...nums) : Math.min(...nums)) : null;
              return (
                <tr key={r.label} className="border-t border-navy-900/10 align-top">
                  <th scope="row" className="p-3 text-left font-semibold text-navy-600">
                    {r.label}
                  </th>
                  {selection.map((s) => (
                    <td key={s} className={cn('p-3', bestVal !== null && r.num?.(s) === bestVal && selection.length > 1 && 'font-semibold text-navy-900')}>
                      {r.value(s)}
                      {bestVal !== null && r.num?.(s) === bestVal && selection.length > 1 && <span className="sr-only"> (best)</span>}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="plans-preview">
        <h2 id="plans-preview" className="eyebrow text-champagne-700">
          Main deck plans
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {selection.map((s) => {
            const p = data[s]?.plan;
            const main = p?.decks.find((d) => d.rooms.some((r) => r.kind === 'salon' || r.kind === 'cockpit')) ?? p?.decks[0];
            return (
              <figure key={s} className="bg-ivory-50 p-3">
                {p && main ? <DeckPlanSvg deck={main} bounds={p.bounds} compact title={`${YACHTS[s].name} ${main.name}`} className="h-auto w-full" /> : <span className="block h-24 animate-pulse bg-navy-900/10" aria-hidden />}
                <figcaption className="mt-2 flex justify-between text-xs text-navy-600">
                  <span>{YACHTS[s].model}</span>
                  <Link href={`/deck-plans/${s}/`} className="underline">
                    All decks
                  </Link>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </section>

      <Dialog open={viewer !== null} onClose={() => setViewer(null)} title={viewer ? `${YACHTS[viewer].name} in 3D` : '3D view'} size="lg">
        {viewer && (
          <div className="relative aspect-video w-full">
            <ShowroomScene
              slug={viewer}
              materials={defaultConfiguration(viewer).materials}
              envMode="studio"
              viewMode="exterior"
              cutawayDeck={null}
              preset={null}
              autorotate
              showHotspots={false}
              showDimensions
              activeHotspot={null}
              onHotspot={() => undefined}
              apiRef={api}
            />
          </div>
        )}
      </Dialog>
    </div>
  );
}
