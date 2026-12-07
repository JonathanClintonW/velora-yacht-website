import type { Metadata } from 'next';
import InquiryForm from '@/components/forms/InquiryForm';
import PageHeader from '@/components/sections/PageIntro';
import { galleryShot } from '@/data/gallery';
import JsonLd from '@/components/seo/JsonLd';
import { absoluteUrl, SITE } from '@/data/site/site';

export const metadata: Metadata = {
  title: 'Contact & Inquiry',
  description: 'Request a brochure, a private viewing, a demonstration or a charter of a VELORA concept yacht, or send a general inquiry.',
  alternates: { canonical: '/contact/' },
};

export default function ContactPage() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: 'Contact VELORA',
          url: absoluteUrl('/contact/'),
          about: { '@type': 'Organization', name: SITE.name, email: SITE.email },
        }}
      />
      <PageHeader eyebrow="Contact & inquiry" title="Begin the conversation" image={galleryShot('g60', 'hero')} intro={<p>Tell us what you have in mind — a specific model, a private viewing, a guided demonstration or a week at sea. We reply personally to every request.</p>} />
      <section className="bg-ivory-50 text-navy-900" aria-label="Inquiry form">
        <div className="container-velora grid gap-16 py-16 lg:grid-cols-[1.6fr_1fr] md:py-24">
          <InquiryForm />
          <aside className="space-y-8 text-sm text-navy-700">
            <div>
              <p className="eyebrow text-champagne-700">Concierge</p>
              <p className="mt-2 font-display text-2xl text-navy-900">{SITE.email}</p>
              <p className="mt-1">{SITE.address}</p>
            </div>
            <div>
              <p className="eyebrow text-champagne-700">What happens next</p>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>We confirm your request within two working days (in a real deployment).</li>
                <li>A private consultation, virtual or in person.</li>
                <li>A tailored proposal, brochure or charter itinerary.</li>
              </ol>
            </div>
            <p className="border-l-2 border-champagne-500 pl-4 text-xs leading-relaxed">{SITE.disclaimer}</p>
          </aside>
        </div>
      </section>
    </>
  );
}
