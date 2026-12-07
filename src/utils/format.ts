export function formatEuro(value: number, compact = false): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: compact ? 1 : 0,
    notation: compact ? 'compact' : 'standard',
  }).format(value);
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

export const metres = (v: number) => `${formatNumber(v, v < 10 ? 1 : 1)} m`;
export const feet = (m: number) => `${formatNumber(m * 3.28084, 0)} ft`;
export const knots = (v: number) => `${formatNumber(v)} kn`;
