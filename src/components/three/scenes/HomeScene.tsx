'use client';
/**
 * Homepage cinematic stage. A camera path through eight story beats is
 * derived from the flagship's compiled geometry and driven by scroll progress
 * (read from a shared ref — no React state per frame). Includes an intro
 * dolly from the horizon and subtle pointer parallax.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { YACHTS } from '@/data/yachts';
import type { CompiledYacht } from '@/engine/interiors/types';
import { defaultConfiguration } from '@/stores/configurator';
import { useEnvironment } from '@/stores/environment';
import { useInteractions } from '@/stores/interactions';
import { useScene } from '@/stores/scene';
import type { YachtSlug } from '@/types/yacht';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { storyProgress } from '@/components/home/storyProgress';
import ExperienceCanvas from '../ExperienceCanvas';
import { Ocean, SkyRig, Terrain } from '../Environment';
import PostFX from '../PostFX';
import YachtModel from '../YachtModel';


function storyPath(c: CompiledYacht): { positions: THREE.Vector3[]; targets: THREE.Vector3[] } {
  const [x0, x1, , yMax, , zMax] = c.bounds;
  const L = x1 - x0;
  const cx = (x0 + x1) / 2;
  const H = Math.max(4, yMax);
  const B = zMax * 2;
  const rooms = c.decks.flatMap((d) => d.rooms);
  const salon = rooms.find((r) => r.kind === 'salon') ?? rooms.find((r) => r.enclosed)!;
  const mainY = salon.floorY;
  const aft = rooms.find((r) => r.kind === 'pool-deck' || r.kind === 'aft-deck') ?? salon;
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const positions = [
    P(cx - L * 2.4, 3.2, L * 1.6),
    P(cx - L * 0.95, H * 0.5 + L * 0.1, L * 0.8),
    P(x1 - L * 0.04, 1.4, B * 0.5 + Math.max(3, L * 0.07)),
    P(aft.bounds[0] - 2, mainY + Math.max(6, L * 0.14), B * 0.95),
    P(salon.bounds[0] - Math.max(6, L * 0.12), mainY + 1.75, B * 0.36),
    P(aft.bounds[0] + Math.max(2, L * 0.04), mainY + 1.25, Math.min(aft.bounds[3] - 0.7, B * 0.4)),
    P(cx - L * 0.35, L * 1.25 + H, L * 0.95),
    P(cx + L * 1.05, H * 0.38 + 2, L * 1.05),
  ];
  const targets = [
    P(cx, H * 0.35, 0),
    P(cx + L * 0.03, H * 0.3, 0),
    P(cx - L * 0.15, 1.2, B * 0.42),
    P(aft.centroid[0] + 2, mainY, 0),
    P(salon.bounds[0] + 2, mainY + 1.3, 0.4),
    P(aft.bounds[0] + Math.max(6, L * 0.12), mainY + 0.4, aft.bounds[3] - 0.5),
    P(cx, 0, 0),
    P(cx, H * 0.4, 0),
  ];
  return { positions, targets };
}

function Director({ slug }: { slug: YachtSlug }) {
  const compiled = useScene((s) => s.compiled);
  const { camera } = useThree();
  const reduced = useReducedMotion();
  const intro = useRef(reduced ? 1 : 0);
  const smooth = useRef(0);
  const path = useMemo(() => {
    if (!compiled || compiled.slug !== slug) return null;
    const p = storyPath(compiled);
    return {
      pos: new THREE.CatmullRomCurve3(p.positions, false, 'centripetal'),
      tgt: new THREE.CatmullRomCurve3(p.targets, false, 'centripetal'),
    };
  }, [compiled, slug]);
  const tmpP = useMemo(() => new THREE.Vector3(), []);
  const tmpT = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    if (!path) return;
    intro.current = Math.min(1, intro.current + dt / 5.5);
    const ease = 1 - Math.pow(1 - intro.current, 3);
    const target = storyProgress.value;
    smooth.current = reduced ? target : smooth.current + (target - smooth.current) * (1 - Math.exp(-dt * 3));
    // The intro dolly comes in from far beyond the first keyframe.
    const t = Math.min(1, Math.max(0, smooth.current));
    path.pos.getPoint(t, tmpP);
    path.tgt.getPoint(t, tmpT);
    if (ease < 1 && t < 0.05) {
      const start = path.pos.getPoint(0).multiplyScalar(1.7).setY(2.2);
      tmpP.lerpVectors(start, tmpP, ease);
    }
    if (!reduced) {
      tmpP.x += storyProgress.pointerX * 1.2;
      tmpP.y += storyProgress.pointerY * 0.6;
    }
    camera.position.copy(tmpP);
    look.copy(tmpT);
    camera.lookAt(look);
  });
  return null;
}

export default function HomeScene({ slug = 'g60', onReady }: { slug?: YachtSlug; onReady?: () => void }) {
  const config = useMemo(() => defaultConfiguration(slug), [slug]);
  const def = YACHTS[slug];
  const setEnv = useEnvironment((s) => s.set);
  useEffect(() => {
    setEnv({ time: 'golden-hour', location: 'mediterranean', waves: 0.3, wind: 0.25, haze: 0.15 });
    return () => useInteractions.getState().setNight(false);
  }, [setEnv]);
  const compiled = useScene((s) => s.compiled);
  return (
    <ExperienceCanvas label={`Cinematic 3D presentation of the ${def.name} at sea`} className="h-full w-full" camera={{ fov: 34, position: [-200, 4, 120] }}>
      <SkyRig shadowExtent={def.hull.length * 0.62 + 6} />
      <Ocean hull={compiled?.hull.waterlineEllipse()} />
      <Terrain />
      <YachtModel slug={slug} materials={config.materials} onReady={onReady} />
      <Director slug={slug} />
      <PostFX bloomIntensity={0.6} />
    </ExperienceCanvas>
  );
}
