/**
 * Yacht builder: assembles the procedural yacht from the compiled spatial
 * model. Construction is staged (yielding between decks) so even the 85 m
 * flagship never blocks input for long. Interiors are built lazily per deck.
 */
import * as THREE from 'three';
import type { YachtDefinition } from '@/types/yacht';
import { buildHullMesh } from '../geometry/hullMesh';
import { GeometryBucket } from '../geometry/kit';
import type { CompiledDeck, CompiledRoom, CompiledYacht } from '../interiors/types';
import type { MaterialLibrary, SurfaceKey } from '../materials/library';
import type { QualitySettings } from '../optimization/quality';
import {
  buildCeilings,
  buildCoves,
  buildDeckStructure,
  buildDoor,
  buildDownlights,
  buildFloors,
  buildRailings,
  buildRoofs,
  buildStair,
  buildWalls,
  collectRailSegments,
  type DoorObject,
  type FixtureSet,
} from './architecture';
import { buildAnchors, buildDeckHardware, buildFeatures, buildNavLights, buildRunningGear, buildStemBand, type AnimatedPart } from './equipment';
import { buildFacade } from './facade';
import { buildFurnitureItem } from './furniture';
import { buildContactShadows, instantiateModels, planModels } from './models';

export interface DeckBuild {
  id: string;
  deck: CompiledDeck;
  shell: THREE.Group;
  roofs: THREE.Group;
  interior: THREE.Group;
  ceilings: THREE.Group;
  interiorBuilt: boolean;
  fixtures: FixtureSet | null;
}

export interface YachtBuild {
  root: THREE.Group;
  hullGroup: THREE.Group;
  decks: DeckBuild[];
  doors: Map<string, DoorObject>;
  animated: Map<string, AnimatedPart>;
  spinners: THREE.Object3D[];
  setName(name: string): void;
  ensureInterior(deckId: string): void;
  setRoomLights(roomId: string, on: boolean): void;
  dispose(): void;
}

export type BuildProgress = (stage: string, fraction: number) => void;

const nextFrame = () =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });

function addMeshes(group: THREE.Group, meshes: THREE.Mesh[], shadows = true): void {
  for (const m of meshes) {
    const surface = m.userData.surface as string | undefined;
    m.castShadow = shadows && surface !== 'glassInner' && surface !== 'railGlass' && surface !== 'glassOuter' && surface !== 'glassFrit';
    m.receiveShadow = shadows;
    group.add(m);
  }
}

function makeNameplate(def: YachtDefinition, compiled: CompiledYacht, library: MaterialLibrary): { mesh: THREE.Mesh; setName: (n: string) => void } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.3, metalness: 0.6, depthWrite: false });
  material.userData.owned = true;
  const hull = compiled.hull;
  const opening = compiled.openings.find((o) => o.side === 'transom');
  const sheer = hull.sheerY(0);
  const low = Math.max(def.hull.bootstripe.y + 0.45, opening ? opening.y[1] + 0.15 : 0);
  const height = Math.min(0.55, Math.max(0.18, (sheer - low) * 0.55));
  const y = Math.min(sheer - height * 0.8, low + (sheer - low) / 2);
  const width = height * (canvas.width / canvas.height);
  const geo = new THREE.PlaneGeometry(width, height);
  geo.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  const keel = hull.keelY(0);
  const yf = (y - keel) / (sheer - keel);
  mesh.position.set(hull.xAft + def.hull.transomRake * (1 - yf) - 0.012, y, 0);
  mesh.renderOrder = 2;
  const font = typeof getComputedStyle === 'function' ? getComputedStyle(document.body).getPropertyValue('--font-cormorant').trim() : '';
  const setName = (name: string) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const hullColor = (library.get('hull') as THREE.MeshPhysicalMaterial).color;
    const light = hullColor.r * 0.3 + hullColor.g * 0.59 + hullColor.b * 0.11 > 0.35;
    ctx.fillStyle = light ? '#1a2a3c' : '#d8bd86';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = name.trim() || def.name.toUpperCase();
    let size = 120;
    ctx.font = `500 ${size}px ${font || 'Georgia'}, Georgia, serif`;
    while (ctx.measureText(text).width > canvas.width * 0.92 && size > 40) {
      size -= 6;
      ctx.font = `500 ${size}px ${font || 'Georgia'}, Georgia, serif`;
    }
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(size * 0.12)}px`;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 6);
    texture.needsUpdate = true;
  };
  setName('');
  return { mesh, setName };
}

export async function buildYacht(
  def: YachtDefinition,
  compiled: CompiledYacht,
  library: MaterialLibrary,
  quality: QualitySettings,
  onProgress?: BuildProgress,
): Promise<YachtBuild> {
  const detail = quality.geometryDetail;
  const root = new THREE.Group();
  root.name = `yacht:${def.slug}`;
  const hullGroup = new THREE.Group();
  hullGroup.name = 'hull';
  root.add(hullGroup);
  const doors = new Map<string, DoorObject>();
  const animated = new Map<string, AnimatedPart>();
  const spinners: THREE.Object3D[] = [];
  const roomMaps = new Map(compiled.decks.map((d) => [d.id, new Map<string, CompiledRoom>(d.rooms.map((r) => [r.id, r]))]));

  library.setWaterline(def.hull.bootstripe.y - def.hull.bootstripe.height / 2 - 0.06, def.hull.bootstripe.y - def.hull.bootstripe.height / 2, def.hull.bootstripe.y + def.hull.bootstripe.height / 2);

  /* Hull ------------------------------------------------------------ */
  onProgress?.('Generating hull geometry', 0.05);
  const hullModel = compiled.hull;
  const hullHigh = buildHullMesh(hullModel, {
    stations: quality.hullStations,
    sections: quality.hullSections,
    openings: compiled.openings,
    sprayRails: def.exterior.sprayRails ? def.hull.sprayRails : undefined,
    windows: def.exterior.hullWindows ? compiled.hullWindows : [],
    windowStyle: def.exterior.hullWindowStyle,
  });
  const lod = new THREE.LOD();
  lod.name = 'hull-lod';
  const shellHigh = new THREE.Mesh(hullHigh.shell, library.get('hull'));
  shellHigh.castShadow = true;
  shellHigh.receiveShadow = true;
  lod.addLevel(shellHigh, 0);
  const lowGeo = buildHullMesh(hullModel, {
    stations: Math.max(24, Math.round(quality.hullStations * 0.35)),
    sections: Math.max(10, Math.round(quality.hullSections * 0.5)),
    openings: compiled.openings,
  });
  const shellLow = new THREE.Mesh(lowGeo.shell, library.get('hull'));
  shellLow.castShadow = true;
  lod.addLevel(shellLow, def.hull.length * 3.2);
  lowGeo.transom.dispose();
  lowGeo.rubRail.dispose();
  for (const p of lowGeo.panels) p.geometry.dispose();
  hullGroup.add(lod);

  const hullBucket = new GeometryBucket(false);
  hullBucket.add('hull', hullHigh.transom);
  hullBucket.add('railing', hullHigh.rubRail);
  for (const rail of hullHigh.rails) hullBucket.add('hull', rail);
  for (const w of hullHigh.windows) hullBucket.add('glassOuter', w);
  for (const w of hullHigh.frits) hullBucket.add('glassFrit', w);
  buildRunningGear(hullModel, hullBucket, detail);
  buildAnchors(hullModel, hullBucket);
  buildStemBand(hullModel, hullBucket);
  addMeshes(hullGroup, hullBucket.build(library, { name: 'hull' }));

  // Hinged hull panels (garage doors, balconies) and the transom platform.
  // Their geometry stays in hull coordinates (the hull shader paints the boot
  // stripe and antifouling by hull-space height) and the hinge rotation is
  // applied through the pivot's matrix: T(hinge) · R · T(−hinge).
  const hinged = (pivot: THREE.Group, hinge: THREE.Vector3, axis: THREE.Vector3) => {
    pivot.matrixAutoUpdate = false;
    const q = new THREE.Quaternion();
    const t = new THREE.Vector3();
    return (angle: number) => {
      q.setFromAxisAngle(axis, angle);
      t.copy(hinge).applyQuaternion(q);
      pivot.matrix.makeRotationFromQuaternion(q).setPosition(hinge.x - t.x, hinge.y - t.y, hinge.z - t.z);
      pivot.matrixWorldNeedsUpdate = true;
    };
  };
  for (const panel of hullHigh.panels) {
    const pivot = new THREE.Group();
    const axis = new THREE.Vector3().subVectors(panel.hingeB, panel.hingeA).normalize();
    const mesh = new THREE.Mesh(panel.geometry, library.get('hull'));
    mesh.castShadow = true;
    pivot.add(mesh);
    hullGroup.add(pivot);
    const swing = hinged(pivot, panel.hingeA.clone(), axis);
    swing(0);
    animated.set(panel.opening.id, {
      id: panel.opening.id,
      kind: 'opening',
      roomId: null,
      object: pivot,
      amount: 0,
      target: 0,
      apply(a) {
        this.amount = a;
        swing(panel.openAngle * a);
      },
    });
  }
  const transomOpening = compiled.openings.find((o) => o.side === 'transom');
  if (transomOpening) {
    const [z0, z1] = transomOpening.span;
    const [y0, y1] = transomOpening.y;
    const zc = (z0 + z1) / 2;
    const pivot = new THREE.Group();
    const platformGeo = new THREE.BoxGeometry(0.12, y1 - y0, z1 - z0);
    platformGeo.translate(hullModel.xAft - 0.06, (y0 + y1) / 2, zc);
    const teakGeo = new THREE.BoxGeometry(0.02, y1 - y0 - 0.1, z1 - z0 - 0.1);
    teakGeo.translate(hullModel.xAft + 0.01, (y0 + y1) / 2, zc);
    const platform = new THREE.Mesh(platformGeo, library.get('hull'));
    const teak = new THREE.Mesh(teakGeo, library.get('deck'));
    platform.castShadow = true;
    pivot.add(platform, teak);
    hullGroup.add(pivot);
    const swing = hinged(pivot, new THREE.Vector3(hullModel.xAft, y0, zc), new THREE.Vector3(0, 0, 1));
    swing(0);
    animated.set(transomOpening.id, {
      id: transomOpening.id,
      kind: 'opening',
      roomId: null,
      object: pivot,
      amount: 0,
      target: 0,
      apply(a) {
        this.amount = a;
        swing((Math.PI / 2) * a);
      },
    });
  }

  const nameplate = makeNameplate(def, compiled, library);
  if (nameplate) hullGroup.add(nameplate.mesh);
  await nextFrame();

  /* Decks ----------------------------------------------------------- */
  const deckBuilds: DeckBuild[] = [];
  for (let i = 0; i < compiled.decks.length; i++) {
    const deck = compiled.decks[i]!;
    onProgress?.(`Building ${deck.name}`, 0.15 + (0.65 * i) / compiled.decks.length);
    const rooms = roomMaps.get(deck.id)!;
    const shell = new THREE.Group();
    shell.name = `deck-shell:${deck.id}`;
    const roofs = new THREE.Group();
    roofs.name = `roofs:${deck.id}`;
    const shellBucket = new GeometryBucket();
    const interiorBucket = new GeometryBucket();
    // Structure, walls and open floors are part of the always-visible shell.
    buildDeckStructure(compiled, deck, hullModel, shellBucket, def.exterior.fascia ?? 0);
    buildWalls(deck, rooms, { shell: shellBucket, interior: interiorBucket });
    buildFacade(deck, shellBucket);
    buildFloors(compiled, deck, { shell: shellBucket, interior: interiorBucket });
    buildRailings(collectRailSegments(compiled, deck, hullModel), deck.def.railing, shellBucket, detail);
    for (const stair of compiled.stairs) {
      if (stair.lower === deck.id && stair.exterior) buildStair(stair, shellBucket, detail);
    }
    buildDeckHardware(hullModel, deck, shellBucket, detail);
    buildNavLights(deck, shellBucket);
    const features = buildFeatures(deck, library, shellBucket, detail, { domes: def.exterior.domes, beam: def.hull.beam });
    for (const part of features.animated) animated.set(part.id, part);
    spinners.push(...features.spinners);
    for (const o of features.objects) shell.add(o);
    // Outdoor furniture.
    for (const item of deck.furniture) {
      if (!item.outdoor) continue;
      if (!quality.decorativeFurniture && (item.type === 'plant' || item.type === 'rug')) continue;
      const inter = buildFurnitureItem(item, deck.floorY, shellBucket, library, detail);
      if (inter) {
        shell.add(inter.object);
        const existing = animated.get(inter.id);
        if (existing && existing.kind === 'loungers') {
          // Several loungers share one interaction id.
          const prevApply = existing.apply.bind(existing);
          existing.apply = (a: number) => {
            prevApply(a);
            inter.apply(a);
          };
        } else animated.set(inter.id, inter);
      }
    }
    // Exterior doors (to open decks) are visible from outside.
    for (const door of deck.doors) {
      const left = door.left ? rooms.get(door.left) : undefined;
      const right = door.right ? rooms.get(door.right) : undefined;
      if (left?.enclosed && right?.enclosed) continue;
      const obj = buildDoor(door, deck.floorY, (k) => library.get(k));
      if (obj) {
        shell.add(obj.pivot);
        doors.set(door.id, obj);
      }
    }
    addMeshes(shell, shellBucket.build(library, { name: `shell:${deck.id}` }));
    const roofBucket = new GeometryBucket();
    buildRoofs(compiled, deck, def.exterior.overhang, roofBucket, def.exterior.fascia ?? 0);
    addMeshes(roofs, roofBucket.build(library, { name: `roof:${deck.id}` }));
    shell.add(roofs);
    root.add(shell);

    // Interior partitions are kept until the interior is requested.
    const interior = new THREE.Group();
    interior.name = `deck-interior:${deck.id}`;
    interior.visible = false;
    interior.userData.pendingPartitions = interiorBucket;
    const ceilings = new THREE.Group();
    ceilings.name = `ceilings:${deck.id}`;
    interior.add(ceilings);
    root.add(interior);
    deckBuilds.push({ id: deck.id, deck, shell, roofs, interior, ceilings, interiorBuilt: false, fixtures: null });
    await nextFrame();
  }

  onProgress?.('Finishing details', 0.9);

  let disposed = false;
  const ensureInterior = (deckId: string) => {
    const build = deckBuilds.find((d) => d.id === deckId);
    if (!build || build.interiorBuilt) return;
    const deck = build.deck;
    const rooms = roomMaps.get(deck.id)!;
    const bucket = (build.interior.userData.pendingPartitions as GeometryBucket | undefined) ?? new GeometryBucket();
    delete build.interior.userData.pendingPartitions;
    for (const stair of compiled.stairs) {
      if (stair.lower === deck.id && !stair.exterior) buildStair(stair, bucket, detail);
    }
    const indoor = deck.furniture.filter(
      (item) => !item.outdoor && (quality.decorativeFurniture || (item.type !== 'plant' && item.type !== 'rug' && item.type !== 'sculpture')),
    );
    // Photographic models replace some procedural pieces; they stream in and,
    // should a model fail to load, the procedural pieces are built instead.
    const plan = planModels(indoor, deck.floorY, rooms, quality.decorativeFurniture);
    for (const item of indoor) {
      const inter = buildFurnitureItem(item, deck.floorY, bucket, library, detail, plan.replaced.has(item.id));
      if (inter) {
        build.interior.add(inter.object);
        animated.set(inter.id, inter);
      }
    }
    const shadows = buildContactShadows(indoor, deck.floorY);
    if (shadows) build.interior.add(shadows);
    if (plan.placements.length) {
      instantiateModels(plan, library).then(
        (group) => {
          if (disposed) return;
          build.interior.add(group);
        },
        () => {
          if (disposed) return;
          const fallback = new GeometryBucket();
          for (const item of indoor) {
            // (A sideboard's returned screen is a duplicate of the live one and is dropped.)
            if (plan.replaced.has(item.id)) buildFurnitureItem(item, deck.floorY, fallback, library, detail);
          }
          addMeshes(build.interior, fallback.build(library, { name: `interior-fallback:${deck.id}`, castShadow: false }), false);
        },
      );
    }
    for (const door of deck.doors) {
      const left = door.left ? rooms.get(door.left) : undefined;
      const right = door.right ? rooms.get(door.right) : undefined;
      if (!(left?.enclosed && right?.enclosed)) continue;
      const obj = buildDoor(door, deck.floorY, (k) => library.get(k));
      if (obj) {
        build.interior.add(obj.pivot);
        doors.set(door.id, obj);
      }
    }
    addMeshes(build.interior, bucket.build(library, { name: `interior:${deck.id}`, castShadow: false }), false);
    // Curtains on the windows of rooms that have them (animated open/closed).
    for (const room of deck.rooms) {
      if (!room.def.curtains) continue;
      const panels: THREE.Mesh[] = [];
      for (const seg of deck.walls) {
        const inside = seg.left === room.id ? 1 : seg.right === room.id ? -1 : 0;
        if (!inside) continue;
        for (const o of seg.openings) {
          if (o.kind !== 'window') continue;
          const width = o.t1 - o.t0;
          const height = o.head - o.sill + 0.1;
          for (const end of [0, 1] as const) {
            const geo = new THREE.PlaneGeometry(1, height, 8, 1);
            const pos = geo.attributes.position!;
            for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * Math.PI * 8) * 0.02);
            geo.computeVertexNormals();
            geo.translate(end === 0 ? 0.5 : -0.5, 0, 0);
            const mesh = new THREE.Mesh(geo, library.get('linen'));
            const anchorT = end === 0 ? o.t0 : o.t1;
            const p = [seg.a[0] + seg.dir[0] * anchorT, seg.a[1] + seg.dir[1] * anchorT];
            mesh.position.set(p[0]! + seg.normal[0] * 0.12 * inside, deck.floorY + (o.sill + o.head) / 2, p[1]! + seg.normal[1] * 0.12 * inside);
            mesh.rotation.y = Math.atan2(-seg.dir[1], seg.dir[0]);
            mesh.material = (library.get('linen') as THREE.MeshStandardMaterial).clone();
            (mesh.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
            mesh.material.userData.owned = true;
            mesh.userData.halfWidth = width / 2;
            panels.push(mesh);
            build.interior.add(mesh);
          }
        }
      }
      if (!panels.length) continue;
      const part: AnimatedPart = {
        id: `${room.id}-curtains`,
        kind: 'curtains',
        roomId: room.id,
        object: panels[0]!,
        amount: 0,
        target: 0,
        apply(a) {
          part.amount = a;
          for (const m of panels) m.scale.x = Math.max(0.06, (m.userData.halfWidth as number) * (0.12 + 0.88 * a));
        },
      };
      part.apply(0);
      animated.set(part.id, part);
    }
    // Ceilings, coves and downlights live in their own group so cutaway views can hide them.
    const ceilingBucket = new GeometryBucket();
    buildCeilings(compiled, deck, ceilingBucket);
    buildCoves(deck, ceilingBucket, compiled);
    addMeshes(build.ceilings, ceilingBucket.build(library, { name: `ceiling:${deck.id}`, castShadow: false }), false);
    const fixtures = buildDownlights(deck, library.get('fixture'), compiled);
    if (fixtures) {
      build.ceilings.add(fixtures.mesh);
      build.fixtures = fixtures;
    }
    build.interiorBuilt = true;
  };

  const setRoomLights = (roomId: string, on: boolean) => {
    for (const d of deckBuilds) {
      const f = d.fixtures;
      if (!f) continue;
      let changed = false;
      const color = new THREE.Color(on ? 1 : 0.06, on ? 1 : 0.06, on ? 1 : 0.06);
      f.roomOf.forEach((r, i) => {
        if (r === roomId) {
          f.mesh.setColorAt(i, color);
          changed = true;
        }
      });
      if (changed && f.mesh.instanceColor) f.mesh.instanceColor.needsUpdate = true;
    }
  };

  const dispose = () => {
    disposed = true;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const m of mats) {
        // Cloned per-object materials (screens, pools, nameplate) are owned by this yacht.
        if (m.userData.owned || (m as THREE.ShaderMaterial).isShaderMaterial) {
          if (m !== library.get(m.userData.surfaceKey as SurfaceKey)) {
            const map = (m as THREE.MeshStandardMaterial).map;
            if (m.userData.owned && map) map.dispose();
            m.dispose();
          }
        }
      }
      if ((obj as THREE.InstancedMesh).isInstancedMesh) (obj as THREE.InstancedMesh).dispose();
    });
    for (const d of deckBuilds) {
      const pending = d.interior.userData.pendingPartitions as GeometryBucket | undefined;
      if (pending) pending.build(library).forEach((m) => m.geometry.dispose());
    }
    root.clear();
  };

  onProgress?.('Ready', 1);
  return {
    root,
    hullGroup,
    decks: deckBuilds,
    doors,
    animated,
    spinners,
    setName: (n) => nameplate?.setName(n),
    ensureInterior,
    setRoomLights,
    dispose,
  };
}
