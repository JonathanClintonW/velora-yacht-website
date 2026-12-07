import type { Metadata } from 'next';
import SiteFooter from '@/components/layout/SiteFooter';
import SiteHeader from '@/components/layout/SiteHeader';
import { ButtonLink } from '@/components/ui/Button';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="bg-navy-950 text-ivory-50">
        <div className="container-velora flex min-h-[70vh] flex-col justify-center py-24">
          <p className="eyebrow text-champagne-400">404 · Off the chart</p>
          <h1 className="mt-4 font-display text-6xl md:text-8xl">Beyond this horizon, nothing yet.</h1>
          <p className="mt-6 max-w-xl text-ivory-200">The page you were looking for does not exist or has moved.</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/">Return home</ButtonLink>
            <ButtonLink href="/yachts/" variant="secondary">
              View the collection
            </ButtonLink>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
