import Link from '@/components/ui/AppLink';
import { FOOTER_NAV } from '@/data/site/navigation';
import { SITE } from '@/data/site/site';
import Logo from './Logo';

export default function SiteFooter() {
  return (
    <footer className="border-t border-ivory-100/10 bg-navy-950 text-ivory-200 print-hidden">
      <div className="container-velora grid gap-12 py-16 md:grid-cols-[1.4fr_repeat(3,1fr)] md:py-20">
        <div>
          <Logo />
          <p className="mt-6 max-w-sm font-display text-2xl leading-snug text-ivory-50">{SITE.tagline}.</p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ivory-300">{SITE.disclaimer}</p>
        </div>
        {FOOTER_NAV.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <p className="eyebrow mb-4 text-champagne-400">{group.title}</p>
            <ul className="space-y-2.5 text-sm">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link className="hover:text-champagne-300" href={item.href}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-ivory-100/10">
        <div className="container-velora flex flex-col gap-3 py-6 text-xs text-ivory-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} VELORA — a fictional brand built as an open-source demonstration.</p>
          <p>Real-time 3D · CC0 &amp; open-data assets · No tracking</p>
        </div>
      </div>
    </footer>
  );
}
