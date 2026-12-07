'use client';
import Link from '@/components/ui/AppLink';
import { assetUrl } from '@/data/assets';
import { getLocation, LOCATIONS, TIMES_OF_DAY } from '@/engine/environment/presets';
import { Slider, Toggle } from '@/components/ui/Controls';
import { useEnvironment } from '@/stores/environment';
import { useInteractions } from '@/stores/interactions';
import { cn } from '@/utils/cn';

export default function EnvironmentPanel({ compact = false }: { compact?: boolean }) {
  const env = useEnvironment();
  const night = useInteractions((s) => s.night);
  const setNight = useInteractions((s) => s.setNight);
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="eyebrow mb-2 text-ivory-300">Time of day</legend>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {TIMES_OF_DAY.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={env.time === t.id}
              onClick={() => env.setTime(t.id)}
              className={cn(
                'border px-2 py-2 text-[0.62rem] font-semibold tracking-[0.1em] uppercase',
                env.time === t.id ? 'border-champagne-400 bg-champagne-400 text-navy-950' : 'border-ivory-100/15 text-ivory-200 hover:border-ivory-100/50',
              )}
            >
              <span className="mx-auto mb-1 block h-4 w-full bg-cover contrast-125 saturate-150" style={{ backgroundImage: `url(${assetUrl(`sky/${t.id}-sm.webp`)})`, backgroundPosition: '50% 85%' }} aria-hidden />
              {t.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="env-location" className="eyebrow mb-2 block text-ivory-300">
          Location
        </label>
        <select
          id="env-location"
          value={env.location}
          onChange={(e) => env.setLocation(e.target.value as typeof env.location)}
          className="w-full border border-ivory-100/20 bg-navy-900 px-3 py-2.5 text-sm text-ivory-100"
        >
          {LOCATIONS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </div>
      {!compact && (
        <div className="space-y-4">
          <Slider label="Wave intensity" min={0} max={1} value={env.waves} onChange={(v) => env.set({ waves: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Wind" min={0} max={1} value={env.wind} onChange={(v) => env.set({ wind: v })} format={(v) => `${Math.round(v * 30)} kn`} />
          <Slider label="Atmospheric haze" min={0} max={1} value={env.haze} onChange={(v) => env.set({ haze: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Lighting" min={0.5} max={1.5} value={env.light} onChange={(v) => env.set({ light: v })} format={(v) => `${v.toFixed(2)}×`} />
          <Slider label="Water clarity" min={0} max={1} value={env.clarity} onChange={(v) => env.set({ clarity: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </div>
      )}
      <Toggle label="Night illumination" description="Deck, underwater and interior lighting." checked={night} onChange={setNight} />
      <p className="text-[0.68rem] leading-relaxed text-ivory-400">
        Sky: Poly Haven (CC0).
        {getLocation(env.location).terrain && <> Terrain: Terrain Tiles on AWS. Imagery: Sentinel-2 cloudless – s2maps.eu by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0.</>}{' '}
        <Link href="/credits/" className="underline underline-offset-2 hover:text-ivory-200">
          Credits
        </Link>
      </p>
    </div>
  );
}
