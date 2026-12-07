'use client';
import { Camera, Eye, EyeOff, Grid3x3 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Segmented, Slider, Toggle } from '@/components/ui/Controls';
import { YACHTS } from '@/data/yachts';
import { downloadBlob } from '@/engine/core/screenshot';
import { useYachtParam } from '@/hooks/useYachtParam';
import { defaultConfiguration, useConfigurator } from '@/stores/configurator';
import { useEnvironment } from '@/stores/environment';
import { useSettings } from '@/stores/settings';
import { cn } from '@/utils/cn';
import EnvironmentPanel from './EnvironmentPanel';
import ExperienceLoader from './ExperienceLoader';
import LiteGate from './LiteGate';
import YachtSwitcher from './YachtSwitcher';
import type { PhotoApi, PhotoPreset } from '@/components/three/scenes/PhotoScene';

const PhotoScene = dynamic(() => import('@/components/three/scenes/PhotoScene'), { ssr: false, loading: () => <div className="absolute inset-0 bg-navy-950" /> });

const PRESETS: { id: PhotoPreset; label: string }[] = [
  { id: 'hero', label: 'Hero three-quarter' },
  { id: 'bow', label: 'Bow' },
  { id: 'stern', label: 'Stern' },
  { id: 'waterline', label: 'Waterline' },
  { id: 'aerial', label: 'Aerial' },
  { id: 'drone', label: 'Drone' },
  { id: 'silhouette', label: 'Silhouette' },
  { id: 'beach-club', label: 'Beach club' },
];

type GridKind = 'none' | 'thirds' | 'golden' | 'center';

export default function PhotoExperience() {
  const [slug, setSlug] = useYachtParam('x85');
  const def = YACHTS[slug];
  const draft = useConfigurator((s) => s.drafts[slug]);
  const config = useMemo(() => draft ?? defaultConfiguration(slug), [draft, slug]);
  const experience = useSettings((s) => s.experience);
  const [forceFull, setForceFull] = useState(false);
  const [fov, setFov] = useState(35);
  const [exposure, setExposure] = useState(1);
  const [dof, setDof] = useState(false);
  const [bokeh, setBokeh] = useState(3);
  const [grid, setGrid] = useState<GridKind>('thirds');
  const [hideUi, setHideUi] = useState(false);
  const [scale, setScale] = useState(2);
  const [format, setFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [busy, setBusy] = useState(false);
  const [preset, setPreset] = useState<{ id: PhotoPreset; nonce: number } | null>(null);
  const api = useRef<PhotoApi | null>(null);

  useEffect(() => {
    useEnvironment.getState().set({ time: 'golden-hour', location: 'tropical' });
  }, []);

  const capture = useCallback(async () => {
    if (!api.current) return;
    setBusy(true);
    const prevGrid = grid;
    setGrid('none');
    try {
      const blob = await api.current.capture(scale, format);
      const ext = format === 'image/png' ? 'png' : format === 'image/jpeg' ? 'jpg' : 'webp';
      downloadBlob(blob, `velora-${slug}-photo-${Date.now()}.${ext}`);
    } finally {
      setGrid(prevGrid);
      setBusy(false);
    }
  }, [grid, scale, format, slug]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      if (e.key === 'h' || e.key === 'H') setHideUi((v) => !v);
      if (e.key === 'p' || e.key === 'P') void capture();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [capture]);

  const showFull = experience !== 'lite' || forceFull;
  return (
    <div className="relative h-full w-full overflow-hidden bg-navy-950">
      {showFull ? (
        <>
          <PhotoScene slug={slug} materials={config.materials} name={config.name} fov={fov} exposure={exposure} dof={dof} bokeh={bokeh} preset={preset} apiRef={api} />
          <ExperienceLoader label={def.name} />
        </>
      ) : (
        <LiteGate slug={slug} onLoad3D={() => setForceFull(true)} />
      )}
      {grid !== 'none' && (
        <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {grid === 'thirds' &&
            [33.333, 66.667].map((v) => (
              <g key={v}>
                <line x1={v} x2={v} y1={0} y2={100} stroke="rgba(255,255,255,0.45)" strokeWidth="0.12" vectorEffect="non-scaling-stroke" />
                <line y1={v} y2={v} x1={0} x2={100} stroke="rgba(255,255,255,0.45)" strokeWidth="0.12" vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          {grid === 'golden' &&
            [38.2, 61.8].map((v) => (
              <g key={v}>
                <line x1={v} x2={v} y1={0} y2={100} stroke="rgba(212,186,131,0.6)" vectorEffect="non-scaling-stroke" />
                <line y1={v} y2={v} x1={0} x2={100} stroke="rgba(212,186,131,0.6)" vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          {grid === 'center' && (
            <g stroke="rgba(255,255,255,0.5)" vectorEffect="non-scaling-stroke">
              <line x1={50} x2={50} y1={46} y2={54} vectorEffect="non-scaling-stroke" />
              <line y1={50} y2={50} x1={48} x2={52} vectorEffect="non-scaling-stroke" />
            </g>
          )}
        </svg>
      )}
      <button
        type="button"
        onClick={() => setHideUi((v) => !v)}
        className="absolute top-3 right-3 z-30 grid size-10 place-items-center border border-ivory-100/20 bg-navy-950/70 text-ivory-100"
        aria-label={hideUi ? 'Show interface (H)' : 'Hide interface (H)'}
        aria-pressed={hideUi}
      >
        {hideUi ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
      </button>
      {!hideUi && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 sm:p-5">
            <div className="pointer-events-auto">
              <h1 className="font-display text-2xl text-ivory-50 sm:text-3xl">Photo studio · {def.name}</h1>
              <p className="mt-1 text-xs text-ivory-300">Drag to orbit · right-drag to pan · scroll to zoom · WASD/QE to fly · Shift faster · H hide UI · P capture</p>
              <YachtSwitcher className="mt-3" value={slug} onChange={(s) => setSlug(s)} />
            </div>
          </div>
          <nav aria-label="Camera presets" className="absolute bottom-3 left-3 z-20 flex max-w-[calc(100%-24rem)] flex-wrap gap-1 bg-navy-950/80 p-1 max-lg:max-w-[calc(100%-1.5rem)] sm:left-5">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => setPreset((v) => ({ id: p.id, nonce: (v?.nonce ?? 0) + 1 }))} className="px-3 py-2 text-[0.62rem] font-semibold tracking-[0.14em] text-ivory-200 uppercase hover:bg-navy-800">
                {p.label}
              </button>
            ))}
          </nav>
          <aside className="absolute top-16 right-3 bottom-16 z-20 w-[min(21rem,calc(100%-1.5rem))] overflow-y-auto border border-ivory-100/10 bg-navy-950/90 p-5 scrollbar-thin max-lg:hidden sm:right-5" aria-label="Camera settings">
            <div className="space-y-6">
              <Slider label="Field of view" min={15} max={90} step={1} value={fov} onChange={setFov} format={(v) => `${v}°`} />
              <Slider label="Exposure" min={0.4} max={2} step={0.05} value={exposure} onChange={setExposure} format={(v) => `${v.toFixed(2)}`} />
              <Toggle label="Depth of field" description="Focuses on the orbit target." checked={dof} onChange={setDof} />
              {dof && <Slider label="Bokeh" min={1} max={8} step={0.5} value={bokeh} onChange={setBokeh} format={(v) => v.toFixed(1)} />}
              <Segmented
                label="Composition grid"
                size="sm"
                value={grid}
                onChange={setGrid}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'thirds', label: 'Thirds', icon: <Grid3x3 className="size-3" aria-hidden /> },
                  { value: 'golden', label: 'Golden' },
                  { value: 'center', label: 'Centre' },
                ]}
              />
              <div className="border-t border-ivory-100/10 pt-5">
                <EnvironmentPanel compact />
              </div>
              <div className="space-y-3 border-t border-ivory-100/10 pt-5">
                <Segmented
                  label="Export resolution"
                  size="sm"
                  value={String(scale)}
                  onChange={(v) => setScale(Number(v))}
                  options={[
                    { value: '1', label: '1×' },
                    { value: '2', label: '2×' },
                    { value: '3', label: '3×' },
                    { value: '4', label: '4×' },
                  ]}
                />
                <Segmented
                  label="Format"
                  size="sm"
                  value={format}
                  onChange={setFormat}
                  options={[
                    { value: 'image/png', label: 'PNG' },
                    { value: 'image/jpeg', label: 'JPEG' },
                    { value: 'image/webp', label: 'WebP' },
                  ]}
                />
                <button type="button" disabled={busy} onClick={capture} className={cn('flex w-full items-center justify-center gap-2 bg-champagne-400 px-4 py-3 text-[0.68rem] font-semibold tracking-[0.16em] text-navy-950 uppercase hover:bg-champagne-300 disabled:opacity-50')}>
                  <Camera className="size-4" aria-hidden /> {busy ? 'Rendering…' : 'Capture photograph'}
                </button>
                <p className="text-[0.7rem] text-ivory-400">High-resolution frames are rendered once on demand and limited by your GPU’s maximum texture size.</p>
              </div>
            </div>
          </aside>
          <button type="button" disabled={busy} onClick={capture} className="absolute right-3 bottom-3 z-20 grid size-14 place-items-center rounded-full bg-champagne-400 text-navy-950 lg:hidden" aria-label="Capture photograph">
            <Camera className="size-6" aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}
