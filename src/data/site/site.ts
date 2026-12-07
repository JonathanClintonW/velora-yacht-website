export const SITE = {
  name: 'VELORA',
  tagline: 'Beyond the Horizon',
  description:
    'VELORA is a fictional luxury yacht brand and immersive digital showroom: explore six concept yachts in real-time 3D, walk their interiors, configure materials and compare deck plans.',
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  email: 'concierge@velora.example',
  phone: '+00 000 000 000',
  address: 'Fictional showroom · Quai des Horizons · Mediterranean',
  disclaimer:
    'VELORA is a fictional brand. All yachts, specifications, prices and charter rates are concept data for demonstration and are not verified engineering or commercial information.',
};

export function absoluteUrl(path = '/'): string {
  return `${SITE.url}${path.startsWith('/') ? path : `/${path}`}`;
}
