import { ArrowUpRight, Compass, LifeBuoy, Plus, ShieldCheck, Wrench } from 'lucide-react';
import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import type { ReactNode } from 'react';
import ConceptNotice from '@/components/sections/editorial/ConceptNotice';
import ContinueReading from '@/components/sections/editorial/ContinueReading';
import CtaBand from '@/components/sections/editorial/CtaBand';
import EditorialSection from '@/components/sections/editorial/EditorialSection';
import PageIntro from '@/components/sections/editorial/PageIntro';
import { galleryShot } from '@/data/gallery';
import { ButtonLink } from '@/components/ui/Button';
import { YACHT_LIST } from '@/data/yachts';
import { formatNumber } from '@/utils/format';

export const metadata: Metadata = {
  title: 'Ownership Experience',
  description:
    'The VELORA ownership journey, from first conversation and design studio to build updates, sea trials, handover, crew placement, refit and concierge care.',
  alternates: { canonical: '/ownership/' },
};

const linkClass = 'underline decoration-champagne-600 underline-offset-4 hover:text-champagne-700';

interface Stage {
  id: string;
  title: string;
  when: string;
  text: string;
  receive: string[];
  link?: { href: string; label: string };
}

const STAGES: Stage[] = [
  {
    id: 'consultation',
    title: 'Consultation',
    when: 'The first conversation',
    text: 'It begins with listening. A private conversation, in person or by video, about how you intend to use the yacht — who comes aboard, where you cruise, how long you stay out and what a perfect day looks like. Only then do we suggest a model, or a blank sheet of paper.',
    receive: ['A written brief, in your own words', 'A shortlist of models or a custom starting point', 'Guided tours of comparable layouts'],
    link: { href: '/finder/', label: 'Start with the Yacht Finder' },
  },
  {
    id: 'design-studio',
    title: 'Design studio',
    when: 'Specification',
    text: 'Days spent with naval architects and interior designers, material samples in hand and the yacht rendered around you. Layouts are adjusted, palettes refined and every choice recorded in a specification you can sign with confidence.',
    receive: ['Material and finish samples to keep', 'A 3D model updated as decisions are made', 'A full technical specification and general arrangement'],
    link: { href: '/configurator/', label: 'Try the configurator' },
  },
  {
    id: 'build-updates',
    title: 'Build updates',
    when: 'Throughout the build',
    text: 'Your project manager sends a considered report each month — photographs, progress against plan, decisions due — and invites you to the yard at every structural milestone, from the first section of hull to the day the superstructure is joined.',
    receive: ['Monthly photographic progress reports', 'Milestone visits with the build team', 'A single, accountable project manager'],
    link: { href: '/craftsmanship/', label: 'How a VELORA is built' },
  },
  {
    id: 'sea-trials',
    title: 'Sea trials',
    when: 'Before delivery',
    text: 'Once the yard has proven every system on its own trials, you join the yacht at sea. Speed and manoeuvring, sound levels at anchor and underway, stabilisers and tender launches — all demonstrated, all recorded against the specification.',
    receive: ['Owner’s sea trials with the build team aboard', 'A trials report measured against the specification', 'A list of final adjustments, each with a completion date'],
  },
  {
    id: 'handover',
    title: 'Handover',
    when: 'Delivery',
    text: 'Handover is a week, not a signature. Your captain and engineers are taken through every system; documentation, warranties and registration are completed; and, if you wish, the yacht is named in a ceremony of your choosing.',
    receive: ['As-built drawings and a complete material register', 'Warranty and registration documents', 'A familiarisation programme for owner and crew'],
    link: { href: '/deck-plans/', label: 'Explore the deck plans' },
  },
  {
    id: 'crew-placement',
    title: 'Crew placement',
    when: 'Before and after delivery',
    text: 'A yacht is only as good as the people who run it. We help recruit a captain and crew suited to the way you like to cruise, or introduce you to established management companies — and train every crew member aboard the yacht itself.',
    receive: ['Captain and crew recruitment support', 'Yacht-specific crew training', 'Introductions to management partners'],
    link: { href: '#crew', label: 'Crew complements by model' },
  },
  {
    id: 'refit',
    title: 'Refit & renewal',
    when: 'Over the decades',
    text: 'Because every VELORA is defined parametrically and documented in full, refits can be planned with precision: an interior refreshed, a beach club reimagined or new technology integrated — without opening walls to find out what lies behind them.',
    receive: ['Refit planning from the original design record', 'Interior refresh and technology upgrade programmes', 'Yard coordination and project management'],
  },
  {
    id: 'concierge',
    title: 'Concierge',
    when: 'Every season',
    text: 'Berths in busy harbours and provisioning in remote ones, itineraries, events ashore, winter storage and repositioning between seasons — arranged through a single number, by people who know your yacht.',
    receive: ['Berthing and itinerary planning', 'Provisioning and guest arrangements', 'Seasonal repositioning and winter storage'],
    link: { href: '/charter/', label: 'Charter your yacht while you are ashore' },
  },
];

const AFTERCARE = [
  {
    icon: ShieldCheck,
    title: 'Warranty',
    text: 'A comprehensive builder’s warranty from the day of handover, with structural cover on hull and superstructure for considerably longer.',
  },
  {
    icon: LifeBuoy,
    title: 'Technical support',
    text: 'Engineers who know your yacht, a line that is answered at any hour, and parts dispatched to wherever you happen to be cruising.',
  },
  {
    icon: Compass,
    title: 'Owners’ rendezvous',
    text: 'An annual gathering in a quiet anchorage with fellow owners and the design studio — and, occasionally, a first look at something new.',
  },
  {
    icon: Wrench,
    title: 'Brokerage & part-exchange',
    text: 'When a larger horizon calls, we help you sell, or take your yacht in part-exchange toward the next, with its full design record to hand.',
  },
];

export default function OwnershipPage() {
  const faqs: { q: string; a: ReactNode }[] = [
    {
      q: 'Can I actually buy a VELORA yacht?',
      a: (
        <>
          No. VELORA is a fictional brand, and this website is a demonstration of an immersive digital showroom. The yachts, specifications, prices and services described here are concept material. The inquiry forms show how a real enquiry
          would be handled, but they send nothing unless the site’s operator has connected them to a service — our{' '}
          <Link href="/privacy/" className={linkClass}>
            privacy policy
          </Link>{' '}
          explains exactly how.
        </>
      ),
    },
    {
      q: 'How long does a build take?',
      a: 'In the VELORA concept, the S18 and C24 are envisaged as series-built yachts delivered within months of order, the M32 and E42 as semi-custom builds of around two years, and the G60 and X85 as fully custom projects of three years or more. Real-world timelines depend on yard capacity, specification and supply.',
    },
    {
      q: 'How far can I personalise my yacht?',
      a: (
        <>
          On series models, through materials, finishes and equipment — the{' '}
          <Link href="/configurator/" className={linkClass}>
            configurator
          </Link>{' '}
          shows the full palette. Semi-custom and custom projects can adapt the layout itself, within the limits set by structure, stability and regulation.
        </>
      ),
    },
    {
      q: 'Will I need a professional crew?',
      a: (
        <>
          On the smaller models, an experienced and appropriately licensed owner can take the helm, with a skipper or deckhand available when wanted. From the M32 upwards, a professional captain and crew are essential. The{' '}
          <a href="#crew" className={linkClass}>
            crew table
          </a>{' '}
          above shows the concept complement for each model.
        </>
      ),
    },
    {
      q: 'Can my yacht be chartered when I am not aboard?',
      a: (
        <>
          Many owners place their yacht in a managed charter programme for part of the season. Charter income offsets running costs rather than eliminating them, and the decision influences flag, crew and specification, so it is best discussed
          early. Read more about the{' '}
          <Link href="/charter/" className={linkClass}>
            charter programme
          </Link>
          .
        </>
      ),
    },
    {
      q: 'What does a yacht cost to run each year?',
      a: 'A frequently quoted rule of thumb puts annual running costs at around a tenth of a yacht’s value, covering crew, insurance, berthing, maintenance and fuel. In practice the figure depends heavily on use, cruising area and crew size, and a realistic budget is prepared during consultation.',
    },
    {
      q: 'Can I see a yacht before committing?',
      a: (
        <>
          In this digital showroom, yes. Every model can be inspected in the{' '}
          <Link href="/showroom/" className={linkClass}>
            3D showroom
          </Link>
          , explored room by room in the{' '}
          <Link href="/walkthrough/" className={linkClass}>
            walkthrough
          </Link>{' '}
          and studied on the{' '}
          <Link href="/deck-plans/" className={linkClass}>
            deck plans
          </Link>
          . In VELORA’s story, a{' '}
          <Link href="/contact/?type=viewing" className={linkClass}>
            private viewing
          </Link>{' '}
          and a sea trial would follow.
        </>
      ),
    },
    {
      q: 'Where are my favourites and saved designs kept?',
      a: (
        <>
          Only in your own browser, in local storage. Nothing is sent to a server, and you can review or clear everything on the{' '}
          <Link href="/saved/" className={linkClass}>
            Saved
          </Link>{' '}
          page or through your browser settings, as described in the{' '}
          <Link href="/privacy/" className={linkClass}>
            privacy policy
          </Link>
          .
        </>
      ),
    },
  ];

  return (
    <>
      <PageIntro
        eyebrow="Ownership Experience"
        crumb="Ownership"
        title={
          <>
            The yacht is only <em className="text-champagne-300 italic">the beginning</em>
          </>
        }
        intro="Owning a VELORA is a relationship measured in decades rather than a transaction measured in days. One team stays with you from the first conversation to the first refit — and long after."
        actions={
          <>
            <ButtonLink href="/contact/?type=general" size="lg">
              Begin a conversation
            </ButtonLink>
            <ButtonLink href="/contact/?type=viewing" variant="secondary" size="lg">
              Request a private viewing
            </ButtonLink>
          </>
        }
        notice={<ConceptNotice />}
        image={galleryShot('m32', 'stern')}
        aside={
          <nav aria-label="Ownership journey" className="border-t border-ivory-100/15 pt-8">
            <p className="eyebrow text-champagne-400">The journey, in eight chapters</p>
            <ol className="mt-6 space-y-1">
              {STAGES.map((stage, i) => (
                <li key={stage.id}>
                  <a href={`#stage-${stage.id}`} className="group flex items-baseline gap-4 py-1.5 text-ivory-200 hover:text-champagne-300">
                    <span aria-hidden="true" className="w-6 font-display text-lg text-champagne-400 tabular-nums">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="font-display text-2xl leading-tight font-light">{stage.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        }
      />

      <EditorialSection
        id="journey"
        eyebrow="The journey"
        index="01"
        title="Eight chapters, one point of contact"
        intro="Every owner is paired with a single client director who brings together the studio, the yard, the crew and the concierge team. These are the chapters you will share."
      >
        <ol className="border-b border-navy-900/10">
          {STAGES.map((stage, i) => (
            <li key={stage.id} id={`stage-${stage.id}`} className="grid scroll-mt-24 gap-6 border-t border-navy-900/10 py-12 md:py-16 lg:grid-cols-12 lg:gap-10">
              <p aria-hidden="true" className="font-display text-6xl leading-none font-light text-champagne-700 tabular-nums lg:col-span-2 lg:text-7xl">
                {String(i + 1).padStart(2, '0')}
              </p>
              <div className="lg:col-span-6">
                <p className="eyebrow text-champagne-700">{stage.when}</p>
                <h3 className="mt-3 font-display text-4xl leading-tight font-light md:text-5xl">{stage.title}</h3>
                <p className="mt-5 max-w-2xl leading-relaxed text-pretty text-navy-700 md:text-lg">{stage.text}</p>
                {stage.link && (
                  <p className="mt-6">
                    <Link href={stage.link.href} className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em] text-navy-900 uppercase hover:text-champagne-700">
                      {stage.link.label} <ArrowUpRight aria-hidden="true" className="size-4 text-champagne-700" />
                    </Link>
                  </p>
                )}
              </div>
              <div className="lg:col-span-4">
                <p className="text-xs font-semibold tracking-wide text-navy-900">What you receive</p>
                <ul className="mt-4 space-y-3 text-sm text-navy-700">
                  {stage.receive.map((item) => (
                    <li key={item} className="flex gap-3">
                      <span aria-hidden="true" className="mt-2.5 h-px w-4 shrink-0 bg-champagne-600" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </EditorialSection>

      <EditorialSection
        id="crew"
        tone="navy"
        index="02"
        eyebrow="Crew"
        title="Service, in proportion"
        intro="Crew numbers grow with length and complexity. These are the concept complements for each model — a useful starting point when you plan for life aboard."
        layout="split"
      >
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Guests, cabins and crew for each VELORA concept yacht</caption>
          <thead>
            <tr className="border-b border-ivory-100/20">
              <th scope="col" className="eyebrow py-3 pr-4 font-semibold text-champagne-400">
                Yacht
              </th>
              <th scope="col" className="eyebrow py-3 pr-4 text-right font-semibold text-champagne-400">
                Guests
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 text-right font-semibold text-champagne-400 sm:table-cell">
                Cabins
              </th>
              <th scope="col" className="eyebrow py-3 pr-4 text-right font-semibold text-champagne-400">
                Crew
              </th>
              <th scope="col" className="eyebrow hidden py-3 text-right font-semibold text-champagne-400 sm:table-cell">
                Crew per guest
              </th>
            </tr>
          </thead>
          <tbody className="text-ivory-300 tabular-nums">
            {YACHT_LIST.map((y) => (
              <tr key={y.slug} className="border-b border-ivory-100/10">
                <th scope="row" className="py-5 pr-4 font-normal">
                  <Link href={`/yachts/${y.slug}/`} className="font-display text-2xl text-ivory-50 hover:text-champagne-300">
                    {y.name}
                  </Link>
                  <span className="mt-1 block text-xs text-ivory-300">{y.category}</span>
                </th>
                <td className="py-5 pr-4 text-right">{y.specs.guests}</td>
                <td className="hidden py-5 pr-4 text-right sm:table-cell">{y.specs.cabins}</td>
                <td className="py-5 pr-4 text-right">{y.specs.crew}</td>
                <td className="hidden py-5 text-right sm:table-cell">{formatNumber(y.specs.crew / y.specs.guests, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ConceptNotice className="mt-8" />
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/compare/" variant="secondary">
            Compare specifications
          </ButtonLink>
          <ButtonLink href="/finder/" variant="ghost">
            Which yacht suits you?
          </ButtonLink>
        </div>
      </EditorialSection>

      <EditorialSection
        id="aftercare"
        tone="sand"
        index="03"
        eyebrow="Aftercare"
        title="Delivery is where the warranty begins"
        intro="The relationship does not end on the quay. These are the services that would surround every VELORA for as long as you own it."
      >
        <ul className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {AFTERCARE.map(({ icon: Icon, title, text }) => (
            <li key={title} className="border-t border-navy-900/15 pt-8">
              <Icon aria-hidden="true" className="size-6 text-champagne-700" strokeWidth={1.25} />
              <h3 className="mt-6 font-display text-3xl leading-tight font-light">{title}</h3>
              <p className="mt-3 leading-relaxed text-pretty text-navy-700">{text}</p>
            </li>
          ))}
        </ul>
      </EditorialSection>

      <EditorialSection id="faq" index="04" eyebrow="Questions" title="Questions owners ask" intro="Straight answers — beginning with the most important one." layout="split">
        <div className="border-b border-navy-900/10">
          {faqs.map((item) => (
            <details key={item.q} className="group border-t border-navy-900/10">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-6 font-display text-2xl leading-snug text-navy-900 hover:text-champagne-700 md:text-[1.75rem] [&::-webkit-details-marker]:hidden">
                <span>{item.q}</span>
                <Plus aria-hidden="true" className="mt-1.5 size-5 shrink-0 text-champagne-700 transition-transform duration-300 group-open:rotate-45" />
              </summary>
              <p className="max-w-2xl pr-10 pb-8 leading-relaxed text-pretty text-navy-700">{item.a}</p>
            </details>
          ))}
        </div>
      </EditorialSection>

      <ContinueReading current="/ownership/" />

      <CtaBand
        id="ownership-cta"
        eyebrow="Begin"
        title="Every horizon starts with a conversation"
        text="Tell us how you would like to spend time at sea. We will suggest a yacht, a brochure, or simply a better question."
      >
        <ButtonLink href="/contact/?type=viewing" size="lg">
          Request a private viewing
        </ButtonLink>
        <ButtonLink href="/contact/?type=brochure" variant="secondary" size="lg">
          Request a brochure
        </ButtonLink>
      </CtaBand>
    </>
  );
}
