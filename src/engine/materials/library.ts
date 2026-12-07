/**
 * Material library.
 *
 * One shared material per surface key, reused by every mesh of every yacht.
 * Configuration changes mutate these materials in place (colour, roughness,
 * maps), so customisation never regenerates geometry or recompiles shaders.
 */
import * as THREE from 'three';
import type { QualitySettings } from '../optimization/quality';
import { getOption, type MaterialConfig, type MaterialOption, type MaterialSlot } from './palette';
import { assetUrl, textureAsset } from '@/data/assets';
import { getTextureManager } from './textureManager';
import type { TextureRequest } from './textures';

export type SurfaceKey =
  | 'hull'
  | 'superstructure'
  | 'glassOuter'
  | 'glassInner'
  | 'railGlass'
  | 'deck'
  | 'railing'
  | 'extUpholstery'
  | 'floor'
  | 'wood'
  | 'wall'
  | 'furniture'
  | 'marble'
  | 'upholstery'
  | 'ambient'
  | 'decor'
  | 'ceiling'
  | 'linen'
  | 'screen'
  | 'fixture'
  | 'darkMetal'
  | 'rubber'
  | 'ceramic'
  | 'plant'
  | 'poolWater'
  | 'carpetDark'
  | 'stoneFloor'
  | 'utility'
  | 'canvas'
  | 'tender'
  | 'navRed'
  | 'navGreen'
  | 'navWhite'
  | 'deckLight'
  | 'mirror'
  | 'helipad'
  | 'underwater'
  | 'uwLight'
  | 'shadowCatcher';

/** Surfaces whose UVs are generated in world metres; value = metres per texture repeat. */
export const UV_SCALE: Partial<Record<SurfaceKey, number>> = {
  deck: 1.6,
  floor: 2.6,
  marble: 2.2,
  stoneFloor: 2,
  carpetDark: 1.6,
  wall: 2.4,
  wood: 1.4,
  furniture: 0.9,
  upholstery: 0.9,
  extUpholstery: 0.9,
};

/**
 * Textured surfaces and the strength of the normal map derived from their
 * procedural detail (photographic sets bring their own scanned normals).
 */
const NORMAL_STRENGTH: Partial<Record<SurfaceKey, number>> = {
  deck: 2.4,
  floor: 1.4,
  wood: 0.6,
  wall: 0.9,
  furniture: 0.9,
  upholstery: 1.1,
  extUpholstery: 1.1,
  carpetDark: 1.8,
  stoneFloor: 0.9,
  marble: 0.12,
  helipad: 0.8,
};

/**
 * Surfaces that only appear inside the accommodation. They are lit by a warm
 * room environment instead of the sky, which gives ceilings and walls the bounce
 * light and soft reflections of a lit interior (the sky probe only offers a dark
 * "sea below" term to down-facing surfaces).
 */
const INTERIOR_SURFACES: Partial<Record<SurfaceKey, number>> = {
  // Relative probe strength: ceilings and walls receive the most bounce light.
  ceiling: 1.9,
  wall: 1.2,
  linen: 1.1,
  furniture: 1,
  upholstery: 1,
  floor: 0.9,
  wood: 0.9,
  marble: 1,
  ceramic: 1,
  carpetDark: 0.9,
  stoneFloor: 0.9,
  mirror: 1,
};

/** Light marbles use the photographic scan tinted by the option colour. */
function photoMarble(option: MaterialOption): boolean {
  const c = new THREE.Color(option.color);
  return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722 > 0.45;
}

function applyProbe(mat: THREE.MeshStandardMaterial, env: THREE.Texture | null, intensity: number): void {
  if (mat.envMap !== env) {
    mat.envMap = env;
    mat.needsUpdate = true;
  }
  mat.envMapIntensity = env ? intensity : 1;
}

interface HullUniforms {
  uAntifoul: { value: THREE.Color };
  uStripe: { value: THREE.Color };
  uWaterY: { value: number };
  uStripeY0: { value: number };
  uStripeY1: { value: number };
}

export class MaterialLibrary {
  private readonly materials = new Map<SurfaceKey, THREE.Material>();
  private readonly hullUniforms: HullUniforms;
  private quality: QualitySettings;
  private config: MaterialConfig | null = null;
  private textureToken = 0;
  readonly screenUniforms = { uTime: { value: 0 }, uOn: { value: 1 } };
  readonly poolUniforms = { uTime: { value: 0 }, uLight: { value: 0 }, uColor: { value: new THREE.Color('#2c8fa3') } };
  private emissiveScale = 1;
  private ambientIntensity = 1;
  /** Loaded model materials that share the interior room probe. */
  private readonly external = new Set<THREE.MeshStandardMaterial>();
  private interiorEnv: { env: THREE.Texture | null; intensity: number } = { env: null, intensity: 0.6 };

  constructor(quality: QualitySettings) {
    this.quality = quality;
    this.hullUniforms = {
      uAntifoul: { value: new THREE.Color('#141920') },
      uStripe: { value: new THREE.Color('#c2a063') },
      uWaterY: { value: 0.1 },
      uStripeY0: { value: 0.12 },
      uStripeY1: { value: 0.24 },
    };
    this.createMaterials();
  }

  private physical(params: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
    return new THREE.MeshPhysicalMaterial(params);
  }

  private standard(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial(params);
  }

  private createMaterials(): void {
    const m = this.materials;
    const placeholder = getTextureManager().placeholder;

    const hull = this.physical({ color: '#0f2236', roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });
    hull.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.hullUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHullPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHullPos = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vHullPos;
uniform vec3 uAntifoul;
uniform vec3 uStripe;
uniform float uWaterY;
uniform float uStripeY0;
uniform float uStripeY1;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float hullAbove = smoothstep(uWaterY - 0.004, uWaterY + 0.004, vHullPos.y);
vec3 hullBase = mix(uAntifoul, diffuseColor.rgb, hullAbove);
float hullStripe = smoothstep(uStripeY0 - 0.003, uStripeY0 + 0.003, vHullPos.y) * (1.0 - smoothstep(uStripeY1 - 0.003, uStripeY1 + 0.003, vHullPos.y));
diffuseColor.rgb = mix(hullBase, uStripe, hullStripe);`,
        );
    };
    hull.customProgramCacheKey = () => 'velora-hull';
    m.set('hull', hull);

    m.set('superstructure', this.physical({ color: '#f4f4f1', roughness: 0.25, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.1 }));
    const glassOuter = this.physical({ color: '#5d6974', roughness: 0.04, metalness: 0.8, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4, emissive: '#ffcf96', emissiveIntensity: 0 });
    // At night the accommodation glows through the glass. Brightness varies per
    // pane (hashed from world position) so lit windows never look uniform.
    glassOuter.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGlassWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGlassWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGlassWorld;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
vec3 paneCell = floor(vec3(vGlassWorld.x * 0.55, vGlassWorld.y * 0.35, vGlassWorld.z * 0.55));
float paneRand = fract(sin(dot(paneCell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
float paneFade = smoothstep(0.0, 1.0, fract(vGlassWorld.y * 0.35));
totalEmissiveRadiance *= (0.35 + 0.65 * paneRand) * (0.75 + 0.25 * paneFade);`,
        );
    };
    glassOuter.customProgramCacheKey = () => 'velora-glass-outer';
    m.set('glassOuter', glassOuter);
    m.set(
      'glassInner',
      this.physical({ color: '#9fb4c0', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 0.8 }),
    );
    m.set(
      'railGlass',
      this.physical({ color: '#cfe3e6', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 }),
    );
    m.set('deck', this.standard({ color: '#b07b4f', roughness: 0.78, map: placeholder }));
    m.set('railing', this.standard({ color: '#d9dde1', roughness: 0.12, metalness: 1 }));
    m.set('extUpholstery', this.standard({ color: '#d9cbb0', roughness: 0.95, map: placeholder }));
    m.set('floor', this.standard({ color: '#c9a982', roughness: 0.55, map: placeholder }));
    m.set('wood', this.standard({ color: '#b8946b', roughness: 0.5, map: placeholder }));
    m.set('wall', this.standard({ color: '#efe9dc', roughness: 0.4, map: placeholder }));
    m.set('furniture', this.standard({ color: '#e9e1d1', roughness: 0.9, map: placeholder }));
    m.set('marble', this.standard({ color: '#ffffff', roughness: 0.12, map: placeholder }));
    m.set('upholstery', this.standard({ color: '#cbbb9d', roughness: 0.9, map: placeholder }));
    m.set('ambient', new THREE.MeshBasicMaterial({ color: '#ffc98a' }));
    m.set('decor', this.standard({ color: '#c29d5d', roughness: 0.3, metalness: 1 }));
    m.set('ceiling', this.standard({ color: '#f5f2ec', roughness: 0.92 }));
    m.set('linen', this.standard({ color: '#f4f1ea', roughness: 0.95 }));
    m.set('fixture', new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    m.set('darkMetal', this.standard({ color: '#2b2f34', roughness: 0.45, metalness: 0.7 }));
    m.set('rubber', this.standard({ color: '#26282b', roughness: 0.92 }));
    m.set('ceramic', this.physical({ color: '#f7f7f5', roughness: 0.12, clearcoat: 0.6 }));
    m.set('plant', this.standard({ color: '#4d6b45', roughness: 0.8 }));
    m.set('carpetDark', this.standard({ color: '#2f3238', roughness: 0.98, map: placeholder }));
    m.set('stoneFloor', this.standard({ color: '#d6cec0', roughness: 0.5, map: placeholder }));
    m.set('utility', this.standard({ color: '#d4d7d9', roughness: 0.7 }));
    m.set('canvas', this.standard({ color: '#e8e4da', roughness: 0.95, side: THREE.DoubleSide }));
    m.set('tender', this.physical({ color: '#f2f2ef', roughness: 0.2, clearcoat: 1 }));
    m.set('navRed', new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a2a').multiplyScalar(2) }));
    m.set('navGreen', new THREE.MeshBasicMaterial({ color: new THREE.Color('#22ff6a').multiplyScalar(2) }));
    m.set('navWhite', new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e0').multiplyScalar(2) }));
    m.set('deckLight', new THREE.MeshBasicMaterial({ color: '#3a3a3a' }));
    m.set('mirror', this.standard({ color: '#dfe5ea', roughness: 0.02, metalness: 1 }));
    m.set('helipad', this.standard({ color: '#3a3f45', roughness: 0.85, map: placeholder }));
    m.set('shadowCatcher', new THREE.ShadowMaterial({ opacity: 0.35 }));
    // Every textured surface carries albedo, normal and roughness maps from the
    // start (neutral placeholders), so loading real maps never recompiles shaders.
    const manager = getTextureManager();
    for (const key of Object.keys(NORMAL_STRENGTH) as SurfaceKey[]) {
      const mat = m.get(key) as THREE.MeshStandardMaterial;
      mat.normalMap = manager.placeholderNormal;
      mat.roughnessMap = manager.placeholderWhite;
    }

    const screen = new THREE.ShaderMaterial({
      uniforms: this.screenUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uOn; varying vec2 vUv;
        void main() {
          vec2 p = vUv;
          float horizon = smoothstep(0.48, 0.52, p.y + sin(p.x * 6.0 + uTime * 0.6) * 0.01);
          vec3 sky = mix(vec3(0.95, 0.62, 0.38), vec3(0.18, 0.3, 0.52), p.y);
          vec3 sea = mix(vec3(0.03, 0.12, 0.2), vec3(0.08, 0.28, 0.36), p.y * 2.0);
          float glint = pow(max(0.0, 1.0 - abs(p.x - 0.5) * 4.0), 3.0) * (0.5 + 0.5 * sin(p.y * 80.0 + uTime * 3.0)) * (1.0 - horizon);
          vec3 col = mix(sea + glint * 0.5, sky, horizon);
          float line = smoothstep(0.003, 0.0, abs(p.y - 0.18)) * step(0.1, p.x) * step(p.x, 0.1 + 0.8 * fract(uTime * 0.05));
          col += line * vec3(0.8, 0.7, 0.5);
          gl_FragColor = vec4(mix(vec3(0.015, 0.018, 0.022), col * 1.4, uOn), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    m.set('screen', screen);

    const pool = new THREE.ShaderMaterial({
      uniforms: this.poolUniforms,
      transparent: true,
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vWorld;
        void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uLight; uniform vec3 uColor; varying vec2 vUv; varying vec3 vWorld;
        float caustic(vec2 p) {
          float c = 0.0;
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            p += vec2(sin(p.y * 1.7 + uTime * 0.7 + fi), cos(p.x * 1.3 - uTime * 0.6 + fi * 2.0)) * 0.35;
            c += abs(sin(p.x * 2.1) * sin(p.y * 2.3));
          }
          return pow(1.0 - clamp(c / 3.0, 0.0, 1.0), 6.0);
        }
        void main() {
          float c = caustic(vWorld.xz * 2.2);
          vec3 base = uColor * (0.55 + 0.45 * uLight);
          vec3 col = base + c * mix(vec3(0.35), vec3(0.9, 1.2, 1.3), uLight);
          col += uLight * vec3(0.05, 0.35, 0.45);
          gl_FragColor = vec4(col, 0.88);
          #include <colorspace_fragment>
        }`,
    });
    m.set('poolWater', pool);

    // View through below-waterline windows: depth gradient, caustics and drifting particles.
    const underwater = new THREE.ShaderMaterial({
      uniforms: { uTime: this.screenUniforms.uTime, uNight: { value: 0 } },
      // Honour the water-plane clip used by the planar reflection pass.
      clipping: true,
      vertexShader: /* glsl */ `
        #include <clipping_planes_pars_vertex>
        varying vec3 vWorld; varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <clipping_planes_pars_fragment>
        uniform float uTime; uniform float uNight; varying vec3 vWorld; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          #include <clipping_planes_fragment>
          float depth = clamp(-vWorld.y / 4.0, 0.0, 1.0);
          vec3 shallow = vec3(0.12, 0.46, 0.55);
          vec3 deep = vec3(0.01, 0.1, 0.18);
          vec3 col = mix(shallow, deep, depth);
          vec2 p = vWorld.xz * 0.7 + vec2(uTime * 0.05, 0.0);
          float c = 0.0;
          for (int i = 0; i < 3; i++) { p += vec2(sin(p.y * 1.3 + uTime * 0.6), cos(p.x * 1.1 - uTime * 0.5)) * 0.4; c += abs(sin(p.x) * sin(p.y)); }
          col += pow(1.0 - clamp(c / 3.0, 0.0, 1.0), 5.0) * 0.18 * (1.0 - depth);
          float rays = pow(max(0.0, sin(vWorld.x * 0.8 + vWorld.y * 0.3 + uTime * 0.2)), 8.0) * 0.08 * (1.0 - depth);
          col += rays;
          vec2 cell = floor(vec2(vWorld.x * 6.0 + vWorld.z * 6.0, vWorld.y * 6.0 + uTime * 0.6));
          float speck = step(0.985, hash(cell)) * 0.25;
          col += speck;
          col = mix(col, col * vec3(0.25, 0.6, 0.8) + vec3(0.0, 0.08, 0.12), uNight);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    m.set('underwater', underwater);
    m.set('uwLight', new THREE.MeshBasicMaterial({ color: '#1c3a44' }));

    for (const [key, mat] of m) mat.userData.surfaceKey = key;
  }

  get(key: SurfaceKey): THREE.Material {
    return this.materials.get(key)!;
  }

  /** Hull boot-stripe and antifouling bands in hull-local coordinates. */
  setWaterline(waterY: number, stripeY0: number, stripeY1: number): void {
    this.hullUniforms.uWaterY.value = waterY;
    this.hullUniforms.uStripeY0.value = stripeY0;
    this.hullUniforms.uStripeY1.value = stripeY1;
  }

  setQuality(quality: QualitySettings): void {
    const changedTextures = quality.textureSize !== this.quality.textureSize;
    this.quality = quality;
    const lowCoat = quality.tier === 'low';
    for (const key of ['hull', 'superstructure', 'glassOuter', 'ceramic', 'tender'] as SurfaceKey[]) {
      const mat = this.materials.get(key) as THREE.MeshPhysicalMaterial;
      mat.userData.clearcoatBase ??= mat.clearcoat;
      mat.clearcoat = lowCoat ? 0 : (mat.userData.clearcoatBase as number);
    }
    if (changedTextures && this.config) this.applyConfig(this.config, true);
  }

  /**
   * Assigns albedo, normal and roughness maps. Photographic sets (when the
   * option's texture kind has one and the tier is above Low) bring scanned
   * normals and roughness; otherwise procedural detail with derived normals.
   */
  private loadMaps(key: SurfaceKey, option: MaterialOption, seed: number): void {
    const mat = this.materials.get(key) as THREE.MeshStandardMaterial;
    const manager = getTextureManager();
    const token = ++this.textureToken;
    mat.userData.textureToken = token;
    const current = () => mat.userData.textureToken === token;
    const kind = option.texture;
    if (!kind || kind === 'none') {
      mat.map = manager.placeholder;
      mat.normalMap = key in NORMAL_STRENGTH ? manager.placeholderNormal : null;
      mat.roughnessMap = key in NORMAL_STRENGTH ? manager.placeholderWhite : null;
      mat.roughness = option.roughness;
      return;
    }
    const photo = kind === 'marble' && !photoMarble(option) ? undefined : textureAsset(kind);
    if (photo && this.quality.tier !== 'low') {
      const repeat = (UV_SCALE[key] ?? 1) / photo.scale;
      const maps = photo.maps;
      mat.roughness = Math.min(1.6, option.roughness / Math.max(0.05, photo.roughnessMean));
      mat.normalScale.set(1, 1);
      void Promise.all([
        manager.loadImage(assetUrl(maps.albedo!), repeat),
        manager.loadImage(assetUrl(maps.normal!), repeat),
        manager.loadImage(assetUrl(maps.roughness!), repeat),
      ]).then(([albedo, normal, rough]) => {
        if (!current()) return;
        mat.map = albedo;
        mat.normalMap = normal;
        mat.roughnessMap = rough;
      });
      return;
    }
    const size = this.quality.textureSize;
    const req: TextureRequest =
      kind === 'marble'
        ? { kind: 'marble', size: Math.min(size, 1024), color: option.color, accent: option.accent, seed }
        : { kind, size: kind === 'fabric' ? Math.min(size, 512) : size, seed };
    mat.roughness = option.roughness;
    const anisotropy = this.quality.tier === 'low' ? 1 : 8;
    const strength = NORMAL_STRENGTH[key];
    void manager.load(req, { srgb: kind === 'marble', anisotropy }).then((tex) => {
      if (current()) mat.map = tex;
    });
    if (strength && mat.normalMap) {
      void manager.load({ ...req, normal: strength }, { anisotropy }).then((tex) => {
        if (current()) {
          mat.normalMap = tex;
          mat.roughnessMap = manager.placeholderWhite;
        }
      });
    }
  }

  private applyStandard(key: SurfaceKey, option: MaterialOption, seed: number): void {
    const mat = this.materials.get(key) as THREE.MeshStandardMaterial;
    mat.color.set(option.texture === 'marble' && !(photoMarble(option) && textureAsset('marble') && this.quality.tier !== 'low') ? '#ffffff' : option.color);
    mat.metalness = option.metalness;
    this.loadMaps(key, option, seed);
  }

  applyConfig(config: MaterialConfig, force = false): void {
    const prev = this.config;
    this.config = { ...config };
    const changed = (slot: MaterialSlot) => force || !prev || prev[slot] !== config[slot];

    if (changed('hullColor') || changed('hullFinish')) {
      const color = getOption('hullColor', config.hullColor);
      const finish = getOption('hullFinish', config.hullFinish);
      const hull = this.materials.get('hull') as THREE.MeshPhysicalMaterial;
      hull.color.set(color.color);
      hull.roughness = finish.roughness;
      hull.metalness = finish.metalness;
      hull.clearcoat = this.quality.tier === 'low' ? 0 : (finish.clearcoat ?? 0);
      hull.userData.clearcoatBase = finish.clearcoat ?? 0;
      hull.iridescence = finish.id === 'pearl' ? 0.35 : 0;
      const luminance = new THREE.Color(color.color).getHSL({ h: 0, s: 0, l: 0 }).l;
      this.hullUniforms.uStripe.value.set(luminance > 0.5 ? '#14263a' : '#c2a063');
      this.hullUniforms.uAntifoul.value.set(luminance > 0.5 ? '#1b2633' : '#101317');
    }
    if (changed('superstructure')) {
      const o = getOption('superstructure', config.superstructure);
      const mat = this.materials.get('superstructure') as THREE.MeshPhysicalMaterial;
      mat.color.set(o.color);
      mat.roughness = o.roughness;
      mat.metalness = o.metalness;
    }
    if (changed('windowTint')) {
      const o = getOption('windowTint', config.windowTint);
      const outer = this.materials.get('glassOuter') as THREE.MeshPhysicalMaterial;
      outer.color.set(o.color);
      outer.metalness = o.metalness;
      outer.roughness = o.roughness;
      const inner = this.materials.get('glassInner') as THREE.MeshPhysicalMaterial;
      inner.color.set(o.color).lerp(new THREE.Color('#a9bcc6'), 0.7);
      inner.opacity = (o.opacity ?? 0.3) * 0.55;
    }
    if (changed('deck')) this.applyStandard('deck', getOption('deck', config.deck), 11);
    if (changed('railing')) {
      const o = getOption('railing', config.railing);
      const mat = this.materials.get('railing') as THREE.MeshStandardMaterial;
      mat.color.set(o.color);
      mat.roughness = o.roughness;
      mat.metalness = o.metalness;
    }
    if (changed('exteriorUpholstery')) this.applyStandard('extUpholstery', getOption('exteriorUpholstery', config.exteriorUpholstery), 3);
    if (changed('flooring')) this.applyStandard('floor', getOption('flooring', config.flooring), 21);
    if (changed('wood')) this.applyStandard('wood', getOption('wood', config.wood), 5);
    if (changed('walls')) this.applyStandard('wall', getOption('walls', config.walls), 8);
    if (changed('furniture')) this.applyStandard('furniture', getOption('furniture', config.furniture), 4);
    if (changed('marble')) this.applyStandard('marble', getOption('marble', config.marble), 13);
    if (changed('upholstery')) this.applyStandard('upholstery', getOption('upholstery', config.upholstery), 6);
    if (changed('decor')) {
      const o = getOption('decor', config.decor);
      const mat = this.materials.get('decor') as THREE.MeshStandardMaterial;
      mat.color.set(o.color);
      mat.roughness = o.roughness;
      mat.metalness = o.metalness;
    }
    if (changed('ambient')) this.updateEmissive();

    if (force || !prev) {
      this.loadMaps('carpetDark', { id: 'carpet', label: 'Carpet', swatch: '#2f3238', color: '#2f3238', roughness: 0.98, metalness: 0, texture: 'carpet' }, 2);
      this.loadMaps('stoneFloor', { id: 'stone', label: 'Stone', swatch: '#d6cec0', color: '#d6cec0', roughness: 0.5, metalness: 0, texture: 'stone' }, 9);
    }
  }

  /**
   * Image-based lighting for interior surfaces (a prefiltered room environment),
   * or null to fall back to the scene environment.
   */
  setInteriorEnvironment(env: THREE.Texture | null, intensity = 0.6): void {
    this.interiorEnv = { env, intensity };
    for (const [key, weight] of Object.entries(INTERIOR_SURFACES) as [SurfaceKey, number][]) {
      applyProbe(this.materials.get(key) as THREE.MeshStandardMaterial, env, intensity * weight);
    }
    for (const mat of this.external) applyProbe(mat, env, intensity);
  }

  /** Registers a loaded (glTF) interior material so it is lit by the room probe like built-in surfaces. */
  adoptInterior(mat: THREE.MeshStandardMaterial): void {
    this.external.add(mat);
    applyProbe(mat, this.interiorEnv.env, this.interiorEnv.intensity);
  }

  /** Global multiplier for interior ambient LED strips (0–1.5). */
  setAmbientIntensity(value: number): void {
    this.ambientIntensity = value;
    this.updateEmissive();
  }

  /** Night illumination boosts deck lights and emissive fixtures. */
  setNight(night: boolean): void {
    this.emissiveScale = night ? 1.6 : 1;
    (this.materials.get('deckLight') as THREE.MeshBasicMaterial).color.set(night ? new THREE.Color('#ffd9a0').multiplyScalar(2.4) : '#5a5650');
    (this.materials.get('uwLight') as THREE.MeshBasicMaterial).color.set(night ? new THREE.Color('#38e1ff').multiplyScalar(3) : '#1c3a44');
    ((this.materials.get('underwater') as THREE.ShaderMaterial).uniforms.uNight as { value: number }).value = night ? 1 : 0;
    (this.materials.get('glassOuter') as THREE.MeshPhysicalMaterial).emissiveIntensity = night ? 1.3 : 0;
    this.updateEmissive();
  }

  private updateEmissive(): void {
    const ambient = getOption('ambient', this.config?.ambient ?? 'warm');
    const color = new THREE.Color(ambient.color).multiplyScalar((ambient.intensity ?? 2) * this.ambientIntensity * this.emissiveScale);
    (this.materials.get('ambient') as THREE.MeshBasicMaterial).color.copy(color);
    (this.materials.get('fixture') as THREE.MeshBasicMaterial).color.set('#ffffff').multiplyScalar(2.2 * this.emissiveScale);
  }

  tick(elapsed: number): void {
    this.screenUniforms.uTime.value = elapsed;
    this.poolUniforms.uTime.value = elapsed;
  }

  get currentConfig(): MaterialConfig | null {
    return this.config;
  }

  dispose(): void {
    for (const mat of this.materials.values()) mat.dispose();
    this.materials.clear();
  }
}

let library: MaterialLibrary | null = null;

export function getMaterialLibrary(quality: QualitySettings): MaterialLibrary {
  if (!library) library = new MaterialLibrary(quality);
  else library.setQuality(quality);
  return library;
}
