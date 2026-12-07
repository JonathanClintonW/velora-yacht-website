'use client';
/**
 * 3D showroom scene: orbit/zoom/pan camera with cinematic presets, technical
 * hotspots, dimension overlays, cut-away interior view, ocean or studio
 * presentation and on-demand screenshots.
 */
import { CameraControls, Html, Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { YACHTS } from '@/data/yachts';
import { cameraPose, cutawayPose, orbitLimits, type CameraPresetId } from '@/engine/controls/cameraPresets';
import { captureFrame } from '@/engine/core/screenshot';
import type { MaterialConfig } from '@/engine/materials/palette';
import { buildHotspots, type Hotspot } from '@/engine/yachts/hotspots';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useScene } from '@/stores/scene';
import type { YachtSlug } from '@/types/yacht';
import { formatNumber } from '@/utils/format';
import ExperienceCanvas from '../ExperienceCanvas';
import { Ocean, SkyRig, StudioRig, Terrain } from '../Environment';
import PostFX from '../PostFX';
import YachtModel from '../YachtModel';

export interface ShowroomApi {
  screenshot: (scale?: number) => Promise<Blob>;
  reset: () => void;
}

export interface ShowroomSceneProps {
  slug: YachtSlug;
  materials: MaterialConfig;
  name?: string;
  envMode: 'ocean' | 'studio';
  viewMode: 'exterior' | 'interior';
  cutawayDeck: string | null;
  preset: { id: CameraPresetId; nonce: number } | null;
  autorotate: boolean;
  showHotspots: boolean;
  showDimensions: boolean;
  activeHotspot: string | null;
  onHotspot: (h: Hotspot | null) => void;
  apiRef: RefObject<ShowroomApi | null>;
  /** Hide UI overlays inside the canvas (photography). */
  className?: string;
}

function Dimensions({ slug }: { slug: YachtSlug }) {
  const compiled = useScene((s) => s.compiled);
  if (!compiled) return null;
  const def = YACHTS[slug];
  const [x0, x1, , yMax, zMin, zMax] = compiled.bounds;
  const keel = -def.hull.draft;
  const z = zMax + 1.2;
  const label = (text: string) => (
    <div className="pointer-events-none border border-champagne-400/60 bg-navy-950/85 px-2 py-1 text-[0.65rem] font-semibold tracking-[0.14em] whitespace-nowrap text-champagne-200 uppercase">{text}</div>
  );
  const color = '#d4ba83';
  return (
    <group>
      <Line points={[[x0, 0.05, z], [x1, 0.05, z]]} color={color} lineWidth={1.5} />
      <Line points={[[x0, -0.3, z], [x0, 0.4, z]]} color={color} lineWidth={1.5} />
      <Line points={[[x1, -0.3, z], [x1, 0.4, z]]} color={color} lineWidth={1.5} />
      <Html position={[(x0 + x1) / 2, 0.5, z]} center zIndexRange={[20, 0]}>
        {label(`LOA ${formatNumber(def.specs.lengthM, 1)} m`)}
      </Html>
      <Line points={[[x0 - 1.5, 0.2, zMin], [x0 - 1.5, 0.2, zMax]]} color={color} lineWidth={1.5} />
      <Html position={[x0 - 1.5, 0.6, 0]} center zIndexRange={[20, 0]}>
        {label(`Beam ${formatNumber(def.specs.beamM, 1)} m`)}
      </Html>
      <Line points={[[x1 + 1.5, keel, 0], [x1 + 1.5, yMax, 0]]} color={color} lineWidth={1.5} />
      <Html position={[x1 + 1.5, (keel + yMax) / 2, 0]} center zIndexRange={[20, 0]}>
        {label(`Height ${formatNumber(yMax - keel, 1)} m · draft ${formatNumber(def.specs.draftM, 1)} m`)}
      </Html>
    </group>
  );
}

function Hotspots({ slug, active, onSelect }: { slug: YachtSlug; active: string | null; onSelect: (h: Hotspot | null) => void }) {
  const compiled = useScene((s) => s.compiled);
  const spots = useMemo(() => (compiled ? buildHotspots(YACHTS[slug], compiled) : []), [compiled, slug]);
  return (
    <>
      {spots.map((h, i) => (
        <Html key={h.id} position={h.position} center zIndexRange={[30, 0]}>
          <button
            type="button"
            onClick={() => onSelect(active === h.id ? null : h)}
            aria-pressed={active === h.id}
            aria-label={`Hotspot ${i + 1}: ${h.title}`}
            className={`grid size-7 place-items-center rounded-full border text-[0.7rem] font-bold shadow-lg transition-transform hover:scale-110 ${active === h.id ? 'border-navy-950 bg-champagne-300 text-navy-950' : 'border-champagne-300 bg-navy-950/80 text-champagne-200'}`}
          >
            {i + 1}
          </button>
        </Html>
      ))}
    </>
  );
}

function ShowroomContents(props: ShowroomSceneProps) {
  const controls = useRef<CameraControls>(null);
  const compiled = useScene((s) => s.compiled);
  const build = useScene((s) => s.build);
  const reduced = useReducedMotion();
  const { gl, setDpr, invalidate } = useThree();
  const def = YACHTS[props.slug];
  const interacting = useRef(false);
  const ready = build && compiled && compiled.slug === props.slug;

  const goTo = (pose: { position: [number, number, number]; target: [number, number, number] }, smooth = !reduced) => {
    // Presets are composed for a wide viewport; pull back on narrower ones
    // (configurator side panel, portrait phones) so the whole yacht stays in frame.
    const size = gl.domElement.getBoundingClientRect();
    const aspect = size.height > 0 ? size.width / size.height : 1.7;
    const fit = Math.min(2.4, Math.max(1, Math.pow(1.7 / aspect, 0.85)));
    const [tx, ty, tz] = pose.target;
    const [px, py, pz] = pose.position;
    void controls.current?.setLookAt(tx + (px - tx) * fit, ty + (py - ty) * fit, tz + (pz - tz) * fit, tx, ty, tz, smooth);
  };

  // Initial framing per yacht.
  useEffect(() => {
    if (!ready || !compiled) return;
    const limits = orbitLimits(compiled);
    if (controls.current) {
      controls.current.minDistance = limits.min;
      controls.current.maxDistance = limits.max;
    }
    goTo(cameraPose(compiled, 'hero'), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, compiled]);

  useEffect(() => {
    if (!ready || !compiled || !props.preset) return;
    goTo(cameraPose(compiled, props.preset.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.preset?.nonce]);

  useEffect(() => {
    if (!ready || !compiled) return;
    if (props.viewMode === 'interior' && props.cutawayDeck) goTo(cutawayPose(compiled, props.cutawayDeck));
    else if (props.viewMode === 'exterior') goTo(cameraPose(compiled, 'hero'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.viewMode, props.cutawayDeck, ready]);

  useEffect(() => {
    (props.apiRef as React.MutableRefObject<ShowroomApi | null>).current = {
      screenshot: (scale = 2) => captureFrame(gl, setDpr, invalidate, { scale, type: 'image/png' }),
      reset: () => compiled && goTo(cameraPose(compiled, 'hero')),
    };
  });

  useFrame((_, delta) => {
    if (props.autorotate && !interacting.current && controls.current && !reduced) {
      controls.current.azimuthAngle += delta * 0.12;
    }
  });

  const shadowExtent = def.hull.length * 0.62 + 6;
  return (
    <>
      {props.envMode === 'ocean' ? (
        <>
          <SkyRig shadowExtent={shadowExtent} />
          <Ocean hull={compiled?.hull.waterlineEllipse()} />
          <Terrain />
        </>
      ) : (
        <StudioRig floorY={-def.hull.draft - 0.5} extent={def.hull.length * 0.75} hull={compiled?.slug === props.slug ? compiled.hull : undefined} />
      )}
      <YachtModel
        slug={props.slug}
        materials={props.materials}
        name={props.name}
        mode={props.viewMode === 'interior' ? 'cutaway' : 'exterior'}
        cutawayDeck={props.cutawayDeck}
        buoyancy={props.envMode === 'ocean'}
      />
      {ready && props.showDimensions && <Dimensions slug={props.slug} />}
      {ready && props.showHotspots && props.viewMode === 'exterior' && <Hotspots slug={props.slug} active={props.activeHotspot} onSelect={props.onHotspot} />}
      <CameraControls
        ref={controls}
        makeDefault
        maxPolarAngle={Math.PI * 0.497}
        smoothTime={0.6}
        draggingSmoothTime={0.12}
        onStart={() => {
          interacting.current = true;
        }}
        onEnd={() => {
          interacting.current = false;
        }}
      />
      <PostFX bloomIntensity={0.42} />
    </>
  );
}

export default function ShowroomScene(props: ShowroomSceneProps) {
  const def = YACHTS[props.slug];
  return (
    <ExperienceCanvas
      label={`Interactive 3D model of the ${def.name}. Use the controls panel or keyboard to change views.`}
      className={props.className ?? 'absolute inset-0'}
      camera={{ fov: 38, position: [-def.hull.length, def.hull.length * 0.4, def.hull.length * 0.8] }}
    >
      <ShowroomContents {...props} />
    </ExperienceCanvas>
  );
}
