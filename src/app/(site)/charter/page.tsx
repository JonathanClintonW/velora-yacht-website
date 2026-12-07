import { Anchor, ArrowUpRight, Building2, Mountain, Sun, TreePalm, Waves, type LucideIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import ConceptNotice from '@/components/sections/editorial/ConceptNotice';
import ContinueReading from '@/components/sections/editorial/ContinueReading';
import CtaBand from '@/components/sections/editorial/CtaBand';
import EditorialSection from '@/components/sections/editorial/EditorialSection';
import PageIntro, { IntroFacts } from '@/components/sections/editorial/PageIntro';
import { galleryShot } from '@/data/gallery';
import { ButtonLink } from '@/components/ui/Button';
import { YACHTS, YACHT_LIST } from '@/data/yachts';
import type { LocationId } from '@/engine/environment/presets';
import type { YachtSlug } from '@/types/yacht';
import { formatEuro } from '@/utils/format';

export const metadata: Metadata = {
  title: 'Charter Experience',
  description:
    'Charter a VELORA concept yacht by the week across six fictional cruising grounds, from Riviera marinas to northern fjords, with indicative weekly rates.',
  alternates: { canonical: '/charter/' },
};

interface Destination {
  id: LocationId;
  name: string;
  icon: LucideIcon;
  season: string;
  text: string;
  yachts: YachtSlug[];
}

const DESTINATIONS: Destination[] = [
  {
    id: 'mediterranean',
    name: 'Amalfi Coast',
    icon: Sun,
    season: 'May to October',
    text: 'Limestone cliffs rising straight from the sea off Positano, terraced lemon groves and bays so clear that the anchor chain can be followed to the seabed. Days are measured in swims and long lunches; evenings in harbour towns that come alive after dark.',
    yachts: ['c24', 'm32', 'g60'],
  },
  {
    id: 'monaco',
    name: 'Monaco',
    icon: Building2,
    season: 'April to September',
    text: 'The Riviera at its most theatrical: terraced apartments climbing to the Alpine foothills, the Rock and Port Hercule. Arrive for a weekend of dinners ashore and late returns aboard, then slip out at dawn for the quiet of the open coast.',
    yachts: ['s18', 'm32', 'x85'],
  },
  {
    id: 'tropical',
    name: 'Bora Bora',
    icon: TreePalm,
    season: 'April to October',
    text: 'A volcanic peak inside a turquoise lagoon, where the tender becomes the most-used room aboard. Snorkel the reef before breakfast, picnic on a motu at noon and anchor in the lee of Mount Otemanu for a still, starlit night.',
    yachts: ['g60', 'x85', 'e42'],
  },
  {
    id: 'open-ocean',
    name: 'Open Ocean',
    icon: Waves,
    season: 'Passages, planned to the weather',
    text: 'For guests who want the sea itself: a passage between island groups, or a crossing with nothing but horizon in every direction. Watches under the stars, a galley that never quite closes and the profound quiet of being far from land.',
    yachts: ['e42', 'x85'],
  },
  {
    id: 'fjord',
    name: 'Geirangerfjord',
    icon: Mountain,
    season: 'June to August',
    text: 'Sheer walls more than a kilometre high, waterfalls falling straight into still, dark water and the long light of a northern summer. Explore by tender and kayak, hike to a viewpoint, then return to a warm saloon as the evening refuses to end.',
    yachts: ['e42', 'g60'],
  },
  {
    id: 'harbor',
    name: 'Portofino',
    icon: Anchor,
    season: 'April to October',
    text: 'A small, perfect harbour beneath the wooded promontory of Monte di Portofino, with coves on either side reachable only from the sea. Ideal for a first charter, a family gathering or a celebration that deserves complete privacy.',
    yachts: ['s18', 'c24', 'm32'],
  },
];

const STEPS = [
  {
    title: 'Tell us about your week',
    text: 'Dates, the number of guests, the cruising ground you have in mind and anything you are celebrating. A short charter inquiry is all it takes to begin.',
  },
  {
    title: 'Receive a proposal',
    text: 'Your charter manager returns with a recommended yacht and crew, a suggested itinerary and a clear breakdown of every cost.',
  },
  {
    title: 'Agree and personalise',
    text: 'A charter agreement on standard industry terms secures the week with a deposit. A preference sheet then records dietary needs, favourite wines, activities and the pace you prefer.',
  },
  {
    title: 'The provisioning allowance',
    text: 'As is customary, an Advance Provisioning Allowance — commonly between a quarter and two-fifths of the charter fee — covers fuel, food, drinks and berthing. Your captain keeps a transparent account and returns any balance at the end of the week.',
  },
  {
    title: 'Embark',
    text: 'The captain and crew meet you on the quay. Bags disappear, a glass appears, and the safety briefing is the last formality before the lines are slipped.',
  },
  {
    title: 'Disembark',
    text: 'A final breakfast, the account settled, and a crew who will remember exactly how you take your coffee next time.',
  },
];

const DAY = [
  { time: '07:30', text: 'A swim from the bathing platform while the crew lay breakfast on the aft deck.' },
  { time: '10:00', text: 'The tender runs ahead to a cove the chart barely acknowledges. Paddleboards and snorkels follow.' },
  { time: '13:00', text: 'Lunch in the shade, built around whatever the chef found at the morning market.' },
  { time: '16:00', text: 'A siesta, a book on the sun deck, or the water toys for those who prefer momentum.' },
  { time: '19:30', text: 'Sundowners as the yacht repositions to a sheltered anchorage for the night.' },
  { time: '21:00', text: 'Dinner under the stars, then a film — or simply the sound of the water against the hull.' },
];

const INCLUDED = ['Exclusive use of the yacht for the week', 'Captain and full crew, including their wages and food', 'Insurance of the yacht', 'Tenders, water toys and equipment aboard', 'Linen, towels and the yacht’s amenities'];

const ADDITIONAL = [
  'Advance Provisioning Allowance: fuel, food, drinks, berthing and communications',
  'VAT, which varies with the cruising area',
  'Delivery fees when embarking away from the yacht’s base',
  'Crew gratuity, entirely at your discretion',
];

export default function CharterPage() {
  const rates = YACHT_LIST.map((y) => y.specs.charterWeekEur);
  const maxGuests = Math.max(...YACHT_LIST.map((y) => y.specs.guests));

  return (
    <>
      <PageIntro
        eyebrow="Charter Experience"
        crumb="Charter"
        title={
          <>
            Seven days, <em className="text-champagne-300 italic">beyond the horizon</em>
          </>
        }
        intro="Not every horizon needs to be owned. The VELORA charter programme places the collection — and the crews who know each yacht best — at your disposal, one week at a time."
        actions={
          <>
            <ButtonLink href="/contact/?type=charter" size="lg">
              Plan a charter
            </ButtonLink>
            <ButtonLink href="/yachts/" variant="secondary" size="lg">
              Explore the yachts
            </ButtonLink>
          </>
        }
        notice={<ConceptNotice />}
        image={galleryShot('s18', 'aerial')}
        aside={
          <IntroFacts
            label="The programme"
            facts={[
              { label: 'Weekly rates from', value: formatEuro(Math.min(...rates)) },
              { label: 'Yachts available', value: YACHT_LIST.length },
              { label: 'Cruising grounds', value: DESTINATIONS.length },
              { label: 'Guests, up to', value: maxGuests },
            ]}
          />
        }
      />

      <EditorialSection
        id="destinations"
        index="01"
        eyebrow="Destinations"
        title="Six cruising grounds"
        intro="Each is a real coastline you can set around the yachts in the 3D showroom — built from elevation data and satellite imagery — so you can picture your week at anchor before you plan it."
      >
        <ul className="grid gap-x-12 md:grid-cols-2 xl:grid-cols-3">
          {DESTINATIONS.map((destination, i) => {
            const Icon = destination.icon;
            return (
              <li key={destination.id} className="flex flex-col border-t border-navy-900/10 pt-8 pb-14">
                <div className="flex items-center justify-between">
                  <span aria-hidden="true" className="font-display text-lg text-champagne-700 tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <Icon aria-hidden="true" className="size-5 text-champagne-700" strokeWidth={1.25} />
                </div>
                <h3 className="mt-6 font-display text-3xl leading-tight font-light md:text-4xl">{destination.name}</h3>
                <p className="eyebrow mt-3 text-champagne-700">Season · {destination.season}</p>
                <p className="mt-5 leading-relaxed text-pretty text-navy-700">{destination.text}</p>
                <div className="mt-auto pt-6">
                  <p className="text-xs font-semibold tracking-wide text-navy-900">Well suited to</p>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {destination.yachts.map((slug) => (
                      <li key={slug}>
                        <Link href={`/yachts/${slug}/`} className="text-navy-800 underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">
                          {YACHTS[slug].name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`/showroom/?yacht=${destination.yachts[0] ?? 'g60'}`}
                    className="mt-5 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-navy-900 uppercase hover:text-champagne-700"
                  >
                    Preview in the showroom <ArrowUpRight aria-hidden="true" className="size-4 text-champagne-700" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </EditorialSection>

      <EditorialSection
        id="how-it-works"
        tone="navy"
        index="02"
        eyebrow="How it works"
        title="How a VELORA charter comes together"
        intro="From the first inquiry to the final farewell on the quay, a single charter manager looks after your week."
        layout="split"
      >
        <ol>
          {STEPS.map((step, i) => (
            <li key={step.title} className="grid gap-3 border-t border-ivory-100/15 py-8 sm:grid-cols-[5rem_1fr] sm:gap-8">
              <p aria-hidden="true" className="font-display text-4xl leading-none font-light text-champagne-400">
                {String(i + 1).padStart(2, '0')}
              </p>
              <div>
                <h3 className="font-display text-2xl font-light md:text-3xl">{step.title}</h3>
                <p className="mt-3 leading-relaxed text-pretty text-ivory-300">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/contact/?type=charter">Start a charter inquiry</ButtonLink>
          <ButtonLink href="/compare/" variant="secondary">
            Compare the yachts
          </ButtonLink>
        </div>
      </EditorialSection>

      <EditorialSection
        id="rates"
        tone="sand"
        index="03"
        eyebrow="Rates"
        title="Indicative weekly rates"
        intro="Taken directly from the collection’s concept data and quoted per week for the yacht and its crew, before the provisioning allowance, VAT, delivery fees and gratuity."
      >
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Indicative weekly charter rates for each VELORA concept yacht, in euros</caption>
          <thead>
            <tr className="border-b border-navy-900/20">
              <th scope="col" className="eyebrow py-3 pr-4 font-semibold text-champagne-700">
                Yacht
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 font-semibold text-champagne-700 lg:table-cell">
                Character
              </th>
              <th scope="col" className="eyebrow py-3 pr-4 text-right font-semibold text-champagne-700">
                Guests
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 text-right font-semibold text-champagne-700 md:table-cell">
                Cabins
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 text-right font-semibold text-champagne-700 md:table-cell">
                Crew
              </th>
              <th scope="col" className="eyebrow py-3 text-right font-semibold text-champagne-700">
                Per week
              </th>
            </tr>
          </thead>
          <tbody className="text-navy-700 tabular-nums">
            {YACHT_LIST.map((y) => (
              <tr key={y.slug} className="border-b border-navy-900/10">
                <th scope="row" className="py-6 pr-4 align-top font-normal">
                  <Link href={`/yachts/${y.slug}/`} className="font-display text-xl text-navy-900 hover:text-champagne-700 md:text-3xl">
                    {y.name}
                  </Link>
                  <span className="mt-1 block text-xs text-navy-700">{y.category}</span>
                </th>
                <td className="hidden py-6 pr-4 align-top font-display text-xl text-navy-700 italic lg:table-cell">{y.tagline}</td>
                <td className="py-6 pr-4 text-right align-top">{y.specs.guests}</td>
                <td className="hidden py-6 pr-4 text-right align-top md:table-cell">{y.specs.cabins}</td>
                <td className="hidden py-6 pr-4 text-right align-top md:table-cell">{y.specs.crew}</td>
                <td className="py-6 text-right align-top font-display text-lg whitespace-nowrap text-navy-900 lining-nums md:text-2xl">{formatEuro(y.specs.charterWeekEur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ConceptNotice tone="light" className="mt-8">
          VELORA is a fictional brand. These charter rates are concept data for demonstration only; they are not offers, quotations or verified commercial information.
        </ConceptNotice>
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/contact/?type=charter" variant="light">
            Request availability
          </ButtonLink>
          <ButtonLink href="/finder/" variant="outline-dark">
            Find the right yacht
          </ButtonLink>
          <ButtonLink href="/compare/" variant="outline-dark">
            Compare models
          </ButtonLink>
        </div>
      </EditorialSection>

      <EditorialSection
        id="a-day-aboard"
        tone="navy"
        index="04"
        eyebrow="Life aboard"
        title="A day, as it might unfold"
        intro="No two charters share a schedule — that is rather the point. Yet a day aboard often settles into a rhythm like this one."
        layout="split"
      >
        <ol>
          {DAY.map((moment) => (
            <li key={moment.time} className="grid gap-2 border-t border-ivory-100/15 py-7 sm:grid-cols-[8rem_1fr] sm:items-baseline sm:gap-8">
              <p className="font-display text-4xl leading-none font-light text-champagne-400 tabular-nums md:text-5xl">
                <time dateTime={moment.time}>{moment.time}</time>
              </p>
              <p className="text-lg leading-relaxed text-pretty text-ivory-200">{moment.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10">
          <Link href="/walkthrough/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em] text-champagne-300 uppercase hover:text-champagne-200">
            Walk the decks before you book <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </p>
      </EditorialSection>

      <EditorialSection
        id="included"
        index="05"
        eyebrow="Terms"
        title="What a charter includes"
        intro="Clear terms make for relaxed weeks. This is how the costs of a charter are structured in the VELORA concept programme."
      >
        <div className="grid gap-14 md:grid-cols-2 md:gap-16">
          <div>
            <h3 className="border-b border-navy-900/15 pb-5 font-display text-3xl font-light">Included in the weekly rate</h3>
            <ul className="mt-2">
              {INCLUDED.map((item) => (
                <li key={item} className="flex gap-4 border-b border-navy-900/10 py-4 text-navy-700">
                  <span aria-hidden="true" className="mt-3 h-px w-5 shrink-0 bg-champagne-600" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="border-b border-navy-900/15 pb-5 font-display text-3xl font-light">Settled separately</h3>
            <ul className="mt-2">
              {ADDITIONAL.map((item) => (
                <li key={item} className="flex gap-4 border-b border-navy-900/10 py-4 text-navy-700">
                  <span aria-hidden="true" className="mt-3 h-px w-5 shrink-0 bg-navy-500" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="mt-12 max-w-2xl text-sm leading-relaxed text-navy-700">
          Thinking of owning rather than chartering? Many owners begin with a week aboard. The{' '}
          <Link href="/ownership/" className="underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">
            ownership experience
          </Link>{' '}
          explains what follows, and every yacht in the programme can be explored in the{' '}
          <Link href="/deck-plans/" className="underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700">
            deck plans
          </Link>
          .
        </p>
      </EditorialSection>

      <ContinueReading current="/charter/" />

      <CtaBand
        id="charter-cta"
        eyebrow="Plan your week"
        title="Where would you like to wake up?"
        text="Share your dates, your guests and the horizon you have in mind. We will return with a yacht, a crew and an itinerary."
      >
        <ButtonLink href="/contact/?type=charter" size="lg">
          Make a charter inquiry
        </ButtonLink>
        <ButtonLink href="/finder/" variant="secondary" size="lg">
          Find the right yacht
        </ButtonLink>
      </CtaBand>
    </>
  );
}
