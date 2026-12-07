'use client';
import { Heart, Menu, SlidersHorizontal } from 'lucide-react';
import Link from '@/components/ui/AppLink';
import { useState } from 'react';
import { useFavorites } from '@/stores/favorites';
import MobileNav from './MobileNav';
import SettingsDialog from './SettingsDialog';

export default function HeaderActions() {
  const [settings, setSettings] = useState(false);
  const [menu, setMenu] = useState(false);
  const count = useFavorites((s) => s.slugs.length);
  return (
    <div className="flex items-center gap-1">
      <Link href="/saved/" className="relative p-2.5 text-ivory-100 hover:text-champagne-300" aria-label={`Saved yachts and designs${count ? ` (${count} favourites)` : ''}`}>
        <Heart className="size-[1.15rem]" aria-hidden />
        {count > 0 && <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-champagne-400 text-[0.6rem] font-bold text-navy-950">{count}</span>}
      </Link>
      <button type="button" onClick={() => setSettings(true)} className="p-2.5 text-ivory-100 hover:text-champagne-300" aria-label="Experience settings">
        <SlidersHorizontal className="size-[1.15rem]" aria-hidden />
      </button>
      <button type="button" onClick={() => setMenu(true)} className="p-2.5 text-ivory-100 hover:text-champagne-300 xl:hidden" aria-label="Open menu" aria-expanded={menu}>
        <Menu className="size-5" aria-hidden />
      </button>
      <SettingsDialog open={settings} onClose={() => setSettings(false)} />
      <MobileNav open={menu} onClose={() => setMenu(false)} />
    </div>
  );
}
