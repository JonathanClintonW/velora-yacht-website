import Link from '@/components/ui/AppLink';
import { PRIMARY_NAV, STORY_NAV } from '@/data/site/navigation';
import { cn } from '@/utils/cn';
import HeaderActions from './HeaderActions';
import Logo from './Logo';

/** Server-rendered header; only the action buttons hydrate. */
export default function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  return (
    <header
      className={cn(
        'z-40 w-full print-hidden',
        overlay ? 'absolute inset-x-0 top-0 bg-gradient-to-b from-navy-950/70 to-transparent' : 'sticky top-0 border-b border-ivory-100/10 bg-navy-950/95 backdrop-blur-sm',
      )}
    >
      <div className="container-velora flex h-[var(--header-height)] items-center justify-between gap-6">
        <Link href="/" aria-label="VELORA home" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Primary" className="hidden xl:block">
          <ul className="flex items-center gap-7 text-[0.68rem] font-semibold tracking-[0.2em] text-ivory-100 uppercase">
            {PRIMARY_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="py-2 hover:text-champagne-300">
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="group relative">
              <Link href="/story/" className="py-2 hover:text-champagne-300">
                Story
              </Link>
              <ul className="invisible absolute top-full left-1/2 mt-3 w-60 -translate-x-1/2 border border-ivory-100/10 bg-navy-900 p-2 opacity-0 shadow-xl transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                {STORY_NAV.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="block px-3 py-2.5 tracking-[0.16em] hover:bg-navy-800 hover:text-champagne-300">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
            <li>
              <Link href="/contact/" className="border border-champagne-500/60 px-4 py-2.5 text-champagne-200 hover:bg-champagne-400 hover:text-navy-950">
                Inquire
              </Link>
            </li>
          </ul>
        </nav>
        <HeaderActions />
      </div>
    </header>
  );
}
