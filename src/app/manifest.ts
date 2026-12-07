import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'VELORA — Beyond the Horizon',
    short_name: 'VELORA',
    description: 'Immersive 3D showroom for six fictional concept yachts.',
    start_url: '/',
    display: 'standalone',
    background_color: '#050d16',
    theme_color: '#050d16',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
