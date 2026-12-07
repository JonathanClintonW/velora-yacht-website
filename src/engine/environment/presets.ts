/**
 * Environmental presets: times of day (each backed by a photographic HDRI sky)
 * and real maritime locations (each with real terrain and satellite imagery).
 * Pure data shared with the UI (selectors) and the renderer.
 */

export type TimeOfDayId = 'sunrise' | 'midday' | 'golden-hour' | 'sunset' | 'blue-hour' | 'night' | 'overcast' | 'foggy-morning';
export type LocationId = 'mediterranean' | 'monaco' | 'tropical' | 'open-ocean' | 'fjord' | 'harbor';

export interface TimeOfDay {
  id: TimeOfDayId;
  label: string;
  /**
   * Sun azimuth in degrees (0 = +x / bow direction). The photographed sky is
   * rotated so its sun sits here; the elevation comes from the photograph.
   */
  sunAzimuth: number;
  /** Elevation used for the light when the sun is below the horizon or diffuse. */
  lightElevation: number;
  /** Directional (sun or moon) light intensity. */
  sunIntensity: number;
  /** Multiplier on the decoded sky radiance (background, reflections and IBL). */
  skyIntensity: number;
  /** Image-based lighting strength for exterior materials. */
  envIntensity: number;
  exposure: number;
  /** Aerial haze extinction per metre (exponential; visibility ≈ 3.9 / haze). */
  haze: number;
  night: boolean;
  /** Water body colours: deep absorption and crest scattering (linear-ish albedo). */
  water: { deep: string; scatter: string };
}

export const TIMES_OF_DAY: TimeOfDay[] = [
  { id: 'sunrise', label: 'Sunrise', sunAzimuth: 70, lightElevation: 4, sunIntensity: 2.0, skyIntensity: 0.75, envIntensity: 1, exposure: 1.05, haze: 0.00013, night: false, water: { deep: '#0b2a3d', scatter: '#3f6f7c' } },
  { id: 'midday', label: 'Midday', sunAzimuth: 150, lightElevation: 48, sunIntensity: 3.4, skyIntensity: 1.05, envIntensity: 1, exposure: 0.92, haze: 0.0001, night: false, water: { deep: '#06314a', scatter: '#1f7d8c' } },
  { id: 'golden-hour', label: 'Golden hour', sunAzimuth: 235, lightElevation: 19, sunIntensity: 3.0, skyIntensity: 0.9, envIntensity: 1, exposure: 0.98, haze: 0.00011, night: false, water: { deep: '#0a2a40', scatter: '#4a7f86' } },
  { id: 'sunset', label: 'Sunset', sunAzimuth: 250, lightElevation: 5, sunIntensity: 2.0, skyIntensity: 0.85, envIntensity: 1, exposure: 1.05, haze: 0.000115, night: false, water: { deep: '#0a1d30', scatter: '#5a5a6e' } },
  { id: 'blue-hour', label: 'Blue hour', sunAzimuth: 255, lightElevation: 6, sunIntensity: 0.35, skyIntensity: 0.55, envIntensity: 1, exposure: 1.25, haze: 0.00012, night: true, water: { deep: '#071624', scatter: '#2c3f5c' } },
  { id: 'night', label: 'Night', sunAzimuth: 300, lightElevation: 40, sunIntensity: 0.12, skyIntensity: 0.06, envIntensity: 1, exposure: 1.35, haze: 0.00013, night: true, water: { deep: '#02070d', scatter: '#0d1d2b' } },
  { id: 'overcast', label: 'Overcast', sunAzimuth: 120, lightElevation: 40, sunIntensity: 0.6, skyIntensity: 1.0, envIntensity: 1.1, exposure: 1.0, haze: 0.0003, night: false, water: { deep: '#0c2633', scatter: '#3a5a62' } },
  { id: 'foggy-morning', label: 'Foggy morning', sunAzimuth: 80, lightElevation: 25, sunIntensity: 0.5, skyIntensity: 1.0, envIntensity: 1.1, exposure: 1.0, haze: 0.0016, night: false, water: { deep: '#0f2a33', scatter: '#4a6a70' } },
];

export interface LocationPreset {
  id: LocationId;
  label: string;
  description: string;
  /** Whether real terrain exists for this location (scripts/assets/terrain.mjs). */
  terrain: boolean;
  /** Rotation of the terrain about the vertical axis, degrees, framing land behind the yacht. */
  terrainHeading: number;
  /** Water tint mixed into the time-of-day water colours. */
  waterTint: string;
  waterTintAmount: number;
  defaultTime: TimeOfDayId;
  waveIntensity: number;
  wind: number;
}

export const LOCATIONS: LocationPreset[] = [
  {
    id: 'mediterranean',
    label: 'Amalfi Coast',
    description: 'Anchored off Positano beneath the Lattari mountains, 1,400 m of limestone rising straight from the sea.',
    terrain: true,
    terrainHeading: -26,
    waterTint: '#0b4a6e',
    waterTintAmount: 0.35,
    defaultTime: 'golden-hour',
    waveIntensity: 0.3,
    wind: 0.3,
  },
  {
    id: 'monaco',
    label: 'Monaco',
    description: 'Off Port Hercule, with the principality and the foothills of the Alpes-Maritimes behind.',
    terrain: true,
    terrainHeading: -69,
    waterTint: '#10506a',
    waterTintAmount: 0.3,
    defaultTime: 'sunset',
    waveIntensity: 0.14,
    wind: 0.15,
  },
  {
    id: 'tropical',
    label: 'Bora Bora',
    description: 'Outside the barrier reef, looking across the turquoise lagoon to Mount Otemanu.',
    terrain: true,
    terrainHeading: 33,
    waterTint: '#1aa3a6',
    waterTintAmount: 0.55,
    defaultTime: 'midday',
    waveIntensity: 0.3,
    wind: 0.35,
  },
  {
    id: 'open-ocean',
    label: 'Open Ocean',
    description: 'Nothing but horizon in every direction.',
    terrain: false,
    terrainHeading: 0,
    waterTint: '#042b4a',
    waterTintAmount: 0.4,
    defaultTime: 'midday',
    waveIntensity: 0.6,
    wind: 0.6,
  },
  {
    id: 'fjord',
    label: 'Geirangerfjord',
    description: 'Mid-fjord in western Norway, with granite walls and snowfields rising 1,800 m above still, dark water.',
    terrain: true,
    terrainHeading: 42,
    waterTint: '#0f3a3a',
    waterTintAmount: 0.45,
    defaultTime: 'foggy-morning',
    waveIntensity: 0.06,
    wind: 0.1,
  },
  {
    id: 'harbor',
    label: 'Portofino',
    description: 'At the mouth of the harbour, under the wooded promontory of Monte di Portofino.',
    terrain: true,
    terrainHeading: -46,
    waterTint: '#0d4558',
    waterTintAmount: 0.35,
    defaultTime: 'blue-hour',
    waveIntensity: 0.1,
    wind: 0.2,
  },
];

export function getTimeOfDay(id: string): TimeOfDay {
  return TIMES_OF_DAY.find((t) => t.id === id) ?? TIMES_OF_DAY[2]!;
}

export function getLocation(id: string): LocationPreset {
  return LOCATIONS.find((l) => l.id === id) ?? LOCATIONS[0]!;
}

export interface EnvironmentSettings {
  time: TimeOfDayId;
  location: LocationId;
  /** 0–1 wave height multiplier. */
  waves: number;
  /** 0–1 wind strength (wave choppiness). */
  wind: number;
  /** 0–1 additional atmospheric haze. */
  haze: number;
  /** 0.5–1.5 lighting/exposure multiplier. */
  light: number;
  /** 0–1 water clarity (higher = more turquoise scattering). */
  clarity: number;
}

export const DEFAULT_ENVIRONMENT: EnvironmentSettings = {
  time: 'golden-hour',
  location: 'mediterranean',
  waves: 0.35,
  wind: 0.3,
  haze: 0.2,
  light: 1,
  clarity: 0.5,
};
