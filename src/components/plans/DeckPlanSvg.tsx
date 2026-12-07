/**
 * Architectural deck plan rendered as SVG from the shared spatial model.
 *
 * Pure presentational component (no hooks, no handlers) so it renders on the
 * server for static pages and inside interactive client viewers alike.
 * Rooms carry `data-room-id` attributes for event delegation.
 */
import type { ExteriorFeature, PlanRect, Vec2 } from '@/types/spatial';
import type { PlanDeck, PlanFurniture, PlanStair } from '@/engine/interiors/deckPlan';

export interface DeckPlanSvgProps {
  deck: PlanDeck;
  bounds: PlanRect;
  title?: string;
  highlightRoom?: string | null;
  showFurniture?: boolean;
  showLabels?: boolean;
  /** Compact previews omit labels, dimension bar and fine detail. */
  compact?: boolean;
  className?: string;
  idPrefix?: string;
}

const C = {
  paper: '#fcfaf5',
  hull: '#f2ece0',
  room: '#ffffff',
  open: '#efe2cc',
  openLine: '#d9c39f',
  wall: '#0c1c2b',
  rail: '#7c848c',
  window: '#5d8f8b',
  furniture: '#36597a',
  furnitureFill: '#f3efe6',
  label: '#0c1c2b',
  muted: '#5a7a98',
  accent: '#c2a063',
  water: '#a5c8c4',
  highlight: '#e3cf9f',
};

const pts = (poly: readonly Vec2[]) => poly.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join(' ');

function wrapLabel(name: string, maxChars: number): string[] {
  const words = name.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

function Furniture({ item, unit }: { item: PlanFurniture; unit: number }) {
  const { w, d } = item;
  const deg = (-item.rot * 180) / Math.PI;
  const hw = w / 2;
  const hd = d / 2;
  const sw = unit * 0.9;
  const common = { fill: C.furnitureFill, stroke: C.furniture, strokeWidth: sw };
  let detail: React.ReactNode = null;
  let shape: React.ReactNode = <rect x={-hw} y={-hd} width={w} height={d} rx={Math.min(w, d) * 0.08} {...common} />;
  switch (item.type) {
    case 'bed-double':
    case 'bed-king':
    case 'bed-single':
    case 'bunk':
      detail = (
        <>
          <line x1={-hw + w * 0.22} y1={-hd} x2={-hw + w * 0.22} y2={hd} stroke={C.furniture} strokeWidth={sw} />
          <rect x={-hw + 0.06} y={-hd + 0.08} width={w * 0.13} height={d - 0.16} rx={0.05} fill="none" stroke={C.furniture} strokeWidth={sw * 0.7} />
        </>
      );
      break;
    case 'sofa':
    case 'sofa-l':
    case 'sofa-u':
    case 'outdoor-sofa':
      detail = <line x1={-hw + Math.min(0.25, w * 0.3)} y1={-hd} x2={-hw + Math.min(0.25, w * 0.3)} y2={hd} stroke={C.furniture} strokeWidth={sw} />;
      break;
    case 'dining-table':
    case 'outdoor-table':
    case 'coffee-table':
      shape = <rect x={-hw} y={-hd} width={w} height={d} rx={Math.min(w, d) / 2} {...common} />;
      break;
    case 'plant':
    case 'sculpture':
    case 'telescope':
      shape = <circle r={Math.min(w, d) / 2} {...common} />;
      break;
    case 'rug':
      shape = <rect x={-hw} y={-hd} width={w} height={d} fill="none" stroke={C.muted} strokeWidth={sw * 0.6} strokeDasharray={`${unit * 3} ${unit * 2}`} />;
      break;
    case 'shower':
      detail = <line x1={-hw} y1={-hd} x2={hw} y2={hd} stroke={C.furniture} strokeWidth={sw * 0.7} />;
      break;
    case 'bathtub':
      detail = <rect x={-hw + 0.08} y={-hd + 0.08} width={w - 0.16} height={d - 0.16} rx={0.25} fill="none" stroke={C.furniture} strokeWidth={sw * 0.7} />;
      break;
    case 'helm-console':
    case 'cinema-screen':
    case 'tv':
      shape = <rect x={-hw} y={-hd} width={w} height={d} rx={0.04} fill={C.furniture} stroke={C.furniture} strokeWidth={sw} />;
      break;
    default:
      break;
  }
  return (
    <g transform={`translate(${item.x} ${item.z}) rotate(${deg.toFixed(2)})`}>
      {shape}
      {detail}
    </g>
  );
}

function Stair({ stair, unit }: { stair: PlanStair; unit: number }) {
  const [x0, x1, z0, z1] = stair.rect;
  const alongX = stair.ascent === '+x' || stair.ascent === '-x';
  const lines: React.ReactNode[] = [];
  const n = Math.max(3, stair.steps);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (alongX) {
      const x = x0 + (x1 - x0) * t;
      lines.push(<line key={i} x1={x} y1={z0} x2={x} y2={z1} stroke={C.furniture} strokeWidth={unit * 0.6} />);
    } else {
      const z = z0 + (z1 - z0) * t;
      lines.push(<line key={i} x1={x0} y1={z} x2={x1} y2={z} stroke={C.furniture} strokeWidth={unit * 0.6} />);
    }
  }
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const dir: Vec2 =
    stair.ascent === '+x' ? [1, 0] : stair.ascent === '-x' ? [-1, 0] : stair.ascent === '+z' ? [0, 1] : [0, -1];
  const flip = stair.role === 'down' ? -1 : 1;
  const len = (alongX ? x1 - x0 : z1 - z0) * 0.36;
  const tail: Vec2 = [cx - dir[0] * len * flip, cz - dir[1] * len * flip];
  const head: Vec2 = [cx + dir[0] * len * flip, cz + dir[1] * len * flip];
  const ah = Math.min(0.35, Math.min(x1 - x0, z1 - z0) * 0.35);
  const perp: Vec2 = [-dir[1], dir[0]];
  const back: Vec2 = [head[0] - dir[0] * ah * flip, head[1] - dir[1] * ah * flip];
  return (
    <g data-stair-id={stair.id}>
      <title>{`${stair.name} (${stair.role === 'up' ? 'up' : 'down'})`}</title>
      <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} fill="#ffffff" stroke={C.wall} strokeWidth={unit} />
      {lines}
      <line x1={tail[0]} y1={tail[1]} x2={head[0]} y2={head[1]} stroke={C.accent} strokeWidth={unit * 1.6} />
      <polygon
        points={pts([head, [back[0] + perp[0] * ah * 0.6, back[1] + perp[1] * ah * 0.6], [back[0] - perp[0] * ah * 0.6, back[1] - perp[1] * ah * 0.6]])}
        fill={C.accent}
      />
    </g>
  );
}

function Feature({ feature, unit, fontSize }: { feature: ExteriorFeature; unit: number; fontSize: number }) {
  switch (feature.kind) {
    case 'pool': {
      const [x0, x1, z0, z1] = feature.rect;
      return (
        <g>
          <title>{feature.label}</title>
          <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} fill={C.water} stroke={C.window} strokeWidth={unit * 1.2} rx={0.15} />
          <rect x={x0 + 0.25} y={z0 + 0.25} width={x1 - x0 - 0.5} height={z1 - z0 - 0.5} fill="none" stroke="#ffffff" strokeWidth={unit * 0.7} rx={0.1} />
        </g>
      );
    }
    case 'jacuzzi':
      return (
        <g>
          <title>{feature.label}</title>
          <circle cx={feature.center[0]} cy={feature.center[1]} r={feature.radius + 0.15} fill="#ffffff" stroke={C.furniture} strokeWidth={unit} />
          <circle cx={feature.center[0]} cy={feature.center[1]} r={feature.radius * 0.8} fill={C.water} stroke={C.window} strokeWidth={unit * 0.8} />
        </g>
      );
    case 'helipad':
      return (
        <g>
          <title>{feature.label}</title>
          <circle cx={feature.center[0]} cy={feature.center[1]} r={feature.radius} fill="none" stroke={C.accent} strokeWidth={unit * 2} />
          <circle cx={feature.center[0]} cy={feature.center[1]} r={feature.radius * 0.72} fill="none" stroke={C.accent} strokeWidth={unit} />
          <text
            x={feature.center[0]}
            y={feature.center[1]}
            fontSize={feature.radius * 0.8}
            textAnchor="middle"
            dominantBaseline="central"
            fill={C.accent}
            fontFamily="var(--font-sans)"
            fontWeight={700}
            transform={`rotate(90 ${feature.center[0]} ${feature.center[1]})`}
          >
            H
          </text>
        </g>
      );
    case 'sunpad': {
      const [x0, x1, z0, z1] = feature.rect;
      return <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} rx={0.25} fill={C.furnitureFill} stroke={C.furniture} strokeWidth={unit} />;
    }
    case 'tender':
    case 'jetski': {
      const len = feature.kind === 'tender' ? feature.length : 3.1;
      const beam = feature.kind === 'tender' ? len * 0.4 : 1.2;
      const hl = len / 2;
      const hb = beam / 2;
      const deg = (-(feature.heading ?? 0) * 180) / Math.PI;
      const path = `M ${-hl} ${-hb * 0.85} L ${hl * 0.35} ${-hb} Q ${hl} ${-hb * 0.6} ${hl} 0 Q ${hl} ${hb * 0.6} ${hl * 0.35} ${hb} L ${-hl} ${hb * 0.85} Z`;
      return (
        <g transform={`translate(${feature.center[0]} ${feature.center[1]}) rotate(${deg})`}>
          <title>{feature.kind === 'tender' ? feature.label : 'Personal watercraft'}</title>
          <path d={path} fill="#ffffff" stroke={C.furniture} strokeWidth={unit} />
        </g>
      );
    }
    case 'mast':
    case 'crane': {
      const s = feature.kind === 'mast' ? 0.3 : 0.45;
      const [x, z] = feature.at;
      return (
        <g>
          <rect x={x - s} y={z - s} width={s * 2} height={s * 2} fill={C.wall} />
          {feature.kind === 'crane' && (
            <circle cx={x} cy={z} r={feature.reach} fill="none" stroke={C.muted} strokeWidth={unit * 0.6} strokeDasharray={`${unit * 4} ${unit * 3}`} />
          )}
        </g>
      );
    }
    case 'hardtop':
    case 'bimini': {
      const [x0, x1, z0, z1] = feature.rect;
      return (
        <rect
          x={x0}
          y={z0}
          width={x1 - x0}
          height={z1 - z0}
          fill="none"
          stroke={C.muted}
          strokeWidth={unit * 0.7}
          strokeDasharray={`${unit * 6} ${unit * 4}`}
          rx={0.3}
        >
          <title>{feature.kind === 'bimini' ? feature.label : 'Hardtop above'}</title>
        </rect>
      );
    }
    case 'windshield':
      return null;
    default:
      return <text fontSize={fontSize}>?</text>;
  }
}

export function planViewBox(bounds: PlanRect, pad = 1.2): [number, number, number, number] {
  const [x0, x1, z0, z1] = bounds;
  return [x0 - pad, z0 - pad, x1 - x0 + pad * 2, z1 - z0 + pad * 2];
}

export default function DeckPlanSvg({
  deck,
  bounds,
  title,
  highlightRoom = null,
  showFurniture = true,
  showLabels = true,
  compact = false,
  className,
  idPrefix = 'plan',
}: DeckPlanSvgProps) {
  const vb = planViewBox(bounds, compact ? 0.6 : 1.4);
  const span = bounds[1] - bounds[0];
  // Hairline unit in metres, relative to the drawing size.
  const unit = span / 900;
  const fontSize = Math.max(span * 0.0098, 0.16);
  const hatchId = `${idPrefix}-${deck.id}-teak`;

  return (
    <svg
      viewBox={vb.join(' ')}
      className={className}
      role="img"
      aria-label={title ?? `${deck.name} plan`}
      preserveAspectRatio="xMidYMid meet"
      style={{ fontFamily: 'var(--font-sans), sans-serif' }}
    >
      <title>{title ?? `${deck.name} plan`}</title>
      <defs>
        <pattern id={hatchId} patternUnits="userSpaceOnUse" width={0.18} height={4} patternTransform="rotate(0)">
          <rect width={0.18} height={4} fill={C.open} />
          <line x1={0} y1={0} x2={0} y2={4} stroke={C.openLine} strokeWidth={unit * 0.6} />
        </pattern>
      </defs>
      <rect x={vb[0]} y={vb[1]} width={vb[2]} height={vb[3]} fill={C.paper} />

      {/* Deck outline */}
      <polygon points={pts(deck.outline)} fill={C.hull} stroke={C.wall} strokeWidth={unit * 1.4} strokeLinejoin="round" />

      {/* Rooms */}
      <g>
        {deck.rooms.map((room) => (
          <polygon
            key={room.id}
            data-room-id={room.id}
            points={pts(room.polygon)}
            fill={room.id === highlightRoom ? C.highlight : room.enclosed ? C.room : `url(#${hatchId})`}
            stroke="none"
          >
            <title>{room.name}</title>
          </polygon>
        ))}
      </g>

      {/* Features */}
      <g>
        {deck.features.map((f) => (
          <Feature key={f.id} feature={f} unit={unit} fontSize={fontSize} />
        ))}
      </g>

      {/* Furniture */}
      {showFurniture && !compact && (
        <g aria-hidden="true">
          {deck.furniture.map((item, i) => (
            <Furniture key={i} item={item} unit={unit} />
          ))}
        </g>
      )}

      {/* Stairs */}
      <g>
        {deck.stairs.map((s) => (
          <Stair key={s.id} stair={s} unit={unit} />
        ))}
      </g>

      {/* Railings, windows and walls */}
      <g strokeLinecap="square">
        {deck.rails.map((l, i) => (
          <line key={`r${i}`} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} stroke={C.rail} strokeWidth={unit * 1.6} />
        ))}
        {deck.walls.map((l, i) => (
          <line key={`w${i}`} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} stroke={C.wall} strokeWidth={Math.max(unit * 3.2, 0.1)} />
        ))}
        {deck.windows.map((l, i) => (
          <line key={`g${i}`} x1={l.a[0]} y1={l.a[1]} x2={l.b[0]} y2={l.b[1]} stroke={C.window} strokeWidth={Math.max(unit * 1.8, 0.06)} />
        ))}
      </g>

      {/* Doors */}
      {!compact && (
        <g fill="none" stroke={C.furniture} strokeWidth={unit * 0.8}>
          {deck.doors.map((door) => {
            if (door.kind === 'opening') return null;
            const half = door.width / 2;
            const hinge: Vec2 = [door.center[0] - door.dir[0] * half, door.center[1] - door.dir[1] * half];
            const tip: Vec2 = [hinge[0] + door.normal[0] * door.width, hinge[1] + door.normal[1] * door.width];
            const end: Vec2 = [door.center[0] + door.dir[0] * half, door.center[1] + door.dir[1] * half];
            if (door.kind === 'hinged' || door.kind === 'watertight') {
              const sweep = door.dir[0] * door.normal[1] - door.dir[1] * door.normal[0] > 0 ? 0 : 1;
              return (
                <g key={door.id}>
                  <line x1={hinge[0]} y1={hinge[1]} x2={tip[0]} y2={tip[1]} />
                  <path d={`M ${tip[0]} ${tip[1]} A ${door.width} ${door.width} 0 0 ${sweep} ${end[0]} ${end[1]}`} strokeDasharray={`${unit * 3} ${unit * 2}`} />
                </g>
              );
            }
            const off: Vec2 = [door.normal[0] * 0.06, door.normal[1] * 0.06];
            return (
              <line key={door.id} x1={hinge[0] + off[0]} y1={hinge[1] + off[1]} x2={door.center[0] + off[0]} y2={door.center[1] + off[1]} strokeWidth={unit * 2} stroke={C.window} />
            );
          })}
        </g>
      )}

      {/* Labels */}
      {showLabels && !compact && (
        <g fill={C.label} textAnchor="middle" pointerEvents="none">
          {deck.rooms.map((room) => {
            const [x0, x1, z0, z1] = [
              Math.min(...room.polygon.map((p) => p[0])),
              Math.max(...room.polygon.map((p) => p[0])),
              Math.min(...room.polygon.map((p) => p[1])),
              Math.max(...room.polygon.map((p) => p[1])),
            ];
            const width = x1 - x0;
            const height = z1 - z0;
            const size = Math.min(fontSize, height / 3.2, width / 4);
            if (size < fontSize * 0.45) return null;
            const maxChars = Math.max(6, Math.floor((width * 0.92) / (size * 0.56)));
            const lines = wrapLabel(room.name, maxChars).slice(0, 3);
            const startY = room.centroid[1] - ((lines.length - 1) * size * 1.15) / 2;
            return (
              <text key={room.id} x={room.centroid[0]} fontSize={size} fontWeight={600} letterSpacing={size * 0.04}>
                {lines.map((line, i) => (
                  <tspan key={i} x={room.centroid[0]} y={startY + i * size * 1.15} dominantBaseline="central">
                    {line}
                  </tspan>
                ))}
              </text>
            );
          })}
        </g>
      )}

      {/* Bow marker and scale bar */}
      {!compact && (
        <g fill={C.muted} fontSize={fontSize * 0.8} fontWeight={600} letterSpacing={fontSize * 0.15}>
          <text x={bounds[1] + 0.2} y={vb[1] + fontSize * 1.2} textAnchor="end">
            BOW →
          </text>
          <g transform={`translate(${bounds[0]} ${vb[1] + vb[3] - fontSize * 0.9})`}>
            <line x1={0} y1={0} x2={5} y2={0} stroke={C.muted} strokeWidth={unit * 1.5} />
            <line x1={0} y1={-0.15} x2={0} y2={0.15} stroke={C.muted} strokeWidth={unit * 1.5} />
            <line x1={5} y1={-0.15} x2={5} y2={0.15} stroke={C.muted} strokeWidth={unit * 1.5} />
            <text x={5.4} y={0} dominantBaseline="central" textAnchor="start">
              5 m
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}
