import Link from '@/components/ui/AppLink';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/utils/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'light' | 'outline-dark';
type Size = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2.5 font-sans font-semibold uppercase tracking-[0.18em] transition-colors duration-300 ease-[var(--ease-velora)] disabled:cursor-not-allowed disabled:opacity-45 select-none';

const variants: Record<Variant, string> = {
  primary: 'bg-champagne-400 text-navy-950 hover:bg-champagne-300',
  secondary: 'border border-ivory-100/40 text-ivory-50 hover:border-champagne-400 hover:text-champagne-200',
  ghost: 'text-ivory-100 hover:text-champagne-300',
  light: 'bg-navy-900 text-ivory-50 hover:bg-navy-700',
  'outline-dark': 'border border-navy-900/25 text-navy-900 hover:border-navy-900 hover:bg-navy-900 hover:text-ivory-50',
};

const sizes: Record<Size, string> = {
  sm: 'px-3.5 py-2 text-[0.65rem]',
  md: 'px-5 py-3 text-[0.7rem]',
  lg: 'px-7 py-4 text-xs',
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({ variant = 'primary', size = 'md', className, ...props }: ComponentProps<'button'> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  href,
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, 'href'> & { href: string; variant?: Variant; size?: Size; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}
