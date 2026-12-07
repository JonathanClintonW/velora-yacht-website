import type { Metadata } from 'next';
import { Suspense } from 'react';
import SailingExperience from '@/components/experience/SailingExperience';

export const metadata: Metadata = {
  title: 'Virtual Sailing',
  description: 'Cruise aboard a VELORA concept yacht: bridge, captain, passenger and chase cameras, adjustable speed and heading, wake and changing scenery. An entertainment experience.',
  alternates: { canonical: '/sailing/' },
};

export default function SailingPage() {
  return (
    <Suspense fallback={<div className="h-full bg-navy-950" />}>
      <SailingExperience />
    </Suspense>
  );
}
