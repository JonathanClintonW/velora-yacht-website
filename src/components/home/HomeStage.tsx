'use client';
/**
 * Fixed background stage for the homepage story. Shows the static,
 * server-rendered hero art immediately (fast LCP, works without WebGL), then
 * lazily mounts the 3D scene in idle time when the full experience is enabled.
 * Scroll progress and section reveals are handled with GSAP ScrollTrigger on
 * top of native scrolling.
 */
import dynamic from 'next/dynamic';
import { useEffect, useState, type ReactNode } from 'react';
import { assessDevice, readDeviceSignals } from '@/engine/optimization/deviceProfile';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useEnvironment } from '@/stores/environment';
import { useInteractions } from '@/stores/interactions';
import { useScene } from '@/stores/scene';
import { useSettings } from '@/stores/settings';
import { storyProgress } from './storyProgress';

const HomeScene = dynamic(() => import('@/components/three/scenes/HomeScene'), { ssr: false });

export default function HomeStage({ children }: { children: ReactNode }) {
  const experience = useSettings((s) => s.experience);
  const setExperience = useSettings((s) => s.setExperience);
  const reduced = useReducedMotion();
  const [mount, setMount] = useState(false);
  const [visible, setVisible] = useState(false);
  const [suggestLite, setSuggestLite] = useState(false);
  const built = useScene((s) => s.build !== null);

  // Decide whether to start the 3D engine (after first paint, in idle time).
  useEffect(() => {
    if (experience === 'lite') return;
    const start = () => {
      if (experience === null) {
        const a = assessDevice(readDeviceSignals());
        if (a.recommendLite || new URLSearchParams(window.location.search).has('nowebgl')) {
          setSuggestLite(true);
          return;
        }
      }
      setMount(true);
    };
    const idle = 'requestIdleCallback' in window;
    const handle = idle ? window.requestIdleCallback(start, { timeout: 1800 }) : window.setTimeout(start, 600);
    return () => {
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
  }, [experience]);

  useEffect(() => {
    if (!built) return;
    const id = window.setTimeout(() => setVisible(true), 300);
    return () => window.clearTimeout(id);
  }, [built]);
  const active = mount && experience !== 'lite';
  const shown = active && built && visible;

  // Scroll-driven story progress, reveals and parallax.
  useEffect(() => {
    let cleanup = () => {};
    let cancelled = false;
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        let lastNight: boolean | null = null;
        ScrollTrigger.create({
          trigger: '#story',
          start: 'top top',
          end: 'bottom bottom',
          onUpdate: (self) => {
            storyProgress.value = self.progress;
            const night = self.progress > 0.86;
            if (night !== lastNight) {
              lastNight = night;
              useEnvironment.getState().set({ time: night ? 'sunset' : 'golden-hour' });
              useInteractions.getState().setNight(night);
            }
          },
        });
        if (!reduced) {
          gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
            gsap.from(el, { opacity: 0, y: 44, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
          });
          gsap.utils.toArray<HTMLElement>('[data-parallax]').forEach((el) => {
            gsap.to(el, { yPercent: Number(el.dataset.parallax ?? -15), ease: 'none', scrollTrigger: { trigger: el.closest('section') ?? el, start: 'top bottom', end: 'bottom top', scrub: true } });
          });
        }
      });
      cleanup = () => ctx.revert();
    });
    const onPointer = (e: PointerEvent) => {
      storyProgress.pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      storyProgress.pointerY = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    return () => {
      cancelled = true;
      cleanup();
      window.removeEventListener('pointermove', onPointer);
    };
  }, [reduced]);

  return (
    <div className="fixed inset-0 z-0 bg-navy-950" aria-hidden={!active}>
      <div className={`absolute inset-0 transition-opacity duration-[1600ms] ${shown ? 'opacity-0' : 'opacity-100'}`}>{children}</div>
      {active && (
        <div className={`absolute inset-0 transition-opacity duration-[1600ms] ${shown ? 'opacity-100' : 'opacity-0'}`}>
          <HomeScene slug="g60" />
        </div>
      )}
      {suggestLite && !active && (
        <div className="absolute right-4 bottom-4 z-10 max-w-xs bg-navy-950/90 p-4 text-xs text-ivory-200">
          <p>We kept this page lightweight for your device.</p>
          <button
            type="button"
            className="mt-2 font-semibold tracking-[0.14em] text-champagne-300 uppercase"
            onClick={() => {
              setExperience('full');
              setMount(true);
            }}
          >
            Load the 3D experience
          </button>
        </div>
      )}
    </div>
  );
}
