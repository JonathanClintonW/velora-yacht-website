'use client';
/**
 * Lenis smooth scrolling for editorial pages, synchronised with GSAP's
 * ScrollTrigger. Disabled entirely when reduced motion is requested. Native
 * scrolling remains the source of truth (no scroll hijacking).
 */
import { useEffect } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export default function SmoothScroll() {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    let cleanup = () => {};
    let cancelled = false;
    void Promise.all([import('lenis'), import('gsap'), import('gsap/ScrollTrigger')]).then(([{ default: Lenis }, { gsap }, { ScrollTrigger }]) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ duration: 1.1, smoothWheel: true, touchMultiplier: 1.2 });
      lenis.on('scroll', ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      cleanup = () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [reduced]);
  return null;
}
