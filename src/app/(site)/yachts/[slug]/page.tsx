import type { Metadata } from 'next';
import { ArrowUpRight } from 'lucide-react';
import Link from '@/components/ui/AppLink';
import { notFound } from 'next/navigation';
import DeckPlanSvg from '@/components/plans/DeckPlanSvg';
import YachtProfileSvg from '@/components/plans/YachtProfileSvg';
import JsonLd from '@/components/seo/JsonLd';
import Gallery from '@/components/sections/Gallery';
import SpecStrip from '@/components/sections/SpecStrip';
import { CompareBar, CompareToggle, FavoriteButton, ShareAndDownload } from '@/components/sections/YachtActions';
import { ButtonLink } from '@/components/ui/Button';
import RenderImage from '@/components/ui/RenderImage';
import { getCompiled, getPlanModel } from '@/data/compiled';
import { galleryFor, galleryShot } from '@/data/gallery';
import { absoluteUrl, SITE } from '@/data/site/site';
import { getYacht, YACHT_LIST } from '@/data/yachts';
import { YACHT_SLUGS, type YachtSlug } from '@/types/yacht';
import { formatEuro, formatNumber } from '@/utils/format';

export const dynamicParams = false;

export function generateStaticParams() {
  return YACHT_SLUGS.map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

const SERVICE_SPACES: ReadonlySet<string> = new Set(['corridor', 'side-deck', 'bath', 'storage']);

/** "An 18-metre…", "A 24-metre…", "An 85-metre…" (lengths are read aloud). */
function lengthArticle(metres: number): 'A' | 'An' {
  const n = Math.round(metres);
  return n === 8 || n === 11 || n === 18 || (n >= 80 && n < 90) ? 'An' : 'A';
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const y = getYacht(slug);
  if (!y) return {};
  const description = `${y.name}: ${y.tagline} A ${formatNumber(y.specs.lengthM, 1)}-metre fictional ${y.category.toLowerCase()} for ${y.specs.guests} guests — specifications, deck plans, 3D showroom and walkthrough.`;
  return {
    title: `${y.name} — ${y.category}`,
    description,
    alternates: { canonical: `/yachts/${slug}/` },
    openGraph: { title: `${y.name} · ${y.tagline}`, description, url: `/yachts/${slug}/`, type: 'website' },
  };
}

export default async function YachtPage({ params }: Props) {
  const { slug: raw } = await params;
  const yacht = getYacht(raw);
  if (!yacht) notFound();
  const slug = yacht.slug as YachtSlug;
  const compiled = getCompiled(slug);
  const plan = getPlanModel(slug);
  const previewDecks = plan.decks.filter((d) => d.rooms.some((r) => r.enclosed)).slice(-3).reverse();
  const index = YACHT_LIST.findIndex((y) => y.slug === slug);
  const next = YACHT_LIST[(index + 1) % YACHT_LIST.length]!;
  const s = yacht.specs;
  const hero = galleryShot(slug, 'hero');
  const interiors = galleryFor(slug).filter((g) => g.kind === 'interior');
  // Corridors, walkways, bathrooms and stores are listed on the deck-plan page;
  // this overview keeps to the rooms an owner would describe.
  const principalDecks = [...compiled.decks]
    .reverse()
    .map((d) => ({ id: d.id, name: d.name, rooms: d.rooms.filter((r) => !SERVICE_SPACES.has(r.kind)) }))
    .filter((d) => d.rooms.length > 0);

  const productLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: yacht.name,
    description: yacht.description.join(' '),
    brand: { '@type': 'Brand', name: SITE.name },
    category: yacht.category,
    url: absoluteUrl(`/yachts/${slug}/`),
    additionalProperty: [
      { '@type': 'PropertyValue', name: 'Length overall', value: s.lengthM, unitCode: 'MTR' },
      { '@type': 'PropertyValue', name: 'Beam', value: s.beamM, unitCode: 'MTR' },
      { '@type': 'PropertyValue', name: 'Guests', value: s.guests },
      { '@type': 'PropertyValue', name: 'Cabins', value: s.cabins },
      { '@type': 'PropertyValue', name: 'Maximum speed', value: s.maxSpeedKn, unitText: 'knots' },
      { '@type': 'PropertyValue', name: 'Data status', value: 'Fictional concept specification' },
    ],
  };
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Collection', item: absoluteUrl('/yachts/') },
      { '@type': 'ListItem', position: 2, name: yacht.name, item: absoluteUrl(`/yachts/${slug}/`) },
    ],
  };

  return (
    <>
      <JsonLd data={[productLd, breadcrumbLd]} />
      <article>
        <header className="relative isolate overflow-hidden bg-navy-950 text-ivory-50">
          {hero && (
            <>
              <RenderImage image={hero} priority fill alt="" className="-z-20" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-navy-950/35 md:bg-transparent md:bg-[linear-gradient(90deg,rgb(5_13_22/0.8)_0%,rgb(5_13_22/0.45)_45%,rgb(5_13_22/0.05)_80%)]" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-[linear-gradient(0deg,rgb(5_13_22/0.95)_15%,transparent)]" />
            </>
          )}
          <div className={hero ? 'container-velora flex min-h-[86svh] flex-col pt-10 pb-12 md:pt-16' : 'container-velora pt-10 pb-12 md:pt-16'}>
            <nav aria-label="Breadcrumb" className="text-xs text-ivory-300">
              <Link href="/yachts/" className="hover:text-champagne-300">
                Collection
              </Link>{' '}
              / <span aria-current="page">{yacht.model}</span>
            </nav>
            <p className={hero ? 'eyebrow mt-auto pt-24 text-champagne-300' : 'eyebrow mt-8 text-champagne-400'}>
              {yacht.category} · {yacht.year} concept
            </p>
            <h1 className="mt-3 font-display text-6xl leading-none md:text-8xl">{yacht.name}</h1>
            <p className="mt-4 font-display text-2xl text-ivory-100 italic md:text-3xl">{yacht.tagline}</p>
            {!hero && <YachtProfileSvg yacht={compiled} tone="dark" title={`Side elevation of the ${yacht.name}`} className="mt-12 h-auto w-full" />}
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <ButtonLink href={`/showroom/?yacht=${slug}`}>Explore in 3D</ButtonLink>
              <ButtonLink href={`/walkthrough/?yacht=${slug}`} variant="secondary">
                Walk aboard
              </ButtonLink>
              <ButtonLink href={`/configurator/?yacht=${slug}`} variant="secondary">
                Configure
              </ButtonLink>
            </div>
          </div>
          <SpecStrip yacht={yacht} className="container-velora px-0" />
        </header>

        <section aria-labelledby="overview" className="bg-ivory-50 text-navy-900">
          <div className="container-velora grid gap-12 py-16 md:grid-cols-[1fr_1.3fr] md:py-24">
            <div>
              <p className="eyebrow text-champagne-700">Overview</p>
              <h2 id="overview" className="mt-3 max-w-md font-display text-4xl leading-tight text-balance md:text-5xl">
                {lengthArticle(s.lengthM)} {formatNumber(s.lengthM, 0)}-metre {yacht.category.toLowerCase()} for {s.guests} guests
              </h2>
              <div className="mt-8 flex flex-wrap items-center gap-2">
                <FavoriteButton slug={slug} withLabel />
                <CompareToggle slug={slug} />
                <ShareAndDownload slug={slug} />
              </div>
            </div>
            <div className="prose-velora text-lg text-navy-700">
              {yacht.description.map((p) => (
                <p key={p.slice(0, 24)}>{p}</p>
              ))}
            </div>
          </div>
          <div className="container-velora pb-16 md:pb-24">
            <ul className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {yacht.highlights.map((h) => (
                <li key={h.title} className="border-t border-navy-900/15 pt-6">
                  <h3 className="font-display text-2xl leading-snug">{h.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-navy-700">{h.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {interiors.length > 0 && (
          <section aria-labelledby="interiors" className="bg-navy-950 text-ivory-100">
            <div className="container-velora grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-4">
                <div className="lg:sticky lg:top-28">
                  <p className="eyebrow text-champagne-400">Interiors</p>
                  <h2 id="interiors" className="mt-3 font-display text-4xl leading-tight text-ivory-50 md:text-5xl">
                    Inside the {yacht.model}
                  </h2>
                  <p className="mt-5 max-w-sm leading-relaxed text-ivory-300">
                    A selection of rooms aboard, shown in the yacht’s own materials and the light of the hour outside. Step into any of them and continue the visit on foot.
                  </p>
                  <ButtonLink href={`/walkthrough/?yacht=${slug}&room=${interiors[0]!.id}`} className="mt-8">
                    Walk aboard
                  </ButtonLink>
                </div>
              </div>
              <div className="grid gap-6 lg:col-span-8">
                {interiors.map((img) => (
                  <figure key={img.id}>
                    <div className="relative aspect-[16/9] overflow-hidden">
                      <RenderImage image={img} fill sizes="(min-width: 1024px) 60vw, 100vw" />
                    </div>
                    <figcaption className="mt-2 flex items-baseline justify-between gap-4 text-xs text-ivory-400">
                      <span>{img.caption}</span>
                      <Link href={`/walkthrough/?yacht=${slug}&room=${img.id}`} className="shrink-0 text-champagne-300 hover:text-champagne-200" aria-label={`Step inside: ${img.caption}`}>
                        Step inside
                      </Link>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        )}

        <section aria-labelledby="plans" className="bg-ivory-100 text-navy-900">
          <div className="container-velora py-16 md:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow text-champagne-700">Deck plans</p>
                <h2 id="plans" className="mt-3 font-display text-4xl md:text-5xl">
                  {s.decks} decks, {compiled.decks.reduce((n, d) => n + d.rooms.length, 0)} spaces
                </h2>
              </div>
              <ButtonLink href={`/deck-plans/${slug}/`} variant="light" size="sm">
                Interactive deck plans
              </ButtonLink>
            </div>
            <div className="mt-10 space-y-8">
              {previewDecks.map((d) => (
                <figure key={d.id}>
                  <DeckPlanSvg deck={d} bounds={plan.bounds} title={`${yacht.name} ${d.name} plan`} className="h-auto w-full bg-ivory-50" />
                  <figcaption className="mt-2 text-xs tracking-[0.18em] text-navy-600 uppercase">{d.name}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="spaces" className="bg-ivory-50 text-navy-900">
          <div className="container-velora py-16 md:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow text-champagne-700">Spaces aboard</p>
                <h2 id="spaces" className="mt-3 font-display text-4xl md:text-5xl">
                  The principal rooms
                </h2>
              </div>
              <Link href={`/deck-plans/${slug}/`} className="text-sm text-navy-700 underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">
                Every space, deck by deck
              </Link>
            </div>
            <div className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-2">
              {principalDecks.map((d) => (
                <div key={d.id}>
                  <h3 className="eyebrow border-b border-navy-900/10 pb-2 text-navy-500">{d.name}</h3>
                  <dl className="mt-4 space-y-4">
                    {d.rooms.map((r) => (
                      <div key={r.id}>
                        <dt className="font-display text-xl">
                          {r.name} <span className="text-sm text-navy-500">· {Math.round(r.area)} m²</span>
                        </dt>
                        <dd className="mt-1 text-sm leading-relaxed text-navy-700">
                          {r.def.description}{' '}
                          <Link className="text-champagne-700 underline decoration-champagne-700/40 underline-offset-2 hover:decoration-champagne-700" href={`/walkthrough/?yacht=${slug}&room=${r.id}`}>
                            Walk here<span className="sr-only">: {r.name}</span>
                          </Link>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="amenities" className="bg-navy-900 text-ivory-100">
          <div className="container-velora grid gap-10 py-16 md:grid-cols-3 md:py-20">
            <h2 id="amenities" className="sr-only">
              Amenities
            </h2>
            {(
              [
                ['Interior', yacht.amenities.interior],
                ['Outdoor', yacht.amenities.outdoor],
                ['Entertainment', yacht.amenities.entertainment],
              ] as const
            ).map(([label, list]) => (
              <div key={label}>
                <h3 className="eyebrow text-champagne-400">{label}</h3>
                <ul className="mt-4 space-y-2 text-ivory-200">
                  {list.map((a) => (
                    <li key={a} className="border-b border-ivory-100/10 pb-2">
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <Gallery slug={slug} name={yacht.name} />

        <section aria-labelledby="specs" className="bg-ivory-50 text-navy-900">
          <div className="container-velora grid gap-12 py-16 md:grid-cols-[1fr_1.4fr] md:py-24">
            <div>
              <p className="eyebrow text-champagne-700">Concept specification</p>
              <h2 id="specs" className="mt-3 font-display text-4xl md:text-5xl">
                In numbers
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-navy-600">{SITE.disclaimer}</p>
              {hero && (
                <figure className="mt-10 border-t border-navy-900/10 pt-6">
                  <YachtProfileSvg yacht={compiled} tone="light" title={`Side elevation of the ${yacht.name}`} className="h-auto w-full" />
                  <figcaption className="mt-3 text-xs tracking-[0.18em] text-navy-500 uppercase">Profile · drawn from the hull definition</figcaption>
                </figure>
              )}
            </div>
            <table className="w-full text-sm">
              <caption className="sr-only">{yacht.name} specifications</caption>
              <tbody>
                {(
                  [
                    ['Length overall', `${formatNumber(s.lengthM, 1)} m`],
                    ['Beam', `${formatNumber(s.beamM, 1)} m`],
                    ['Draft', `${formatNumber(s.draftM, 1)} m`],
                    ['Air draft', `${formatNumber(s.airDraftM, 1)} m`],
                    ['Displacement', `${formatNumber(s.displacementT)} t`],
                    ['Guests', `${s.guests} in ${s.cabins} cabins`],
                    ['Crew', String(s.crew)],
                    ['Cruising / maximum speed', `${s.cruisingSpeedKn} / ${s.maxSpeedKn} knots`],
                    ['Range', `${formatNumber(s.rangeNm)} nautical miles`],
                    ['Fuel / fresh water', `${formatNumber(s.fuelL)} L / ${formatNumber(s.freshWaterL)} L`],
                    ['Propulsion', s.propulsion],
                    ['Hull', s.hullMaterial],
                    ['Superstructure', s.superstructureMaterial],
                    ['Design', yacht.designer],
                    ['Indicative price', `${formatEuro(s.indicativePriceEur)} (fictional)`],
                    ['Indicative charter', `${formatEuro(s.charterWeekEur)} per week (fictional)`],
                  ] as const
                ).map(([k, v]) => (
                  <tr key={k} className="border-b border-navy-900/10">
                    <th scope="row" className="w-2/5 py-3 pr-4 text-left font-semibold text-navy-600">
                      {k}
                    </th>
                    <td className="py-3">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="next-steps" className="bg-navy-900 text-ivory-50">
          <div className="container-velora grid gap-12 py-20 md:py-28 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <p className="eyebrow text-champagne-400">Next steps</p>
              <h2 id="next-steps" className="mt-4 font-display text-4xl leading-tight text-balance md:text-5xl">
                Begin a conversation about the {yacht.model}
              </h2>
              <p className="mt-6 max-w-md leading-relaxed text-ivory-300">Each request opens the inquiry form with the {yacht.name} already selected.</p>
            </div>
            <ul className="border-t border-ivory-100/15 lg:col-span-6 lg:col-start-7">
              {(
                [
                  ['brochure', 'Request a brochure', `The full concept specification of the ${yacht.model}`],
                  ['viewing', 'Arrange a private viewing', 'An appointment at a VELORA showroom'],
                  ['demonstration', 'Schedule a demonstration', 'A guided presentation with the design studio'],
                  ['charter', 'Charter inquiry', 'A week aboard, with her crew'],
                ] as const
              ).map(([type, label, text]) => (
                <li key={type} className="border-b border-ivory-100/15">
                  <Link href={`/contact/?type=${type}&yacht=${slug}`} className="group flex items-center justify-between gap-6 py-6">
                    <span>
                      <span className="block font-display text-2xl leading-tight text-ivory-50 transition-colors group-hover:text-champagne-300 md:text-3xl">{label}</span>
                      <span className="mt-1.5 block text-sm text-ivory-400">{text}</span>
                    </span>
                    <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 text-champagne-400 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t border-ivory-100/10">
            <div className="container-velora flex flex-col gap-3 py-8 sm:flex-row sm:items-baseline sm:justify-between">
              <p className="eyebrow text-ivory-400">Next in the collection</p>
              <Link href={`/yachts/${next.slug}/`} className="group font-display text-2xl text-ivory-50 hover:text-champagne-300">
                {next.name} <span className="text-ivory-300 italic group-hover:text-champagne-300">— {next.tagline}</span>
              </Link>
            </div>
          </div>
        </section>
      </article>
      <CompareBar />
    </>
  );
}
