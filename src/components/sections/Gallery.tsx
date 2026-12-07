import { galleryFor, withBasePath } from '@/data/gallery';
import type { YachtSlug } from '@/types/yacht';

/** Image gallery of pre-rendered stills (lazy, responsive, fixed aspect to avoid layout shift). */
export default function Gallery({ slug, name }: { slug: YachtSlug; name: string }) {
  // Interiors have their own section on the yacht page; the gallery shows the exterior.
  const images = galleryFor(slug).filter((g) => g.kind !== 'interior');
  if (!images.length) return null;
  return (
    <section aria-labelledby="gallery-title" className="bg-navy-950 text-ivory-100">
      <div className="container-velora py-16 md:py-24">
        <h2 id="gallery-title" className="eyebrow text-champagne-400">
          Gallery · real-time renders from the VELORA photo studio
        </h2>
        <ul className="mt-8 grid gap-3 md:grid-cols-3">
          {images.map((img, i) => (
            <li key={img.src} className={i === 0 ? 'md:col-span-3' : ''}>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={withBasePath(img.src)}
                  srcSet={`${withBasePath(img.srcSmall)} 800w, ${withBasePath(img.src)} ${img.width}w`}
                  sizes={i === 0 ? '(min-width: 768px) 90vw, 100vw' : '(min-width: 768px) 30vw, 100vw'}
                  width={img.width}
                  height={img.height}
                  alt={img.alt}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="h-auto w-full bg-navy-800"
                />
                <figcaption className="mt-2 text-xs text-ivory-400">
                  {name} — {img.caption}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
