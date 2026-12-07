import type { Metadata } from 'next';
import PageHeader from '@/components/sections/PageIntro';
import YachtFinder from '@/components/sections/YachtFinder';

export const metadata: Metadata = {
  title: 'Yacht Finder',
  description: 'Personalised VELORA recommendations from your guests, intended use, priorities, crew preference and budget — with transparent reasons for every match.',
  alternates: { canonical: '/finder/' },
};

export default function FinderPage() {
  return (
    <>
      <PageHeader eyebrow="Yacht finder" title="Which VELORA is yours?" intro={<p>Answer five questions. Recommendations update instantly and explain exactly why each yacht ranks where it does. Nothing you choose leaves your browser.</p>} />
      <section className="bg-ivory-100 text-navy-900" aria-label="Yacht finder">
        <div className="container-velora py-16 md:py-20">
          <YachtFinder />
        </div>
      </section>
    </>
  );
}
