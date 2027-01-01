/**
 * Side elevation drawn from the compiled yacht (hull curves, decks,
 * superstructure, glazing, mast). Server-renderable, zero client JavaScript.
 * Used for static previews, the lightweight experience and scale comparisons.
 */
import type { Vec2 } from '@/types/spatial';
import type { CompiledYacht } from '@/engine/interiors/types';

export interface YachtProfileSvgProps {
  yacht: CompiledYacht;
  tone?: 'light' | 'dark';
  /** Fixed horizontal extent in metres (for scale comparisons). */
  scaleLength?: number;
  className?: string;
  title: string;
  showWater?: boolean;
  /** Anchor all profiles at the same stern position when comparing scale. */
  align?: 'center' | 'stern';
  /**
   * With `scaleLength`: crop the drawing's height to this yacht instead of a
   * fixed band. The width still follows `scaleLength`, so drawings rendered at
   * the same width keep a shared scale, but small yachts no longer sit in a
   * tall empty frame.
   */
  fitHeight?: boolean;
}

const TONES = {
  light: { hull: '#0f2236', hullStroke: '#0c1c2b', super: '#f7f5f0', superStroke: '#36597a', glass: '#1a2a3a', deck: '#a9744a', water: '#5d8f8b', line: '#7c848c', mast: '#36597a', antifoul: '#18283a' },
  dark: { hull: '#e9e4d8', hullStroke: '#c4b79c', super: '#16283a', superStroke: '#d4ba83', glass: '#0a141e', deck: '#a9744a', water: '#7eaba7', line: '#5a7a98', mast: '#d4ba83', antifoul: '#5a7a98' },
};

const path = (pts: readonly Vec2[], close = true) =>
  pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(3)} ${(-p[1]).toFixed(3)}`).join(' ') + (close ? ' Z' : '');

export default function YachtProfileSvg({ yacht, tone = 'light', scaleLength, className, title, showWater = true, align = 'center', fitHeight = false }: YachtProfileSvgProps) {
  const c = TONES[tone];
  const hull = yacht.hull;
  const prof = hull.profile(72);
  const [x0, x1, yMin, yMax] = yacht.bounds;
  const outline: Vec2[] = [...prof.sheer, ...[...prof.stem].reverse(), ...[...prof.keel].reverse(), ...prof.transom];
  const span = scaleLength ?? x1 - x0 + 4;
  const left = align === 'stern' ? x0 - 2 : (x0 + x1) / 2 - span / 2;
  const top = -(yMax + 2.5);
  const height = yMax - yMin + 4.5;
  // Height shown is constant relative to the span so comparisons share scale,
  // unless the drawing is cropped to the yacht (same scale, tighter frame).
  const fit = Boolean(scaleLength) && fitHeight;
  const vbHeight = fit ? yMax - yMin + 2.5 : scaleLength ? Math.max(height, scaleLength * 0.32) : height;
  const vbTop = fit ? -(yMax + 1.2) : scaleLength ? -(vbHeight - (yMin < 0 ? -yMin + 1.5 : 1.5)) : top;

  const blocks: { x: number; y: number; w: number; h: number; enclosed: boolean }[] = [];
  const bands: { x: number; y: number; w: number; h: number }[] = [];
  for (const deck of yacht.decks) {
    if (deck.def.outline.kind === 'slab') {
      const [dx0, dx1] = deck.bounds;
      blocks.push({ x: dx0, y: deck.floorY - 0.28, w: dx1 - dx0, h: 0.28, enclosed: false });
    }
    for (const room of deck.rooms) {
      if (!room.enclosed || deck.def.outline.kind === 'hull' && room.ceilingY < hull.sheerAtX((room.bounds[0] + room.bounds[1]) / 2) - 0.2) continue;
      const [rx0, rx1] = room.bounds;
      blocks.push({ x: rx0, y: room.floorY, w: rx1 - rx0, h: room.ceilingY - room.floorY, enclosed: true });
      if (room.glazing !== 'none') {
        const sill = room.glazing === 'panoramic' ? 0.25 : room.glazing === 'windshield' ? 0.95 : 0.85;
        const head = room.glazing === 'panoramic' ? room.ceilingY - room.floorY - 0.25 : room.ceilingY - room.floorY - 0.3;
        bands.push({ x: rx0 + 0.15, y: room.floorY + sill, w: Math.max(0.1, rx1 - rx0 - 0.3), h: Math.max(0.2, head - sill) });
      }
    }
  }
  const masts = yacht.decks.flatMap((d) => d.features.filter((f) => f.kind === 'mast').map((f) => ({ x: f.at[0], y: d.floorY, h: f.height })));
  const stripe = yacht.hullWindows.filter((w) => w.side === 'starboard');

  return (
    <svg viewBox={`${left} ${vbTop} ${span} ${vbHeight}`} className={className} role="img" aria-label={title} preserveAspectRatio="xMidYMid meet">
      <title>{title}</title>
      {showWater && <line x1={left} x2={left + span} y1={0} y2={0} stroke={c.water} strokeWidth={span / 900} strokeDasharray={`${span / 160} ${span / 240}`} />}
      {blocks
        .filter((b) => !b.enclosed)
        .map((b, i) => (
          <rect key={`s${i}`} x={b.x} y={-(b.y + b.h)} width={b.w} height={b.h} fill={c.super} stroke={c.superStroke} strokeWidth={span / 1600} />
        ))}
      {blocks
        .filter((b) => b.enclosed)
        .map((b, i) => (
          <rect key={`e${i}`} x={b.x} y={-(b.y + b.h)} width={b.w} height={b.h} fill={c.super} stroke={c.superStroke} strokeWidth={span / 1600} />
        ))}
      {bands.map((b, i) => (
        <rect key={`g${i}`} x={b.x} y={-(b.y + b.h)} width={b.w} height={b.h} fill={c.glass} />
      ))}
      {masts.map((m, i) => (
        <g key={`m${i}`}>
          <line x1={m.x} x2={m.x} y1={-m.y} y2={-(m.y + m.h)} stroke={c.mast} strokeWidth={span / 400} />
          <circle cx={m.x - 0.4} cy={-(m.y + m.h + 0.3)} r={0.32} fill={c.super} stroke={c.superStroke} strokeWidth={span / 1600} />
        </g>
      ))}
      <path d={path(outline)} fill={c.hull} stroke={c.hullStroke} strokeWidth={span / 1400} strokeLinejoin="round" />
      <clipPath id={`below-${yacht.slug}-${tone}`}>
        <rect x={left} y={0} width={span} height={20} />
      </clipPath>
      <path d={path(outline)} fill={c.antifoul} clipPath={`url(#below-${yacht.slug}-${tone})`} opacity={0.9} />
      {stripe.map((w, i) => (
        <rect key={`h${i}`} x={w.x0} y={-w.y1} width={w.x1 - w.x0} height={w.y1 - w.y0} fill={c.glass} opacity={0.9} rx={0.1} />
      ))}
    </svg>
  );
}
