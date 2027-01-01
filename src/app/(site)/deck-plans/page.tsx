import type { Metadata } from 'next';
import Link from '@/components/ui/AppLink';
import DeckPlanSvg from '@/components/plans/DeckPlanSvg';
import PageHeader from '@/components/sections/PageIntro';
import { getPlanModel } from '@/data/compiled';
import { galleryShot } from '@/data/gallery';
import { YACHT_LIST } from '@/data/yachts';

export const metadata: Metadata = {
  title: 'Deck Plans',
  description: 'Interactive architectural deck plans for every VELORA concept yacht, generated from the same spatial data as the 3D interiors. No 3D download required.',
  alternates: { canonical: '/deck-plans/' },
};

export default function DeckPlansIndex() {
  return (
    <>
      <PageHeader
        eyebrow="Deck plans"
        title="Architecture, deck by deck"
        image={galleryShot('g60', 'aerial')}
        intro={<p>Every plan is drawn from the same architecture as the yacht itself, so each room, door and stair you read here is exactly where you will find it on board. Choose a yacht to study it deck by deck.</p>}
      />
      <section aria-label="Yachts" className="bg-ivory-50">
        <div className="container-velora">
          <ul className="grid gap-px bg-navy-900/10 py-px lg:grid-cols-2">
            {YACHT_LIST.map((y) => {
              const plan = getPlanModel(y.slug);
              const main = plan.decks.find((d) => d.rooms.some((r) => r.kind === 'salon')) ?? plan.decks[0]!;
              return (
                <li key={y.slug} className="bg-ivory-50 py-12 md:py-14 lg:odd:pr-12 lg:even:pl-12">
                  <p className="eyebrow text-champagne-700">
                    {y.category} · {plan.decks.length} levels
                  </p>
                  <h2 className="mt-2 font-display text-4xl text-navy-900">
                    <Link href={`/deck-plans/${y.slug}/`} className="hover:text-champagne-700">
                      {y.name}
                    </Link>
                  </h2>
                  <Link href={`/deck-plans/${y.slug}/`} aria-label={`Open the ${y.name} deck plans`} className="mt-6 block">
                    <DeckPlanSvg deck={main} bounds={plan.bounds} title={`${y.name} ${main.name}`} className="h-auto w-full" showLabels={false} />
                  </Link>
                  <p className="mt-3 text-xs tracking-[0.16em] text-navy-600 uppercase">{main.name} shown</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </>
  );
}
