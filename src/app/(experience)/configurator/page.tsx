import type { Metadata } from 'next';
import { Suspense } from 'react';
import ConfiguratorExperience from '@/components/experience/ConfiguratorExperience';
import { DESIGN_COLLECTIONS } from '@/engine/materials/collections';

export const metadata: Metadata = {
  title: 'Yacht Configurator',
  description:
    'Design your VELORA in real time: hull colour and finish, superstructure, glazing, teak, railings, upholstery, flooring, woods, marble and ambient lighting, with six curated design collections and shareable links.',
  alternates: { canonical: '/configurator/' },
};

export default function ConfiguratorPage() {
  return (
    <>
      <Suspense fallback={<div className="h-full bg-navy-950" />}>
        <ConfiguratorExperience />
      </Suspense>
      <section className="sr-only" aria-label="Design collections">
        <h2>Curated design collections</h2>
        <ul>
          {DESIGN_COLLECTIONS.map((c) => (
            <li key={c.id}>
              {c.name}: {c.description}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
