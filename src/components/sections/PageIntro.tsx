import type { ReactNode } from 'react';
import RenderImage from '@/components/ui/RenderImage';
import type { GalleryImage } from '@/data/gallery';
import { cn } from '@/utils/cn';

/**
 * Opening for utility pages (contact, compare, finder…). With an image it
 * becomes a photographic header: the render fills the band behind the text.
 */
export default function PageHeader({
  eyebrow,
  title,
  intro,
  tone = 'dark',
  image,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  tone?: 'dark' | 'light';
  image?: GalleryImage;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('relative isolate overflow-hidden', tone === 'dark' ? 'bg-navy-950 text-ivory-50' : 'bg-ivory-50 text-navy-900', className)}>
      {image && (
        <>
          <RenderImage image={image} priority fill alt="" className="-z-20" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-navy-950/60 md:bg-transparent md:bg-[linear-gradient(90deg,rgb(5_13_22/0.88)_0%,rgb(5_13_22/0.62)_45%,rgb(5_13_22/0.2)_85%)]" />
        </>
      )}
      <div className={cn('container-velora pt-16 pb-14 md:pt-24 md:pb-20', image && 'md:pt-40 md:pb-28')}>
        <p className={cn('eyebrow', tone === 'dark' ? 'text-champagne-400' : 'text-champagne-700')}>{eyebrow}</p>
        <h1 className="mt-4 max-w-4xl font-display text-5xl leading-[1.02] font-light text-balance md:text-7xl">{title}</h1>
        {intro && <div className={cn('mt-6 max-w-2xl text-lg leading-relaxed text-pretty', tone === 'dark' ? 'text-ivory-200' : 'text-navy-700')}>{intro}</div>}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </header>
  );
}
