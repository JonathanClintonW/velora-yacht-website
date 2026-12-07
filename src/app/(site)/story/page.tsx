import { ArrowUpRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import type { ReactNode } from 'react';
import ConceptNotice from '@/components/sections/editorial/ConceptNotice';
import ContinueReading from '@/components/sections/editorial/ContinueReading';
import CtaBand from '@/components/sections/editorial/CtaBand';
import EditorialSection from '@/components/sections/editorial/EditorialSection';
import PageIntro, { IntroFacts } from '@/components/sections/editorial/PageIntro';
import { ButtonLink } from '@/components/ui/Button';
import { PhotoBand } from '@/components/ui/RenderImage';
import { galleryShot } from '@/data/gallery';
import { YACHT_LIST } from '@/data/yachts';
import { formatNumber } from '@/utils/format';

export const metadata: Metadata = {
  title: 'Brand Story',
  description:
    'The story of VELORA, a fictional yacht house shaped by one idea — Beyond the Horizon: its founding, philosophy, milestones, principles and ambitions.',
  alternates: { canonical: '/story/' },
};

const metres = (m: number) => `${formatNumber(m, Number.isInteger(m) ? 0 : 1)} m`;

const PILLARS = [
  {
    numeral: 'I',
    title: 'Calm',
    text: 'Motion is the enemy of rest. Hull forms are chosen for comfort at cruising speed rather than headline figures, and machinery is isolated from the spaces where guests sleep, read and talk.',
  },
  {
    numeral: 'II',
    title: 'Light',
    text: 'Glazing is drawn with the floor plan, not after it. Long windows, opening terraces and pale, honest materials carry daylight deep into the yacht and frame the water from every seat.',
  },
  {
    numeral: 'III',
    title: 'Reach',
    text: 'Range is a form of freedom. Each model is planned for the cruising it will actually do — from a long weekend aboard the S18 to an ocean passage aboard the E42 — with the tankage and stores to match.',
  },
];

const EARLY_MILESTONES: { year: number; title: string; text: string }[] = [
  {
    year: 2014,
    title: 'The first line',
    text: 'A long, low sheer is drawn in pencil across the back of an old harbour chart. Its gentle rise toward the bow remains the signature every VELORA profile returns to.',
  },
  {
    year: 2016,
    title: 'A drawing office by the water',
    text: 'A studio opens on the Quai des Horizons with three desks, a model-making bench and a west-facing window onto the anchorage — still the house’s informal test tank.',
  },
  {
    year: 2018,
    title: 'A hull described in numbers',
    text: 'The studio stops drawing hulls as fixed shapes and begins describing them as proportions: length, beam, freeboard, sheer, entry and flare. It is the decision that later makes the digital showroom possible.',
  },
  {
    year: 2021,
    title: 'The materials charter',
    text: 'A short list of preferred woods, stones, leathers and metals — chosen for how they age and how they can be repaired — becomes the starting point for every interior.',
  },
  {
    year: 2024,
    title: 'The expedition studio',
    text: 'A dedicated team forms to explore autonomy and range, laying the groundwork for an ice-class explorer concept.',
  },
];

const DEBUTS: Record<number, { title: string; text: string }> = {
  2026: {
    title: 'Three concepts take shape',
    text: 'The sport, cruiser and motor yacht concepts complete the core of the range, from a long weekend at speed to a season spent at sea.',
  },
  2027: {
    title: 'Further, and larger',
    text: 'The explorer and the superyacht extend the collection’s reach: ice-class autonomy on one hand, a private island in motion on the other.',
  },
  2028: {
    title: 'The flagship horizon',
    text: 'The megayacht concept gathers everything the studio has learned into eighty-five metres of architecture that floats.',
  },
};

const PRINCIPLES = [
  {
    title: 'Proportion before ornament',
    text: 'A yacht should read correctly as a silhouette two miles away before a single detail is added. If the profile is wrong, no amount of polish will save it.',
  },
  {
    title: 'Daylight as a material',
    text: 'Every guest cabin is planned with natural light and a view of the water. Glass is placed where people sit, not where it merely looks impressive from outside.',
  },
  {
    title: 'Quiet by design',
    text: 'Engine rooms, air handling and service routes are kept apart from the rooms where guests rest, so that silence is designed in rather than insulated on afterwards.',
  },
  {
    title: 'The crew deserves architecture too',
    text: 'Separate circulation, a proper mess and well-planned cabins. A crew that can work and rest well is the most important luxury aboard.',
  },
  {
    title: 'Honest materials',
    text: 'Teak that silvers in the sun, stone that is sealed rather than imitated, metal that is brushed rather than plated. Materials should be what they appear to be.',
  },
  {
    title: 'Made to be lived on',
    text: 'Furniture is arranged for conversation, sightlines and the motion of the sea. A room is only finished when it is comfortable in a swell as well as at anchor.',
  },
];

const AMBITIONS = [
  {
    title: 'Lighter footprints at cruising speed',
    text: 'Favour long waterlines and moderate cruising speeds, where the fuel burnt per mile falls sharply, over top speeds used once a season.',
  },
  {
    title: 'Hybrid power where it earns its place',
    text: 'Explore diesel-electric and battery-assisted propulsion on the larger concepts, so that nights at anchor and harbour approaches can be quiet and free of fumes.',
  },
  {
    title: 'Interiors built to be refitted, not replaced',
    text: 'Modular joinery, mechanical fixings in place of adhesives and a documented material record, so that a refit can renew a yacht without stripping it.',
  },
  {
    title: 'Responsible timber, and alternatives to it',
    text: 'Specify certified, traceable timber, and offer composite decking to owners who prefer it — both are already options in the configurator.',
  },
  {
    title: 'Care for the anchorage',
    text: 'Brief every captain on protected seabeds such as seagrass meadows, and plan itineraries around designated moorings wherever they exist.',
  },
];

export default function StoryPage() {
  const hero = galleryShot('x85', 'hero');
  const band = galleryShot('g60', 'stern');
  const lengths = YACHT_LIST.map((y) => y.specs.lengthM);
  const maxRange = Math.max(...YACHT_LIST.map((y) => y.specs.rangeNm));

  const debutYears = [...new Set(YACHT_LIST.map((y) => y.year))].sort((a, b) => a - b);
  const timeline: { key: string; year: string; dateTime?: string; title: string; body: ReactNode }[] = EARLY_MILESTONES.map((m) => ({
    key: String(m.year),
    year: String(m.year),
    dateTime: String(m.year),
    title: m.title,
    body: <p>{m.text}</p>,
  }));
  debutYears.forEach((year, i) => {
    const debut = DEBUTS[year] ?? { title: 'Concept debut', text: 'New concepts join the collection.' };
    const yachts = YACHT_LIST.filter((y) => y.year === year);
    timeline.push({
      key: `debut-${year}`,
      year: String(year),
      dateTime: String(year),
      title: debut.title,
      body: (
        <>
          <p>{debut.text}</p>
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {yachts.map((y) => (
              <li key={y.slug}>
                <Link href={`/yachts/${y.slug}/`} className="inline-flex items-center gap-1.5 font-semibold text-navy-900 underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">
                  {y.name}
                  <span className="font-normal text-navy-700">· {y.category}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ),
    });
    if (i === 0) {
      timeline.push({
        key: 'today',
        year: 'Today',
        title: 'The showroom opens its doors',
        body: (
          <p>
            The whole collection becomes explorable online. Inspect each yacht in the <Link href="/showroom/" className="underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">3D showroom</Link>, walk its decks room by room in the{' '}
            <Link href="/walkthrough/" className="underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">walkthrough</Link> and specify its materials in the{' '}
            <Link href="/configurator/" className="underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">configurator</Link>.
          </p>
        ),
      });
    }
  });

  return (
    <>
      <PageIntro
        eyebrow="Brand Story"
        title={
          <>
            Beyond the <em className="text-champagne-300 italic">horizon</em>
          </>
        }
        intro="VELORA was imagined around a single observation: the moments people remember at sea happen just past the point where the coastline stops being familiar. Every line the studio draws is in service of that crossing — and of the calm that makes it feel effortless."
        actions={
          <>
            <ButtonLink href="/yachts/" size="lg">
              Explore the collection
            </ButtonLink>
            <ButtonLink href="/showroom/" variant="secondary" size="lg">
              Enter the 3D showroom
            </ButtonLink>
          </>
        }
        notice={<ConceptNotice />}
        image={hero}
        aside={
          <IntroFacts
            label="The house at a glance"
            facts={[
              { label: 'Founded, in fiction', value: '2014' },
              { label: 'Concept yachts', value: YACHT_LIST.length },
              { label: 'Length overall', value: `${formatNumber(Math.min(...lengths), 1)}–${metres(Math.max(...lengths))}` },
              { label: 'Greatest range', value: `${formatNumber(maxRange)} nm` },
            ]}
          />
        }
      />

      <EditorialSection id="origins" index="01" eyebrow="Origins" title="A drawing office above the harbour" layout="split">
        <div className="prose-velora max-w-2xl text-lg text-navy-700">
          <p>
            In VELORA’s founding story, the house begins in a narrow drawing office on the Quai des Horizons — a fictional quay on a Mediterranean waterfront, where the windows faced west and the working day ended when the light did. Its founders were a
            naval architect, an interior designer and a delivery skipper who had spent too many nights aboard yachts that looked magnificent from the dock and felt anxious at sea.
          </p>
          <p>
            Their brief to themselves was short. Build yachts that are calm in a seaway and quiet at anchor. Let daylight reach every cabin. Make the crew’s working life as considered as the owner’s leisure. And draw a profile that will still look
            right in thirty years, long after the fashion of the season has passed.
          </p>
          <p>That brief has never been rewritten. It has only been extended — to longer hulls, to further horizons and, most recently, to a digital showroom where anyone can step aboard.</p>
        </div>
        <figure className="mt-14 max-w-2xl border-y border-navy-900/10 py-10 md:mt-20 md:py-14">
          <blockquote className="font-display text-3xl leading-snug font-light text-navy-900 italic md:text-4xl">
            <p>“We do not design yachts to be admired from the quay. We design them to be lived on, a long way from it.”</p>
          </blockquote>
          <figcaption className="eyebrow mt-8 text-champagne-700">The founding brief · VELORA Design Studio (fictional)</figcaption>
        </figure>
      </EditorialSection>

      {band && (
        <PhotoBand
          image={band}
          caption="The VELORA G60 at sunset on the open sea — a real-time render of the same model you can walk aboard."
          link={
            <Link href="/yachts/g60/" className="inline-flex shrink-0 items-center gap-1.5 text-champagne-300 hover:text-champagne-200">
              Discover the G60 <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          }
        />
      )}

      <EditorialSection
        id="philosophy"
        tone="navy"
        index="02"
        eyebrow="Philosophy"
        title="Three ideas behind every line"
        intro="“Beyond the Horizon” is less a slogan than a test. Before anything is added to a VELORA, the studio asks whether it helps the yacht go further, feel calmer or bring its guests closer to the sea."
      >
        <ul className="grid gap-x-12 gap-y-14 md:grid-cols-3">
          {PILLARS.map((pillar) => (
            <li key={pillar.title} className="border-t border-ivory-100/15 pt-8">
              <p aria-hidden="true" className="font-display text-2xl text-champagne-400 italic">
                {pillar.numeral}
              </p>
              <h3 className="mt-6 font-display text-4xl font-light md:text-5xl">{pillar.title}</h3>
              <p className="mt-5 leading-relaxed text-pretty text-ivory-300">{pillar.text}</p>
            </li>
          ))}
        </ul>
      </EditorialSection>

      <EditorialSection
        id="milestones"
        tone="sand"
        index="03"
        eyebrow="Milestones"
        title="A timeline, told as concept fiction"
        intro="The dates below belong to VELORA’s narrative rather than to history. They trace how a single pencil line might grow into a collection of six. Debut years are taken from each yacht’s concept data."
      >
        <ol className="border-b border-navy-900/10">
          {timeline.map((item) => (
            <li key={item.key} className="grid gap-4 border-t border-navy-900/10 py-10 md:grid-cols-12 md:gap-8 md:py-12">
              <p className="font-display text-5xl leading-none font-light text-champagne-700 tabular-nums md:col-span-3 md:text-6xl">
                {item.dateTime ? <time dateTime={item.dateTime}>{item.year}</time> : item.year}
              </p>
              <div className="max-w-2xl md:col-span-8 md:col-start-5">
                <h3 className="font-display text-3xl leading-tight font-light md:text-4xl">{item.title}</h3>
                <div className="mt-4 leading-relaxed text-pretty text-navy-700">{item.body}</div>
              </div>
            </li>
          ))}
        </ol>
      </EditorialSection>

      <EditorialSection
        id="principles"
        index="04"
        eyebrow="Design principles"
        title="Six rules pinned above every desk"
        intro="They are why a VELORA looks quiet from a distance and feels generous up close."
        layout="split"
      >
        <ol className="grid gap-x-12 sm:grid-cols-2">
          {PRINCIPLES.map((principle, i) => (
            <li key={principle.title} className="border-t border-navy-900/10 pt-8 pb-12">
              <p aria-hidden="true" className="eyebrow text-champagne-700">
                {String(i + 1).padStart(2, '0')}
              </p>
              <h3 className="mt-4 font-display text-3xl leading-tight font-light">{principle.title}</h3>
              <p className="mt-4 leading-relaxed text-pretty text-navy-700">{principle.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6">
          <Link href="/craftsmanship/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em] text-navy-900 uppercase hover:text-champagne-700">
            How the principles become materials <ArrowUpRight aria-hidden="true" className="size-4 text-champagne-700" />
          </Link>
        </p>
      </EditorialSection>

      <EditorialSection
        id="ambitions"
        tone="midnight"
        index="05"
        eyebrow="Sustainability"
        title="Ambitions, stated honestly"
        intro="VELORA is a fictional house with no yachts in the water, so it has no emissions to report and no certifications to claim. What it can do is be clear about the direction it would build in."
        layout="split"
      >
        <ul className="space-y-0">
          {AMBITIONS.map((ambition) => (
            <li key={ambition.title} className="grid gap-3 border-t border-ivory-100/15 py-8 sm:grid-cols-[8rem_1fr] sm:gap-8">
              <p className="eyebrow pt-2 text-champagne-400">Ambition</p>
              <div>
                <h3 className="font-display text-2xl leading-tight font-light md:text-3xl">{ambition.title}</h3>
                <p className="mt-3 leading-relaxed text-pretty text-ivory-300">{ambition.text}</p>
              </div>
            </li>
          ))}
        </ul>

        <table className="mt-14 w-full border-collapse text-left text-sm">
          <caption className="mb-5 text-left font-display text-2xl font-light text-ivory-50">Propulsion concepts across the collection</caption>
          <thead>
            <tr className="border-b border-ivory-100/20">
              <th scope="col" className="eyebrow py-3 pr-6 font-semibold text-champagne-400">
                Yacht
              </th>
              <th scope="col" className="eyebrow py-3 font-semibold text-champagne-400">
                Propulsion
              </th>
            </tr>
          </thead>
          <tbody>
            {YACHT_LIST.map((y) => (
              <tr key={y.slug} className="border-b border-ivory-100/10 align-top">
                <th scope="row" className="py-4 pr-6 font-normal whitespace-nowrap">
                  <Link href={`/yachts/${y.slug}/`} className="text-ivory-50 hover:text-champagne-300">
                    {y.name}
                  </Link>
                </th>
                <td className="py-4 text-ivory-300">{y.specs.propulsion}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ConceptNotice className="mt-8">These are aspirations and concept specifications, not verified performance figures, certifications or environmental claims.</ConceptNotice>
      </EditorialSection>

      <EditorialSection
        id="fleet"
        index="06"
        eyebrow="The collection"
        title="Six concepts, one lineage"
        intro="From an eighteen-metre sport yacht to an eighty-five-metre megayacht, every model shares the same studio, the same principles and the same parametric hull system."
      >
        <ul className="border-b border-navy-900/10">
          {YACHT_LIST.map((y) => (
            <li key={y.slug} className="group relative grid gap-2 border-t border-navy-900/10 py-8 md:grid-cols-12 md:items-baseline md:gap-8">
              <p aria-hidden="true" className="font-display text-5xl leading-none font-light text-champagne-700 md:col-span-2 md:text-6xl">
                {y.model}
              </p>
              <div className="md:col-span-4">
                <h3 className="font-display text-2xl md:text-3xl">
                  <Link href={`/yachts/${y.slug}/`} className="after:absolute after:inset-0 group-hover:text-champagne-700">
                    {y.name}
                  </Link>
                </h3>
                <p className="mt-1 text-sm text-navy-700">{y.category}</p>
              </div>
              <p className="font-display text-xl text-navy-700 italic md:col-span-4">{y.tagline}</p>
              <p className="text-sm text-navy-700 tabular-nums md:col-span-2 md:text-right">
                {metres(y.specs.lengthM)} · {y.specs.guests} guests
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-12 flex flex-wrap gap-3">
          <ButtonLink href="/yachts/" variant="light">
            View the collection
          </ButtonLink>
          <ButtonLink href="/compare/" variant="outline-dark">
            Compare models
          </ButtonLink>
          <ButtonLink href="/finder/" variant="outline-dark">
            Find your yacht
          </ButtonLink>
        </div>
        <ConceptNotice tone="light" className="mt-10" />
      </EditorialSection>

      <ContinueReading current="/story/" />

      <CtaBand
        id="story-cta"
        eyebrow="Step aboard"
        title="See the horizon for yourself"
        text="Walk any of the six concepts room by room, study their deck plans, or request the brochure for the yacht that caught your eye."
      >
        <ButtonLink href="/walkthrough/" size="lg">
          Begin the walkthrough
        </ButtonLink>
        <ButtonLink href="/deck-plans/" variant="secondary" size="lg">
          Deck plans
        </ButtonLink>
        <ButtonLink href="/contact/?type=brochure" variant="secondary" size="lg">
          Request a brochure
        </ButtonLink>
      </CtaBand>
    </>
  );
}
