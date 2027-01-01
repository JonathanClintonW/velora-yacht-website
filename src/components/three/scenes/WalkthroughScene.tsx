'use client';
/**
 * First-person walkthrough scene. The camera is driven by the
 * WalkthroughController; only the current deck and its stair-connected
 * neighbours have their interiors built and rendered.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { YACHTS } from '@/data/yachts';
import { WalkthroughController } from '@/engine/controls/walkthroughController';
import type { MaterialConfig } from '@/engine/materials/palette';
import { useQuality } from '@/hooks/useQuality';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useInteractions } from '@/stores/interactions';
import { useScene } from '@/stores/scene';
import { useSettings } from '@/stores/settings';
import { useWalkRuntime } from '@/stores/walkRuntime';
import { useWalkthrough } from '@/stores/walkthrough';
import type { YachtSlug } from '@/types/yacht';
import { sound } from '@/engine/audio/sound';
import ExperienceCanvas from '../ExperienceCanvas';
import { Ocean, SkyRig, Terrain } from '../Environment';
import PostFX from '../PostFX';
import YachtModel from '../YachtModel';

export interface WalkthroughSceneProps {
  slug: YachtSlug;
  materials: MaterialConfig;
  name: string;
  startRoom: string | null;
}

function InteriorLights({ controller }: { controller: WalkthroughController }) {
  const quality = useQuality();
  const count = quality.interiorLights;
  // Wide downward spotlights standing in for the room's downlights: they light
  // the floor and furniture without painting a hot spot on the ceiling.
  const lights = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const l = new THREE.SpotLight('#ffe2bd', 0, 9, 1.25, 1, 1.4);
        l.castShadow = false;
        l.add(l.target);
        l.target.position.set(0, -1, 0);
        return l;
      }),
    [count],
  );
  const timer = useRef(0);
  useFrame((_, dt) => {
    timer.current -= dt;
    if (timer.current > 0) return;
    timer.current = 0.3;
    const deck = controller.world.deck(controller.deckId);
    const p = controller.player;
    const off = useInteractions.getState().lightsOff;
    const rooms = deck.rooms
      .filter((r) => r.enclosed && !off[r.id])
      .map((r) => ({ r, d: Math.hypot(r.centroid[0] - p.x, r.centroid[1] - p.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, count);
    lights.forEach((l, i) => {
      const e = rooms[i];
      if (!e) {
        l.intensity = 0;
        return;
      }
      // Just under the ceiling, aimed down: pooled light on the floor like the downlights it stands for.
      l.position.set(e.r.centroid[0], e.r.ceilingY - 0.05, e.r.centroid[1]);
      l.distance = Math.max(6, Math.sqrt(e.r.area) * 1.8);
      l.intensity = 4 + Math.min(7, e.r.area * 0.09);
    });
  });
  return (
    <>
      {lights.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </>
  );
}

function WalkContents({ slug, materials, name, startRoom }: WalkthroughSceneProps) {
  const compiled = useScene((s) => s.compiled);
  const build = useScene((s) => s.build);
  const { camera, gl, scene } = useThree();
  const reduced = useReducedMotion();
  const stableDeck = useSettings((s) => s.stableDeck);
  const motion = useRef<THREE.Group | null>(null);
  const controller = useWalkRuntime((s) => s.controller);
  const [activeDecks, setActiveDecks] = useState<string[]>([]);
  const setRuntime = useWalkRuntime((s) => s.setController);
  const def = YACHTS[slug];

  useEffect(() => {
    if (!compiled || compiled.slug !== slug) return;
    const c = new WalkthroughController(compiled, slug, startRoom);
    c.input.attach(gl.domElement);
    const runtime = useWalkRuntime.getState();
    c.world.doorBlocking = (id) => {
      const door = useScene.getState().build?.doors.get(id);
      const open = useInteractions.getState().toggles[id];
      return !open || (door ? door.amount < 0.8 : false);
    };
    c.listeners = {
      room: (deckId, room) => {
        useWalkthrough.getState().setLocation(slug, deckId, room?.id ?? null);
        const neighbours = new Set<string>([deckId]);
        for (const s of compiled.stairs) {
          if (s.lower === deckId) neighbours.add(s.upper);
          if (s.upper === deckId) neighbours.add(s.lower);
        }
        setActiveDecks([...neighbours].sort());
      },
      tour: (t) => runtime.setTour(t ? { ...t } : null),
      interrupt: () => useWalkthrough.getState().setMode('explore'),
      doorNeeded: (id) => {
        if (!useInteractions.getState().toggles[id]) {
          useInteractions.getState().toggle(id, true);
          if (useSettings.getState().audio) sound.play('door');
        }
      },
    };
    c.teleport(c.room?.id ?? compiled.decks[0]!.rooms[0]!.id);
    if (startRoom) c.teleport(startRoom);
    setRuntime(c);
    const lockChange = () => useWalkRuntime.getState().setPointerLocked(document.pointerLockElement === gl.domElement);
    document.addEventListener('pointerlockchange', lockChange);
    return () => {
      document.removeEventListener('pointerlockchange', lockChange);
      if (document.pointerLockElement === gl.domElement) document.exitPointerLock();
      c.dispose();
      setRuntime(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiled, slug]);

  // Save the last position periodically for the deck-plan "you were here" marker.
  useEffect(() => {
    if (!controller) return;
    const id = window.setInterval(() => {
      const p = controller.player;
      useWalkthrough.getState().savePosition(slug, { deckId: controller.deckId, x: p.x, z: p.z, yaw: controller.yaw });
    }, 2000);
    return () => window.clearInterval(id);
  }, [controller, slug]);

  // Tap / click-to-navigate: raycast the floor under the pointer and walk there.
  useEffect(() => {
    if (!controller || !build || !compiled) return;
    const raycaster = new THREE.Raycaster();
    const onTap = (event: Event) => {
      const { x, y } = (event as CustomEvent<{ x: number; y: number }>).detail;
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(build.root, true).filter((h) => h.face && h.face.normal.y > 0.6 && h.object.visible);
      const hit = hits[0];
      if (!hit) return;
      const p = hit.point.clone();
      if (motion.current && !stableDeck) p.applyMatrix4(motion.current.matrixWorld.clone().invert());
      const deck = [...compiled.decks].filter((d) => d.floorY <= p.y + 0.3).sort((a, b) => b.floorY - a.floorY)[0];
      if (deck) void controller.navigateTo({ deckId: deck.id, x: p.x, z: p.z });
    };
    window.addEventListener('velora:tap', onTap);
    return () => window.removeEventListener('velora:tap', onTap);
  }, [controller, build, compiled, gl, camera, stableDeck]);

  const focusTimer = useRef(0);
  const local = useMemo(() => new THREE.Vector3(), []);
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const motionQuat = useMemo(() => new THREE.Quaternion(), []);
  const settings = useRef({ sensitivity: 1, invertY: false, reducedMotion: false });

  useFrame((_, dt) => {
    if (!controller) return;
    const s = useSettings.getState();
    settings.current.sensitivity = s.lookSensitivity;
    settings.current.invertY = s.invertY;
    settings.current.reducedMotion = reduced;
    controller.update(dt, settings.current);
    const cam = camera as THREE.PerspectiveCamera;
    local.set(controller.player.x, controller.eyeY + controller.bobOffset, controller.player.z);
    euler.set(controller.pitch, -controller.yaw - Math.PI / 2, 0);
    quat.setFromEuler(euler);
    const m = motion.current;
    if (m && !stableDeck) {
      m.updateMatrixWorld();
      local.applyMatrix4(m.matrixWorld);
      quat.premultiply(m.getWorldQuaternion(motionQuat));
    }
    cam.position.copy(local);
    cam.quaternion.copy(quat);

    focusTimer.current -= dt;
    if (focusTimer.current <= 0 && compiled) {
      focusTimer.current = 0.15;
      useWalkRuntime.getState().setFocus(controller.focusTarget(compiled.interactables));
    }
  });

  useEffect(() => {
    (camera as THREE.PerspectiveCamera).fov = 70;
    (camera as THREE.PerspectiveCamera).near = 0.05;
    camera.updateProjectionMatrix();
  }, [camera]);

  void scene;
  return (
    <>
      <SkyRig shadowExtent={def.hull.length * 0.62 + 6} />
      <Ocean />
      <Terrain />
      <YachtModel
        slug={slug}
        materials={materials}
        name={name}
        mode="walkthrough"
        activeDecks={activeDecks}
        buoyancy={!stableDeck}
        motionRef={motion}
      />
      {controller && <InteriorLights controller={controller} />}
      <PostFX bloomIntensity={0.45} aoRadius={0.9} />
    </>
  );
}

export default function WalkthroughScene(props: WalkthroughSceneProps) {
  const def = YACHTS[props.slug];
  return (
    <ExperienceCanvas
      label={`First-person walkthrough of the ${def.name}. Use the room list, deck plan or guided tour for an alternative to pointer controls.`}
      className="absolute inset-0"
      camera={{ fov: 70, near: 0.05, position: [0, 3, 0] }}
    >
      <WalkContents {...props} />
    </ExperienceCanvas>
  );
}
