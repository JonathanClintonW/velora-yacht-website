'use client';
/**
 * Interactive architectural deck plan: deck selector, zoom and pan (wheel,
 * drag, pinch, buttons, keyboard), accessible room hotspots, room details,
 * visitor location with walking direction, and printing.
 */
import { Minus, Plus, Printer, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PlanDeck, PlanModel, PlanRoom } from '@/engine/interiors/deckPlan';
import { cn } from '@/utils/cn';
import DeckPlanSvg, { planViewBox } from './DeckPlanSvg';

export interface VisitorMarker {
  deckId: string;
  x: number;
  z: number;
  yaw: number;
}

export interface InteractiveDeckPlanProps {
  plan: PlanModel;
  yachtName: string;
  deckId?: string;
  onDeckChange?: (deckId: string) => void;
  /** Live marker source (read every animation frame, no React re-render). */
  markerSource?: () => VisitorMarker | null;
  /** Static marker (e.g. last saved walkthrough position). */
  marker?: VisitorMarker | null;
  markerLabel?: string;
  renderRoomActions?: (room: PlanRoom, deck: PlanDeck) => ReactNode;
  compact?: boolean;
  tone?: 'light' | 'dark';
  className?: string;
  showPrint?: boolean;
  initialRoom?: string | null;
}

export default function InteractiveDeckPlan({
  plan,
  yachtName,
  deckId,
  onDeckChange,
  markerSource,
  marker,
  markerLabel = 'Your position',
  renderRoomActions,
  compact = false,
  tone = 'light',
  className,
  showPrint = true,
  initialRoom = null,
}: InteractiveDeckPlanProps) {
  const defaultDeck = useMemo(() => {
    const withSalon = plan.decks.find((d) => d.rooms.some((r) => r.kind === 'salon'));
    return (withSalon ?? plan.decks[0]!).id;
  }, [plan]);
  const [internalDeck, setInternalDeck] = useState(() => {
    if (initialRoom) return plan.decks.find((d) => d.rooms.some((r) => r.id === initialRoom))?.id ?? defaultDeck;
    return defaultDeck;
  });
  const activeDeckId = deckId ?? internalDeck;
  const deck = plan.decks.find((d) => d.id === activeDeckId) ?? plan.decks[0]!;
  const [selected, setSelected] = useState<string | null>(initialRoom);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const viewport = useRef<HTMLDivElement>(null);
  const markerRef = useRef<SVGGElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const vb = planViewBox(plan.bounds, 1.4);

  const setDeck = useCallback(
    (id: string) => {
      setInternalDeck(id);
      onDeckChange?.(id);
      setSelected(null);
    },
    [onDeckChange],
  );

  const zoom = useCallback((factor: number, cx = 0.5, cy = 0.5) => {
    setView((v) => {
      const scale = Math.min(6, Math.max(1, v.scale * factor));
      const el = viewport.current;
      if (!el) return { ...v, scale };
      const w = el.clientWidth;
      const h = el.clientHeight;
      // Keep the point under the cursor fixed.
      const px = cx * w;
      const py = cy * h;
      const k = scale / v.scale;
      return clampView({ scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, w, h);
    });
  }, []);

  const reset = useCallback(() => setView({ scale: 1, x: 0, y: 0 }), []);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom]);

  // Live marker animation.
  useEffect(() => {
    if (!markerSource) return;
    let raf = 0;
    const tick = () => {
      const m = markerSource();
      const g = markerRef.current;
      if (g) {
        if (m && m.deckId === deck.id) {
          g.style.display = '';
          g.setAttribute('transform', `translate(${m.x} ${m.z}) rotate(${(m.yaw * 180) / Math.PI})`);
        } else g.style.display = 'none';
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [markerSource, deck.id]);

  const room = selected ? deck.rooms.find((r) => r.id === selected) ?? null : null;
  const span = plan.bounds[1] - plan.bounds[0];
  const markerSize = Math.max(0.7, span / 55);
  const staticMarker = marker && marker.deckId === deck.id ? marker : null;

  return (
    <div className={cn('flex flex-col', className)}>
      {plan.decks.length > 1 && (
        <div role="tablist" aria-label={`${yachtName} decks`} className="flex flex-wrap gap-1">
          {[...plan.decks].reverse().map((d) => (
            <button
              key={d.id}
              role="tab"
              type="button"
              aria-selected={d.id === deck.id}
              onClick={() => setDeck(d.id)}
              className={cn(
                'px-3 py-2 text-[0.64rem] font-semibold tracking-[0.14em] uppercase transition-colors',
                d.id === deck.id
                  ? tone === 'light'
                    ? 'bg-navy-900 text-ivory-50'
                    : 'bg-champagne-400 text-navy-950'
                  : tone === 'light'
                    ? 'border border-navy-900/15 text-navy-800 hover:border-navy-900/50'
                    : 'border border-ivory-100/15 text-ivory-200 hover:border-ivory-100/50',
              )}
            >
              {compact ? d.short : d.name}
            </button>
          ))}
        </div>
      )}
      <div className={cn('relative mt-3 overflow-hidden border', tone === 'light' ? 'border-navy-900/10 bg-ivory-50' : 'border-ivory-100/10 bg-ivory-50')}>
        <div
          ref={viewport}
          className="relative aspect-[2.6/1] w-full cursor-grab touch-none select-none active:cursor-grabbing"
          tabIndex={0}
          role="application"
          aria-label={`${deck.name} plan of the ${yachtName}. Use plus and minus to zoom, arrow keys to pan, and the room list to select rooms.`}
          onKeyDown={(e) => {
            const step = 40;
            if (e.key === '+' || e.key === '=') zoom(1.2);
            else if (e.key === '-') zoom(1 / 1.2);
            else if (e.key === '0') reset();
            else if (e.key.startsWith('Arrow')) {
              e.preventDefault();
              setView((v) => {
                const el = viewport.current!;
                const dx = e.key === 'ArrowLeft' ? step : e.key === 'ArrowRight' ? -step : 0;
                const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
                return clampView({ ...v, x: v.x + dx, y: v.y + dy }, el.clientWidth, el.clientHeight);
              });
            }
          }}
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture?.(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.current.size === 2) {
              const [a, b] = [...pointers.current.values()];
              pinch.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y), scale: view.scale };
            }
          }}
          onPointerMove={(e) => {
            const prev = pointers.current.get(e.pointerId);
            if (!prev) return;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const el = viewport.current!;
            if (pointers.current.size === 2 && pinch.current) {
              const [a, b] = [...pointers.current.values()];
              const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
              const target = Math.min(6, Math.max(1, (pinch.current.scale * dist) / pinch.current.dist));
              zoom(target / view.scale);
              return;
            }
            const dx = e.clientX - prev.x;
            const dy = e.clientY - prev.y;
            if (view.scale > 1) setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }, el.clientWidth, el.clientHeight));
          }}
          onPointerUp={(e) => {
            pointers.current.delete(e.pointerId);
            if (pointers.current.size < 2) pinch.current = null;
          }}
          onClick={(e) => {
            const id = (e.target as Element).closest('[data-room-id]')?.getAttribute('data-room-id');
            if (id) setSelected(id);
          }}
        >
          <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
            <DeckPlanSvg deck={deck} bounds={plan.bounds} highlightRoom={selected} className="absolute inset-0 h-full w-full" title={`${yachtName} — ${deck.name}`} showLabels={!compact} />
            <svg viewBox={vb.join(' ')} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
              {staticMarker && (
                <g transform={`translate(${staticMarker.x} ${staticMarker.z}) rotate(${(staticMarker.yaw * 180) / Math.PI})`} opacity={0.75}>
                  <circle r={markerSize * 0.45} fill="#c2a063" stroke="#0c1c2b" strokeWidth={markerSize * 0.08} />
                </g>
              )}
              {markerSource && (
                <g ref={markerRef} style={{ display: 'none' }}>
                  <path d={`M ${markerSize * 1.4} 0 L ${-markerSize * 0.2} ${-markerSize * 0.75} L ${-markerSize * 0.2} ${markerSize * 0.75} Z`} fill="#c2a063" opacity={0.45} />
                  <circle r={markerSize * 0.42} fill="#c2a063" stroke="#0c1c2b" strokeWidth={markerSize * 0.1} />
                </g>
              )}
            </svg>
          </div>
        </div>
        <div className="absolute top-2 right-2 flex flex-col gap-1 print-hidden">
          <PlanButton label="Zoom in" onClick={() => zoom(1.3)}>
            <Plus className="size-4" aria-hidden />
          </PlanButton>
          <PlanButton label="Zoom out" onClick={() => zoom(1 / 1.3)}>
            <Minus className="size-4" aria-hidden />
          </PlanButton>
          <PlanButton label="Reset view" onClick={reset}>
            <RotateCcw className="size-4" aria-hidden />
          </PlanButton>
          {showPrint && (
            <PlanButton label="Print deck plans" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden />
            </PlanButton>
          )}
        </div>
        {(staticMarker || markerSource) && (
          <p className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5 bg-ivory-50/90 px-2 py-1 text-[0.62rem] font-semibold tracking-[0.12em] text-navy-800 uppercase">
            <span className="inline-block size-2.5 rounded-full bg-champagne-500" aria-hidden /> {markerLabel}
          </p>
        )}
      </div>

      {/* Accessible room list doubles as hotspot navigation. */}
      <div className={cn('mt-4 grid gap-4', !compact && 'lg:grid-cols-[1fr_1.1fr]')}>
        <ul className="flex flex-wrap gap-1.5" aria-label={`Rooms on the ${deck.name}`}>
          {deck.rooms.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                aria-pressed={selected === r.id}
                onClick={() => setSelected(selected === r.id ? null : r.id)}
                className={cn(
                  'px-2.5 py-1.5 text-xs transition-colors',
                  selected === r.id
                    ? 'bg-champagne-400 text-navy-950'
                    : tone === 'light'
                      ? 'border border-navy-900/15 text-navy-800 hover:border-navy-900/40'
                      : 'border border-ivory-100/15 text-ivory-200 hover:border-ivory-100/40',
                )}
              >
                {r.name}
              </button>
            </li>
          ))}
        </ul>
        {room && (
          <div className={cn('border p-4', tone === 'light' ? 'border-navy-900/10 bg-white' : 'border-ivory-100/10 bg-navy-900')} aria-live="polite">
            <p className={cn('eyebrow', tone === 'light' ? 'text-champagne-700' : 'text-champagne-400')}>
              {deck.name} · {room.area.toFixed(0)} m² · {room.enclosed ? 'Interior' : 'Exterior'}
            </p>
            <p className="mt-1 font-display text-2xl">{room.name}</p>
            <p className={cn('mt-2 text-sm leading-relaxed', tone === 'light' ? 'text-navy-700' : 'text-ivory-200')}>{room.description}</p>
            {room.features.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {room.features.map((f) => (
                  <li key={f} className={cn('px-2 py-1 text-[0.65rem] font-semibold tracking-[0.1em] uppercase', tone === 'light' ? 'bg-ivory-200 text-navy-800' : 'bg-navy-700 text-ivory-100')}>
                    {f}
                  </li>
                ))}
              </ul>
            )}
            {renderRoomActions && <div className="mt-4 flex flex-wrap gap-2">{renderRoomActions(room, deck)}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

function clampView(v: { scale: number; x: number; y: number }, w: number, h: number) {
  const minX = w - w * v.scale;
  const minY = h - h * v.scale;
  return { scale: v.scale, x: Math.min(0, Math.max(minX, v.x)), y: Math.min(0, Math.max(minY, v.y)) };
}

function PlanButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid size-8 place-items-center bg-navy-900/85 text-ivory-50 hover:bg-navy-700">
      {children}
    </button>
  );
}

