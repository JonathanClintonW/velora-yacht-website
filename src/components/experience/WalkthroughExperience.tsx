'use client';
/**
 * First-person walkthrough interface. Every action available through the 3D
 * controls is also available from accessible HTML: room list with teleport
 * and walk-to, room controls, deck plan, and a guided tour with captions.
 */
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Footprints,
  HelpCircle,
  Lightbulb,
  Map as MapIcon,
  Moon,
  MousePointer2,
  Pause,
  Play,
  Route,
  Square,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from '@/components/ui/AppLink';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import InteractiveDeckPlan from '@/components/plans/InteractiveDeckPlan';
import { buttonClass } from '@/components/ui/Button';
import { Slider, Toggle } from '@/components/ui/Controls';
import Dialog from '@/components/ui/Dialog';
import { YACHTS } from '@/data/yachts';
import { sound } from '@/engine/audio/sound';
import { buildPlanModel } from '@/engine/interiors/deckPlan';
import type { Interactable } from '@/engine/interiors/types';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useYachtParam } from '@/hooks/useYachtParam';
import { defaultConfiguration, useConfigurator } from '@/stores/configurator';
import { useInteractions } from '@/stores/interactions';
import { useScene } from '@/stores/scene';
import { useSettings } from '@/stores/settings';
import { useWalkRuntime } from '@/stores/walkRuntime';
import { useWalkthrough } from '@/stores/walkthrough';
import { cn } from '@/utils/cn';
import ExperienceLoader from './ExperienceLoader';
import LiteGate from './LiteGate';
import { Joystick, LookPad } from './TouchControls';
import YachtSwitcher from './YachtSwitcher';

const WalkthroughScene = dynamic(() => import('@/components/three/scenes/WalkthroughScene'), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-navy-950" aria-hidden />,
});

const EMPTY: string[] = [];

const VERBS: Record<Interactable['kind'], [string, string]> = {
  door: ['Open', 'Close'],
  light: ['Lights off', 'Lights on'],
  curtains: ['Close curtains', 'Open curtains'],
  screen: ['Turn on', 'Turn off'],
  'pool-light': ['Pool lights on', 'Pool lights off'],
  jacuzzi: ['Start jacuzzi', 'Stop jacuzzi'],
  opening: ['Deploy', 'Retract'],
  console: ['Inspect console', 'Close console'],
  table: ['Raise to dining height', 'Lower to coffee height'],
  loungers: ['Flatten backrests', 'Raise backrests'],
};

/** Applies an interaction; returns its new on/off state. */
export function performInteraction(it: Interactable): void {
  const store = useInteractions.getState();
  const audio = useSettings.getState().audio;
  switch (it.kind) {
    case 'light':
      store.toggleLights(it.targetId);
      if (audio) sound.play('switch');
      return;
    case 'curtains':
      store.toggleCurtains(it.targetId);
      if (audio) sound.play('mechanism');
      return;
    case 'console': {
      const open = !store.toggles[it.targetId];
      store.toggle(it.targetId, open);
      store.setInspecting(open ? it.targetId : null);
      if (audio) sound.play('chime');
      return;
    }
    default:
      store.toggle(it.targetId);
      if (audio) sound.play(it.kind === 'door' ? 'door' : it.kind === 'screen' ? 'switch' : 'mechanism');
  }
}

function isOn(it: Interactable): boolean {
  const s = useInteractions.getState();
  if (it.kind === 'light') return !s.lightsOff[it.targetId];
  if (it.kind === 'curtains') return Boolean(s.curtains[it.targetId]);
  return Boolean(s.toggles[it.targetId]);
}

function verb(it: Interactable): string {
  const [on, off] = VERBS[it.kind];
  if (it.kind === 'light') return isOn(it) ? on : off;
  return isOn(it) ? off : on;
}

export default function WalkthroughExperience() {
  const [slug, setSlug] = useYachtParam('g60');
  const params = useSearchParams();
  const startRoom = params.get('room');
  const modeParam = params.get('mode');
  const def = YACHTS[slug];
  const experience = useSettings((s) => s.experience);
  const [forceFull, setForceFull] = useState(false);
  const draft = useConfigurator((s) => s.drafts[slug]);
  const config = useMemo(() => draft ?? defaultConfiguration(slug), [draft, slug]);
  const compiled = useScene((s) => s.compiled);
  const ready = useScene((s) => s.build !== null);
  const controller = useWalkRuntime((s) => s.controller);
  const tour = useWalkRuntime((s) => s.tour);
  const focus = useWalkRuntime((s) => s.focus);
  const locked = useWalkRuntime((s) => s.pointerLocked);
  const roomId = useWalkthrough((s) => s.roomId);
  const deckId = useWalkthrough((s) => s.deckId);
  const visited = useWalkthrough((s) => s.visited[slug]) ?? EMPTY;
  const resetProgress = useWalkthrough((s) => s.resetProgress);
  const interactions = useInteractions();
  const settings = useSettings();
  const [panel, setPanel] = useState<'rooms' | 'controls' | 'tour' | null>(modeParam === 'tour' ? 'tour' : null);
  const [mapOpen, setMapOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [tapMode, setTapMode] = useState(false);
  const touch = useMediaQuery('(pointer: coarse)');
  const [, force] = useState(0);
  const resetInteractions = useInteractions((s) => s.reset);

  useEffect(() => {
    resetInteractions();
  }, [slug, resetInteractions]);

  useEffect(() => {
    sound.setEnabled(settings.audio);
    if (settings.audio) sound.startAmbient();
    return () => sound.stopAmbient();
  }, [settings.audio]);

  const plan = useMemo(() => (compiled && compiled.slug === slug ? buildPlanModel(compiled) : null), [compiled, slug]);
  const allRooms = useMemo(() => compiled?.decks.flatMap((d) => d.rooms.map((r) => ({ deck: d, room: r }))) ?? [], [compiled]);
  const current = allRooms.find((e) => e.room.id === roomId);
  const deckName = compiled?.decks.find((d) => d.id === deckId)?.name;

  // E key / interact button.
  useEffect(() => {
    if (!controller) return;
    controller.input.setInteractHandler(() => {
      const f = useWalkRuntime.getState().focus;
      if (f) {
        performInteraction(f);
        force((n) => n + 1);
      }
    });
  }, [controller]);

  // Start a guided tour from the URL (?mode=tour).
  useEffect(() => {
    if (controller && modeParam === 'tour' && !useWalkRuntime.getState().tour) {
      controller.startTour(params.get('tour') === 'complete' ? 'complete' : 'highlights');
      useWalkthrough.getState().setMode('tour');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);

  const roomInteractables = useMemo(() => {
    if (!compiled || !roomId) return [];
    return compiled.interactables.filter((i) => i.roomId === roomId || (i.kind === 'door' && compiled.decks.some((d) => d.doors.some((door) => door.id === i.targetId && (door.left === roomId || door.right === roomId)))));
  }, [compiled, roomId]);

  const exteriorFeatures = useMemo(() => compiled?.interactables.filter((i) => i.kind === 'opening' || i.kind === 'pool-light' || i.kind === 'jacuzzi') ?? [], [compiled]);

  const walkTo = useCallback(
    (deck: string, room: string) => {
      const r = allRooms.find((e) => e.room.id === room);
      if (!controller || !r) return;
      controller.stopTour();
      void controller.navigateTo({ deckId: deck, x: r.room.spawn.at[0], z: r.room.spawn.at[1] });
    },
    [controller, allRooms],
  );

  const teleport = useCallback(
    (room: string) => {
      controller?.stopTour();
      controller?.teleport(room);
    },
    [controller],
  );

  const total = allRooms.length;
  const showFull = experience !== 'lite' || forceFull;
  const inspecting = interactions.inspecting;
  const chapter = tour ? tour.chapters[tour.index] : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-navy-950">
      {showFull ? (
        <>
          <WalkthroughScene slug={slug} materials={config.materials} name={config.name} startRoom={startRoom} />
          <ExperienceLoader label={def.name} />
          {touch && controller && (
            <div className="absolute inset-y-0 right-0 z-10 w-1/2">
              <LookPad
                input={controller.input}
                sensitivity={settings.lookSensitivity}
                onTap={(x, y) => tapMode && window.dispatchEvent(new CustomEvent('velora:tap', { detail: { x, y } }))}
              />
            </div>
          )}
          {/* Click-to-look overlay for desktop pointer lock. */}
          {!touch && ready && !locked && !tour && (
            <button
              type="button"
              onClick={(e) => {
                if (tapMode) {
                  window.dispatchEvent(new CustomEvent('velora:tap', { detail: { x: e.clientX, y: e.clientY } }));
                  return;
                }
                controller?.input.requestPointerLock();
              }}
              className="absolute inset-0 z-[5] flex items-center justify-center bg-transparent"
              aria-label={tapMode ? 'Tap a floor location to walk there' : 'Enable mouse look (pointer lock). Press Escape to release.'}
            >
              {!tapMode && (
                <span className="pointer-events-none flex items-center gap-2 bg-navy-950/80 px-4 py-3 text-[0.68rem] font-semibold tracking-[0.16em] text-ivory-100 uppercase">
                  <MousePointer2 className="size-4" aria-hidden /> Click to look around · WASD to move · Esc to release
                </span>
              )}
            </button>
          )}
          {locked && <div className="pointer-events-none absolute top-1/2 left-1/2 z-10 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ivory-50/80 shadow" aria-hidden />}
        </>
      ) : (
        <LiteGate slug={slug} onLoad3D={() => setForceFull(true)} />
      )}

      {/* Top: identity and location */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-3 sm:p-5">
        <div className="pointer-events-auto">
          <h1 className="font-display text-2xl text-ivory-50 sm:text-3xl">{def.name} · Walkthrough</h1>
          <YachtSwitcher className="mt-2" value={slug} onChange={(s) => setSlug(s, { room: null })} />
        </div>
        <div className="pointer-events-auto bg-navy-950/80 px-4 py-3 text-right backdrop-blur-sm" aria-live="polite">
          <p className="eyebrow text-champagne-400">{deckName ?? 'Boarding'}</p>
          <p className="font-display text-2xl text-ivory-50">{current?.room.name ?? '—'}</p>
          <p className="mt-1 text-[0.68rem] text-ivory-300">
            Explored {Math.min(visited.length, total)} of {total} spaces
          </p>
          <div className="mt-1.5 h-0.5 w-full bg-ivory-100/15">
            <div className="h-0.5 bg-champagne-400" style={{ width: `${total ? (Math.min(visited.length, total) / total) * 100 : 0}%` }} />
          </div>
        </div>
      </div>

      {/* Interaction prompt */}
      {focus && !tour && (
        <div className="absolute bottom-40 left-1/2 z-20 -translate-x-1/2 sm:bottom-28">
          <button
            type="button"
            onClick={() => {
              performInteraction(focus);
              force((n) => n + 1);
            }}
            className="flex items-center gap-3 border border-champagne-400/60 bg-navy-950/90 px-4 py-3 text-left text-ivory-50 backdrop-blur-sm hover:bg-navy-900"
          >
            <kbd className="grid size-7 place-items-center border border-ivory-100/40 text-xs font-bold">E</kbd>
            <span>
              <span className="block text-sm font-semibold">{verb(focus)}</span>
              <span className="block text-xs text-ivory-300">{focus.label}</span>
            </span>
          </button>
        </div>
      )}

      {/* Tour caption */}
      {tour && chapter && (
        <div className="absolute inset-x-3 bottom-24 z-20 mx-auto max-w-2xl border border-ivory-100/10 bg-navy-950/90 p-5 backdrop-blur-sm sm:bottom-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow text-champagne-400">
                Chapter {tour.index + 1} of {tour.chapters.length} · {chapter.deckName}
              </p>
              <p className="mt-1 font-display text-3xl text-ivory-50">{chapter.title}</p>
            </div>
            <button type="button" className="text-ivory-300 hover:text-ivory-50" onClick={() => controller?.stopTour()} aria-label="End tour and explore freely">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {settings.captions && <p className="mt-2 text-sm leading-relaxed text-ivory-200">{chapter.caption}</p>}
          {chapter.annotations.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {chapter.annotations.map((a) => (
                <li key={a} className="bg-navy-800 px-2 py-1 text-[0.65rem] font-semibold tracking-[0.1em] text-champagne-200 uppercase">
                  {a}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex items-center gap-2">
            <TourButton label="Previous chapter" onClick={() => controller?.gotoChapter(tour.index - 1)} disabled={tour.index === 0}>
              <ChevronLeft className="size-4" aria-hidden />
            </TourButton>
            <TourButton label={tour.playing ? 'Pause tour' : 'Play tour'} onClick={() => controller?.setTourPlaying(!tour.playing)}>
              {tour.playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            </TourButton>
            <TourButton label="Next chapter" onClick={() => controller?.gotoChapter(tour.index + 1)} disabled={tour.index >= tour.chapters.length - 1}>
              <ChevronRight className="size-4" aria-hidden />
            </TourButton>
            <div className="ml-2 flex flex-1 gap-0.5" role="progressbar" aria-valuemin={1} aria-valuemax={tour.chapters.length} aria-valuenow={tour.index + 1} aria-label="Tour progress">
              {tour.chapters.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => controller?.gotoChapter(i)}
                  aria-label={`Go to chapter ${i + 1}: ${c.title}`}
                  className={cn('h-1.5 flex-1 transition-colors', i < tour.index ? 'bg-champagne-500' : i === tour.index ? 'bg-champagne-300' : 'bg-ivory-100/20')}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                controller?.stopTour();
                useWalkthrough.getState().setMode('explore');
              }}
              className="ml-2 text-[0.65rem] font-semibold tracking-[0.14em] text-champagne-300 uppercase hover:text-champagne-200"
            >
              Explore from here
            </button>
          </div>
        </div>
      )}

      {/* Minimap */}
      {plan && showFull && (
        <div className="absolute bottom-3 left-3 z-20 hidden w-72 sm:block">
          <div className="border border-ivory-100/10 bg-navy-950/85 p-2 backdrop-blur-sm">
            <div className="mb-1 flex items-center justify-between">
              <p className="eyebrow text-[0.58rem] text-ivory-300">Deck plan</p>
              <button type="button" onClick={() => setMapOpen(true)} className="text-[0.6rem] font-semibold tracking-[0.14em] text-champagne-300 uppercase hover:text-champagne-200">
                Expand
              </button>
            </div>
            <InteractiveDeckPlan
              plan={plan}
              yachtName={def.name}
              deckId={deckId ?? undefined}
              compact
              tone="dark"
              showPrint={false}
              markerSource={() => (controller ? { deckId: controller.deckId, x: controller.player.x, z: controller.player.z, yaw: controller.yaw } : null)}
              className="[&_[role=tablist]]:hidden [&_ul]:hidden"
            />
          </div>
        </div>
      )}

      {/* Touch controls */}
      {touch && controller && showFull && !tour && (
        <div className="absolute bottom-6 left-4 z-20 sm:bottom-8">
          <Joystick input={controller.input} />
        </div>
      )}

      {/* Side panel */}
      <aside className="absolute top-36 right-3 bottom-24 z-20 flex w-[min(22rem,calc(100%-1.5rem))] flex-col sm:right-5">
        <div className="pointer-events-auto flex gap-1 self-end" role="tablist" aria-label="Walkthrough panels">
          {(
            [
              ['rooms', 'Rooms', <Compass key="i" className="size-3.5" aria-hidden />],
              ['controls', 'Onboard', <Lightbulb key="i" className="size-3.5" aria-hidden />],
              ['tour', 'Tour', <Route key="i" className="size-3.5" aria-hidden />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={panel === id}
              onClick={() => setPanel(panel === id ? null : id)}
              className={cn('inline-flex items-center gap-1.5 px-3 py-2 text-[0.62rem] font-semibold tracking-[0.14em] uppercase', panel === id ? 'bg-champagne-400 text-navy-950' : 'bg-navy-950/80 text-ivory-200')}
            >
              {icon}
              {label}
            </button>
          ))}
          <button type="button" onClick={() => setHelp(true)} className="bg-navy-950/80 px-2.5 text-ivory-200 hover:text-ivory-50" aria-label="Controls help">
            <HelpCircle className="size-4" aria-hidden />
          </button>
        </div>
        {panel && (
          <div className="pointer-events-auto mt-1 min-h-0 flex-1 overflow-y-auto border border-ivory-100/10 bg-navy-950/90 p-4 backdrop-blur-sm scrollbar-thin" role="tabpanel">
            {panel === 'rooms' && compiled && (
              <div className="space-y-5">
                {[...compiled.decks].reverse().map((d) => (
                  <div key={d.id}>
                    <p className="eyebrow mb-2 text-champagne-400">{d.name}</p>
                    <ul className="space-y-1">
                      {d.rooms.map((r) => (
                        <li key={r.id} className={cn('flex items-center justify-between gap-2 px-2 py-1.5 text-sm', r.id === roomId ? 'bg-navy-800 text-ivory-50' : 'text-ivory-200')}>
                          <span className="min-w-0 truncate">
                            {visited.includes(r.id) && <span className="mr-1.5 inline-block size-1.5 rounded-full bg-champagne-400 align-middle" aria-label="visited" />}
                            {r.name}
                          </span>
                          <span className="flex shrink-0 gap-1">
                            <button type="button" onClick={() => walkTo(d.id, r.id)} className="p-1.5 text-ivory-300 hover:text-champagne-300" aria-label={`Walk to ${r.name}`} title="Walk there">
                              <Footprints className="size-4" aria-hidden />
                            </button>
                            <button type="button" onClick={() => teleport(r.id)} className="p-1.5 text-ivory-300 hover:text-champagne-300" aria-label={`Teleport to ${r.name}`} title="Teleport">
                              <Square className="size-3.5" aria-hidden />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <button type="button" className="text-xs text-ivory-400 underline hover:text-ivory-200" onClick={() => resetProgress(slug)}>
                  Reset exploration progress
                </button>
              </div>
            )}
            {panel === 'controls' && (
              <div className="space-y-5">
                <p className="text-xs leading-relaxed text-ivory-400">Onboard systems in this showroom are simulations. They do not represent or control real marine systems.</p>
                <div>
                  <p className="eyebrow mb-2 text-champagne-400">{current?.room.name ?? 'This space'}</p>
                  {roomInteractables.length ? (
                    <ul className="space-y-1.5">
                      {roomInteractables.map((it) => (
                        <li key={it.id}>
                          <button
                            type="button"
                            onClick={() => {
                              performInteraction(it);
                              force((n) => n + 1);
                            }}
                            className="flex w-full items-center justify-between gap-3 border border-ivory-100/10 px-3 py-2 text-left text-sm text-ivory-100 hover:border-ivory-100/40"
                          >
                            <span className="min-w-0 truncate">{it.label}</span>
                            <span className="shrink-0 text-[0.62rem] font-semibold tracking-[0.12em] text-champagne-300 uppercase">{verb(it)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ivory-300">No controls in this space.</p>
                  )}
                </div>
                {exteriorFeatures.length > 0 && (
                  <div>
                    <p className="eyebrow mb-2 text-champagne-400">Exterior features</p>
                    <ul className="space-y-1.5">
                      {exteriorFeatures.map((it) => (
                        <li key={it.id}>
                          <button
                            type="button"
                            onClick={() => {
                              performInteraction(it);
                              force((n) => n + 1);
                            }}
                            className="flex w-full items-center justify-between gap-3 border border-ivory-100/10 px-3 py-2 text-left text-sm text-ivory-100 hover:border-ivory-100/40"
                          >
                            <span className="min-w-0 truncate">{it.label}</span>
                            <span className="shrink-0 text-[0.62rem] font-semibold tracking-[0.12em] text-champagne-300 uppercase">{verb(it)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Slider label="Ambient lighting" min={0} max={1.5} value={interactions.ambient} onChange={interactions.setAmbient} format={(v) => `${Math.round(v * 100)}%`} />
                <Toggle label="Night illumination" description="Deck, underwater and accent lighting." checked={interactions.night} onChange={interactions.setNight} />
                <Toggle label="Stable deck" description="Removes wave motion to reduce motion sickness." checked={settings.stableDeck} onChange={settings.setStableDeck} />
                <Toggle label="Tap to navigate" description="Tap or click a floor location to walk there." checked={tapMode} onChange={setTapMode} />
                <Toggle label="Sound" description="Off by default." checked={settings.audio} onChange={settings.setAudio} />
                <Slider label="Look sensitivity" min={0.3} max={2.5} step={0.05} value={settings.lookSensitivity} onChange={settings.setLookSensitivity} format={(v) => `${v.toFixed(2)}×`} />
              </div>
            )}
            {panel === 'tour' && (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-ivory-200">Sit back while the camera walks you through the yacht, chapter by chapter. Move or look at any time to take over.</p>
                <div className="grid gap-2">
                  <button
                    type="button"
                    className={buttonClass('primary', 'sm')}
                    onClick={() => {
                      controller?.startTour('highlights');
                      useWalkthrough.getState().setMode('tour');
                    }}
                  >
                    <Play className="size-3.5" aria-hidden /> Highlights tour
                  </button>
                  <button
                    type="button"
                    className={buttonClass('secondary', 'sm')}
                    onClick={() => {
                      controller?.startTour('complete');
                      useWalkthrough.getState().setMode('tour');
                    }}
                  >
                    <Route className="size-3.5" aria-hidden /> Complete tour
                  </button>
                </div>
                <Toggle label="Captions" checked={settings.captions} onChange={settings.setCaptions} />
                {tour && (
                  <ol className="space-y-1 text-sm">
                    {tour.chapters.map((c, i) => (
                      <li key={c.id}>
                        <button type="button" onClick={() => controller?.gotoChapter(i)} className={cn('w-full px-2 py-1.5 text-left', i === tour.index ? 'bg-navy-800 text-ivory-50' : 'text-ivory-300 hover:text-ivory-100')}>
                          {i + 1}. {c.title}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Mobile quick actions */}
      {touch && showFull && (
        <div className="absolute right-4 bottom-8 z-20 flex flex-col gap-2 sm:hidden">
          <button type="button" onClick={() => setMapOpen(true)} className="grid size-12 place-items-center rounded-full border border-ivory-100/30 bg-navy-950/70 text-ivory-50" aria-label="Open deck plan">
            <MapIcon className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => controller?.input.toggleRun()}
            className="grid size-12 place-items-center rounded-full border border-ivory-100/30 bg-navy-950/70 text-[0.6rem] font-bold text-ivory-50"
            aria-label="Toggle running"
          >
            RUN
          </button>
          <button type="button" onClick={() => setTapMode((v) => !v)} aria-pressed={tapMode} className={cn('grid size-12 place-items-center rounded-full border text-ivory-50', tapMode ? 'border-champagne-400 bg-champagne-400/80 text-navy-950' : 'border-ivory-100/30 bg-navy-950/70')} aria-label="Tap to navigate">
            <Footprints className="size-5" aria-hidden />
          </button>
        </div>
      )}

      {/* Expanded deck plan */}
      <Dialog open={mapOpen} onClose={() => setMapOpen(false)} title={`${def.name} deck plans`} description="Select a room to walk there or teleport." tone="light" size="lg">
        {plan && (
          <InteractiveDeckPlan
            plan={plan}
            yachtName={def.name}
            initialRoom={roomId}
            showPrint={false}
            markerSource={() => (controller ? { deckId: controller.deckId, x: controller.player.x, z: controller.player.z, yaw: controller.yaw } : null)}
            renderRoomActions={(room, d) => (
              <>
                <button
                  type="button"
                  className={buttonClass('light', 'sm')}
                  onClick={() => {
                    walkTo(d.id, room.id);
                    setMapOpen(false);
                  }}
                >
                  <Footprints className="size-3.5" aria-hidden /> Walk here
                </button>
                <button
                  type="button"
                  className={buttonClass('outline-dark', 'sm')}
                  onClick={() => {
                    teleport(room.id);
                    setMapOpen(false);
                  }}
                >
                  Teleport
                </button>
              </>
            )}
          />
        )}
      </Dialog>

      {/* Simulated console readout */}
      {inspecting && <ConsoleReadout onClose={() => { useInteractions.getState().toggle(inspecting, false); useInteractions.getState().setInspecting(null); }} />}

      <Dialog open={help} onClose={() => setHelp(false)} title="Walkthrough controls">
        <div className="grid gap-6 text-sm sm:grid-cols-2">
          <div>
            <p className="eyebrow mb-2 text-champagne-400">Keyboard &amp; mouse</p>
            <ul className="space-y-1.5 text-ivory-200">
              <li>W A S D or arrow keys — move</li>
              <li>Shift — move faster</li>
              <li>Mouse (after clicking the view) — look</li>
              <li>Drag — look without pointer lock</li>
              <li>E — interact</li>
              <li>Esc — release the mouse pointer</li>
            </ul>
          </div>
          <div>
            <p className="eyebrow mb-2 text-champagne-400">Touch</p>
            <ul className="space-y-1.5 text-ivory-200">
              <li>Left joystick — move</li>
              <li>Swipe on the right — look</li>
              <li>Prompt button — interact</li>
              <li>Footprints — tap a floor to walk there</li>
              <li>Map — deck plan with teleport</li>
            </ul>
          </div>
          <p className="text-ivory-300 sm:col-span-2">
            Prefer not to use pointer controls? Use the Rooms panel, the deck plan or the guided tour. Visit the{' '}
            <Link className="underline" href={`/deck-plans/${slug}/`}>
              2D deck plans
            </Link>{' '}
            for a fully static alternative.
          </p>
          <div className="sm:col-span-2">
            <Toggle label="Invert vertical look" checked={settings.invertY} onChange={settings.setInvertY} />
          </div>
        </div>
      </Dialog>
      <span className="sr-only" aria-live="polite">
        {focus ? `${verb(focus)}: ${focus.label}. Press E.` : ''}
      </span>
      {interactions.night && <Moon className="sr-only" aria-hidden />}
    </div>
  );
}

function TourButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="grid size-9 place-items-center border border-ivory-100/20 text-ivory-100 hover:border-ivory-100/60 disabled:opacity-40">
      {children}
    </button>
  );
}

function ConsoleReadout({ onClose }: { onClose: () => void }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setT((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const heading = (214 + Math.sin(t / 7) * 3).toFixed(0);
  const depth = (42.6 + Math.sin(t / 5) * 1.4).toFixed(1);
  return (
    <div className="absolute top-1/2 left-1/2 z-30 w-[min(30rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 border border-sea-400/40 bg-navy-950/95 p-6 font-mono text-sea-200 shadow-2xl" role="dialog" aria-label="Simulated navigation console">
      <div className="flex items-start justify-between">
        <p className="text-xs tracking-[0.2em] text-sea-400 uppercase">Navigation console · Simulation</p>
        <button type="button" onClick={onClose} aria-label="Close console" className="text-sea-300 hover:text-sea-100">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-sea-400">Heading</dt>
          <dd className="text-2xl text-ivory-50">{heading}°</dd>
        </div>
        <div>
          <dt className="text-sea-400">Speed</dt>
          <dd className="text-2xl text-ivory-50">0.0 kn</dd>
        </div>
        <div>
          <dt className="text-sea-400">Depth</dt>
          <dd className="text-2xl text-ivory-50">{depth} m</dd>
        </div>
        <div>
          <dt className="text-sea-400">Mode</dt>
          <dd className="text-2xl text-ivory-50">At anchor</dd>
        </div>
      </dl>
      <p className="mt-5 border-t border-sea-400/20 pt-3 text-xs leading-relaxed text-sea-300">
        Demonstration display. These values are generated for entertainment and do not represent, connect to or control any real marine navigation system.
      </p>
    </div>
  );
}
