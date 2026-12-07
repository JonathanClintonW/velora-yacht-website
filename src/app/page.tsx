import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import HomeStage from '@/components/home/HomeStage';
import SiteFooter from '@/components/layout/SiteFooter';
import SiteHeader from '@/components/layout/SiteHeader';
import SmoothScroll from '@/components/layout/SmoothScroll';
import YachtProfileSvg from '@/components/plans/YachtProfileSvg';
import JsonLd from '@/components/seo/JsonLd';
import { ButtonLink } from '@/components/ui/Button';
import RenderImage from '@/components/ui/RenderImage';
import { assetUrl } from '@/data/assets';
import { getCompiled } from '@/data/compiled';
import { galleryShot } from '@/data/gallery';
import { absoluteUrl, SITE } from '@/data/site/site';
import { YACHT_LIST, YACHTS } from '@/data/yachts';
import { formatNumber } from '@/utils/format';

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} — ${SITE.tagline}` },
  description: SITE.description,
  alternates: { canonical: '/' },
};

/**
 * Material swatches: the same photographic scans the 3D materials use
 * (Poly Haven, CC0), tinted with the configurator colour of each finish.
 */
const MATERIALS = [
  { name: 'Natural oak', note: 'Wide-plank floors, oiled and brushed', map: 'textures/floor-planks-detail.webp', color: '#c2ab8d', size: '140%' },
  { name: 'Calacatta marble', note: 'Book-matched slabs for bathrooms and bars', map: 'textures/marble-detail.webp', color: '#f2eee8', size: '160%' },
  { name: 'Cognac leather', note: 'Hand-stitched upholstery and wall panels', map: 'textures/leather-detail.webp', color: '#8b5634', size: '240%' },
  { name: 'American walnut', note: 'Book-matched veneer for joinery', map: 'textures/grain-detail.webp', color: '#7a5639', size: '150%' },
  { name: 'Sand linen', note: 'Upholstery, curtains and wall panels', map: 'textures/fabric-detail.webp', color: '#cbbb9d', size: '320%' },
  { name: 'Smoked oak', note: 'Darker floors for owner’s quarters', map: 'textures/floor-planks-detail.webp', color: '#76614f', size: '110%' },
];

function HeroArt() {
  const hero = galleryShot('g60', 'hero');
  return <div className="absolute inset-0 overflow-hidden bg-navy-950">{hero && <RenderImage image={hero} priority fill alt="" />}</div>;
}

export default function HomePage() {
  const flagship = YACHTS.g60;
  return (
    <>
      <JsonLd
        data={[
          { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, slogan: SITE.tagline, url: absoluteUrl('/'), email: SITE.email, description: SITE.disclaimer },
          { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, url: absoluteUrl('/') },
        ]}
      />
      <SmoothScroll />
      <HomeStage>
        <HeroArt />
      </HomeStage>
      <SiteHeader overlay />
      <main id="main" tabIndex={-1} className="relative z-10 outline-none">
        <div id="story">
          {/* 1. Emerging from the horizon */}
          <section className="relative flex min-h-[100svh] items-end pb-24 md:items-center md:pb-0" aria-labelledby="hero-title">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-navy-950/75 via-navy-950/35 to-transparent" aria-hidden />
            <div className="container-velora relative">
              <div className="max-w-3xl">
                <p className="eyebrow text-champagne-300">Fictional concept yachts · 18 to 85 metres</p>
                <h1 id="hero-title" className="mt-5 font-display text-6xl leading-[0.95] text-ivory-50 drop-shadow-[0_2px_24px_rgba(5,13,22,0.6)] md:text-8xl lg:text-9xl">
                  VELORA
                  <span className="mt-3 block text-3xl text-ivory-100 italic md:text-5xl">Beyond the Horizon</span>
                </h1>
                <p className="mt-6 max-w-xl text-lg leading-relaxed text-ivory-100 drop-shadow-[0_1px_12px_rgba(5,13,22,0.7)]">
                  An immersive digital showroom for six concept yachts. Inspect every hull line, walk every corridor and design your own — in real time, right here in your browser.
                </p>
                <div className="mt-9 flex flex-wrap gap-3">
                  <ButtonLink href="/showroom/" size="lg">
                    Enter the showroom
                  </ButtonLink>
                  <ButtonLink href="/yachts/" variant="secondary" size="lg">
                    Discover the collection
                  </ButtonLink>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Full exterior reveal */}
          <section className="relative flex min-h-[100svh] items-center" aria-labelledby="reveal-title">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-navy-950/45 md:bg-transparent md:bg-[linear-gradient(270deg,rgb(5_13_22/0.8)_0%,rgb(5_13_22/0.4)_38%,transparent_62%)]" />
            <div className="container-velora relative flex justify-end">
              <div className="max-w-md border-t border-champagne-400/60 pt-6 drop-shadow-[0_1px_14px_rgb(5_13_22/0.65)]" data-reveal>
                <p className="eyebrow text-champagne-300">The flagship silhouette</p>
                <h2 id="reveal-title" className="mt-3 font-display text-5xl text-ivory-50">
                  {flagship.name}
                </h2>
                <p className="mt-4 leading-relaxed text-ivory-200">
                  Sixty metres, five decks and an unbroken sheer line. {flagship.description[0]}
                </p>
              </div>
            </div>
          </section>

          {/* 3. Hull craftsmanship */}
          <section className="relative flex min-h-[100svh] items-center" aria-labelledby="hull-title">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-navy-950/45 md:bg-transparent md:bg-[linear-gradient(90deg,rgb(5_13_22/0.8)_0%,rgb(5_13_22/0.4)_38%,transparent_62%)]" />
            <div className="container-velora relative">
              <div className="max-w-md border-t border-champagne-400/60 pt-6 drop-shadow-[0_1px_14px_rgb(5_13_22/0.65)]" data-reveal>
                <p className="eyebrow text-champagne-300">Hull craftsmanship</p>
                <h2 id="hull-title" className="mt-3 font-display text-5xl text-ivory-50">
                  Lines drawn in mathematics
                </h2>
                <p className="mt-4 leading-relaxed text-ivory-200">
                  Every hull is a parametric surface: stations, sections, flare, sheer and stem rake are calculated, never modelled by hand. A gloss topside meets a boot stripe at the waterline and a stainless rub rail traces the sheer.
                </p>
                <Link href="/craftsmanship/" className="mt-5 inline-block text-sm font-semibold tracking-[0.14em] text-champagne-300 uppercase hover:text-champagne-200">
                  Design &amp; craftsmanship →
                </Link>
              </div>
            </div>
          </section>

          {/* 4. Exterior decks */}
          <section className="relative flex min-h-[100svh] items-center" aria-labelledby="decks-title">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-navy-950/45 md:bg-transparent md:bg-[linear-gradient(270deg,rgb(5_13_22/0.8)_0%,rgb(5_13_22/0.4)_38%,transparent_62%)]" />
            <div className="container-velora relative flex justify-end">
              <div className="max-w-md border-t border-champagne-400/60 pt-6 drop-shadow-[0_1px_14px_rgb(5_13_22/0.65)]" data-reveal>
                <p className="eyebrow text-champagne-300">Life on deck</p>
                <h2 id="decks-title" className="mt-3 font-display text-5xl text-ivory-50">
                  An infinity pool above the wake
                </h2>
                <p className="mt-4 leading-relaxed text-ivory-200">{flagship.highlights[0]?.text} Sun loungers, a beach club at sea level and a private owner’s deck complete the outdoor programme.</p>
              </div>
            </div>
          </section>

          {/* 5. Toward the interior */}
          <section className="relative flex min-h-[100svh] items-center" aria-labelledby="inside-title">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-navy-950/45 md:bg-transparent md:bg-[linear-gradient(90deg,rgb(5_13_22/0.8)_0%,rgb(5_13_22/0.4)_38%,transparent_62%)]" />
            <div className="container-velora relative">
              <div className="max-w-md border-t border-champagne-400/60 pt-6 drop-shadow-[0_1px_14px_rgb(5_13_22/0.65)]" data-reveal>
                <p className="eyebrow text-champagne-300">Step inside</p>
                <h2 id="inside-title" className="mt-3 font-display text-5xl text-ivory-50">
                  Through the glass, into the salon
                </h2>
                <p className="mt-4 leading-relaxed text-ivory-200">
                  Walk aboard in first person — open doors, switch lights, draw curtains and climb the grand staircase. Every interior matches the exterior it lives in.
                </p>
                <ButtonLink href={`/walkthrough/?yacht=g60&room=salon`} className="mt-6">
                  Walk aboard the G60
                </ButtonLink>
              </div>
            </div>
          </section>

          {/* 6. Materials */}
          <section className="flex min-h-[100svh] items-center py-24" aria-labelledby="materials-title">
            <div className="container-velora">
              <div className="bg-ivory-50/95 p-8 text-navy-900 md:p-12" data-reveal>
                <div className="grid gap-10 md:grid-cols-[1fr_1.6fr]">
                  <div>
                    <p className="eyebrow text-champagne-700">Material library</p>
                    <h2 id="materials-title" className="mt-3 font-display text-5xl">
                      Touch, rendered
                    </h2>
                    <p className="mt-4 leading-relaxed text-navy-700">Photographic scans of timber, stone, leather and linen, in fifteen finish families and six curated collections — applied to the 3D model in real time, without rebuilding a single surface.</p>
                    <ButtonLink href="/configurator/" variant="light" className="mt-6">
                      Open the configurator
                    </ButtonLink>
                  </div>
                  <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {MATERIALS.map((m) => (
                      <li key={m.name}>
                        <div
                          className="aspect-square w-full border border-navy-900/10"
                          style={{ backgroundColor: m.color, backgroundImage: `url(${assetUrl(m.map)})`, backgroundSize: m.size, backgroundPosition: 'center', backgroundBlendMode: 'multiply' }}
                          aria-hidden
                        />
                        <p className="mt-2 text-sm font-semibold">{m.name}</p>
                        <p className="text-xs text-navy-600">{m.note}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* 7. Collection */}
          <section className="flex min-h-[100svh] items-center py-24" aria-labelledby="collection-title">
            <div className="container-velora">
              <div className="bg-navy-950/85 p-8 md:p-12" data-reveal>
                <p className="eyebrow text-champagne-300">The collection</p>
                <h2 id="collection-title" className="mt-3 font-display text-5xl text-ivory-50">
                  Six yachts, no shared hull
                </h2>
                <ul className="mt-8 grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                  {YACHT_LIST.map((y) => {
                    const shot = galleryShot(y.slug, 'hero');
                    return (
                    <li key={y.slug}>
                      <Link href={`/yachts/${y.slug}/`} className="group block">
                        <div className="relative aspect-[3/2] overflow-hidden bg-navy-900">
                          {shot ? (
                            <RenderImage image={shot} fill sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw" alt="" className="transition-transform duration-700 group-hover:scale-[1.03]" />
                          ) : (
                            <YachtProfileSvg yacht={getCompiled(y.slug)} tone="dark" showWater={false} title={`${y.name} silhouette`} className="absolute inset-x-4 bottom-6 h-auto w-[calc(100%-2rem)]" />
                          )}
                        </div>
                        <p className="mt-4 font-display text-2xl text-ivory-50 group-hover:text-champagne-300">{y.name}</p>
                        <p className="text-xs tracking-[0.12em] text-ivory-400 uppercase">
                          {y.category} · {formatNumber(y.specs.lengthM, 1)} m · {y.specs.guests} guests
                        </p>
                      </Link>
                    </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </section>

          {/* 8. Invitation */}
          <section className="relative flex min-h-[100svh] items-center" aria-labelledby="invite-title">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(5_13_22/0.7)_0%,rgb(5_13_22/0.35)_55%,transparent_80%)]" />
            <div className="container-velora relative text-center">
              <div className="mx-auto max-w-4xl px-6 py-12 md:px-14 md:py-16" data-reveal>
                <p className="eyebrow text-champagne-300">Your invitation</p>
                <h2 id="invite-title" className="mx-auto mt-4 max-w-3xl font-display text-6xl text-ivory-50 drop-shadow-[0_2px_24px_rgba(5,13,22,0.7)] md:text-7xl">
                  The showroom is open. Every deck is yours to explore.
                </h2>
                <div className="mt-10 flex flex-wrap justify-center gap-3">
                  <ButtonLink href="/showroom/" size="lg">
                    Enter the 3D showroom
                  </ButtonLink>
                  <ButtonLink href="/contact/?type=viewing" variant="secondary" size="lg">
                    Request a private viewing
                  </ButtonLink>
                </div>
                <p className="mx-auto mt-8 max-w-xl text-xs text-ivory-300">{SITE.disclaimer}</p>
              </div>
            </div>
          </section>
        </div>
      </main>
      <div className="relative z-10">
        <SiteFooter />
      </div>
    </>
  );
}
