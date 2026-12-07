'use client';
/**
 * Virtual sailing HUD: speed, heading, camera modes and an automatic
 * cinematic sequence. Clearly labelled as entertainment, not navigation.
 */
import { Clapperboard, Gauge, Navigation } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Segmented, Slider } from '@/components/ui/Controls';
import { YACHTS } from '@/data/yachts';
import { LOCATIONS, TIMES_OF_DAY } from '@/engine/environment/presets';
import { useYachtParam } from '@/hooks/useYachtParam';
import { defaultConfiguration, useConfigurator } from '@/stores/configurator';
import { useEnvironment } from '@/stores/environment';
import { useSettings } from '@/stores/settings';
import EnvironmentPanel from './EnvironmentPanel';
import ExperienceLoader from './ExperienceLoader';
import LiteGate from './LiteGate';
import { sailState, type SailCamera } from './sailState';
import YachtSwitcher from './YachtSwitcher';

const SailingScene = dynamic(() => import('@/components/three/scenes/SailingScene'), { ssr: false, loading: () => <div className="absolute inset-0 bg-navy-950" /> });

const CAMERAS: { value: SailCamera; label: string }[] = [
  { value: 'chase', label: 'Chase' },
  { value: 'bridge', label: 'Bridge' },
  { value: 'captain', label: 'Captain' },
  { value: 'passenger', label: 'Passenger deck' },
];

function Compass({ headingRef }: { headingRef: React.RefObject<SVGGElement | null> }) {
  return (
    <svg viewBox="-60 -60 120 120" className="size-28" role="img" aria-label="Heading indicator">
      <circle r="56" fill="rgba(5,13,22,0.8)" stroke="#c2a063" strokeWidth="1" />
      <g ref={headingRef}>
        {['N', 'E', 'S', 'W'].map((d, i) => (
          <text key={d} x={Math.sin((i * Math.PI) / 2) * 42} y={-Math.cos((i * Math.PI) / 2) * 42 + 4} textAnchor="middle" fill={d === 'N' ? '#d4ba83' : '#dcd1ba'} fontSize="11" fontWeight="600">
            {d}
          </text>
        ))}
        {Array.from({ length: 36 }, (_, i) => (
          <line key={i} x1="0" y1="-54" x2="0" y2={i % 3 === 0 ? -48 : -51} stroke="#7c848c" transform={`rotate(${i * 10})`} />
        ))}
      </g>
      <path d="M0 -30 L6 4 L0 0 L-6 4 Z" fill="#c2a063" />
    </svg>
  );
}

export default function SailingExperience() {
  const [slug, setSlug] = useYachtParam('m32');
  const def = YACHTS[slug];
  const draft = useConfigurator((s) => s.drafts[slug]);
  const config = useMemo(() => draft ?? defaultConfiguration(slug), [draft, slug]);
  const experience = useSettings((s) => s.experience);
  const [forceFull, setForceFull] = useState(false);
  const [camera, setCamera] = useState<SailCamera>('chase');
  const [speed, setSpeed] = useState(0);
  const [heading, setHeading] = useState(0);
  const [cinematic, setCinematic] = useState(false);
  const headingRef = useRef<SVGGElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const distance = useRef<HTMLSpanElement>(null);

  // Reset the voyage when the yacht changes (state reset during render).
  const [voyageSlug, setVoyageSlug] = useState(slug);
  if (voyageSlug !== slug) {
    setVoyageSlug(slug);
    setSpeed(0);
    setHeading(0);
  }
  useEffect(() => {
    sailState.speedKn = 0;
    sailState.targetKn = 0;
    sailState.heading = 0;
    sailState.targetHeading = 0;
    sailState.distanceNm = 0;
    useEnvironment.getState().set({ location: 'open-ocean', time: 'midday', waves: 0.45, wind: 0.45 });
  }, [slug]);

  useEffect(() => {
    sailState.targetKn = speed;
  }, [speed]);
  useEffect(() => {
    sailState.targetHeading = (heading * Math.PI) / 180;
  }, [heading]);

  // HUD readouts updated without React re-renders.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const deg = ((((sailState.heading * 180) / Math.PI) % 360) + 360) % 360;
      headingRef.current?.setAttribute('transform', `rotate(${-deg})`);
      if (readout.current) readout.current.textContent = `${sailState.speedKn.toFixed(1)} kn · ${deg.toFixed(0).padStart(3, '0')}°`;
      if (distance.current) distance.current.textContent = `${sailState.distanceNm.toFixed(2)} nm`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Keyboard: W/S speed, A/D heading.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      if (e.key === 'w' || e.key === 'ArrowUp') setSpeed((v) => Math.min(def.specs.maxSpeedKn, v + 1));
      if (e.key === 's' || e.key === 'ArrowDown') setSpeed((v) => Math.max(0, v - 1));
      if (e.key === 'a' || e.key === 'ArrowLeft') setHeading((v) => v - 5);
      if (e.key === 'd' || e.key === 'ArrowRight') setHeading((v) => v + 5);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [def.specs.maxSpeedKn]);

  // Cinematic sequence: cycles cameras, light and scenery.
  useEffect(() => {
    if (!cinematic) return;
    let i = 0;
    const times = ['midday', 'golden-hour', 'sunset', 'blue-hour'] as const;
    const id = window.setInterval(() => {
      i++;
      setCamera(CAMERAS[i % CAMERAS.length]!.value);
      setHeading((h) => h + (i % 2 ? 25 : -15));
      if (i % 2 === 0) useEnvironment.getState().set({ time: times[(i / 2) % times.length]!, location: LOCATIONS[(i / 2) % LOCATIONS.length]!.id });
    }, 9000);
    return () => window.clearInterval(id);
  }, [cinematic]);

  const showFull = experience !== 'lite' || forceFull;
  return (
    <div className="relative h-full w-full overflow-hidden bg-navy-950">
      {showFull ? (
        <>
          <SailingScene slug={slug} materials={config.materials} camera={camera} />
          <ExperienceLoader label={def.name} />
        </>
      ) : (
        <LiteGate slug={slug} onLoad3D={() => setForceFull(true)} />
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 sm:p-5">
        <div className="pointer-events-auto">
          <h1 className="font-display text-2xl text-ivory-50 sm:text-3xl">Virtual sailing · {def.name}</h1>
          <p className="mt-1 max-w-md text-xs text-ivory-300">An entertainment experience — not a professional navigation simulator.</p>
          <YachtSwitcher className="mt-3" value={slug} onChange={(s) => setSlug(s)} />
        </div>
      </div>
      <div className="absolute bottom-3 left-3 z-20 flex items-end gap-3 sm:bottom-5 sm:left-5">
        <Compass headingRef={headingRef} />
        <div className="bg-navy-950/80 px-4 py-3">
          <p className="eyebrow text-champagne-400">Log</p>
          <p className="mt-1 font-display text-2xl text-ivory-50 tabular-nums" aria-live="off">
            <span ref={readout}>0.0 kn · 000°</span>
          </p>
          <p className="text-xs text-ivory-300 tabular-nums">
            Distance <span ref={distance}>0.00 nm</span>
          </p>
        </div>
      </div>
      <aside className="absolute top-40 right-3 bottom-3 z-20 w-[min(21rem,calc(100%-1.5rem))] overflow-y-auto border border-ivory-100/10 bg-navy-950/90 p-5 backdrop-blur-sm scrollbar-thin sm:right-5" aria-label="Sailing controls">
        <div className="space-y-6">
          <Slider label="Cruising speed (concept)" min={0} max={def.specs.maxSpeedKn} step={1} value={speed} onChange={setSpeed} format={(v) => `${v} kn`} />
          <Slider label="Heading" min={-180} max={180} step={5} value={heading} onChange={setHeading} format={(v) => `${(((v % 360) + 360) % 360).toFixed(0)}°`} />
          <p className="-mt-3 text-[0.7rem] text-ivory-400">Keyboard: W/S speed · A/D heading</p>
          <Segmented label="Camera" value={camera} onChange={setCamera} options={CAMERAS} size="sm" />
          <button
            type="button"
            aria-pressed={cinematic}
            onClick={() => {
              if (!cinematic) setSpeed(Math.round(def.specs.cruisingSpeedKn));
              setCinematic((v) => !v);
            }}
            className={`flex w-full items-center justify-center gap-2 border px-4 py-3 text-[0.65rem] font-semibold tracking-[0.16em] uppercase ${cinematic ? 'border-champagne-400 bg-champagne-400 text-navy-950' : 'border-ivory-100/20 text-ivory-100 hover:border-ivory-100/60'}`}
          >
            <Clapperboard className="size-4" aria-hidden /> {cinematic ? 'Stop cinematic sequence' : 'Play cinematic sequence'}
          </button>
          <div className="border-t border-ivory-100/10 pt-5">
            <EnvironmentPanel />
          </div>
          <p className="flex items-start gap-2 text-[0.7rem] leading-relaxed text-ivory-400">
            <Navigation className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Speeds and headings are illustrative. Wave response, wake and spray are visual approximations. <Gauge className="inline size-3" aria-hidden />
          </p>
          <p className="sr-only">
            Available times of day: {TIMES_OF_DAY.map((t) => t.label).join(', ')}.
          </p>
        </div>
      </aside>
    </div>
  );
}
