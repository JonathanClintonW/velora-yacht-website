'use client';
/**
 * Environment rig.
 *
 *  - SkyRig: photographic HDRI sky (background, image-based lighting and the
 *    sun light derived from the same photograph), plus matching haze.
 *  - Ocean: Gerstner ocean reflecting that sky, with optional planar
 *    reflections of the yacht on Ultra.
 *  - Terrain: real coastline (elevation + satellite imagery) for the location.
 *  - StudioRig: neutral gallery presentation for the configurator.
 *
 * Sky, ocean and terrain share one set of sky uniforms, so the horizon, its
 * reflection and the haze on the mountains always agree.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { assetUrl, skyAsset } from '@/data/assets';
import type { HullModel } from '@/engine/geometry/hullModel';
import { createHullMask } from '@/engine/environment/hullMask';
import { getLocation, getTimeOfDay } from '@/engine/environment/presets';
import {
  createHullMaskUniforms,
  createOceanGeometry,
  createOceanMaterial,
  createSkyMaterial,
  createSkyUniforms,
  WATER_UNIFORMS,
} from '@/engine/environment/shaders';
import { loadTerrain, type TerrainBuild } from '@/engine/environment/terrain';
import { createWaveState, maxAmplitude, packPhases, packWaves } from '@/engine/environment/waves';
import { getTextureManager } from '@/engine/materials/textureManager';
import { useQuality } from '@/hooks/useQuality';
import { useEnvironment } from '@/stores/environment';
import { useInteractions } from '@/stores/interactions';
import { useScene } from '@/stores/scene';

/** Sky uniforms shared by the sky dome, the ocean and the terrain haze. */
const SKY = createSkyUniforms();
/** Terrain uniforms read by the ocean for shallow-water colour near coasts. */
const TERRAIN = {
  uTerrainMap: { value: null as THREE.Texture | null },
  uTerrainOn: { value: 0 },
  uTerrainSize: { value: 20000 },
  uTerrainRot: { value: new THREE.Vector2(1, 0) },
};

/** Ocean radius: wide enough to reach the far edge of every coastline. */
const OCEAN_RADIUS = 16000;

export interface EnvironmentValues {
  preset: ReturnType<typeof getTimeOfDay>;
  loc: ReturnType<typeof getLocation>;
  /** Direction toward the sun (or moon) after rotating the photographed sky. */
  sun: THREE.Vector3;
  sunColor: THREE.Color;
  skyRotation: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  irradiance: THREE.Color;
  deep: THREE.Color;
  scatter: THREE.Color;
  haze: number;
  light: number;
  clarity: number;
}

/** Derived environment values (recomputed only when the store changes). */
export function useEnvironmentValues(): EnvironmentValues {
  const time = useEnvironment((s) => s.time);
  const location = useEnvironment((s) => s.location);
  const haze = useEnvironment((s) => s.haze);
  const light = useEnvironment((s) => s.light);
  const clarity = useEnvironment((s) => s.clarity);
  return useMemo(() => {
    const preset = getTimeOfDay(time);
    const loc = getLocation(location);
    const asset = skyAsset(preset.id);
    const target = THREE.MathUtils.degToRad(preset.sunAzimuth);
    const [sx, sy, sz] = asset?.sunDir ?? [0, 1, 0];
    const skyRotation = target - Math.atan2(sz, sx);
    // A compact sun in the photograph sets the light's elevation; diffuse or
    // below-horizon skies use the preset's light elevation instead.
    const compact = (asset?.sunSolidAngle ?? 1) < 0.01 && sy > 0;
    const elevation = compact ? Math.asin(sy) : THREE.MathUtils.degToRad(preset.lightElevation);
    const sun = new THREE.Vector3(Math.cos(elevation) * Math.cos(target), Math.sin(elevation), Math.cos(elevation) * Math.sin(target)).normalize();
    const k = preset.skyIntensity;
    const rgb = (c: [number, number, number] | undefined, fallback: [number, number, number]) => new THREE.Color().setRGB(...(c ?? fallback));
    const zenith = rgb(asset?.zenith, [0.2, 0.3, 0.5]).multiplyScalar(k);
    const horizon = rgb(asset?.horizon, [0.6, 0.65, 0.7]).multiplyScalar(k);
    const irradiance = rgb(asset?.irradiance, [0.5, 0.55, 0.6]).multiplyScalar(k);
    const sunColor = compact ? rgb(asset?.sunColor, [1, 0.95, 0.85]) : horizon.clone().multiplyScalar(1 / Math.max(horizon.r, horizon.g, horizon.b, 1e-6));
    const tint = new THREE.Color(loc.waterTint);
    const deep = new THREE.Color(preset.water.deep).lerp(tint.clone().multiplyScalar(0.55), loc.waterTintAmount * 0.6);
    const scatter = new THREE.Color(preset.water.scatter).lerp(tint, loc.waterTintAmount * (0.4 + clarity * 0.6));
    return { preset, loc, sun, sunColor, skyRotation, zenith, horizon, irradiance, deep, scatter, haze, light, clarity };
  }, [time, location, haze, light, clarity]);
}

const skyCache = new Map<string, Promise<THREE.Texture>>();
function loadSky(id: string, small: boolean): Promise<THREE.Texture> {
  const key = `${id}:${small ? 'sm' : 'lg'}`;
  let pending = skyCache.get(key);
  if (!pending) {
    pending = new THREE.TextureLoader().loadAsync(assetUrl(`sky/${id}${small ? '-sm' : ''}.webp`)).then((tex) => {
      // Values are tone-encoded radiance (decoded in the shader), not colours.
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = 4;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      return tex;
    });
    pending.catch(() => skyCache.delete(key));
    skyCache.set(key, pending);
  }
  return pending;
}

/** Renders the sky into a PMREM environment map (regenerated only when the sky changes). */
function useSkyEnvironment(material: THREE.ShaderMaterial, key: string, size: number) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const handle = window.setTimeout(() => {
      const envScene = new THREE.Scene();
      const geo = new THREE.SphereGeometry(10, 48, 24);
      envScene.add(new THREE.Mesh(geo, material));
      const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
      const cam = new THREE.CubeCamera(0.1, 100, rt);
      const prevTone = gl.toneMapping;
      gl.toneMapping = THREE.NoToneMapping;
      cam.update(gl, envScene);
      gl.toneMapping = prevTone;
      const pmrem = new THREE.PMREMGenerator(gl);
      const env = pmrem.fromCubemap(rt.texture);
      const prev = scene.environment;
      scene.environment = env.texture;
      if (prev && prev !== env.texture) prev.dispose();
      pmrem.dispose();
      rt.dispose();
      geo.dispose();
    }, 30);
    return () => window.clearTimeout(handle);
  }, [gl, scene, material, key, size]);
  useEffect(
    () => () => {
      scene.environment?.dispose();
      scene.environment = null;
    },
    [scene],
  );
}

export interface SkyRigProps {
  /** Half-size of the area that must receive sun shadows (yacht bounds). */
  shadowExtent?: number;
  shadowCenter?: [number, number, number];
}

export function SkyRig({ shadowExtent = 40, shadowCenter = [0, 0, 0] }: SkyRigProps) {
  const quality = useQuality();
  const v = useEnvironmentValues();
  const { scene, gl } = useThree();
  const sky = useMemo(() => createSkyMaterial(SKY), []);
  const sun = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const small = quality.tier === 'low' || quality.tier === 'medium';
  const [loaded, setLoaded] = useState<string | null>(null);

  // Photographic sky for this time of day (keeps the previous one until ready).
  useEffect(() => {
    let alive = true;
    void loadSky(v.preset.id, small).then((tex) => {
      if (!alive) return;
      SKY.uSky.value = tex;
      SKY.uSkyReady.value = 1;
      setLoaded(`${v.preset.id}:${small}`);
    });
    return () => {
      alive = false;
    };
  }, [v.preset.id, small]);

  useEffect(() => {
    const u = SKY;
    u.uSkyRotation.value = v.skyRotation;
    u.uSkyIntensity.value = v.preset.skyIntensity;
    u.uZenith.value.copy(v.zenith);
    u.uHorizon.value.copy(v.horizon);
    // Below the horizon the dome stands for the sea: upwelling deep-water colour
    // plus a little reflected sky. It is what downward-facing surfaces receive as
    // bounce light, and what a hull window shows below a passing crest.
    const ed = v.irradiance.clone().add(v.sunColor.clone().multiplyScalar(v.preset.sunIntensity * Math.max(v.sun.y, 0) * 0.45));
    u.uGround.value.copy(v.deep).multiplyScalar(0.28).multiply(ed).add(v.horizon.clone().multiplyScalar(0.05));
    u.uSunDir.value.copy(v.sun);
    u.uSunColor.value.copy(v.sunColor);
    // Haze takes the colour of the horizon sky, so distant land fades into it.
    u.uFogColor.value.copy(v.horizon).multiplyScalar(0.95);
    u.uFogDensity.value = v.preset.haze * (1 + v.haze * 2.5);
    gl.toneMappingExposure = v.preset.exposure * v.light;
    scene.environmentIntensity = v.preset.envIntensity * v.light;
    if (sun.current) {
      sun.current.color.copy(v.sunColor);
      sun.current.intensity = v.preset.sunIntensity * v.light;
    }
  }, [v, scene, gl]);

  useEffect(() => () => {
    scene.fog = null;
    sky.dispose();
  }, [scene, sky]);

  useSkyEnvironment(sky, `${loaded}:${v.preset.id}:${v.skyRotation.toFixed(3)}`, quality.envMapSize);

  useFrame((state) => {
    SKY.uTime.value = state.clock.elapsedTime;
    if (sun.current) {
      const c = shadowCenter;
      sun.current.position.set(c[0] + v.sun.x * 160, c[1] + Math.max(0.12, v.sun.y) * 160, c[2] + v.sun.z * 160);
      target.position.set(c[0], c[1], c[2]);
    }
  });

  const shadowSize = quality.shadowMapSize;
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-1000} scale={1000} material={sky}>
        <sphereGeometry args={[1, 48, 24]} />
      </mesh>
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        castShadow={quality.shadows}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={3}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={1}
        shadow-camera-far={400}
      />
    </>
  );
}

export interface OceanProps {
  /** Live yacht pose for the wake: x, z, yaw, wake strength and wave-field offset (sailing). */
  yachtRef?: React.RefObject<{ x: number; z: number; yaw: number; wake: number; offsetX: number; offsetZ: number }>;
}

/**
 * The sea. It reads the current yacht from the scene store and keeps itself out
 * of the hull with a per-yacht mask that follows the yacht's live transform
 * (buoyancy, heading), so no cabin, garage or cut-away ever shows sea water.
 */
export function Ocean({ yachtRef }: OceanProps) {
  const quality = useQuality();
  const v = useEnvironmentValues();
  const wavesSetting = useEnvironment((s) => s.waves);
  const wind = useEnvironment((s) => s.wind);
  const night = useInteractions((s) => s.night);
  const compiled = useScene((s) => s.compiled);
  const { gl, scene } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => createOceanGeometry(OCEAN_RADIUS, quality.waterSegments), [quality.waterSegments]);
  const maskUniforms = useMemo(() => createHullMaskUniforms(), []);
  const material = useMemo(() => {
    const m = createOceanMaterial(SKY, getTextureManager().placeholderNormal, maskUniforms);
    Object.assign(m.uniforms, TERRAIN);
    return m;
  }, [maskUniforms]);
  const waveState = useMemo(() => createWaveState(quality.waveCount, wavesSetting * 1.1, wind), [quality.waveCount, wavesSetting, wind]);

  // Hull mask for the current yacht (rebuilt only when the yacht changes).
  const hull = compiled?.hull ?? null;
  useEffect(() => {
    if (!hull) {
      maskUniforms.uHullMaskOn.value = 0;
      (material.uniforms.uHull!.value as THREE.Vector4).set(0, 1, 1, 0);
      return;
    }
    const mask = createHullMask(hull);
    maskUniforms.uHullMask.value = mask.texture;
    maskUniforms.uHullRange.value.set(mask.x0, 1 / (mask.x1 - mask.x0), mask.y0, 1 / (mask.y1 - mask.y0));
    const e = hull.waterlineEllipse();
    (material.uniforms.uHull!.value as THREE.Vector4).set(e.cx, e.halfLength, e.halfBeam, 1);
    return () => {
      maskUniforms.uHullMaskOn.value = 0;
      maskUniforms.uHullMask.value = null;
      mask.dispose();
    };
  }, [hull, maskUniforms, material]);

  useEffect(() => {
    material.uniforms.uDetailDistance!.value = quality.drawDistance;
  }, [material, quality.drawDistance]);

  // The faceted hull mesh lies slightly inside the true hull curve (more so on
  // coarse tiers): keep the water up to that chord error so no gap opens at the hull.
  useEffect(() => {
    if (!hull) return;
    const spacing = hull.params.length / quality.hullStations;
    maskUniforms.uHullMargin.value = 0.025 + Math.min(0.12, (spacing * spacing) / 12);
  }, [hull, quality.hullStations, maskUniforms]);

  useEffect(() => {
    let alive = true;
    void getTextureManager()
      .load({ kind: 'water-normal', size: quality.tier === 'low' ? 256 : 512, seed: 3 })
      .then((tex) => {
        if (alive) material.uniforms.uNormalMap!.value = tex;
      });
    return () => {
      alive = false;
    };
  }, [material, quality.tier]);

  useEffect(() => {
    const packed = packWaves(waveState);
    const phases = packPhases(waveState);
    const arr = material.uniforms.uWaves!.value as THREE.Vector4[];
    const ph = material.uniforms.uPhase!.value as number[];
    for (let i = 0; i < arr.length; i++) {
      arr[i]!.set(packed[i * 4]!, packed[i * 4 + 1]!, packed[i * 4 + 2]!, packed[i * 4 + 3]!);
      ph[i] = phases[i]!;
    }
    material.uniforms.uWaveCount!.value = waveState.waves.length;
    material.uniforms.uMaxAmp!.value = Math.max(0.05, maxAmplitude(waveState));
    material.uniforms.uNormalScale!.value = 0.09 + wind * 0.12;
    material.uniforms.uWind!.value = wind;
  }, [material, waveState, wind]);

  useEffect(() => {
    const u = material.uniforms;
    // Water-leaving radiance is only a few percent of the sky's: scale the palette accordingly.
    (u.uDeep!.value as THREE.Color).copy(v.deep).multiplyScalar(0.2);
    (u.uScatter!.value as THREE.Color).copy(v.scatter).multiplyScalar(0.45);
    (u.uSkyIrradiance!.value as THREE.Color).copy(v.irradiance).multiplyScalar(v.light);
    u.uSunIntensity!.value = v.preset.sunIntensity * v.light;
    u.uClarity!.value = v.clarity;
    // Views into the sea from inside the yacht share the same water.
    WATER_UNIFORMS.uWaterDeep.value.copy(u.uDeep!.value as THREE.Color);
    WATER_UNIFORMS.uWaterScatter.value.copy(u.uScatter!.value as THREE.Color);
    WATER_UNIFORMS.uWaterIrradiance.value.copy(u.uSkyIrradiance!.value as THREE.Color);
    WATER_UNIFORMS.uWaterSunColor.value.copy(v.sunColor);
    WATER_UNIFORMS.uWaterSunDir.value.copy(v.sun);
    WATER_UNIFORMS.uWaterSunIntensity.value = v.preset.sunIntensity * v.light;
    WATER_UNIFORMS.uWaterClarity.value = v.clarity;
  }, [material, v]);

  useEffect(() => {
    material.uniforms.uNightGlow!.value = night || v.preset.night ? 1 : 0;
  }, [material, night, v.preset.night]);

  // World → hull-local transform, read during rendering (after every frame
  // callback has moved the yacht and the matrices are current).
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.onBeforeRender = () => {
      const build = useScene.getState().build;
      const ready = Boolean(build && maskUniforms.uHullMask.value);
      maskUniforms.uHullMaskOn.value = ready ? 1 : 0;
      if (build && ready) maskUniforms.uHullMatrix.value.copy(build.root.matrixWorld).invert();
    };
    return () => {
      mesh.onBeforeRender = () => {};
    };
  }, [maskUniforms]);

  // Planar reflections (Ultra only): mirror the camera about the water plane.
  const reflection = useMemo(() => {
    if (quality.reflections !== 'planar') return null;
    const size = new THREE.Vector2();
    gl.getDrawingBufferSize(size);
    const rt = new THREE.WebGLRenderTarget(Math.round(size.x * 0.5), Math.round(size.y * 0.5), { type: THREE.HalfFloatType });
    return { rt, cam: new THREE.PerspectiveCamera() };
  }, [gl, quality.reflections]);

  useEffect(() => {
    material.uniforms.uReflectionOn!.value = reflection ? 1 : 0;
    material.uniforms.uReflection!.value = reflection?.rt.texture ?? null;
    return () => reflection?.rt.dispose();
  }, [material, reflection]);

  useEffect(() => () => {
    geometry.dispose();
  }, [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  const mirror = useMemo(
    () => ({
      clipPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02),
      planes: [] as THREE.Plane[],
      dir: new THREE.Vector3(),
      target: new THREE.Vector3(),
      hidden: [] as THREE.Object3D[],
      textureMatrix: new THREE.Matrix4(),
      bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
    }),
    [],
  );

  useFrame((state) => {
    const u = material.uniforms;
    u.uTime!.value = state.clock.elapsedTime;
    const y = yachtRef?.current;
    if (y) {
      (u.uYacht!.value as THREE.Vector3).set(y.x, y.z, y.yaw);
      u.uWake!.value = y.wake;
      (u.uOffset!.value as THREE.Vector2).set(y.offsetX, y.offsetZ);
    }
    if (reflection && meshRef.current) {
      const cam = state.camera as THREE.PerspectiveCamera;
      const rc = reflection.cam;
      rc.copy(cam);
      rc.position.set(cam.position.x, -cam.position.y, cam.position.z);
      const dir = cam.getWorldDirection(mirror.dir);
      dir.y = -dir.y;
      rc.up.set(0, -1, 0);
      rc.lookAt(mirror.target.copy(rc.position).add(dir));
      rc.up.set(0, 1, 0);
      rc.updateMatrixWorld();
      rc.projectionMatrix.copy(cam.projectionMatrix);
      mirror.textureMatrix.multiplyMatrices(mirror.bias, rc.projectionMatrix).multiply(rc.matrixWorldInverse);
      (u.uTextureMatrix!.value as THREE.Matrix4).copy(mirror.textureMatrix);
      meshRef.current.visible = false;
      // Interiors can never appear in a reflection of the sea: skip them.
      const hidden = mirror.hidden;
      hidden.length = 0;
      const build = useScene.getState().build;
      if (build) {
        for (const d of build.decks) {
          for (const g of [d.interior, d.ceilings]) {
            if (g.visible) {
              g.visible = false;
              hidden.push(g);
            }
          }
        }
      }
      const prevTarget = gl.getRenderTarget();
      const prevPlanes = gl.clippingPlanes;
      // Reuse this frame's shadow maps instead of re-rendering them for the mirror view.
      const prevShadowUpdate = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      mirror.planes[0] = mirror.clipPlane;
      gl.clippingPlanes = mirror.planes;
      gl.setRenderTarget(reflection.rt);
      gl.clear();
      gl.render(scene, rc);
      gl.setRenderTarget(prevTarget);
      gl.clippingPlanes = prevPlanes;
      gl.shadowMap.autoUpdate = prevShadowUpdate;
      for (const g of hidden) g.visible = true;
      meshRef.current.visible = true;
    }
  });

  return <mesh ref={meshRef} geometry={geometry} material={material} frustumCulled={false} renderOrder={-10} receiveShadow={false} />;
}

export interface TerrainProps {
  /** Live yacht pose (sailing): the coast moves opposite to the yacht's travel. */
  yachtRef?: React.RefObject<{ offsetX: number; offsetZ: number } | null>;
}

/** Real coastline for the current location: elevation mesh with satellite colour. */
export function Terrain({ yachtRef }: TerrainProps) {
  const quality = useQuality();
  const location = useEnvironment((s) => s.location);
  const time = useEnvironment((s) => s.time);
  const night = useInteractions((s) => s.night);
  const loc = getLocation(location);
  const tier = quality.tier;
  const [build, setBuild] = useState<TerrainBuild | null>(null);
  const group = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!loc.terrain) return;
    let alive = true;
    let current: TerrainBuild | null = null;
    void loadTerrain(loc.id, tier, SKY, quality.drawDistance).then((b) => {
      if (!alive) {
        b?.dispose();
        return;
      }
      current = b;
      setBuild(b);
    });
    return () => {
      alive = false;
      current?.dispose();
      setBuild(null);
    };
  }, [loc.id, loc.terrain, tier, quality.drawDistance]);

  useEffect(() => {
    const heading = THREE.MathUtils.degToRad(loc.terrainHeading);
    build?.setHeading(heading);
    TERRAIN.uTerrainOn.value = build ? 1 : 0;
    TERRAIN.uTerrainMap.value = build?.map ?? null;
    TERRAIN.uTerrainSize.value = build?.size ?? 20000;
    TERRAIN.uTerrainRot.value.set(Math.cos(heading), -Math.sin(heading));
    return () => {
      TERRAIN.uTerrainOn.value = 0;
      TERRAIN.uTerrainMap.value = null;
    };
  }, [build, loc.terrainHeading]);

  useEffect(() => {
    build?.setNight(getTimeOfDay(time).night || night);
  }, [build, time, night]);

  useFrame(() => {
    const y = yachtRef?.current;
    if (group.current && y) group.current.position.set(-y.offsetX, 0, -y.offsetZ);
  });

  if (!build) return null;
  return (
    <group ref={group} rotation-y={THREE.MathUtils.degToRad(loc.terrainHeading)}>
      <primitive object={build.mesh} />
    </group>
  );
}

/** Neutral studio presentation with an architectural floor and soft reflections. */
export function StudioRig({ floorY = -0.01, extent = 40, hull }: { floorY?: number; extent?: number; hull?: HullModel }) {
  const { gl, scene } = useThree();
  const quality = useQuality();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.75;
    scene.background = new THREE.Color('#0b1724');
    scene.fog = new THREE.Fog('#0b1724', extent * 3, extent * 9);
    gl.toneMappingExposure = 0.95;
    pmrem.dispose();
    return () => {
      env.dispose();
      scene.environment = null;
      scene.background = null;
      scene.fog = null;
    };
  }, [gl, scene, extent]);
  return (
    <>
      <directionalLight
        position={[-extent, extent * 1.6, extent * 0.8]}
        intensity={1.8}
        castShadow={quality.shadows}
        shadow-mapSize-width={quality.shadowMapSize}
        shadow-mapSize-height={quality.shadowMapSize}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-far={extent * 6}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[extent, extent * 0.6, -extent]} intensity={0.6} color="#c2d4e6" />
      <hemisphereLight args={['#e8eef5', '#1a2531', 0.5]} />
      {/* Gallery floor: unlit dark surfaces (no grey Fresnel sheen at grazing
          angles), a raised dais with a brass inlay, and a shadow catcher. */}
      <mesh rotation-x={-Math.PI / 2} position-y={floorY - 0.12}>
        <circleGeometry args={[extent * 4, 64]} />
        <meshBasicMaterial color="#060b11" />
      </mesh>
      <mesh position-y={floorY - 0.06}>
        <cylinderGeometry args={[extent * 1.05, extent * 1.07, 0.12, 96]} />
        <meshBasicMaterial color="#0d1620" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={floorY + 0.001} receiveShadow>
        <circleGeometry args={[extent * 1.05, 96]} />
        <shadowMaterial transparent opacity={0.55} color="#000000" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={floorY + 0.002}>
        <ringGeometry args={[extent * 0.98, extent * 0.995, 128]} />
        <meshStandardMaterial color="#b89a62" roughness={0.35} metalness={0.9} />
      </mesh>
      {hull && <StudioCradle hull={hull} floorY={floorY} />}
    </>
  );
}

/**
 * Painted-steel cradle under the hull for studio presentation: keel blocks on
 * the centreline and padded side stands that meet the hull bottom, placed at
 * stations where the keel is deep (never under the bow overhang).
 */
function StudioCradle({ hull, floorY }: { hull: HullModel; floorY: number }) {
  const parts = useMemo(() => {
    const length = hull.params.length;
    const scale = Math.max(0.6, Math.min(2.2, length / 30));
    const items: { pos: [number, number, number]; size: [number, number, number]; rotX?: number; pad?: boolean }[] = [];
    for (const f of [0.18, 0.42, 0.64]) {
      const s = f;
      const keel = hull.keelY(s);
      const x = hull.point(s, 0).x;
      const h = keel - floorY;
      if (h < 0.05) continue;
      // Keel block with a rubber pad on top.
      items.push({ pos: [x, floorY + h / 2 - 0.04, 0], size: [0.55 * scale, h - 0.08, 0.5 * scale] });
      items.push({ pos: [x, keel - 0.04, 0], size: [0.6 * scale, 0.08, 0.55 * scale], pad: true });
      // Side stands meeting the bottom at roughly a third of the way to the chine.
      const p = hull.point(s, 0.33);
      const standH = p.y - floorY;
      if (standH < 0.2) continue;
      for (const side of [-1, 1]) {
        const z = p.z * side;
        items.push({ pos: [x, floorY + standH / 2 - 0.05, z * 1.02], size: [0.14 * scale, standH - 0.1, 0.14 * scale] });
        items.push({ pos: [x, p.y - 0.05, z * 1.02], size: [0.5 * scale, 0.07, 0.36 * scale], rotX: side * -0.35, pad: true });
        items.push({ pos: [x, floorY + 0.03, z * 0.5], size: [0.18 * scale, 0.06, Math.abs(z) * 1.04], });
      }
    }
    return items;
  }, [hull, floorY]);
  return (
    <group>
      {parts.map((p, i) => (
        <mesh key={i} position={p.pos} rotation-x={p.rotX ?? 0} castShadow receiveShadow>
          <boxGeometry args={p.size} />
          {p.pad ? <meshStandardMaterial color="#1b1b1d" roughness={0.9} /> : <meshStandardMaterial color="#2b3540" roughness={0.45} metalness={0.55} />}
        </mesh>
      ))}
    </group>
  );
}
