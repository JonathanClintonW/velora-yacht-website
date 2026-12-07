import type { NextConfig } from 'next';

/**
 * VELORA is designed for free-tier static hosting. By default the site is
 * exported as static HTML (`out/`). Set NEXT_OUTPUT=standalone to build a Node
 * server instead (for example when adding API routes for a production CRM).
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const output = process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : 'export';

const nextConfig: NextConfig = {
  output,
  basePath: basePath || undefined,
  trailingSlash: true,
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Static export cannot run the on-demand image optimizer. Gallery renders are
    // pre-sized (see scripts/capture-gallery.mjs) and served with explicit
    // dimensions and srcset.
    unoptimized: true,
  },
  // Do not write AI-agent instruction files into the repository.
  agentRules: false,
  experimental: {
    optimizePackageImports: ['lucide-react', '@react-three/drei'],
    agentUpgrade: false,
  },
};

export default nextConfig;
