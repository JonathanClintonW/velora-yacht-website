'use client';
/**
 * Touch controls for the walkthrough: a virtual joystick (left), a swipe-to-look
 * area (right) and tap detection for tap-to-navigate.
 */
import { useRef } from 'react';
import type { InputController } from '@/engine/controls/input';

export function Joystick({ input }: { input: InputController }) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const active = useRef<number | null>(null);
  const update = (clientX: number, clientY: number) => {
    const el = base.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const max = r.width / 2;
    let dx = (clientX - cx) / max;
    let dy = (clientY - cy) / max;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    input.setJoystick(dx, dy);
    if (knob.current) knob.current.style.transform = `translate(${dx * max * 0.6}px, ${dy * max * 0.6}px)`;
  };
  const end = () => {
    active.current = null;
    input.setJoystick(0, 0);
    if (knob.current) knob.current.style.transform = 'translate(0px, 0px)';
  };
  return (
    <div
      ref={base}
      role="group"
      aria-label="Movement joystick"
      className="relative grid size-32 touch-none place-items-center rounded-full border border-ivory-100/30 bg-navy-950/40 backdrop-blur-sm no-touch-callout"
      onPointerDown={(e) => {
        active.current = e.pointerId;
        try {
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
        } catch {
          // Capture can be refused for synthetic or already-released pointers.
        }
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (active.current === e.pointerId) update(e.clientX, e.clientY);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div ref={knob} className="size-12 rounded-full border border-champagne-300 bg-champagne-400/70 transition-transform duration-75" />
    </div>
  );
}

export function LookPad({ input, sensitivity, onTap }: { input: InputController; sensitivity: number; onTap?: (clientX: number, clientY: number) => void }) {
  const last = useRef<{ id: number; x: number; y: number; moved: number; t: number } | null>(null);
  return (
    <div
      className="absolute inset-0 touch-none no-touch-callout"
      aria-hidden="true"
      onPointerDown={(e) => {
        if (e.pointerType !== 'touch') return;
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() };
      }}
      onPointerMove={(e) => {
        const l = last.current;
        if (!l || l.id !== e.pointerId) return;
        const dx = e.clientX - l.x;
        const dy = e.clientY - l.y;
        l.moved += Math.abs(dx) + Math.abs(dy);
        input.addLook(dx * 2.2 * sensitivity, dy * 2.2 * sensitivity);
        l.x = e.clientX;
        l.y = e.clientY;
      }}
      onPointerUp={(e) => {
        const l = last.current;
        if (l && l.id === e.pointerId && l.moved < 10 && performance.now() - l.t < 350) onTap?.(e.clientX, e.clientY);
        last.current = null;
      }}
      onPointerCancel={() => {
        last.current = null;
      }}
    />
  );
}
