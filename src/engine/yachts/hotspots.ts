/**
 * Technical hotspots derived from yacht data (no hand-placed coordinates).
 */
import type { YachtDefinition } from '@/types/yacht';
import type { CompiledYacht } from '../interiors/types';

export interface Hotspot {
  id: string;
  title: string;
  text: string;
  position: [number, number, number];
}

export function buildHotspots(def: YachtDefinition, compiled: CompiledYacht): Hotspot[] {
  const hull = compiled.hull;
  const p = def.hull;
  const spots: Hotspot[] = [];
  const bowX = hull.xFore - p.length * 0.18;
  spots.push({
    id: 'hull',
    title: `${p.style === 'planing' ? 'Deep-V planing' : p.style === 'displacement' ? 'Displacement' : 'Semi-displacement'} hull`,
    text: `${def.specs.hullMaterial}. ${p.bow === 'inverted' ? 'Inverted bow for wave-piercing efficiency.' : p.bow === 'axe' ? 'Axe bow for comfort in a head sea.' : p.bow === 'plumb' ? 'Near-plumb bow for a long waterline.' : 'Raked bow with flared topsides to keep decks dry.'}`,
    position: [bowX, p.freeboard * 0.55, hull.halfWidthAt(bowX, p.freeboard * 0.55) + 0.05],
  });
  spots.push({
    id: 'propulsion',
    title: 'Propulsion (concept)',
    text: `${def.specs.propulsion}. ${def.specs.cruisingSpeedKn} kn cruising, ${def.specs.maxSpeedKn} kn maximum, ${def.specs.rangeNm.toLocaleString('en-GB')} nm range.`,
    position: [hull.xAft + p.length * 0.1, -p.draft * 0.6, p.beam * 0.18],
  });
  const bridge = compiled.decks.flatMap((d) => d.rooms).find((r) => r.kind === 'bridge' || r.kind === 'helm' || r.kind === 'flybridge');
  if (bridge) {
    spots.push({
      id: 'bridge',
      title: bridge.name,
      text: `${bridge.def.description} Displays and controls in this showroom are simulations, not marine systems.`,
      position: [bridge.centroid[0], bridge.floorY + 2.2, bridge.centroid[1]],
    });
  }
  const top = compiled.decks[compiled.decks.length - 1]!;
  spots.push({
    id: 'superstructure',
    title: 'Superstructure',
    text: `${def.specs.superstructureMaterial} with continuous glazing bands. ${def.specs.decks} decks, ${def.specs.airDraftM} m air draft.`,
    position: [(top.bounds[0] + top.bounds[1]) / 2, top.floorY + 1.4, 0],
  });
  for (const deck of compiled.decks) {
    for (const f of deck.features) {
      if (f.kind === 'pool' || f.kind === 'jacuzzi' || f.kind === 'helipad' || (f.kind === 'tender' && deck.def.outline.kind !== 'hull')) {
        const c = f.kind === 'pool' ? [(f.rect[0] + f.rect[1]) / 2, (f.rect[2] + f.rect[3]) / 2] : f.center;
        spots.push({ id: f.id, title: f.label, text: `${deck.name}. ${f.kind === 'helipad' ? 'Touch-and-go landing area (concept).' : 'Interactive in the walkthrough.'}`, position: [c[0]!, deck.floorY + 1.2, c[1]!] });
      }
    }
  }
  for (const room of compiled.decks.flatMap((d) => d.rooms)) {
    if (['beach-club', 'observation', 'underwater-lounge', 'garage'].includes(room.kind)) {
      spots.push({ id: room.id, title: room.name, text: room.def.description, position: [room.centroid[0], room.floorY + 1.6, room.centroid[1]] });
    }
  }
  return spots.slice(0, 8);
}
