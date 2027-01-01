import type { Metadata } from 'next';
import CompareTool from '@/components/sections/CompareTool';
import PageHeader from '@/components/sections/PageIntro';
import { galleryShot } from '@/data/gallery';
import { SITE } from '@/data/site/site';

export const metadata: Metadata = {
  title: 'Compare Yachts',
  description: 'Compare up to three VELORA concept yachts side by side: dimensions, guests, crew, cabins, decks, speeds, amenities, indicative pricing, scale drawings and deck plans.',
  alternates: { canonical: '/compare/' },
};

export default function ComparePage() {
  return (
    <>
      <PageHeader eyebrow="Compare" title="Side by side" image={galleryShot('m32', 'bow')} intro={<p>Choose up to three yachts to read their proportions, accommodation and performance side by side — then open any of them in three dimensions for a closer look.</p>} />
      <section className="bg-ivory-100 text-navy-900" aria-label="Comparison">
        <div className="container-velora py-16">
          <CompareTool />
          <p className="mt-10 text-xs text-navy-600">{SITE.disclaimer}</p>
        </div>
      </section>
    </>
  );
}
