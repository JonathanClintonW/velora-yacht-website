'use client';
import NextLink from 'next/link';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';

const EXPERIENCE_ROUTE = /^\/(showroom|walkthrough|configurator|sailing|photography)(\/|\?|$)/;

const PrefetchPolicy = createContext(true);

/**
 * Disables prefetching for every link inside it. The 3D applications use it:
 * a prefetched page brings its hero render's preload hint with it, and those
 * downloads would compete with the yacht, sky and terrain assets.
 */
export function NoPrefetch({ children }: { children: ReactNode }) {
  return <PrefetchPolicy.Provider value={false}>{children}</PrefetchPolicy.Provider>;
}

/**
 * `next/link` that never prefetches the 3D applications. Prefetching those
 * routes downloads the WebGL engine (about 900 KB) on every content page that
 * links to them — including every page, through the header. They still load
 * normally when visited. Other links keep the default prefetching, except
 * inside a `NoPrefetch` region.
 */
export default function Link({ prefetch, ...props }: ComponentProps<typeof NextLink>) {
  const allowed = useContext(PrefetchPolicy);
  const href = typeof props.href === 'string' ? props.href : (props.href.pathname ?? '');
  return <NextLink prefetch={prefetch ?? (!allowed || EXPERIENCE_ROUTE.test(href) ? false : undefined)} {...props} />;
}
