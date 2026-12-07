import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/data/site/site';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/saved/'] }],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
