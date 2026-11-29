import * as React from 'react';
import { cx } from '../cx.js';

const SIZES = { sm: '[--spinner-s:0.75rem]', md: '[--spinner-s:1rem]', lg: '[--spinner-s:1.5rem]' };

export interface SpinnerProps {
  /** sm 12px · md 16px (default) · lg 24px. */
  size?: 'sm' | 'md' | 'lg';
  /** Announced to assistive tech. Default "Loading". */
  label?: string;
  className?: string;
}

/** Atom. An indeterminate activity indicator of twelve fading spokes. */
export function Spinner({ size = 'md', label = 'Loading', className }: SpinnerProps) {
  return (
    <span className={cx('relative inline-block flex-none text-label-secondary size-(--spinner-s)', SIZES[size], className)} role="status" aria-label={label}>
      {Array.from({ length: 12 }, (_, i) => (
        <i
          key={i}
          className="absolute rounded-full bg-current opacity-15 animate-spoke left-[calc(50%_-_var(--spinner-s)_*_0.06)] top-[calc(var(--spinner-s)_*_0.02)] w-[calc(var(--spinner-s)_*_0.12)] h-[calc(var(--spinner-s)_*_0.27)] origin-[50%_calc(var(--spinner-s)_*_0.48)] motion-reduce:animate-spoke-slow"
          style={{ transform: 'rotate(' + i * 30 + 'deg)', animationDelay: ((i - 12) / 12).toFixed(3) + 's' }}
        />
      ))}
    </span>
  );
}
