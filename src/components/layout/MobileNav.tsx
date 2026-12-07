'use client';
import Link from '@/components/ui/AppLink';
import Dialog from '@/components/ui/Dialog';
import { EXPERIENCE_NAV, PRIMARY_NAV, STORY_NAV } from '@/data/site/navigation';

export default function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const groups = [
    { title: 'Explore', items: PRIMARY_NAV },
    { title: 'Experiences', items: EXPERIENCE_NAV },
    { title: 'VELORA', items: [...STORY_NAV, { href: '/contact/', label: 'Contact & Inquiry' }] },
  ];
  return (
    <Dialog open={open} onClose={onClose} title="Menu" size="full" className="sm:max-w-lg sm:ml-auto sm:mr-0 sm:h-full sm:max-h-none">
      <nav aria-label="Mobile">
        {groups.map((g) => (
          <div key={g.title} className="mb-8">
            <p className="eyebrow mb-3 text-champagne-400">{g.title}</p>
            <ul className="space-y-1">
              {g.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} onClick={onClose} className="block py-2 font-display text-2xl text-ivory-50 hover:text-champagne-300">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </Dialog>
  );
}
