import SiteHeader from '@/components/layout/SiteHeader';
import { NoPrefetch } from '@/components/ui/AppLink';

/** Full-viewport layout for the 3D applications (no footer, no smooth scroll, no link prefetching). */
export default function ExperienceLayout({ children }: { children: React.ReactNode }) {
  return (
    <NoPrefetch>
      <div className="flex h-dvh flex-col overflow-hidden bg-navy-950 text-ivory-100">
        <SiteHeader />
        <main id="main" tabIndex={-1} className="relative min-h-0 flex-1 outline-none">
          {children}
        </main>
      </div>
    </NoPrefetch>
  );
}
