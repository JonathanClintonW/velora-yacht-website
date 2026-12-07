import type { ReactNode } from 'react';

export interface CtaBandProps {
  id: string;
  eyebrow: string;
  title: ReactNode;
  text: ReactNode;
  /** Buttons; use dark-background variants (primary / secondary). */
  children: ReactNode;
}

/** Closing call to action on midnight navy, placed just above the footer. */
export default function CtaBand({ id, eyebrow, title, text, children }: CtaBandProps) {
  const headingId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className="bg-navy-900 text-ivory-50">
      <div className="container-velora py-20 md:py-28">
        <div aria-hidden="true" className="hairline mb-14 md:mb-20" />
        <div className="grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-16">
          <div className="lg:col-span-7">
            <p className="eyebrow text-champagne-400">{eyebrow}</p>
            <h2 id={headingId} className="mt-6 font-display text-4xl leading-[1.05] font-light text-balance md:text-6xl">
              {title}
            </h2>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-pretty text-ivory-300 md:text-lg">{text}</p>
          </div>
          <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">{children}</div>
        </div>
      </div>
    </section>
  );
}
