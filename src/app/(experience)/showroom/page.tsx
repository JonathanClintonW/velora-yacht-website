import type { Metadata } from 'next';
import { Suspense } from 'react';
import ShowroomExperience from '@/components/experience/ShowroomExperience';
import { YACHT_LIST } from '@/data/yachts';

export const metadata: Metadata = {
  title: '3D Showroom',
  description: 'Inspect every VELORA concept yacht in an interactive 3D showroom: orbit, zoom, cinematic camera angles, technical hotspots, dimensions and interior cut-aways.',
  alternates: { canonical: '/showroom/' },
};

export default function ShowroomPage() {
  return (
    <>
      <Suspense fallback={<div className="h-full bg-navy-950" />}>
        <ShowroomExperience />
      </Suspense>
      {/* Readable summary for assistive technology and search engines. */}
      <section className="sr-only" aria-label="Yachts in the showroom">
        <h2>Yachts available in the 3D showroom</h2>
        <ul>
          {YACHT_LIST.map((y) => (
            <li key={y.slug}>
              {y.name} — {y.category}, {y.specs.lengthM} metres, {y.specs.guests} guests. {y.tagline}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
