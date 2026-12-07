/**
 * Gerstner wave model shared by the GPU water shader and CPU buoyancy, so the
 * yacht rides exactly the waves that are rendered — without a physics engine.
 *
 * The spectrum spans 90 m swell down to 2.4 m chop in a geometric series,
 * spread around the wind direction like a real wind sea: gentle long swell,
 * steeper short waves. Total steepness stays below 1, so crests sharpen
 * naturally without folding over.
 */

export interface Wave {
  /** Direction angle in radians (0 = +x). */
  angle: number;
  wavelength: number;
  /** 0..1 Gerstner steepness at full intensity. */
  steepness: number;
}

const SPREAD = [0, 0.42, -0.38, 0.8, -0.75, 1.15, -1.05, 0.3, -0.5, 1.4, -1.3, 0.6];

// Long swell is gentle (kA ≈ 0.035); short wind waves are steeper (≈ 0.1).
const BASE_WAVES: Wave[] = SPREAD.map((offset, i) => ({
  angle: 0.35 + offset,
  wavelength: 90 * Math.pow(0.72, i),
  steepness: 0.035 + 0.07 * Math.pow(i / (SPREAD.length - 1), 0.8),
}));

export const MAX_WAVES = BASE_WAVES.length;
const GRAVITY = 9.81;

export interface WaveState {
  waves: Wave[];
  /** Overall amplitude multiplier (0..1.2). */
  intensity: number;
  /** Wind turns the sea and adds choppiness to the shorter waves. */
  wind: number;
}

export function createWaveState(count: number, intensity: number, wind: number): WaveState {
  const n = Math.max(1, Math.min(MAX_WAVES, count));
  // With fewer components each one carries more of the energy, so the sea keeps its height.
  const energy = Math.sqrt(MAX_WAVES / n) * 0.85;
  const waves = BASE_WAVES.slice(0, n).map((w, i) => ({
    ...w,
    angle: w.angle + wind * 0.25 * (i % 2 === 0 ? 1 : -1),
    steepness: Math.min(0.14, w.steepness * energy * (0.75 + wind * 0.5 * (i / MAX_WAVES + 0.3))),
  }));
  return { waves, intensity, wind };
}

/** Packs waves for the shader: vec4(dirX, dirZ, steepness * intensity, wavelength). */
export function packWaves(state: WaveState): Float32Array {
  const out = new Float32Array(MAX_WAVES * 4);
  state.waves.forEach((w, i) => {
    out[i * 4] = Math.cos(w.angle);
    out[i * 4 + 1] = Math.sin(w.angle);
    out[i * 4 + 2] = w.steepness * state.intensity;
    out[i * 4 + 3] = w.wavelength;
  });
  return out;
}

/** Height of the water surface at (x, z) and time t, ignoring horizontal drift. */
export function waveHeight(state: WaveState, x: number, z: number, t: number): number {
  let h = 0;
  for (const w of state.waves) {
    const k = (2 * Math.PI) / w.wavelength;
    const c = Math.sqrt(GRAVITY / k);
    const a = (w.steepness * state.intensity) / k;
    const f = k * (Math.cos(w.angle) * x + Math.sin(w.angle) * z - c * t);
    h += a * Math.sin(f);
  }
  return h;
}

export interface BuoyancyPose {
  heave: number;
  pitch: number;
  roll: number;
}

/**
 * Samples the waves at the yacht's bow, stern and beam to derive a natural
 * heave/pitch/roll. Larger yachts average over longer distances and respond
 * proportionally less, as they would on real water.
 */
export function sampleBuoyancy(state: WaveState, length: number, beam: number, t: number, offsetX = 0, offsetZ = 0): BuoyancyPose {
  const hl = length * 0.42;
  const hb = beam * 0.45;
  const bow = waveHeight(state, offsetX + hl, offsetZ, t);
  const stern = waveHeight(state, offsetX - hl, offsetZ, t);
  const port = waveHeight(state, offsetX, offsetZ - hb, t);
  const stbd = waveHeight(state, offsetX, offsetZ + hb, t);
  const centre = waveHeight(state, offsetX, offsetZ, t);
  const response = Math.max(0.25, Math.min(1, 26 / length));
  return {
    heave: ((bow + stern + port + stbd + centre) / 5) * (0.4 + 0.6 * response),
    pitch: Math.atan2(bow - stern, hl * 2) * response,
    roll: Math.atan2(port - stbd, hb * 2) * response * 1.4,
  };
}
