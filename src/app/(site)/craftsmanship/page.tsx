import { ArrowUpRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import YachtProfileSvg from '@/components/plans/YachtProfileSvg';
import ConceptNotice from '@/components/sections/editorial/ConceptNotice';
import ContinueReading from '@/components/sections/editorial/ContinueReading';
import CtaBand from '@/components/sections/editorial/CtaBand';
import EditorialSection from '@/components/sections/editorial/EditorialSection';
import PageIntro, { IntroFacts } from '@/components/sections/editorial/PageIntro';
import { ButtonLink } from '@/components/ui/Button';
import { PhotoBand } from '@/components/ui/RenderImage';
import { galleryShot } from '@/data/gallery';
import { DECK_PLANS } from '@/data/deck-plans/all';
import { YACHTS, YACHT_LIST } from '@/data/yachts';
import { compileYacht } from '@/engine/interiors/compile';
import { DESIGN_COLLECTIONS } from '@/engine/materials/collections';
import { SLOT_DEFINITIONS, SLOT_MAP, type MaterialOption } from '@/engine/materials/palette';
import { formatNumber } from '@/utils/format';

export const metadata: Metadata = {
  title: 'Design & Craftsmanship',
  description:
    'How VELORA concept yachts are drawn and finished: parametric naval architecture, teak, marble, leather, brushed metal and glass, and yachts generated from data.',
  alternates: { canonical: '/craftsmanship/' },
};

const metres = (m: number) => `${formatNumber(m, Number.isInteger(m) ? 0 : 1)} m`;
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const PIPELINE = [
  {
    title: 'Definition',
    text: 'Specifications, hull parameters and a deck plan are written as plain data: rooms as rectangles on decks, doors and stairs as the connections between them.',
  },
  {
    title: 'Compilation',
    text: 'A layout compiler resolves that data into a complete spatial model — walls cut to the curve of the hull, doors placed, stairs pitched, furniture arranged and a walkable route mapped across every deck.',
  },
  {
    title: 'Validation',
    text: 'Every layout is checked automatically. Rooms may not overlap or stray outside the hull, stairs may be neither too steep nor too narrow, and every door must lead somewhere.',
  },
  {
    title: 'Generation',
    text: 'In your browser, the compiled model becomes geometry. Hull, superstructure, glazing and joinery are built on the fly and dressed in photographic, physically based materials — scanned oak, walnut, linen, leather and marble — with scanned furniture placed where the plan calls for it.',
  },
  {
    title: 'One source, many views',
    text: 'The same compiled model draws the elevations on this page, the interactive deck plans, the scale comparisons and the walkthrough you can explore on foot.',
  },
];

const BUILD_STAGES = [
  { title: 'Brief', text: 'How, where and with whom the yacht will be used becomes a written brief against which every later decision is tested.' },
  { title: 'Concept', text: 'General arrangement, profile and a first material palette, explored in 3D long before any metal is cut.' },
  { title: 'Engineering', text: 'Stability, structure, weights and systems are confirmed, and the interior is coordinated around every pipe and duct.' },
  { title: 'Hull & structure', text: 'Hull and superstructure are built in modules, joined and faired. Tanks are tested and the yacht takes on its true shape.' },
  { title: 'Systems', text: 'Propulsion, electrical, plumbing and climate systems are installed and proven before the interior closes them in.' },
  { title: 'Interior & joinery', text: 'Joinery is pre-fitted in the workshop, then installed aboard alongside stone, leather and metalwork by the same hands.' },
  { title: 'Paint & finish', text: 'Topcoats are inspected under raking light, decks are laid and caulked, and the yacht is fitted out for sea.' },
  { title: 'Trials & delivery', text: 'Harbour and sea trials prove every system before handover, documentation and a first voyage with the new crew.' },
];

const QUALITY = [
  {
    title: 'Joinery tolerances',
    text: 'Panel gaps are set and checked with feeler gauges, and grain is matched across doors, drawers and adjoining walls so a room reads as a single piece of furniture.',
  },
  {
    title: 'Paint under raking light',
    text: 'Topsides are inspected at a low angle in controlled light, where a fairing ripple invisible at noon becomes impossible to miss.',
  },
  {
    title: 'Sound and vibration',
    text: 'Machinery sits on resilient mounts, and guest spaces are surveyed at anchor and underway. Quiet cabins are a design target from the first drawing, not a remedy applied at the end.',
  },
  {
    title: 'A sea-trial protocol',
    text: 'Every system is proven at sea, in conditions as close to real cruising as the season allows, before the owner’s own trials begin.',
  },
  {
    title: 'A complete record',
    text: 'Each yacht is delivered with as-built drawings, a material register and maintenance schedules, so the next refit starts from knowledge rather than guesswork.',
  },
];

export default function CraftsmanshipPage() {
  const compiled = YACHT_LIST.map((y) => ({ yacht: y, model: compileYacht(y, DECK_PLANS[y.slug]) }));
  const hero = galleryShot('g60', 'salon');
  const band = galleryShot('x85', 'aerial');
  const g60 = YACHTS.g60;
  const hull = g60.hull;
  const hullParameterCount = Object.keys(hull).length;
  const optionCount = SLOT_DEFINITIONS.reduce((sum, slot) => sum + slot.options.length, 0);

  const specimen = [
    { label: 'Length', value: metres(hull.length) },
    { label: 'Beam', value: metres(hull.beam) },
    { label: 'Draft', value: metres(hull.draft) },
    { label: 'Freeboard', value: metres(hull.freeboard) },
    { label: 'Sheer rise forward', value: metres(hull.sheerFwd) },
    { label: 'Hull form', value: titleCase(hull.style) },
    { label: 'Bow', value: titleCase(hull.bow) },
    { label: 'Entry station', value: formatNumber(hull.entry, 2) },
    { label: 'Transom beam', value: `${formatNumber(hull.transomBeam * 100)}%` },
    { label: 'Bow flare', value: formatNumber(hull.flare, 2) },
    { label: 'Bow fullness', value: formatNumber(hull.bowFullness, 2) },
    { label: 'Tumblehome', value: formatNumber(hull.tumblehome, 2) },
  ];

  const materials: { title: string; role: string; text: string; swatchLabel: string; swatches: MaterialOption[] }[] = [
    {
      title: 'Teak',
      role: 'Decks & joinery',
      text: 'Laid in long planks with dark caulking, teak gives a deck its warmth underfoot and its unmistakable rhythm. Boards are specified quarter-sawn for stability and left unvarnished so they silver gracefully — with composite decking offered to owners who prefer a lower-maintenance surface.',
      swatchLabel: 'Deck finishes',
      swatches: SLOT_MAP.deck.options,
    },
    {
      title: 'Marble & stone',
      role: 'Bathrooms, bars & tables',
      text: 'Stone is cut thin and backed with honeycomb panels to save weight without losing presence. Book-matched slabs are laid so that the veining flows across a vanity or a bar front as a single, uninterrupted gesture.',
      swatchLabel: 'Stones',
      swatches: SLOT_MAP.marble.options,
    },
    {
      title: 'Leather & textiles',
      role: 'Upholstery & panelling',
      text: 'Full-grain hides, chosen for a soft hand and a patina that deepens with use, wrap headboards, handrails and dining chairs. Bouclé, linen and wool soften the cabins, and exterior cushions use marine-grade fabrics in the same palette.',
      swatchLabel: 'Upholstery',
      swatches: SLOT_MAP.upholstery.options,
    },
    {
      title: 'Brushed metals',
      role: 'Hardware, rails & detailing',
      text: 'Stainless steel is brushed rather than polished where hands fall, so it forgives fingerprints and salt. Brass and bronze are reserved for details that deserve to be noticed — a door pull, a reading lamp, the nosing of a stair.',
      swatchLabel: 'Metals & railings',
      swatches: [...SLOT_MAP.decor.options, ...SLOT_MAP.railing.options],
    },
    {
      title: 'Glass',
      role: 'Windows, balustrades & skylights',
      text: 'Large laminated panes, bonded flush to the superstructure, bring the horizon indoors. Tints are chosen for climate and privacy, and glass balustrades keep sightlines open from every deck.',
      swatchLabel: 'Glazing tints',
      swatches: SLOT_MAP.windowTint.options,
    },
  ];

  return (
    <>
      <PageIntro
        eyebrow="Design & Craftsmanship"
        title={
          <>
            Drawn in proportion, <em className="text-champagne-300 italic">finished by hand</em>
          </>
        }
        intro="A VELORA begins as a set of proportions rather than a picture. From those numbers come the hull, the decks and the rooms — and, at the very end, the grain of the teak beneath your bare feet."
        actions={
          <>
            <ButtonLink href="/configurator/" size="lg">
              Open the configurator
            </ButtonLink>
            <ButtonLink href="/deck-plans/" variant="secondary" size="lg">
              Study the deck plans
            </ButtonLink>
          </>
        }
        notice={<ConceptNotice />}
        image={hero}
        aside={
          <IntroFacts
            label="By the numbers"
            facts={[
              { label: 'Hull parameters per yacht', value: hullParameterCount },
              { label: 'Material options', value: optionCount },
              { label: 'Design collections', value: DESIGN_COLLECTIONS.length },
              { label: 'Yachts generated from data', value: YACHT_LIST.length },
            ]}
          />
        }
      />

      <EditorialSection id="naval-architecture" index="01" eyebrow="Naval architecture" title="The hull comes first. Everything else follows." layout="split">
        <div className="prose-velora max-w-2xl text-lg text-navy-700">
          <p>
            Before a single cabin is sketched, the hull is settled: how long it is on the waterline, how wide, how deep, and how it meets the water at the bow. Those few decisions determine how a yacht moves, how much it can carry and how it will feel
            at two in the morning in a building swell.
          </p>
          <p>
            The smaller concepts use planing hulls that rise onto the water and run fast and flat. The largest are full displacement forms — long, easy and frugal — that move through the sea rather than over it, trading top speed for range,
            stability and silence. Between them, the M32 uses a semi-displacement form: an honest compromise for owners who cruise far and occasionally need to hurry.
          </p>
          <p>
            Bows are chosen for purpose rather than fashion: raked for spray and speed, plumb to stretch the waterline, an axe bow on the explorer to slice through head seas, and an inverted bow on the flagship for a long, quiet entry.
          </p>
        </div>

        <table className="mt-14 w-full border-collapse text-left text-sm">
          <caption className="mb-5 text-left font-display text-2xl font-light text-navy-900">Proportions across the collection</caption>
          <thead>
            <tr className="border-b border-navy-900/20">
              <th scope="col" className="eyebrow py-3 pr-4 font-semibold text-champagne-700">
                Yacht
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 font-semibold text-champagne-700 sm:table-cell">
                Hull form
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 font-semibold text-champagne-700 md:table-cell">
                Bow
              </th>
              <th scope="col" className="eyebrow py-3 pr-4 text-right font-semibold text-champagne-700">
                Length
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 text-right font-semibold text-champagne-700 md:table-cell">
                Beam
              </th>
              <th scope="col" className="eyebrow hidden py-3 pr-4 text-right font-semibold text-champagne-700 sm:table-cell">
                <abbr title="Length to beam ratio" className="no-underline">
                  L/B
                </abbr>
              </th>
              <th scope="col" className="eyebrow py-3 text-right font-semibold text-champagne-700">
                Cruise
              </th>
            </tr>
          </thead>
          <tbody className="text-navy-700 tabular-nums">
            {YACHT_LIST.map((y) => (
              <tr key={y.slug} className="border-b border-navy-900/10">
                <th scope="row" className="py-4 pr-4 font-normal whitespace-nowrap">
                  <Link href={`/yachts/${y.slug}/`} className="font-semibold text-navy-900 hover:text-champagne-700">
                    {y.model}
                  </Link>
                </th>
                <td className="hidden py-4 pr-4 sm:table-cell">{titleCase(y.hull.style)}</td>
                <td className="hidden py-4 pr-4 md:table-cell">{titleCase(y.hull.bow)}</td>
                <td className="py-4 pr-4 text-right whitespace-nowrap">{metres(y.specs.lengthM)}</td>
                <td className="hidden py-4 pr-4 text-right whitespace-nowrap md:table-cell">{metres(y.specs.beamM)}</td>
                <td className="hidden py-4 pr-4 text-right sm:table-cell">{formatNumber(y.specs.lengthM / y.specs.beamM, 1)}</td>
                <td className="py-4 text-right whitespace-nowrap">{y.specs.cruisingSpeedKn} kn</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ConceptNotice tone="light" className="mt-8" />
      </EditorialSection>

      {band && (
        <PhotoBand
          image={band}
          caption="The VELORA X85 from above at midday in the Bora Bora lagoon — eighty-five metres and six decks, rendered in real time."
          link={
            <Link href="/yachts/x85/" className="inline-flex shrink-0 items-center gap-1.5 text-champagne-300 hover:text-champagne-200">
              Discover the X85 <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          }
        />
      )}

      <EditorialSection
        id="parametric"
        tone="navy"
        index="02"
        eyebrow="Parametric design"
        title="A yacht described in numbers"
        intro={`Each VELORA is defined by a compact data record: its specifications, ${hullParameterCount} hull parameters and a deck plan of rooms, doors and stairs. Software does the rest — faithfully, and the same way every time.`}
        layout="split"
      >
        <figure className="border border-ivory-100/15 p-6 sm:p-10">
          <figcaption className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
            <span className="eyebrow text-champagne-400">Specimen sheet · VELORA G60 hull</span>
            <Link href="/yachts/g60/" className="inline-flex items-center gap-1.5 text-sm text-champagne-300 hover:text-champagne-200">
              View the G60 <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </figcaption>
          <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-8 sm:grid-cols-3">
            {specimen.map((item) => (
              <div key={item.label} className="border-t border-ivory-100/15 pt-4">
                <dt className="text-xs tracking-wide text-ivory-300">{item.label}</dt>
                <dd className="mt-2 font-display text-2xl font-light text-ivory-50 lining-nums tabular-nums md:text-3xl">{item.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-10 text-sm leading-relaxed text-ivory-300">
            A selection of the values that define the G60’s hull. Change any one and the hull, the decks above it and every drawing derived from it follow automatically.
          </p>
        </figure>

        <h3 className="mt-20 font-display text-3xl font-light md:text-4xl">From data to deck, in five steps</h3>
        <ol className="mt-8">
          {PIPELINE.map((step, i) => (
            <li key={step.title} className="grid gap-3 border-t border-ivory-100/15 py-8 sm:grid-cols-[5rem_1fr] sm:gap-8">
              <p aria-hidden="true" className="font-display text-4xl leading-none font-light text-champagne-400">
                {String(i + 1).padStart(2, '0')}
              </p>
              <div>
                <h4 className="font-display text-2xl font-light">{step.title}</h4>
                <p className="mt-3 leading-relaxed text-pretty text-ivory-300">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-16 border-l-2 border-champagne-400 pl-6 md:pl-10">
          <p className="font-display text-3xl leading-snug font-light text-balance text-ivory-50 md:text-4xl">
            Every hull, deck and room in the VELORA showroom is built in your browser, from data.
          </p>
          <p className="mt-5 max-w-xl leading-relaxed text-ivory-300">
            The architecture is generated, never modelled by hand; what you touch is real. Surfaces use photographic scans of timber, stone, leather and linen, the furniture is scanned, and the sea and mountains around each yacht come from satellite elevation data and photographed skies.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/showroom/">Enter the showroom</ButtonLink>
            <ButtonLink href="/walkthrough/" variant="secondary">
              Walk aboard
            </ButtonLink>
          </div>
        </div>
      </EditorialSection>

      <EditorialSection
        id="materials"
        tone="sand"
        index="03"
        eyebrow="Materials"
        title="Five materials, handled with restraint"
        intro="A VELORA interior is built from a short palette of natural, honest materials, each chosen for how it looks on the first day and how it ages over the next thirty years. The swatches below are the live options in the configurator."
      >
        <ol className="border-b border-navy-900/10">
          {materials.map((material, i) => (
            <li key={material.title} className="grid gap-6 border-t border-navy-900/10 py-12 lg:grid-cols-12 lg:gap-10">
              <p aria-hidden="true" className="font-display text-5xl leading-none font-light text-champagne-700 lg:col-span-1">
                {String(i + 1).padStart(2, '0')}
              </p>
              <div className="lg:col-span-3">
                <h3 className="font-display text-4xl leading-tight font-light">{material.title}</h3>
                <p className="eyebrow mt-3 text-champagne-700">{material.role}</p>
              </div>
              <p className="leading-relaxed text-pretty text-navy-700 lg:col-span-4">{material.text}</p>
              <div className="lg:col-span-4">
                <p className="text-xs font-semibold tracking-wide text-navy-700">{material.swatchLabel}</p>
                <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
                  {material.swatches.map((option, j) => (
                    <li key={`${option.id}-${j}`} className="flex items-center gap-3 text-sm text-navy-800">
                      <span aria-hidden="true" className="size-6 shrink-0 border border-navy-900/15" style={{ backgroundColor: option.swatch }} />
                      {option.label}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-20 grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h3 className="font-display text-3xl font-light md:text-4xl">Six curated collections</h3>
            <p className="mt-4 leading-relaxed text-navy-700">Each brings the materials together into a coherent mood — a starting point you can follow faithfully or depart from entirely.</p>
            <div className="mt-8">
              <ButtonLink href="/configurator/" variant="light">
                Compose your own palette
              </ButtonLink>
            </div>
          </div>
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:col-span-8">
            {DESIGN_COLLECTIONS.map((collection) => (
              <li key={collection.id} className="border-t border-navy-900/10 py-6">
                <h4 className="font-display text-2xl font-light">{collection.name}</h4>
                <p className="mt-2 text-sm leading-relaxed text-navy-700">{collection.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </EditorialSection>

      <EditorialSection
        id="build"
        tone="midnight"
        index="04"
        eyebrow="The build"
        title="From first line to first light"
        intro="However large the yacht, the build follows the same eight stages — and owners are invited into every one of them."
      >
        <ol className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {BUILD_STAGES.map((stage, i) => (
            <li key={stage.title} className="border-t border-ivory-100/15 pt-6">
              <p aria-hidden="true" className="font-display text-5xl leading-none font-light text-champagne-400">
                {String(i + 1).padStart(2, '0')}
              </p>
              <h3 className="mt-6 font-display text-2xl font-light md:text-3xl">{stage.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-pretty text-ivory-300">{stage.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-14">
          <Link href="/ownership/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-[0.14em] text-champagne-300 uppercase hover:text-champagne-200">
            What owners see at each stage <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </p>
      </EditorialSection>

      <EditorialSection
        id="quality"
        index="05"
        eyebrow="Quality"
        title="Measured, then measured again"
        intro="Craftsmanship is a habit of checking. These are the standards VELORA sets for itself — concept commitments, not certified results."
        layout="split"
      >
        <ul>
          {QUALITY.map((item) => (
            <li key={item.title} className="border-t border-navy-900/10 py-8">
              <h3 className="font-display text-3xl leading-tight font-light">{item.title}</h3>
              <p className="mt-3 max-w-2xl leading-relaxed text-pretty text-navy-700">{item.text}</p>
            </li>
          ))}
        </ul>
        <aside aria-label="Quality in the digital showroom" className="mt-10 bg-navy-950 p-8 text-ivory-50 md:p-10">
          <p className="eyebrow text-champagne-400">In the digital showroom</p>
          <p className="mt-4 font-display text-2xl leading-snug font-light md:text-3xl">The same discipline applies on screen: a layout that fails validation never reaches 3D.</p>
          <p className="mt-4 text-sm leading-relaxed text-ivory-300">
            Overlapping rooms, stairs that are too steep and doors that lead nowhere are caught before a single polygon is drawn — which is why every route on the{' '}
            <Link href="/deck-plans/" className="text-champagne-300 underline underline-offset-4 hover:text-champagne-200">
              deck plans
            </Link>{' '}
            can be walked in the{' '}
            <Link href="/walkthrough/" className="text-champagne-300 underline underline-offset-4 hover:text-champagne-200">
              walkthrough
            </Link>
            .
          </p>
        </aside>
      </EditorialSection>

      <EditorialSection
        id="family"
        tone="sand"
        index="06"
        eyebrow="One system"
        title="Six yachts at a common scale"
        intro="From the eighteen-metre S18 to the eighty-five-metre X85, each elevation below is drawn live from data and set to the same scale, aligned at the stern."
      >
        <ul className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {compiled.map(({ yacht, model }) => (
            <li key={yacht.slug}>
              <figure>
                <div className="border-b border-navy-900/10 pb-4">
                  <YachtProfileSvg yacht={model} tone="light" scaleLength={90} align="stern" title={`Side elevation of the ${yacht.name} at common scale`} className="h-auto w-full" />
                </div>
                <figcaption className="mt-4 flex items-baseline justify-between gap-4">
                  <Link href={`/yachts/${yacht.slug}/`} className="font-display text-2xl text-navy-900 hover:text-champagne-700">
                    {yacht.name}
                  </Link>
                  <span className="text-sm text-navy-700 tabular-nums">
                    {metres(yacht.specs.lengthM)} · {yacht.specs.decks} decks
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
        <div className="mt-14 flex flex-wrap gap-3">
          <ButtonLink href="/compare/" variant="light">
            Compare side by side
          </ButtonLink>
          <ButtonLink href="/yachts/" variant="outline-dark">
            View the collection
          </ButtonLink>
        </div>
      </EditorialSection>

      <ContinueReading current="/craftsmanship/" tone="ivory" />

      <CtaBand
        id="craftsmanship-cta"
        eyebrow="Specify your own"
        title="Make it yours, material by material"
        text="Choose the teak, the stone, the leather and the metal, then see them on the yacht in real time — or ask for a guided demonstration with the design studio."
      >
        <ButtonLink href="/configurator/" size="lg">
          Open the configurator
        </ButtonLink>
        <ButtonLink href="/contact/?type=demonstration" variant="secondary" size="lg">
          Schedule a demonstration
        </ButtonLink>
      </CtaBand>
    </>
  );
}
