import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import PageHeader from '@/components/sections/PageIntro';
import { CompareBar, CompareToggle, FavoriteButton } from '@/components/sections/YachtActions';
import YachtProfileSvg from '@/components/plans/YachtProfileSvg';
import { ButtonLink } from '@/components/ui/Button';
import { getCompiled } from '@/data/compiled';
import { galleryFor, withBasePath } from '@/data/gallery';
import { SITE } from '@/data/site/site';
import { YACHT_LIST } from '@/data/yachts';
import { formatEuro, formatNumber } from '@/utils/format';

export const metadata: Metadata = {
  title: 'Yacht Collection',
  description: 'Six fictional VELORA concept yachts from an 18-metre sport yacht to an 85-metre megayacht — specifications, deck plans, 3D showroom and walkthroughs.',
  alternates: { canonical: '/yachts/' },
};

export default function CollectionPage() {
  const maxLength = Math.max(...YACHT_LIST.map((y) => y.specs.lengthM)) + 6;
  return (
    <>
      <PageHeader
        eyebrow="The collection"
        title="Six yachts. One horizon."
        intro={
          <p>
            From the 18-metre S18 to the 85-metre X85 flagship, every VELORA is generated from its own hull lines, decks and rooms — no two models share geometry. Explore them in 3D, walk their interiors or study their plans.
          </p>
        }
      >
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/finder/" variant="primary">
            Find your VELORA
          </ButtonLink>
          <ButtonLink href="/compare/" variant="secondary">
            Compare models
          </ButtonLink>
        </div>
      </PageHeader>

      <section aria-labelledby="scale-title" className="bg-navy-900 text-ivory-100">
        <div className="container-velora py-14">
          <h2 id="scale-title" className="eyebrow text-champagne-400">
            To scale
          </h2>
          <ol className="mt-6 space-y-3">
            {YACHT_LIST.map((y) => (
              <li key={y.slug} className="grid grid-cols-[4.5rem_1fr] items-end gap-4">
                <span className="font-display text-2xl text-ivory-50">{y.model}</span>
                <YachtProfileSvg yacht={getCompiled(y.slug)} tone="dark" scaleLength={maxLength} align="stern" showWater={false} title={`${y.name} drawn to scale, ${y.specs.lengthM} metres`} className="h-auto w-full" />
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-label="Models" className="bg-ivory-50">
        <div className="container-velora grid gap-px bg-navy-900/10 py-px md:grid-cols-2">
          {YACHT_LIST.map((y, i) => (
            <article key={y.slug} className="flex flex-col bg-ivory-50 p-6 md:p-10" aria-labelledby={`y-${y.slug}`}>
              <div className="flex items-baseline justify-between gap-4">
                <p className="eyebrow text-champagne-700">
                  0{i + 1} · {y.category}
                </p>
                <p className="text-xs text-navy-500">{formatNumber(y.specs.lengthM, 1)} m</p>
              </div>
              <h2 id={`y-${y.slug}`} className="mt-3 font-display text-4xl text-navy-900 md:text-5xl">
                <Link href={`/yachts/${y.slug}/`} className="hover:text-champagne-700">
                  {y.name}
                </Link>
              </h2>
              <p className="mt-1 font-display text-xl text-navy-600 italic">{y.tagline}</p>
              <CardVisual slug={y.slug} name={y.name} eager={i < 2} />
              <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-navy-900/10 pt-5 text-sm">
                <div>
                  <dt className="eyebrow text-navy-500">Guests</dt>
                  <dd className="mt-1 text-navy-900">{y.specs.guests}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-navy-500">Cabins</dt>
                  <dd className="mt-1 text-navy-900">{y.specs.cabins}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-navy-500">From</dt>
                  <dd className="mt-1 text-navy-900">{formatEuro(y.specs.indicativePriceEur, true)}*</dd>
                </div>
              </dl>
              <p className="mt-5 text-sm leading-relaxed text-navy-700">{y.description[0]}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-8">
                <ButtonLink href={`/yachts/${y.slug}/`} variant="light" size="sm" aria-label={`Discover the ${y.name}`}>
                  Discover
                </ButtonLink>
                <ButtonLink href={`/showroom/?yacht=${y.slug}`} variant="outline-dark" size="sm" aria-label={`View the ${y.name} in the 3D showroom`}>
                  3D showroom
                </ButtonLink>
                <FavoriteButton slug={y.slug} />
                <CompareToggle slug={y.slug} />
              </div>
            </article>
          ))}
        </div>
        <p className="container-velora py-8 text-xs text-navy-600">* {SITE.disclaimer}</p>
      </section>
      <CompareBar />
    </>
  );
}

/** Pre-rendered photo-studio still when available, otherwise the data-drawn elevation. */
function CardVisual({ slug, name, eager }: { slug: (typeof YACHT_LIST)[number]['slug']; name: string; eager: boolean }) {
  const hero = galleryFor(slug)[0];
  if (!hero) return <YachtProfileSvg yacht={getCompiled(slug)} tone="light" title={`Side elevation of the ${name}`} className="mt-8 h-auto w-full" />;
  return (
    <Link href={`/yachts/${slug}/`} className="mt-8 block overflow-hidden bg-navy-900" tabIndex={-1} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={withBasePath(hero.srcSmall)}
        srcSet={`${withBasePath(hero.srcSmall)} 800w, ${withBasePath(hero.src)} ${hero.width}w`}
        sizes="(min-width: 768px) 45vw, 100vw"
        width={hero.width}
        height={hero.height}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className="h-auto w-full transition-transform duration-700 hover:scale-[1.02]"
      />
    </Link>
  );
}
