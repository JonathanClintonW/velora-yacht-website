import { describe, expect, it } from 'vitest';
import { LOCATIONS, TIMES_OF_DAY } from '@/engine/environment/presets';
import { createWaveState, MAX_WAVES, packWaves, sampleBuoyancy, waveHeight } from '@/engine/environment/waves';
import { generateTexture } from '@/engine/materials/textures';

describe('environment system', () => {
  it('offers eight times of day and six locations', () => {
    expect(TIMES_OF_DAY.map((t) => t.id)).toEqual(['sunrise', 'midday', 'golden-hour', 'sunset', 'blue-hour', 'night', 'overcast', 'foggy-morning']);
    expect(LOCATIONS).toHaveLength(6);
  });

  it('produces deterministic, bounded Gerstner waves', () => {
    const s = createWaveState(4, 0.5, 0.3);
    const a = waveHeight(s, 12, -4, 3.2);
    expect(waveHeight(s, 12, -4, 3.2)).toBe(a);
    let max = 0;
    for (let i = 0; i < 200; i++) max = Math.max(max, Math.abs(waveHeight(s, i * 1.7, i * -0.9, i * 0.13)));
    expect(max).toBeLessThan(3);
    // Packed for the ocean shader: direction, steepness and wavelength per wave.
    expect(packWaves(s)).toHaveLength(MAX_WAVES * 4);
    expect(s.waves).toHaveLength(4);
  });

  it('makes larger yachts move less than smaller ones', () => {
    const s = createWaveState(5, 1, 0.6);
    let small = 0;
    let large = 0;
    for (let t = 0; t < 30; t += 0.25) {
      small = Math.max(small, Math.abs(sampleBuoyancy(s, 18, 4.9, t).pitch));
      large = Math.max(large, Math.abs(sampleBuoyancy(s, 85, 14.2, t).pitch));
    }
    expect(large).toBeLessThan(small);
    // Even in a rough sea the sport yacht pitches less than ~17 degrees.
    expect(small).toBeLessThan(0.3);
  });

  it('generates tileable procedural textures', () => {
    const size = 64;
    const px = generateTexture({ kind: 'grain', size });
    expect(px.length).toBe(size * size * 4);
    // Left and right edges continue each other (periodic noise).
    let diff = 0;
    for (let y = 0; y < size; y++) diff += Math.abs(px[(y * size) * 4]! - px[(y * size + size - 1) * 4]!);
    expect(diff / size).toBeLessThan(40);
    const marble = generateTexture({ kind: 'marble', size: 32, color: '#16171a', accent: '#d9d6d0' });
    expect(marble[3]).toBe(255);
  });
});
