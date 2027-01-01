'use client';
/**
 * Shared WebGL canvas wrapper.
 *
 *  - Detects WebGL 2 and renders an accessible fallback when unavailable.
 *  - Pauses rendering when the canvas is off-screen or the tab is hidden.
 *  - Handles WebGL context loss with a visible recovery action.
 *  - Runs the adaptive quality governor and exposes an opt-in debug hook.
 */
import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { FrameMonitor } from '@/engine/optimization/frameMonitor';
import { assessDevice, readDeviceSignals } from '@/engine/optimization/deviceProfile';
import { useQuality } from '@/hooks/useQuality';
import { useWebGLSupport } from '@/hooks/useWebGLSupport';
import { useScene } from '@/stores/scene';
import { captureFrame } from '@/engine/core/screenshot';
import { useEnvironment } from '@/stores/environment';
import { useSettings } from '@/stores/settings';
import { useWalkRuntime } from '@/stores/walkRuntime';
import WebGLUnavailable from './WebGLUnavailable';

export interface ExperienceCanvasProps {
  children: ReactNode;
  label: string;
  frameloop?: 'always' | 'demand';
  camera?: { fov?: number; position?: [number, number, number]; near?: number; far?: number };
  className?: string;
  fallback?: ReactNode;
  onCreated?: (state: RootState) => void;
}

function useElementVisible(ref: React.RefObject<HTMLElement | null>): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return visible;
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

/** Feeds frame times to the hysteresis monitor and adjusts the auto tier. */
function PerformanceGovernor() {
  const pref = useSettings((s) => s.quality);
  const activeTier = useSettings((s) => s.activeTier);
  const setActiveTier = useSettings((s) => s.setActiveTier);
  const monitor = useRef<FrameMonitor | null>(null);

  useEffect(() => {
    if (pref !== 'auto') return;
    // Initial estimate from device capabilities once per browsing session.
    if (!sessionStorage.getItem('velora:assessed')) {
      sessionStorage.setItem('velora:assessed', '1');
      const assessment = assessDevice(readDeviceSignals());
      setActiveTier(assessment.tier);
    }
  }, [pref, setActiveTier]);

  useEffect(() => {
    monitor.current = new FrameMonitor(activeTier);
  }, [activeTier, pref]);

  useFrame((_, delta) => {
    if (pref !== 'auto' || !monitor.current) return;
    const decision = monitor.current.sample(delta);
    if (decision.change !== 'none') setActiveTier(decision.tier);
  });
  return null;
}

/**
 * Shadow maps are anchored to the yacht (not the camera), so they only change
 * when casters move: slow wave motion and the odd door. Re-rendering them every
 * other frame halves the shadow pass on Medium and High; Ultra updates every frame.
 */
function ShadowScheduler() {
  const gl = useThree((s) => s.gl);
  const quality = useQuality();
  const interval = quality.tier === 'ultra' ? 1 : 2;
  const frame = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  useFrame(() => {
    frame.current = (frame.current + 1) % interval;
    if (frame.current === 0) gl.shadowMap.needsUpdate = true;
  }, -1);
  return null;
}

/** Opt-in diagnostics hook used by tests and performance inspection. */
function DebugHook() {
  const { gl, scene, camera, invalidate, setDpr, get } = useThree();
  const enabledRef = useRef(false);
  // Per-frame totals over the last 60 frames. A frame issues several render()
  // calls (shadows, reflection, post-processing), and shadow passes alternate
  // between frames, so averages describe the real cost.
  const history = useRef({ calls: [] as number[], triangles: [] as number[] });
  useFrame(() => {
    if (!enabledRef.current) return;
    const h = history.current;
    h.calls.push(gl.info.render.calls);
    h.triangles.push(gl.info.render.triangles);
    if (h.calls.length > 60) {
      h.calls.shift();
      h.triangles.shift();
    }
    gl.info.reset();
  }, -1000);
  useEffect(() => {
    const enabled = new URLSearchParams(window.location.search).has('debug') || localStorage.getItem('velora:debug') === '1';
    if (!enabled) return;
    enabledRef.current = true;
    gl.info.autoReset = false;
    const w = window as unknown as { __VELORA__?: unknown };
    w.__VELORA__ = {
      info: () => {
        const h = history.current;
        const avg = (a: number[]) => (a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length) : 0);
        return {
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
          calls: avg(h.calls),
          triangles: avg(h.triangles),
          programs: gl.info.programs?.length ?? 0,
        };
      },
      /** Yacht and visitor state for automated checks. */
      state: () => {
        const sceneState = useScene.getState();
        const walk = useWalkRuntime.getState().controller;
        return {
          slug: sceneState.compiled?.slug ?? null,
          built: Boolean(sceneState.build),
          contextLost: sceneState.contextLost,
          tier: useSettings.getState().activeTier,
          player: walk ? { x: walk.player.x, z: walk.player.z, deckId: walk.deckId, room: walk.room?.id ?? null, yaw: walk.yaw } : null,
        };
      },
      loseContext: () => gl.getContext().getExtension('WEBGL_lose_context')?.loseContext(),
      /** Sets environment values (time, location, waves...) for scripted captures. */
      setEnvironment: (values: Parameters<ReturnType<typeof useEnvironment.getState>['set']>[0]) => useEnvironment.getState().set(values),
      /** Renders one high-resolution frame and returns it as a data URL. */
      capture: async (scale = 1, type: 'image/png' | 'image/webp' = 'image/png') => {
        const blob = await captureFrame(gl, setDpr, invalidate, { scale, type, quality: 0.9 });
        return new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      },
      /** The walkthrough controller (yaw, pitch, teleport) when a walkthrough is running. */
      walk: () => useWalkRuntime.getState().controller,
      /** The default camera controls (showroom orbit controls), for scripted views. */
      controls: () => get().controls,
      scene,
      camera,
      invalidate,
    };
    return () => {
      enabledRef.current = false;
      gl.info.autoReset = true;
      delete w.__VELORA__;
    };
  }, [gl, scene, camera, invalidate, setDpr, get]);
  return null;
}

export default function ExperienceCanvas({ children, label, frameloop = 'always', camera, className, fallback, onCreated }: ExperienceCanvasProps) {
  const status = useWebGLSupport();
  const quality = useQuality();
  const [antialias] = useState(() => quality.antialias);
  const [epoch, setEpoch] = useState(0);
  const contextLost = useScene((s) => s.contextLost);
  const setContextLost = useScene((s) => s.setContextLost);
  const container = useRef<HTMLDivElement>(null);
  const onScreen = useElementVisible(container);
  const pageVisible = usePageVisible();

  useEffect(() => () => setContextLost(false), [setContextLost]);

  if (status === 'checking') {
    return <div className={className} aria-busy="true" aria-label={`${label} (loading)`} />;
  }
  if (status === 'unsupported') return <>{fallback ?? <WebGLUnavailable />}</>;

  const loop = !onScreen || !pageVisible || contextLost ? 'never' : frameloop;

  return (
    <div ref={container} className={className} role="region" aria-label={label}>
      <Canvas
        key={epoch}
        frameloop={loop}
        dpr={quality.dpr}
        shadows
        gl={{ antialias, powerPreference: 'high-performance', alpha: false, stencil: false, preserveDrawingBuffer: false }}
        camera={{ fov: camera?.fov ?? 40, position: camera?.position ?? [-40, 14, 32], near: camera?.near ?? 0.25, far: camera?.far ?? 32000 }}
        onCreated={(state) => {
          state.gl.toneMapping = THREE.AgXToneMapping;
          state.gl.outputColorSpace = THREE.SRGBColorSpace;
          state.gl.shadowMap.type = THREE.PCFSoftShadowMap;
          const canvas = state.gl.domElement;
          canvas.setAttribute('aria-hidden', 'true');
          canvas.addEventListener('webglcontextlost', (event) => {
            event.preventDefault();
            setContextLost(true);
          });
          onCreated?.(state);
        }}
        style={{ width: '100%', height: '100%', touchAction: 'none' }}
      >
        <PerformanceGovernor />
        <ShadowScheduler />
        <DebugHook />
        {children}
      </Canvas>
      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-navy-950/85 p-6 text-center" role="alertdialog" aria-labelledby="ctx-lost-title">
          <div className="max-w-sm">
            <p id="ctx-lost-title" className="font-display text-3xl text-ivory-50">
              The 3D view was interrupted
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ivory-300">
              Your graphics processor reset the rendering context, which can happen when memory runs low or drivers update. Your configuration is safe.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                className="bg-champagne-400 px-5 py-3 text-xs font-semibold tracking-[0.18em] text-navy-950 uppercase hover:bg-champagne-300"
                onClick={() => {
                  setContextLost(false);
                  setEpoch((e) => e + 1);
                }}
              >
                Restore 3D view
              </button>
              <button
                type="button"
                className="border border-ivory-300/40 px-5 py-3 text-xs font-semibold tracking-[0.18em] text-ivory-100 uppercase hover:border-ivory-100"
                onClick={() => {
                  useSettings.getState().setQuality('low');
                  setContextLost(false);
                  setEpoch((e) => e + 1);
                }}
              >
                Restore at low quality
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
