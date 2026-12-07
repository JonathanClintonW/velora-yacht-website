'use client';
/**
 * Real-time yacht configurator. Material changes update shared GPU materials
 * in place; the configuration is mirrored into the URL for sharing and can be
 * saved locally, undone/redone and exported as a summary.
 */
import { Bookmark, Download, FileJson, Link2, Redo2, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Controls';
import { YACHTS } from '@/data/yachts';
import type { CameraPresetId } from '@/engine/controls/cameraPresets';
import { DESIGN_COLLECTIONS } from '@/engine/materials/collections';
import { SLOT_DEFINITIONS, YACHT_NAME_MAX, type MaterialSlot } from '@/engine/materials/palette';
import { useYachtParam } from '@/hooks/useYachtParam';
import { defaultConfiguration, useConfigurator } from '@/stores/configurator';
import { useScene } from '@/stores/scene';
import { useSettings } from '@/stores/settings';
import { configurationFromSearch, configurationToSearch } from '@/utils/configCodec';
import { cn } from '@/utils/cn';
import { configurationSummaryHtml, downloadText, shareLink } from '@/utils/exportSummary';
import ExperienceLoader from './ExperienceLoader';
import LiteGate from './LiteGate';
import YachtSwitcher from './YachtSwitcher';
import type { ShowroomApi } from '@/components/three/scenes/ShowroomScene';

const ShowroomScene = dynamic(() => import('@/components/three/scenes/ShowroomScene'), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-navy-950" aria-hidden />,
});

type Tab = 'collections' | 'exterior' | 'interior' | 'saved';

export default function ConfiguratorExperience() {
  const [slug, setSlug] = useYachtParam('g60');
  const def = YACHTS[slug];
  const params = useSearchParams();
  const pathname = usePathname();
  const experience = useSettings((s) => s.experience);
  const [forceFull, setForceFull] = useState(false);
  const store = useConfigurator();
  const compiled = useScene((s) => s.compiled);
  const [tab, setTab] = useState<Tab>('collections');
  const [envMode, setEnvMode] = useState<'ocean' | 'studio'>('studio');
  const [cutawayDeck, setCutawayDeck] = useState<string | null>(null);
  const [preset, setPreset] = useState<{ id: CameraPresetId; nonce: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saveLabel, setSaveLabel] = useState('');
  const api = useRef<ShowroomApi | null>(null);
  const loadedFor = useRef<string | null>(null);

  // Load from the URL (shared links) or the draft for this yacht.
  useEffect(() => {
    const key = `${slug}:${params.get('c') ?? ''}:${params.get('n') ?? ''}`;
    if (loadedFor.current === key) return;
    const fromUrl = params.get('c') ? configurationFromSearch(params, defaultConfiguration(slug)) : undefined;
    if (loadedFor.current?.split(':')[0] === slug && !fromUrl) return;
    loadedFor.current = key;
    useConfigurator.getState().load(slug, fromUrl);
  }, [slug, params]);

  // Mirror the configuration into the URL without navigation.
  const storeSlug = store.slug;
  const currentConfig = store.current;
  useEffect(() => {
    if (storeSlug !== slug) return;
    const search = configurationToSearch(slug, currentConfig);
    const next = `${pathname}?${search}`;
    if (`${window.location.pathname}${window.location.search}` !== next) {
      window.history.replaceState(null, '', next);
      loadedFor.current = `${slug}:${new URLSearchParams(search).get('c') ?? ''}:${currentConfig.name}`;
    }
  }, [currentConfig, storeSlug, slug, pathname]);

  // Keyboard shortcuts for undo / redo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest('input, textarea')) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        useConfigurator.getState().undo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        useConfigurator.getState().redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(() => setMessage(null), 3500);
    return () => window.clearTimeout(id);
  }, [message]);

  const decks = compiled && compiled.slug === slug ? compiled.decks : [];
  // The interior tab previews materials in a cut-away of the selected deck.
  const viewMode: 'exterior' | 'interior' = tab === 'interior' && decks.length ? 'interior' : 'exterior';
  const activeCutaway = cutawayDeck ?? (decks.find((d) => d.rooms.some((r) => r.kind === 'salon')) ?? decks[0])?.id ?? null;

  const shareUrl = useCallback(() => `${window.location.origin}${pathname}?${configurationToSearch(slug, currentConfig)}`, [pathname, slug, currentConfig]);

  const onShare = async () => {
    const result = await shareLink(`${def.name} by VELORA`, shareUrl());
    setMessage(result === 'copied' ? 'Share link copied to the clipboard.' : result === 'shared' ? 'Shared.' : 'Copy the address bar to share this design.');
  };

  const onSave = async () => {
    let thumbnail: string | undefined;
    try {
      const blob = await api.current?.screenshot(0.5);
      if (blob) thumbnail = await resizeToDataUrl(blob, 320);
    } catch {
      thumbnail = undefined;
    }
    const entry = store.save(saveLabel || `${def.name}${store.current.name ? ` “${store.current.name}”` : ''}`, thumbnail);
    setSaveLabel('');
    setMessage(`Saved “${entry.label}” on this device.`);
  };

  const groups = useMemo(() => ({ exterior: SLOT_DEFINITIONS.filter((d) => d.group === 'exterior'), interior: SLOT_DEFINITIONS.filter((d) => d.group === 'interior') }), []);
  const showFull = experience !== 'lite' || forceFull;
  const current = store.slug === slug ? store.current : defaultConfiguration(slug);

  return (
    <div className="grid h-full w-full grid-rows-[minmax(0,1fr)_minmax(0,1.1fr)] bg-navy-950 lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-1">
      <div className="relative min-h-0">
        {showFull ? (
          <>
            <ShowroomScene
              slug={slug}
              materials={current.materials}
              name={current.name}
              envMode={envMode}
              viewMode={viewMode}
              cutawayDeck={activeCutaway}
              preset={preset}
              autorotate={false}
              showHotspots={false}
              showDimensions={false}
              activeHotspot={null}
              onHotspot={() => undefined}
              apiRef={api}
            />
            <ExperienceLoader label={def.name} />
          </>
        ) : (
          <LiteGate slug={slug} onLoad3D={() => setForceFull(true)} />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 p-3 sm:p-5">
          <div className="pointer-events-auto">
            <h1 className="font-display text-2xl text-ivory-50 sm:text-3xl">{def.name} · Configurator</h1>
            <YachtSwitcher className="mt-2" value={slug} onChange={(s) => setSlug(s, { c: null, n: null })} />
          </div>
        </div>
        {showFull && (
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3 sm:p-5">
            <div className="flex gap-1 bg-navy-950/80 p-1">
              {(['hero', 'stern', 'starboard', 'aerial'] as CameraPresetId[]).map((id) => (
                <button key={id} type="button" onClick={() => setPreset((p) => ({ id, nonce: (p?.nonce ?? 0) + 1 }))} className="px-3 py-2 text-[0.62rem] font-semibold tracking-[0.14em] text-ivory-200 uppercase hover:bg-navy-800">
                  {id === 'hero' ? 'Three-quarter' : id}
                </button>
              ))}
            </div>
            <Segmented
              label="Presentation"
              hideLabel
              size="sm"
              value={envMode}
              onChange={setEnvMode}
              options={[
                { value: 'studio', label: 'Studio' },
                { value: 'ocean', label: 'On the water' },
              ]}
            />
          </div>
        )}
      </div>

      <section aria-label="Configuration" className="flex min-h-0 flex-col border-t border-ivory-100/10 bg-navy-900 lg:border-t-0 lg:border-l">
        <div className="flex items-center justify-between gap-2 border-b border-ivory-100/10 px-4 py-3">
          <div className="flex gap-1">
            <IconButton label="Undo (Ctrl+Z)" onClick={store.undo} disabled={!store.past.length}>
              <Undo2 className="size-4" aria-hidden />
            </IconButton>
            <IconButton label="Redo (Ctrl+Shift+Z)" onClick={store.redo} disabled={!store.future.length}>
              <Redo2 className="size-4" aria-hidden />
            </IconButton>
            <IconButton label="Reset to the default design" onClick={store.reset}>
              <RotateCcw className="size-4" aria-hidden />
            </IconButton>
          </div>
          <div className="flex gap-1">
            <IconButton label="Copy share link" onClick={onShare}>
              <Link2 className="size-4" aria-hidden />
            </IconButton>
            <IconButton label="Download configuration summary" onClick={() => downloadText(configurationSummaryHtml(def, current, shareUrl()), `velora-${slug}-configuration.html`)}>
              <Download className="size-4" aria-hidden />
            </IconButton>
            <IconButton
              label="Download configuration as JSON"
              onClick={() => downloadText(JSON.stringify({ yacht: slug, ...current, share: shareUrl() }, null, 2), `velora-${slug}-configuration.json`, 'application/json')}
            >
              <FileJson className="size-4" aria-hidden />
            </IconButton>
          </div>
        </div>
        <div role="tablist" aria-label="Configuration sections" className="grid grid-cols-4 border-b border-ivory-100/10">
          {(['collections', 'exterior', 'interior', 'saved'] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn('px-2 py-3 text-[0.62rem] font-semibold tracking-[0.14em] uppercase', tab === t ? 'border-b-2 border-champagne-400 text-champagne-200' : 'text-ivory-300 hover:text-ivory-100')}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 scrollbar-thin sm:p-5" role="tabpanel">
          {tab === 'collections' && (
            <ul className="space-y-2">
              {DESIGN_COLLECTIONS.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-pressed={store.collectionId === c.id}
                    onClick={() => store.applyCollection(c.id)}
                    className={cn('w-full border p-4 text-left transition-colors', store.collectionId === c.id ? 'border-champagne-400 bg-navy-800' : 'border-ivory-100/10 hover:border-ivory-100/40')}
                  >
                    <span className="flex gap-1" aria-hidden>
                      {(['hullColor', 'superstructure', 'deck', 'walls', 'marble', 'ambient'] as MaterialSlot[]).map((s) => (
                        <span key={s} className="size-5 border border-black/20" style={{ background: SLOT_DEFINITIONS.find((d) => d.slot === s)!.options.find((o) => o.id === c.materials[s])?.swatch }} />
                      ))}
                    </span>
                    <span className="mt-3 block font-display text-xl text-ivory-50">{c.name}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-ivory-300">{c.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(tab === 'exterior' || tab === 'interior') && (
            <div className="space-y-6">
              {tab === 'exterior' && (
                <div>
                  <label htmlFor="yacht-name" className="eyebrow mb-2 block text-ivory-300">
                    Name on the transom
                  </label>
                  <input
                    id="yacht-name"
                    value={current.name}
                    maxLength={YACHT_NAME_MAX}
                    onChange={(e) => store.setName(e.target.value)}
                    placeholder={def.name.toUpperCase()}
                    className="w-full border border-ivory-100/20 bg-navy-950 px-3 py-2.5 font-display text-lg tracking-[0.2em] text-ivory-50 uppercase placeholder:text-ivory-400"
                    autoComplete="off"
                  />
                  <p className="mt-1 text-[0.7rem] text-ivory-400">Letters, numbers and simple punctuation · up to {YACHT_NAME_MAX} characters.</p>
                </div>
              )}
              {tab === 'interior' && decks.length > 0 && (
                <Segmented label="Preview deck (cut-away)" size="sm" value={activeCutaway ?? decks[0]!.id} onChange={setCutawayDeck} options={decks.map((d) => ({ value: d.id, label: d.short }))} />
              )}
              {groups[tab].map((slotDef) => (
                <fieldset key={slotDef.slot}>
                  <legend className="eyebrow mb-2 text-ivory-300">
                    {slotDef.label} · <span className="text-champagne-300 normal-case tracking-normal">{slotDef.options.find((o) => o.id === current.materials[slotDef.slot])?.label}</span>
                  </legend>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={slotDef.label}>
                    {slotDef.options.map((o) => {
                      const active = current.materials[slotDef.slot] === o.id;
                      return (
                        <button
                          key={o.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={o.label}
                          title={o.label}
                          onClick={() => store.setMaterial(slotDef.slot, o.id)}
                          className={cn('relative size-10 border-2 transition-transform hover:scale-105', active ? 'border-champagne-300' : 'border-transparent')}
                        >
                          <span className="absolute inset-0.5" style={{ background: swatchBackground(o.swatch, o.texture, o.accent) }} />
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          )}
          {tab === 'saved' && (
            <div className="space-y-5">
              <div className="flex gap-2">
                <label htmlFor="save-label" className="sr-only">
                  Design name
                </label>
                <input
                  id="save-label"
                  value={saveLabel}
                  onChange={(e) => setSaveLabel(e.target.value)}
                  placeholder="Name this design"
                  className="min-w-0 flex-1 border border-ivory-100/20 bg-navy-950 px-3 py-2 text-sm text-ivory-50 placeholder:text-ivory-400"
                />
                <button type="button" onClick={onSave} className={buttonClass('primary', 'sm')}>
                  <Bookmark className="size-3.5" aria-hidden /> Save
                </button>
              </div>
              <p className="text-xs text-ivory-400">Designs are stored in this browser only (no account, no server).</p>
              <ul className="space-y-2">
                {store.saved.length === 0 && <li className="text-sm text-ivory-300">No saved designs yet.</li>}
                {store.saved.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 border border-ivory-100/10 p-2">
                    {s.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.thumbnail} alt="" width={80} height={45} className="h-[45px] w-20 shrink-0 object-cover" />
                    ) : (
                      <span className="h-[45px] w-20 shrink-0 bg-navy-800" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ivory-50">{s.label}</span>
                      <span className="block text-[0.68rem] text-ivory-400">
                        {YACHTS[s.slug].name} · {new Date(s.createdAt).toLocaleDateString('en-GB')}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="px-2 py-1 text-[0.62rem] font-semibold tracking-[0.12em] text-champagne-300 uppercase hover:text-champagne-200"
                      onClick={() => {
                        if (s.slug !== slug) setSlug(s.slug, { c: null, n: null });
                        loadedFor.current = `${s.slug}:loaded`;
                        useConfigurator.getState().load(s.slug, s.config);
                        setMessage(`Loaded “${s.label}”.`);
                      }}
                    >
                      Load
                    </button>
                    <button type="button" className="p-1.5 text-ivory-400 hover:text-ivory-100" aria-label={`Delete ${s.label}`} onClick={() => store.removeSaved(s.id)}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <p role="status" aria-live="polite" className="min-h-10 border-t border-ivory-100/10 px-4 py-2.5 text-xs text-champagne-200">
          {message}
        </p>
      </section>
    </div>
  );
}

function swatchBackground(color: string, texture?: string, accent?: string): string {
  if (texture === 'deck-planks') return `repeating-linear-gradient(0deg, ${color} 0 6px, ${accent ?? '#222'} 6px 7px)`;
  if (texture === 'floor-planks' || texture === 'grain') return `repeating-linear-gradient(90deg, ${color} 0 9px, color-mix(in srgb, ${color} 82%, black) 9px 10px)`;
  if (texture === 'marble') return `linear-gradient(135deg, ${color} 40%, ${accent ?? '#999'} 44%, ${color} 48%, ${color} 70%, ${accent ?? '#999'} 72%, ${color} 75%)`;
  return color;
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled} className="grid size-9 place-items-center border border-ivory-100/15 text-ivory-100 hover:border-ivory-100/50 disabled:opacity-35">
      {children}
    </button>
  );
}

async function resizeToDataUrl(blob: Blob, width: number): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((bitmap.height / bitmap.width) * width);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.72);
}
