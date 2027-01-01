'use client';
/**
 * Procedural yacht in the scene. Builds (and disposes) the yacht for the
 * selected model, applies material configuration in place, animates onboard
 * systems toward the interaction store's targets and rides the waves.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { YACHTS } from '@/data/yachts';
import { getTimeOfDay } from '@/engine/environment/presets';
import { createWaveState, sampleBuoyancy } from '@/engine/environment/waves';
import { createInteriorProbeScene, disposeProbeScene } from '@/engine/materials/interiorProbe';
import { getMaterialLibrary } from '@/engine/materials/library';
import type { MaterialConfig } from '@/engine/materials/palette';
import { buildYacht, type YachtBuild } from '@/engine/yachts/builder';
import { loadCompiledYacht } from '@/engine/yachts/registry';
import { useQuality } from '@/hooks/useQuality';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useEnvironment } from '@/stores/environment';
import { useInteractions, type InteractionState } from '@/stores/interactions';
import { useScene } from '@/stores/scene';
import type { YachtSlug } from '@/types/yacht';

export type YachtViewMode = 'exterior' | 'cutaway' | 'walkthrough';

export interface YachtPose {
  x: number;
  z: number;
  yaw: number;
  wake: number;
  offsetX: number;
  offsetZ: number;
}

export interface YachtModelProps {
  slug: YachtSlug;
  materials: MaterialConfig;
  name?: string;
  mode?: YachtViewMode;
  cutawayDeck?: string | null;
  activeDecks?: string[];
  buoyancy?: boolean;
  /** External group transform (sailing heading etc.). */
  groupRef?: RefObject<THREE.Group | null>;
  /** Exposes the buoyancy group so cameras can ride with the yacht. */
  motionRef?: RefObject<THREE.Group | null>;
  poseRef?: RefObject<YachtPose>;
  /** Extra pitch/roll intensity (sailing at speed). */
  motionScale?: number;
  onReady?: (build: YachtBuild) => void;
}

const DEFAULT_TARGET: Record<string, number> = { loungers: 0.55 };

export default function YachtModel({
  slug,
  materials,
  name = '',
  mode = 'exterior',
  cutawayDeck = null,
  activeDecks,
  buoyancy = true,
  groupRef,
  motionRef,
  poseRef,
  motionScale = 1,
  onReady,
}: YachtModelProps) {
  const quality = useQuality();
  const reduced = useReducedMotion();
  const def = YACHTS[slug];
  const library = useMemo(() => getMaterialLibrary(quality), [quality]);
  const [build, setBuild] = useState<YachtBuild | null>(null);
  const setScene = useScene((s) => s.setBuild);
  const setCompiled = useScene((s) => s.setCompiled);
  const setProgress = useScene((s) => s.setProgress);
  const motion = useRef<THREE.Group>(null);
  const smoothed = useRef({ heave: 0, pitch: 0, roll: 0 });
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const gl = useThree((s) => s.gl);

  // Warm room probe for interior image-based lighting (one per renderer, so it
  // is regenerated after a context-loss remount).
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = createInteriorProbeScene();
    const target = pmrem.fromScene(room, 0.02);
    pmrem.dispose();
    disposeProbeScene(room);
    library.setInteriorEnvironment(target.texture, 0.55);
    return () => {
      library.setInteriorEnvironment(null);
      target.dispose();
    };
  }, [gl, library]);

  const buildTier = quality.tier;
  useEffect(() => {
    let cancelled = false;
    let current: YachtBuild | null = null;
    setProgress({ stage: 'Loading yacht data', fraction: 0.02 });
    const lib = getMaterialLibrary(quality);
    loadCompiledYacht(slug, !quality.decorativeFurniture)
      .then((compiled) => {
        if (cancelled) return null;
        setCompiled(compiled);
        return buildYacht(def, compiled, lib, quality, (stage, fraction) => {
          if (!cancelled) setProgress({ stage, fraction });
        });
      })
      .then((b) => {
        if (!b) return;
        if (cancelled) {
          b.dispose();
          return;
        }
        current = b;
        setBuild(b);
        setScene(b);
        setProgress(null);
        onReadyRef.current?.(b);
      })
      .catch((error: unknown) => {
        console.error('[VELORA] Failed to build yacht', error);
        setProgress({ stage: 'The yacht could not be generated. Please reload the page.', fraction: 0 });
      });
    return () => {
      cancelled = true;
      if (current) current.dispose();
      setScene(null);
      setBuild(null);
    };
    // Rebuild only when the yacht or the geometry tier changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, buildTier]);

  // Materials are updated in place — no geometry regeneration.
  useEffect(() => {
    library.applyConfig(materials);
  }, [library, materials]);

  useEffect(() => {
    build?.setName(name);
  }, [build, name, materials.hullColor]);

  // Onboard systems: transient subscription, no React re-render per change.
  const time = useEnvironment((s) => s.time);
  useEffect(() => {
    if (!build) return;
    const presetNight = getTimeOfDay(time).night;
    const apply = (s: InteractionState) => {
      for (const [id, door] of build.doors) door.target = s.toggles[id] ? 1 : 0;
      const night = s.night || presetNight;
      for (const [id, part] of build.animated) {
        const toggled = s.toggles[id];
        if (part.kind === 'curtains') part.target = s.curtains[part.roomId ?? ''] ? 1 : 0;
        else if (part.kind === 'loungers') part.target = toggled ? 0.02 : (DEFAULT_TARGET.loungers ?? 0.5);
        else if (part.kind === 'pool-light' || part.kind === 'jacuzzi') part.target = toggled ?? night ? 1 : 0;
        else part.target = toggled ? 1 : 0;
      }
      for (const d of build.decks) for (const room of d.deck.rooms) if (room.enclosed) build.setRoomLights(room.id, !s.lightsOff[room.id]);
      library.setNight(night);
      library.setAmbientIntensity(s.ambient);
    };
    apply(useInteractions.getState());
    return useInteractions.subscribe(apply);
  }, [build, library, time]);

  // Visibility per view mode, building interiors lazily.
  const deckKey = activeDecks?.join(',') ?? '';
  useEffect(() => {
    if (!build) return;
    // The hull shell is single-sided so views out through hull windows stay
    // clear from inside; a cut-away looks into the hull from above, where its
    // inner face must read as the hull side rather than vanish.
    const hullMat = library.get('hull');
    const side = mode === 'cutaway' ? THREE.DoubleSide : THREE.FrontSide;
    if (hullMat.side !== side) {
      hullMat.side = side;
      hullMat.needsUpdate = true;
    }
    const cut = build.decks.find((d) => d.id === cutawayDeck);
    for (const d of build.decks) {
      if (mode === 'exterior') {
        d.shell.visible = true;
        d.roofs.visible = true;
        d.interior.visible = false;
      } else if (mode === 'cutaway' && cut) {
        const above = d.deck.floorY > cut.deck.floorY + 0.01;
        d.shell.visible = !above;
        d.roofs.visible = !above && d.id !== cut.id;
        if (d.id === cut.id) build.ensureInterior(d.id);
        d.interior.visible = d.id === cut.id;
        d.ceilings.visible = false;
      } else {
        d.shell.visible = true;
        d.roofs.visible = true;
        const on = activeDecks?.includes(d.id) ?? false;
        if (on) build.ensureInterior(d.id);
        d.interior.visible = on;
        d.ceilings.visible = true;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, mode, cutawayDeck, deckKey]);

  const wavesSetting = useEnvironment((s) => s.waves);
  const wind = useEnvironment((s) => s.wind);
  const waveState = useMemo(() => createWaveState(quality.waveCount, wavesSetting * 1.1, wind), [quality.waveCount, wavesSetting, wind]);

  useFrame((state, delta) => {
    library.tick(state.clock.elapsedTime);
    if (!build) return;
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * (reduced ? 30 : 4));
    for (const door of build.doors.values()) {
      if (Math.abs(door.amount - door.target) > 0.001) door.apply(door.amount + (door.target - door.amount) * k);
    }
    for (const part of build.animated.values()) {
      if (Math.abs(part.amount - part.target) > 0.001) part.apply(part.amount + (part.target - part.amount) * k);
    }
    for (const s of build.spinners) {
      if (s.userData.spin) s.rotation.y += delta * (s.userData.spin as number) * (reduced ? 0.2 : 1);
      if (s.userData.bubbles && s.visible) {
        s.children.forEach((b) => {
          const ph = (b.userData.phase as number) + state.clock.elapsedTime * 1.6;
          b.position.y = (ph % 1) * 0.12;
        });
      }
    }
    const g = motion.current;
    if (!g) return;
    if (buoyancy && !reduced) {
      const pose = poseRef?.current;
      const pz = sampleBuoyancy(waveState, def.hull.length, def.hull.beam, state.clock.elapsedTime, pose?.offsetX ?? 0, pose?.offsetZ ?? 0);
      const s = smoothed.current;
      const kk = 1 - Math.exp(-delta * 2.2);
      s.heave += (pz.heave - s.heave) * kk;
      s.pitch += (pz.pitch * motionScale - s.pitch) * kk;
      s.roll += (pz.roll * motionScale - s.roll) * kk;
      g.position.y = s.heave;
      g.rotation.z = s.pitch;
      g.rotation.x = s.roll;
    } else {
      g.position.y = 0;
      g.rotation.set(0, 0, 0);
    }
  });

  useEffect(() => {
    if (motionRef) (motionRef as React.MutableRefObject<THREE.Group | null>).current = motion.current;
  });

  return (
    <group ref={groupRef}>
      <group ref={motion}>{build && <primitive object={build.root} />}</group>
    </group>
  );
}
