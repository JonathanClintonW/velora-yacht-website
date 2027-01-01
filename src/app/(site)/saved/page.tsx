import type { Metadata } from 'next';
import PageHeader from '@/components/sections/PageIntro';
import SavedItems from '@/components/sections/SavedItems';

export const metadata: Metadata = {
  title: 'Saved',
  description: 'Your favourite VELORA yachts, saved configurator designs and stored requests — kept privately in this browser.',
  alternates: { canonical: '/saved/' },
  robots: { index: false, follow: true },
};

export default function SavedPage() {
  return (
    <>
      <PageHeader eyebrow="Saved" title="Your VELORA" intro={<p>Your favourite yachts, saved designs and requests, kept privately on this device. Clearing your browser data removes them.</p>} />
      <section className="bg-ivory-50 text-navy-900">
        <div className="container-velora py-16 md:py-24">
          <SavedItems />
        </div>
      </section>
    </>
  );
}
