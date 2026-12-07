'use client';
/**
 * Photography studio scene: free camera with orbit, pan, zoom and WASD
 * flight, adjustable FOV and exposure, optional depth of field and
 * on-demand high-resolution capture.
 */
import { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { YACHTS } from '@/data/yachts';
import { cameraPose, type CameraPresetId } from '@/engine/controls/cameraPresets';
import { captureFrame } from '@/engine/core/screenshot';
import type { MaterialConfig } from '@/engine/materials/palette';
import { useScene } from '@/stores/scene';
import type { YachtSlug } from '@/types/yacht';
import ExperienceCanvas from '../ExperienceCanvas';
import { Ocean, SkyRig, Terrain } from '../Environment';
import PostFX from '../PostFX';
import YachtModel from '../YachtModel';

export interface PhotoApi {
  capture: (scale: number, type: 'image/png' | 'image/jpeg' | 'image/webp') => Promise<Blob>;
}

export type PhotoPreset = CameraPresetId | 'silhouette' | 'drone';

export interface PhotoSceneProps {
  slug: YachtSlug;
  materials: MaterialConfig;
  name: string;
  fov: number;
  exposure: number;
  dof: boolean;
  bokeh: number;
  preset: { id: PhotoPreset; nonce: number } | null;
  apiRef: RefObject<PhotoApi | null>;
}

function Studio(props: PhotoSceneProps) {
  const controls = useRef<CameraControls>(null);
  const compiled = useScene((s) => s.compiled);
  const { camera, gl, setDpr, invalidate } = useThree();
  const keys = useRef(new Set<string>());
  const focus = useRef(40);
  const orbitTarget = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = props.fov;
    cam.updateProjectionMatrix();
  }, [camera, props.fov]);

  useEffect(() => {
    gl.toneMappingExposure = props.exposure;
  });

  useEffect(() => {
    if (!compiled || compiled.slug !== props.slug || !controls.current) return;
    const id = props.preset?.id ?? 'hero';
    const [x0, x1, , yMax] = compiled.bounds;
    const L = x1 - x0;
    const pose =
      id === 'silhouette'
        ? { position: [x0 - L * 0.9, 1.2, -L * 0.25] as [number, number, number], target: [x1, yMax * 0.4, 0] as [number, number, number] }
        : id === 'drone'
          ? { position: [x1 + L * 0.3, L * 0.55, L * 0.6] as [number, number, number], target: [(x0 + x1) / 2, 0, 0] as [number, number, number] }
          : cameraPose(compiled, id);
    void controls.current.setLookAt(...pose.position, ...pose.target, props.preset !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiled, props.slug, props.preset?.nonce]);

  useEffect(() => {
    (props.apiRef as React.MutableRefObject<PhotoApi | null>).current = {
      capture: (scale, type) => captureFrame(gl, setDpr, invalidate, { scale, type, quality: 0.95 }),
    };
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const k = keys.current;
    const speed = (k.has('ShiftLeft') ? 18 : 6) * dt;
    if (k.has('KeyW')) void c.forward(speed, false);
    if (k.has('KeyS')) void c.forward(-speed, false);
    if (k.has('KeyA')) void c.truck(-speed, 0, false);
    if (k.has('KeyD')) void c.truck(speed, 0, false);
    if (k.has('KeyQ')) void c.truck(0, speed, false);
    if (k.has('KeyE')) void c.truck(0, -speed, false);
    focus.current = camera.position.distanceTo(c.getTarget(orbitTarget));
  });

  const def = YACHTS[props.slug];
  return (
    <>
      <SkyRig shadowExtent={def.hull.length * 0.62 + 6} />
      <Ocean hull={compiled?.hull.waterlineEllipse()} />
      <Terrain />
      <YachtModel slug={props.slug} materials={props.materials} name={props.name} />
      <CameraControls ref={controls} makeDefault maxPolarAngle={Math.PI * 0.499} minDistance={1} maxDistance={def.hull.length * 6} />
      <PostFX ao="tier" depthOfField={props.dof ? { distance: focus.current, range: Math.max(4, focus.current * 0.35), bokehScale: props.bokeh } : null} />
    </>
  );
}

export default function PhotoScene(props: PhotoSceneProps) {
  return (
    <ExperienceCanvas label={`Photography studio with the ${YACHTS[props.slug].name}`} className="absolute inset-0" camera={{ fov: props.fov, position: [-60, 12, 50] }}>
      <Studio {...props} />
    </ExperienceCanvas>
  );
}
