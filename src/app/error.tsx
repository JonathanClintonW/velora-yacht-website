'use client';
import Link from '@/components/ui/AppLink';
import { useEffect } from 'react';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[VELORA]', error);
  }, [error]);
  return (
    <main id="main" className="flex min-h-dvh items-center bg-navy-950 text-ivory-50">
      <div className="container-velora py-24">
        <p className="eyebrow text-champagne-400">Something went wrong</p>
        <h1 className="mt-4 font-display text-5xl md:text-7xl">We lost the signal for a moment.</h1>
        <p className="mt-6 max-w-xl text-ivory-200">An unexpected error interrupted this page. Your saved designs and favourites are safe in your browser.</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="bg-champagne-400 px-6 py-3.5 text-xs font-semibold tracking-[0.18em] text-navy-950 uppercase hover:bg-champagne-300">
            Try again
          </button>
          <Link href="/" className="border border-ivory-100/40 px-6 py-3.5 text-xs font-semibold tracking-[0.18em] uppercase hover:border-champagne-400">
            Return home
          </Link>
        </div>
      </div>
    </main>
  );
}
