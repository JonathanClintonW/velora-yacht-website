'use client';
/**
 * Accessible modal built on the native <dialog> element: focus is trapped and
 * restored by the browser, Escape closes it, and the backdrop is inert.
 */
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  tone?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg' | 'full';
}

const sizes = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', full: 'max-w-none w-full h-full' };

export default function Dialog({ open, onClose, title, description, children, className, tone = 'dark', size = 'md' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        'm-auto max-h-[92dvh] w-[calc(100%-2rem)] overflow-y-auto p-0 shadow-2xl backdrop:bg-navy-950/70',
        tone === 'dark' ? 'bg-navy-900 text-ivory-100' : 'bg-ivory-50 text-navy-900',
        sizes[size],
        className,
      )}
    >
      <div className="flex items-start justify-between gap-6 border-b border-current/10 px-6 py-5 sm:px-8">
        <div>
          <h2 id={titleId} className="font-display text-2xl sm:text-3xl">
            {title}
          </h2>
          {description && (
            <p id={descId} className="mt-1 text-sm opacity-75">
              {description}
            </p>
          )}
        </div>
        <button type="button" onClick={onClose} className="-mr-2 p-2 opacity-80 hover:opacity-100" aria-label="Close dialog">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="px-6 py-6 sm:px-8">{children}</div>
    </dialog>
  );
}
