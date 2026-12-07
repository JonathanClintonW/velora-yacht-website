import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import { Suspense } from 'react';
import WalkthroughExperience from '@/components/experience/WalkthroughExperience';
import { YACHT_LIST } from '@/data/yachts';

export const metadata: Metadata = {
  title: 'Virtual Walkthrough',
  description:
    'Walk aboard VELORA concept yachts in first person: explore salons, cabins, bridges and beach clubs with keyboard, mouse or touch controls, or follow a guided cinematic tour.',
  alternates: { canonical: '/walkthrough/' },
};

export default function WalkthroughPage() {
  return (
    <>
      <Suspense fallback={<div className="h-full bg-navy-950" />}>
        <WalkthroughExperience />
      </Suspense>
      <section className="sr-only" aria-label="Accessible alternatives">
        <h2>Explore without the 3D walkthrough</h2>
        <ul>
          {YACHT_LIST.map((y) => (
            <li key={y.slug}>
              <Link href={`/deck-plans/${y.slug}/`}>{y.name} deck plans and room descriptions</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
