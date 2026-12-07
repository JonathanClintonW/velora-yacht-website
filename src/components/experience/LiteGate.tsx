'use client';
/**
 * Lightweight experience: static, data-derived yacht elevation with links to
 * the 2D tools. The 3D engine is not loaded unless the visitor asks for it.
 */
import Link from '@/components/ui/AppLink';
import { useEffect, useState } from 'react';
import YachtProfileSvg from '@/components/plans/YachtProfileSvg';
import { buttonClass } from '@/components/ui/Button';
import { YACHTS } from '@/data/yachts';
import type { CompiledYacht } from '@/engine/interiors/types';
import { loadCompiledYacht } from '@/engine/yachts/registry';
import type { YachtSlug } from '@/types/yacht';

export default function LiteGate({ slug, onLoad3D }: { slug: YachtSlug; onLoad3D: () => void }) {
  const [compiled, setCompiled] = useState<CompiledYacht | null>(null);
  useEffect(() => {
    let alive = true;
    void loadCompiledYacht(slug, true).then((c) => alive && setCompiled(c));
    return () => {
      alive = false;
    };
  }, [slug]);
  const def = YACHTS[slug];
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-navy-900 to-navy-950 px-4 pt-48 pb-28">
      <div className="w-full max-w-5xl text-center">
        {compiled ? (
          <YachtProfileSvg yacht={compiled} tone="dark" title={`Side elevation of the ${def.name}`} className="mx-auto h-auto max-h-[38vh] w-full" />
        ) : (
          <div className="mx-auto h-[30vh] w-full animate-pulse bg-navy-800/50" aria-hidden />
        )}
        <p className="eyebrow mt-8 text-champagne-400">Lightweight experience</p>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-ivory-300">
          The 3D engine has not been started to save data and battery. You can load it at any time or continue with the 2D tools.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={onLoad3D} className={buttonClass('primary', 'md')}>
            Load 3D view
          </button>
          <Link href={`/deck-plans/${slug}/`} className={buttonClass('secondary', 'md')}>
            Deck plans
          </Link>
          <Link href={`/yachts/${slug}/`} className={buttonClass('secondary', 'md')}>
            Specifications
          </Link>
        </div>
      </div>
    </div>
  );
}
