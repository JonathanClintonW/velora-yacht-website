'use client';
/**
 * 3D showroom interface. The WebGL scene is code-split and only loaded in the
 * full experience; the HTML panels (specifications, controls, hotspot text)
 * remain readable and keyboard accessible independently of the canvas.
 */
import {
  Box,
  Camera,
  Download,
  Footprints,
  Info,
  Layers,
  Maximize,
  Minimize,
  Palette,
  RotateCcw,
  RotateCw,
  Ruler,
  SlidersHorizontal,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from '@/components/ui/AppLink';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Controls';
import { YACHTS } from '@/data/yachts';
import { CAMERA_PRESET_LABELS, SHOWROOM_PRESETS, type CameraPresetId } from '@/engine/controls/cameraPresets';
import { downloadBlob } from '@/engine/core/screenshot';
import type { Hotspot } from '@/engine/yachts/hotspots';
import { useYachtParam } from '@/hooks/useYachtParam';
import { defaultConfiguration, useConfigurator } from '@/stores/configurator';
import { useInteractions } from '@/stores/interactions';
import { useScene } from '@/stores/scene';
import { useSettings } from '@/stores/settings';
import { cn } from '@/utils/cn';
import { formatEuro, formatNumber } from '@/utils/format';
import EnvironmentPanel from './EnvironmentPanel';
import ExperienceLoader from './ExperienceLoader';
import LiteGate from './LiteGate';
import YachtSwitcher from './YachtSwitcher';
import type { ShowroomApi } from '@/components/three/scenes/ShowroomScene';

const ShowroomScene = dynamic(() => import('@/components/three/scenes/ShowroomScene'), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-navy-950" aria-hidden />,
});

export default function ShowroomExperience() {
  const [slug, setSlug] = useYachtParam('g60');
  const def = YACHTS[slug];
  const experience = useSettings((s) => s.experience);
  const [forceFull, setForceFull] = useState(false);
  const draft = useConfigurator((s) => s.drafts[slug]);
  const config = useMemo(() => draft ?? defaultConfiguration(slug), [draft, slug]);
  const compiled = useScene((s) => s.compiled);
  const decks = compiled && compiled.slug === slug ? compiled.decks : [];
  const resetInteractions = useInteractions((s) => s.reset);

  const [envMode, setEnvMode] = useState<'ocean' | 'studio'>('ocean');
  const [viewMode, setViewMode] = useState<'exterior' | 'interior'>('exterior');
  const [cutawayDeck, setCutawayDeck] = useState<string | null>(null);
  const [preset, setPreset] = useState<{ id: CameraPresetId; nonce: number } | null>(null);
  const [autorotate, setAutorotate] = useState(false);
  const [hotspots, setHotspots] = useState(true);
  const [dimensions, setDimensions] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<Hotspot | null>(null);
  const [panel, setPanel] = useState<'specs' | 'environment' | null>('specs');
  const [fullscreen, setFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const api = useRef<ShowroomApi | null>(null);

  // Reset per-yacht view state when the yacht changes (during render, not in an effect).
  const [viewSlug, setViewSlug] = useState(slug);
  if (viewSlug !== slug) {
    setViewSlug(slug);
    setActiveHotspot(null);
    setViewMode('exterior');
    setCutawayDeck(null);
  }
  useEffect(() => {
    resetInteractions();
  }, [slug, resetInteractions]);

  const defaultCutaway = (decks.find((d) => d.rooms.some((r) => r.kind === 'salon')) ?? decks[Math.floor(decks.length / 2)])?.id ?? null;
  const activeCutaway = cutawayDeck ?? defaultCutaway;

  const goPreset = useCallback((id: CameraPresetId) => {
    setViewMode('exterior');
    setPreset((p) => ({ id, nonce: (p?.nonce ?? 0) + 1 }));
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = container.current;
    if (!el) return;
    if (!document.fullscreenElement) await el.requestFullscreen?.().catch(() => undefined);
    else await document.exitFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const screenshot = useCallback(async () => {
    if (!api.current) return;
    setBusy(true);
    try {
      const blob = await api.current.screenshot(2);
      downloadBlob(blob, `velora-${slug}-${Date.now()}.png`);
    } finally {
      setBusy(false);
    }
  }, [slug]);

  // Keyboard shortcuts (ignored while typing in form fields).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= SHOWROOM_PRESETS.length) goPreset(SHOWROOM_PRESETS[n - 1]!);
      else if (e.key === 'r' || e.key === 'R') api.current?.reset();
      else if (e.key === 'f' || e.key === 'F') void toggleFullscreen();
      else if (e.key === 'h' || e.key === 'H') setHotspots((v) => !v);
      else if (e.key === 'd' || e.key === 'D') setDimensions((v) => !v);
      else if (e.key === 'i' || e.key === 'I') setViewMode((v) => (v === 'interior' ? 'exterior' : 'interior'));
      else if (e.key === 'a' || e.key === 'A') setAutorotate((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goPreset, toggleFullscreen]);

  const showFull = experience !== 'lite' || forceFull;

  return (
    <div ref={container} className="relative h-full w-full overflow-hidden bg-navy-950">
      {showFull ? (
        <>
          <ShowroomScene
            slug={slug}
            materials={config.materials}
            name={config.name}
            envMode={envMode}
            viewMode={viewMode}
            cutawayDeck={activeCutaway}
            preset={preset}
            autorotate={autorotate}
            showHotspots={hotspots}
            showDimensions={dimensions}
            activeHotspot={activeHotspot?.id ?? null}
            onHotspot={setActiveHotspot}
            apiRef={api}
          />
          <ExperienceLoader label={def.name} />
        </>
      ) : (
        <LiteGate slug={slug} onLoad3D={() => setForceFull(true)} />
      )}

      {/* Top bar: yacht switcher */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto min-w-0">
          <h1 className="font-display text-2xl leading-tight text-ivory-50 sm:text-3xl">{def.name}</h1>
          <p className="eyebrow mt-1 text-champagne-300">
            {def.category} · {formatNumber(def.specs.lengthM, 1)} m
          </p>
          <YachtSwitcher className="mt-3 max-w-[calc(100vw-1.5rem)]" value={slug} onChange={(s) => setSlug(s)} />
        </div>
        {showFull && (
          <div className="pointer-events-auto flex flex-wrap gap-1" role="toolbar" aria-label="View tools">
            <ToolButton label={autorotate ? 'Stop auto-rotation (A)' : 'Auto-rotate (A)'} active={autorotate} onClick={() => setAutorotate((v) => !v)}>
              <RotateCw className="size-4" aria-hidden />
            </ToolButton>
            <ToolButton label="Reset camera (R)" onClick={() => api.current?.reset()}>
              <RotateCcw className="size-4" aria-hidden />
            </ToolButton>
            <ToolButton label="Technical hotspots (H)" active={hotspots} onClick={() => setHotspots((v) => !v)}>
              <Info className="size-4" aria-hidden />
            </ToolButton>
            <ToolButton label="Dimension overlay (D)" active={dimensions} onClick={() => setDimensions((v) => !v)}>
              <Ruler className="size-4" aria-hidden />
            </ToolButton>
            <ToolButton label={busy ? 'Capturing screenshot…' : 'Download screenshot'} onClick={screenshot} disabled={busy}>
              {busy ? <Download className="size-4 animate-pulse" aria-hidden /> : <Camera className="size-4" aria-hidden />}
            </ToolButton>
            <ToolButton label={fullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'} onClick={toggleFullscreen}>
              {fullscreen ? <Minimize className="size-4" aria-hidden /> : <Maximize className="size-4" aria-hidden />}
            </ToolButton>
          </div>
        )}
      </div>

      {/* Side panel */}
      <aside className="absolute right-0 bottom-28 z-20 flex max-h-[calc(100%-13rem)] w-full flex-col sm:top-36 sm:bottom-24 sm:max-h-none sm:w-[22rem] sm:pr-5">
        <div className="pointer-events-auto mx-3 flex gap-1 self-end sm:mx-0">
          <PanelTab active={panel === 'specs'} onClick={() => setPanel(panel === 'specs' ? null : 'specs')} icon={<Layers className="size-3.5" />}>
            Model
          </PanelTab>
          {showFull && (
            <PanelTab active={panel === 'environment'} onClick={() => setPanel(panel === 'environment' ? null : 'environment')} icon={<Sun className="size-3.5" />}>
              Environment
            </PanelTab>
          )}
        </div>
        {panel && (
          <div className="pointer-events-auto mx-3 mt-1 min-h-0 overflow-y-auto border border-ivory-100/10 bg-navy-950/90 p-5 backdrop-blur-sm scrollbar-thin sm:mx-0">
            {panel === 'specs' ? (
              <div className="space-y-5">
                <p className="font-display text-xl text-ivory-50">{def.tagline}</p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  {[
                    ['Length', `${formatNumber(def.specs.lengthM, 1)} m`],
                    ['Beam', `${formatNumber(def.specs.beamM, 1)} m`],
                    ['Guests', `${def.specs.guests} in ${def.specs.cabins} cabins`],
                    ['Crew', String(def.specs.crew)],
                    ['Cruise / max', `${def.specs.cruisingSpeedKn} / ${def.specs.maxSpeedKn} kn`],
                    ['Range', `${formatNumber(def.specs.rangeNm)} nm`],
                    ['Decks', String(def.specs.decks)],
                    ['Indicative price', formatEuro(def.specs.indicativePriceEur, true)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="eyebrow text-[0.58rem] text-ivory-400">{k}</dt>
                      <dd className="mt-0.5 text-ivory-100">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-[0.7rem] leading-relaxed text-ivory-400">Fictional concept specifications — not verified engineering or commercial data.</p>
                {showFull && (
                  <>
                    <Segmented
                      label="View"
                      value={viewMode}
                      onChange={setViewMode}
                      options={[
                        { value: 'exterior', label: 'Exterior', icon: <Box className="size-3.5" aria-hidden /> },
                        { value: 'interior', label: 'Interior', icon: <Layers className="size-3.5" aria-hidden /> },
                      ]}
                    />
                    {viewMode === 'interior' && decks.length > 0 && (
                      <Segmented
                        label="Cut-away deck"
                        size="sm"
                        value={activeCutaway ?? decks[0]!.id}
                        onChange={setCutawayDeck}
                        options={decks.map((d) => ({ value: d.id, label: d.short }))}
                      />
                    )}
                    <Segmented
                      label="Presentation"
                      value={envMode}
                      onChange={setEnvMode}
                      options={[
                        { value: 'ocean', label: 'On the water', icon: <Waves className="size-3.5" aria-hidden /> },
                        { value: 'studio', label: 'Studio', icon: <SlidersHorizontal className="size-3.5" aria-hidden /> },
                      ]}
                    />
                  </>
                )}
                <div className="grid grid-cols-1 gap-2 pt-1">
                  <Link href={`/walkthrough/?yacht=${slug}`} className={buttonClass('primary', 'sm')}>
                    <Footprints className="size-3.5" aria-hidden /> Walk aboard
                  </Link>
                  <Link href={`/configurator/?yacht=${slug}`} className={buttonClass('secondary', 'sm')}>
                    <Palette className="size-3.5" aria-hidden /> Configure
                  </Link>
                  <Link href={`/yachts/${slug}/`} className={buttonClass('ghost', 'sm')}>
                    Full specifications
                  </Link>
                </div>
              </div>
            ) : (
              <EnvironmentPanel />
            )}
          </div>
        )}
      </aside>

      {/* Hotspot detail */}
      {activeHotspot && (
        <div className="absolute bottom-28 left-3 z-30 max-w-sm border border-champagne-400/40 bg-navy-950/95 p-5 shadow-2xl sm:left-5" role="dialog" aria-label={activeHotspot.title}>
          <button type="button" onClick={() => setActiveHotspot(null)} className="absolute top-3 right-3 text-ivory-300 hover:text-ivory-50" aria-label="Close hotspot">
            <X className="size-4" aria-hidden />
          </button>
          <p className="eyebrow text-champagne-400">Technical detail</p>
          <p className="mt-2 pr-6 font-display text-2xl text-ivory-50">{activeHotspot.title}</p>
          <p className="mt-2 text-sm leading-relaxed text-ivory-200">{activeHotspot.text}</p>
        </div>
      )}

      {/* Camera presets */}
      {showFull && (
        <nav aria-label="Camera angles" className="absolute inset-x-0 bottom-0 z-20 p-3 sm:p-5">
          <div className="mx-auto flex max-w-max gap-1 overflow-x-auto bg-navy-950/80 p-1 backdrop-blur-sm scrollbar-thin">
            {SHOWROOM_PRESETS.map((id, i) => (
              <button
                key={id}
                type="button"
                onClick={() => goPreset(id)}
                className={cn(
                  'shrink-0 px-3 py-2.5 text-[0.62rem] font-semibold tracking-[0.14em] whitespace-nowrap uppercase transition-colors sm:px-4',
                  preset?.id === id && viewMode === 'exterior' ? 'bg-champagne-400 text-navy-950' : 'text-ivory-200 hover:bg-navy-800',
                )}
                aria-keyshortcuts={String(i + 1)}
              >
                <span className="mr-1.5 opacity-50">{i + 1}</span>
                {CAMERA_PRESET_LABELS[id]}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

function ToolButton({ label, onClick, active, disabled, children }: { label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn('grid size-10 place-items-center border transition-colors disabled:opacity-50', active ? 'border-champagne-400 bg-champagne-400 text-navy-950' : 'border-ivory-100/15 bg-navy-950/75 text-ivory-100 hover:border-ivory-100/50')}
    >
      {children}
    </button>
  );
}

function PanelTab({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-expanded={active}
      onClick={onClick}
      className={cn('inline-flex items-center gap-1.5 px-3 py-2 text-[0.62rem] font-semibold tracking-[0.14em] uppercase', active ? 'bg-champagne-400 text-navy-950' : 'bg-navy-950/80 text-ivory-200 hover:text-ivory-50')}
    >
      {icon}
      {children}
    </button>
  );
}
