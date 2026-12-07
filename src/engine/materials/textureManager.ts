/**
 * Main-thread texture manager. Requests procedural textures from a Web Worker,
 * caches them by key and de-duplicates concurrent requests. Falls back to
 * idle-time generation on the main thread when workers are unavailable.
 */
import * as THREE from 'three';
import { generateTexture, textureKey, type TextureRequest } from './textures';

type Resolver = (pixels: Uint8ClampedArray) => void;

export interface TextureOptions {
  srgb?: boolean;
  anisotropy?: number;
}

class TextureManager {
  private worker: Worker | null | undefined;
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: Resolver; reject: (e: Error) => void }>();
  private readonly cache = new Map<string, Promise<THREE.DataTexture>>();
  private readonly ready = new Map<string, THREE.DataTexture>();
  readonly placeholder: THREE.DataTexture;
  readonly placeholderNormal: THREE.DataTexture;
  /** Neutral roughness map (multiplies the material roughness by 1). */
  readonly placeholderWhite: THREE.DataTexture;
  private readonly images = new Map<string, Promise<THREE.Texture>>();

  constructor() {
    this.placeholder = new THREE.DataTexture(new Uint8Array([235, 235, 235, 255]), 1, 1);
    this.placeholder.needsUpdate = true;
    this.placeholderNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    this.placeholderNormal.needsUpdate = true;
    this.placeholderWhite = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.placeholderWhite.needsUpdate = true;
  }

  /**
   * Loads a photographic map (served from /assets) once per file and repeat,
   * so materials sharing a scan also share one GPU texture.
   */
  loadImage(url: string, repeat: number, options: TextureOptions = {}): Promise<THREE.Texture> {
    const key = `${url}|${repeat.toFixed(4)}|${options.srgb ? 1 : 0}`;
    let pending = this.images.get(key);
    if (!pending) {
      pending = new THREE.TextureLoader().loadAsync(url).then((tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat, repeat);
        tex.anisotropy = options.anisotropy ?? 8;
        tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        return tex;
      });
      pending.catch(() => this.images.delete(key));
      this.images.set(key, pending);
    }
    return pending;
  }

  private getWorker(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      this.worker = null;
      return null;
    }
    try {
      const worker = new Worker(new URL('./texture.worker.ts', import.meta.url), { type: 'module', name: 'velora-textures' });
      worker.onmessage = (event: MessageEvent<{ id: number; pixels?: Uint8ClampedArray; error?: string }>) => {
        const job = this.pending.get(event.data.id);
        if (!job) return;
        this.pending.delete(event.data.id);
        if (event.data.pixels) job.resolve(event.data.pixels);
        else job.reject(new Error(event.data.error ?? 'Texture generation failed'));
      };
      worker.onerror = () => {
        // Fail over to main-thread generation for any outstanding jobs.
        this.worker = null;
        worker.terminate();
      };
      this.worker = worker;
    } catch {
      this.worker = null;
    }
    return this.worker;
  }

  private generate(req: TextureRequest): Promise<Uint8ClampedArray> {
    const worker = this.getWorker();
    if (!worker) {
      return new Promise((resolve) => {
        const run = () => resolve(generateTexture(req));
        if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 500 });
        else setTimeout(run, 0);
      });
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ id, req });
    }).catch(() => generateTexture(req)) as Promise<Uint8ClampedArray>;
  }

  /** Returns a cached texture when it is already available. */
  peek(req: TextureRequest): THREE.DataTexture | undefined {
    return this.ready.get(textureKey(req));
  }

  load(req: TextureRequest, options: TextureOptions = {}): Promise<THREE.DataTexture> {
    const key = textureKey(req) + (options.srgb ? ':srgb' : '');
    const cached = this.cache.get(key);
    if (cached) return cached;
    const promise = this.generate(req).then((pixels) => {
      const tex = new THREE.DataTexture(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), req.size, req.size);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = options.anisotropy ?? 4;
      tex.colorSpace = options.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.needsUpdate = true;
      this.ready.set(key, tex);
      return tex;
    });
    this.cache.set(key, promise);
    return promise;
  }

  /** Releases GPU memory for every cached texture (on quality change or teardown). */
  disposeAll(): void {
    for (const tex of this.ready.values()) tex.dispose();
    this.ready.clear();
    this.cache.clear();
  }

  get stats() {
    return { textures: this.ready.size, pending: this.pending.size };
  }
}

let instance: TextureManager | null = null;

export function getTextureManager(): TextureManager {
  if (!instance) instance = new TextureManager();
  return instance;
}

export type { TextureManager };
