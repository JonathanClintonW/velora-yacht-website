'use client';
/**
 * Virtual sailing demonstration. Kept separate from the showroom: the yacht
 * stays at the origin while the water scrolls beneath it, so the simulation
 * is cheap. Pitch and roll grow with speed; a Kelvin wake and bow foam are
 * drawn by the ocean shader. Entertainment only — not a navigation simulator.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { YACHTS } from '@/data/yachts';
import { sound } from '@/engine/audio/sound';
import { damp, dampAngle } from '@/engine/core/math';
import type { CompiledYacht } from '@/engine/interiors/types';
import type { MaterialConfig } from '@/engine/materials/palette';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useScene } from '@/stores/scene';
import { useSettings } from '@/stores/settings';
import type { YachtSlug } from '@/types/yacht';
import ExperienceCanvas from '../ExperienceCanvas';
import { Ocean, SkyRig, Terrain } from '../Environment';
import PostFX from '../PostFX';
import YachtModel, { type YachtPose } from '../YachtModel';

import { sailState, type SailCamera } from '@/components/experience/sailState';

export type { SailCamera };

export interface SailingSceneProps {
  slug: YachtSlug;
  materials: MaterialConfig;
  camera: SailCamera;
}

function cameraSpot(c: CompiledYacht, mode: SailCamera): { pos: THREE.Vector3; look: THREE.Vector3 } {
  const rooms = c.decks.flatMap((d) => d.rooms);
  const bridge = rooms.find((r) => r.kind === 'bridge') ?? rooms.find((r) => r.kind === 'helm') ?? rooms.find((r) => r.kind === 'flybridge') ?? rooms[0]!;
  const [x0, x1, , yMax] = c.bounds;
  const L = x1 - x0;
  switch (mode) {
    case 'bridge':
      return { pos: new THREE.Vector3(bridge.bounds[1] - 1.9, bridge.floorY + 1.65, -0.35), look: new THREE.Vector3(x1 + 40, bridge.floorY + 0.4, -0.35) };
    case 'captain': {
      const outdoor = rooms.find((r) => r.kind === 'flybridge') ?? rooms.find((r) => (r.kind === 'side-deck' || r.kind === 'foredeck') && r.floorY === bridge.floorY) ?? bridge;
      return { pos: new THREE.Vector3(outdoor.centroid[0], outdoor.floorY + 1.7, outdoor.centroid[1] * 0.6), look: new THREE.Vector3(x1 + 60, outdoor.floorY - 1, 0) };
    }
    case 'passenger': {
      const top = [...c.decks].reverse().find((d) => d.rooms.some((r) => !r.enclosed)) ?? c.decks[0]!;
      const r = top.rooms.find((x) => !x.enclosed)!;
      return { pos: new THREE.Vector3(r.bounds[0] + 1.6, top.floorY + 1.25, r.bounds[3] - 1.2), look: new THREE.Vector3(x0 - 60, top.floorY - 6, 25) };
    }
    case 'chase':
      return { pos: new THREE.Vector3(x0 - L * 1.1, yMax * 0.5 + L * 0.18, L * 0.45), look: new THREE.Vector3(x1, yMax * 0.3, 0) };
  }
}

function Sailor({ slug, camera: mode, poseRef, materials }: { slug: YachtSlug; camera: SailCamera; poseRef: React.RefObject<YachtPose>; materials: MaterialConfig }) {
  const compiled = useScene((s) => s.compiled);
  const { camera } = useThree();
  const reduced = useReducedMotion();
  const motion = useRef<THREE.Group | null>(null);
  const group = useRef<THREE.Group>(null);
  const def = YACHTS[slug];
  const spot = useMemo(() => (compiled && compiled.slug === slug ? cameraSpot(compiled, mode) : null), [compiled, slug, mode]);
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), l: new THREE.Vector3(), cur: new THREE.Vector3(), curL: new THREE.Vector3(), init: false }), []);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = mode === 'chase' ? 40 : 62;
    cam.near = 0.08;
    cam.updateProjectionMatrix();
    tmp.init = false;
  }, [camera, mode, tmp]);

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    const s = sailState;
    s.speedKn = damp(s.speedKn, s.targetKn, 0.35, step);
    s.heading = dampAngle(s.heading, s.targetHeading, 0.4, step);
    const mps = s.speedKn * 0.5144;
    s.distanceNm += (mps * step) / 1852;
    const pose = poseRef.current!;
    // The water scrolls opposite to the direction of travel.
    pose.offsetX += Math.cos(s.heading) * mps * step;
    pose.offsetZ += Math.sin(s.heading) * mps * step;
    pose.yaw = s.heading;
    pose.wake = Math.min(1, s.speedKn / Math.max(8, def.specs.maxSpeedKn * 0.8));
    if (group.current) group.current.rotation.y = -s.heading;
    if (useSettings.getState().audio) sound.setEngine(s.speedKn / def.specs.maxSpeedKn);

    if (!spot || !motion.current) return;
    motion.current.updateMatrixWorld();
    tmp.p.copy(spot.pos).applyMatrix4(motion.current.matrixWorld);
    tmp.l.copy(spot.look).applyMatrix4(motion.current.matrixWorld);
    if (!tmp.init || reduced) {
      tmp.cur.copy(tmp.p);
      tmp.curL.copy(tmp.l);
      tmp.init = true;
    } else {
      const k = 1 - Math.exp(-step * (mode === 'chase' ? 3 : 12));
      tmp.cur.lerp(tmp.p, k);
      tmp.curL.lerp(tmp.l, k);
    }
    camera.position.copy(tmp.cur);
    camera.lookAt(tmp.curL);
  });

  return (
    <YachtModel
      slug={slug}
      materials={materials}
      mode={mode === 'bridge' ? 'walkthrough' : 'exterior'}
      activeDecks={mode === 'bridge' && compiled ? [cameraDeck(compiled)] : []}
      buoyancy
      motionScale={1 + sailState.speedKn / 12}
      groupRef={group}
      motionRef={motion}
      poseRef={poseRef}
    />
  );
}

function cameraDeck(c: CompiledYacht): string {
  const bridge = c.decks.find((d) => d.rooms.some((r) => r.kind === 'bridge' || r.kind === 'helm'));
  return (bridge ?? c.decks[0]!).id;
}

export default function SailingScene({ slug, materials, camera }: SailingSceneProps) {
  const compiled = useScene((s) => s.compiled);
  const poseRef = useRef<YachtPose>({ x: 0, z: 0, yaw: 0, wake: 0, offsetX: 0, offsetZ: 0 });
  const def = YACHTS[slug];
  useEffect(() => () => sound.setEngine(0), []);
  return (
    <ExperienceCanvas label={`Virtual sailing aboard the ${def.name}`} className="absolute inset-0" camera={{ fov: 55, position: [-80, 20, 40] }}>
      <SkyRig shadowExtent={def.hull.length * 0.62 + 6} />
      <Ocean hull={compiled?.hull.waterlineEllipse()} yachtRef={poseRef} />
      <Terrain yachtRef={poseRef} />
      <Sailor slug={slug} camera={camera} poseRef={poseRef} materials={materials} />
      <PostFX />
    </ExperienceCanvas>
  );
}
