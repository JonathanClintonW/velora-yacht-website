import Link from '@/components/ui/AppLink';
import type { ReactNode } from 'react';
import RenderImage from '@/components/ui/RenderImage';
import type { GalleryImage } from '@/data/gallery';
import { cn } from '@/utils/cn';

export interface PageIntroProps {
  /** Small uppercase label above the title; also the breadcrumb label by default. */
  eyebrow: string;
  /** The page's only <h1>. May contain an <em> flourish. */
  title: ReactNode;
  /** Lead paragraph (phrasing content only). */
  intro: ReactNode;
  /** Breadcrumb label for the current page. Defaults to the eyebrow. */
  crumb?: string;
  /** Calls to action under the intro. */
  actions?: ReactNode;
  /** Small print under the actions, typically a <ConceptNotice />. */
  notice?: ReactNode;
  /** Right-hand column on large screens: key facts, in-page navigation… */
  aside?: ReactNode;
  /** Full-width content beneath the intro, such as a figure. */
  children?: ReactNode;
  /** Full-bleed photographic render behind the opening (darkened for legibility). */
  image?: GalleryImage;
  className?: string;
}

/**
 * Editorial page opening shared by the brand pages: breadcrumb, eyebrow,
 * oversized display heading, hairline and lead paragraph on deep navy.
 */
export default function PageIntro({ eyebrow, title, intro, crumb, actions, notice, aside, children, image, className }: PageIntroProps) {
  return (
    <header className={cn('relative isolate overflow-hidden bg-navy-950 text-ivory-50', image && 'flex min-h-[92svh] flex-col', className)}>
      {image ? (
        <>
          <RenderImage image={image} priority fill alt="" className="-z-20" />
          {/* Legibility scrims: darker toward the text column and the foot of the frame. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-navy-950/60 md:bg-transparent md:bg-[linear-gradient(90deg,rgb(5_13_22/0.86)_0%,rgb(5_13_22/0.6)_42%,rgb(5_13_22/0.12)_78%)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-2/5 bg-[linear-gradient(0deg,rgb(5_13_22/0.9),transparent)]" />
        </>
      ) : (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-navy-950" />
      )}
      <div className={cn('container-velora pt-10 pb-16 md:pt-14 md:pb-24 lg:pb-28', image && 'flex flex-1 flex-col')}>
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-xs tracking-wide text-ivory-300">
            <li className="flex items-center gap-2">
              <Link href="/" className="hover:text-champagne-300">
                Home
              </Link>
              <span aria-hidden="true" className="text-ivory-400">
                /
              </span>
            </li>
            <li aria-current="page" className="text-ivory-100">
              {crumb ?? eyebrow}
            </li>
          </ol>
        </nav>

        <p className={cn('eyebrow mt-16 text-champagne-400 md:mt-24', image && 'md:mt-auto md:pt-24')}>{eyebrow}</p>
        <h1 className="mt-6 max-w-5xl font-display text-5xl leading-[1.02] font-light text-balance sm:text-6xl md:text-7xl xl:text-8xl">{title}</h1>
        <div aria-hidden="true" className="hairline mt-10 max-w-md md:mt-14" />

        <div className="mt-10 grid gap-14 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7">
            <p className="max-w-2xl text-lg leading-relaxed text-pretty text-ivory-200 md:text-xl">{intro}</p>
            {actions && <div className="mt-10 flex flex-wrap gap-3">{actions}</div>}
            {notice && <div className="mt-10">{notice}</div>}
          </div>
          {aside && <div className="lg:col-span-4 lg:col-start-9">{aside}</div>}
        </div>

        {children && <div className="mt-16 md:mt-24">{children}</div>}
      </div>
    </header>
  );
}

/** Key figures for the PageIntro aside: large serif values over small labels. */
export function IntroFacts({ facts, label }: { facts: { label: string; value: ReactNode }[]; label: string }) {
  return (
    <div className="border-t border-ivory-100/15 pt-8">
      <p className="eyebrow text-champagne-400">{label}</p>
      <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-8">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs tracking-wide text-ivory-300">{fact.label}</dt>
            <dd className="mt-2 font-display text-3xl leading-none font-light text-ivory-50 lining-nums md:text-4xl">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
