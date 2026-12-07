import type { Metadata } from 'next';
import { Suspense } from 'react';
import PhotoExperience from '@/components/experience/PhotoExperience';

export const metadata: Metadata = {
  title: 'Photo Studio',
  description: 'Compose cinematic images of VELORA yachts: free camera, field of view, exposure, time of day, depth of field, composition grids and high-resolution export.',
  alternates: { canonical: '/photography/' },
};

export default function PhotographyPage() {
  return (
    <Suspense fallback={<div className="h-full bg-navy-950" />}>
      <PhotoExperience />
    </Suspense>
  );
}
