import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/data/site/site';
import { YACHT_SLUGS } from '@/types/yacht';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date('2026-12-04');
  const pages: [string, number, MetadataRoute.Sitemap[number]['changeFrequency']][] = [
    ['/', 1, 'weekly'],
    ['/yachts/', 0.9, 'weekly'],
    ['/showroom/', 0.8, 'monthly'],
    ['/walkthrough/', 0.8, 'monthly'],
    ['/configurator/', 0.8, 'monthly'],
    ['/deck-plans/', 0.8, 'monthly'],
    ['/compare/', 0.6, 'monthly'],
    ['/finder/', 0.6, 'monthly'],
    ['/sailing/', 0.5, 'monthly'],
    ['/photography/', 0.5, 'monthly'],
    ['/story/', 0.6, 'yearly'],
    ['/craftsmanship/', 0.6, 'yearly'],
    ['/ownership/', 0.6, 'yearly'],
    ['/charter/', 0.7, 'monthly'],
    ['/contact/', 0.7, 'yearly'],
    ['/privacy/', 0.2, 'yearly'],
    ['/credits/', 0.2, 'yearly'],
  ];
  return [
    ...pages.map(([path, priority, changeFrequency]) => ({ url: absoluteUrl(path), lastModified: now, changeFrequency, priority })),
    ...YACHT_SLUGS.flatMap((slug) => [
      { url: absoluteUrl(`/yachts/${slug}/`), lastModified: now, changeFrequency: 'monthly' as const, priority: 0.9 },
      { url: absoluteUrl(`/deck-plans/${slug}/`), lastModified: now, changeFrequency: 'monthly' as const, priority: 0.7 },
    ]),
  ];
}
