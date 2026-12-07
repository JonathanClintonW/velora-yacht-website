import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import { notFound } from 'next/navigation';
import DeckPlanExplorer from '@/components/plans/DeckPlanExplorer';
import DeckPlanSvg from '@/components/plans/DeckPlanSvg';
import { getCompiled, getPlanModel } from '@/data/compiled';
import { getYacht } from '@/data/yachts';
import { YACHT_SLUGS, type YachtSlug } from '@/types/yacht';

export const dynamicParams = false;

export function generateStaticParams() {
  return YACHT_SLUGS.map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const y = getYacht(slug);
  if (!y) return {};
  return {
    title: `${y.name} Deck Plans`,
    description: `Interactive deck plans of the ${y.name}: every deck, room, door and staircase with descriptions, printable layouts and direct links into the 3D walkthrough.`,
    alternates: { canonical: `/deck-plans/${slug}/` },
  };
}

export default async function YachtDeckPlans({ params }: Props) {
  const { slug: raw } = await params;
  const yacht = getYacht(raw);
  if (!yacht) notFound();
  const slug = yacht.slug as YachtSlug;
  const plan = getPlanModel(slug);
  const compiled = getCompiled(slug);
  return (
    <>
      <header className="bg-ivory-50 text-navy-900">
        <div className="container-velora pt-12 pb-8 md:pt-16">
          <nav aria-label="Breadcrumb" className="text-xs text-navy-500 print-hidden">
            <Link href="/deck-plans/" className="hover:text-champagne-700">
              Deck plans
            </Link>{' '}
            / <span aria-current="page">{yacht.model}</span>
          </nav>
          <p className="eyebrow mt-6 text-champagne-700">
            {yacht.category} · {plan.decks.length} levels · {compiled.decks.reduce((n, d) => n + d.rooms.length, 0)} spaces
          </p>
          <h1 className="mt-2 font-display text-5xl md:text-7xl">{yacht.name} deck plans</h1>
          <p className="mt-4 max-w-2xl text-navy-700">
            Select a deck, zoom with the controls, mouse wheel or pinch, and choose a room to read about it or to start the walkthrough there. Printing produces every deck on its own page.
          </p>
        </div>
      </header>
      <section aria-label="Interactive deck plan" className="bg-ivory-50 text-navy-900 print-hidden">
        <div className="container-velora pb-16">
          <DeckPlanExplorer plan={plan} slug={slug} yachtName={yacht.name} />
        </div>
      </section>
      <section aria-labelledby="rooms" className="bg-ivory-100 text-navy-900 print-hidden">
        <div className="container-velora py-16">
          <h2 id="rooms" className="font-display text-4xl">
            Room descriptions
          </h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            {[...compiled.decks].reverse().map((d) => (
              <div key={d.id}>
                <h3 className="eyebrow border-b border-navy-900/10 pb-2 text-navy-500">{d.name}</h3>
                <ul className="mt-4 space-y-3">
                  {d.rooms.map((r) => (
                    <li key={r.id}>
                      <p className="font-semibold">
                        {r.name} <span className="font-normal text-navy-500">· {Math.round(r.area)} m² · {r.enclosed ? 'interior' : 'exterior'}</span>
                      </p>
                      <p className="text-sm leading-relaxed text-navy-700">{r.def.description}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
      {/* Print layout: every deck on its own page. */}
      <section aria-hidden="true" className="hidden print:block">
        {[...plan.decks].reverse().map((d, i) => (
          <div key={d.id} className={i > 0 ? 'print-break' : ''}>
            <p style={{ font: '600 11px sans-serif', letterSpacing: '0.2em', textTransform: 'uppercase' }}>VELORA · {yacht.name}</p>
            <h2 style={{ font: '28px Georgia, serif', margin: '4px 0 12px' }}>{d.name}</h2>
            <DeckPlanSvg deck={d} bounds={plan.bounds} title={`${yacht.name} ${d.name}`} className="h-auto w-full" />
          </div>
        ))}
      </section>
    </>
  );
}
