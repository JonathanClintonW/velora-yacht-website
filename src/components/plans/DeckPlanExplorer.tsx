'use client';
/** Deck-plan page wrapper: walkthrough deep links and "last visited" marker. */
import Link from '@/components/ui/AppLink';
import type { PlanModel } from '@/engine/interiors/deckPlan';
import { useWalkthrough } from '@/stores/walkthrough';
import type { YachtSlug } from '@/types/yacht';
import { buttonClass } from '@/components/ui/Button';
import InteractiveDeckPlan from './InteractiveDeckPlan';

export default function DeckPlanExplorer({ plan, slug, yachtName }: { plan: PlanModel; slug: YachtSlug; yachtName: string }) {
  const last = useWalkthrough((s) => s.lastPosition[slug]) ?? null;
  return (
    <InteractiveDeckPlan
      plan={plan}
      yachtName={yachtName}
      marker={last}
      markerLabel="Last walkthrough position"
      renderRoomActions={(room) => (
        <>
          <Link href={`/walkthrough/?yacht=${slug}&room=${room.id}`} className={buttonClass('light', 'sm')}>
            Start walkthrough here
          </Link>
          <Link href={`/showroom/?yacht=${slug}`} className={buttonClass('outline-dark', 'sm')}>
            View exterior in 3D
          </Link>
        </>
      )}
    />
  );
}
