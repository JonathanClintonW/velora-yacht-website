import type { ReactNode } from 'react';
import { withBasePath, type GalleryImage } from '@/data/gallery';
import { cn } from '@/utils/cn';

export interface RenderImageProps {
  image: GalleryImage;
  /** Responsive `sizes` hint (defaults to full viewport width). */
  sizes?: string;
  /** Above-the-fold images load eagerly with high fetch priority. */
  priority?: boolean;
  /** Cover the positioned parent (for full-bleed heroes and fixed-ratio frames). */
  fill?: boolean;
  /** Overrides the manifest alt text; pass "" for decorative use. */
  alt?: string;
  className?: string;
}

/**
 * A pre-rendered still from the VELORA photo studio or walkthrough (see
 * scripts/capture-gallery.mjs), served as responsive WebP with intrinsic
 * dimensions so it never shifts the layout.
 */
export default function RenderImage({ image, sizes = '100vw', priority = false, fill = false, alt, className }: RenderImageProps) {
  return (
    // Static export: images are pre-optimised WebP, so next/image adds nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={withBasePath(image.src)}
      srcSet={`${withBasePath(image.srcSmall)} ${Math.round(image.width / 2)}w, ${withBasePath(image.src)} ${image.width}w`}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={alt ?? image.alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      className={cn(fill ? 'absolute inset-0 h-full w-full object-cover' : 'h-auto w-full', 'bg-navy-900', className)}
    />
  );
}

/**
 * Full-bleed photographic band between editorial sections: the render runs
 * edge to edge (21:9 on wide screens, 4:3 on phones) with a caption beneath.
 */
export function PhotoBand({ image, caption, link, className }: { image: GalleryImage; caption?: string; link?: ReactNode; className?: string }) {
  return (
    <figure className={cn('bg-navy-950 text-ivory-300', className)}>
      <div className="relative aspect-[4/3] overflow-hidden sm:aspect-[16/9] lg:aspect-[21/9]">
        <RenderImage image={image} fill sizes="100vw" />
      </div>
      <figcaption className="container-velora flex flex-col gap-3 py-5 text-sm sm:flex-row sm:items-baseline sm:justify-between">
        <span>{caption ?? image.caption}</span>
        {link}
      </figcaption>
    </figure>
  );
}
