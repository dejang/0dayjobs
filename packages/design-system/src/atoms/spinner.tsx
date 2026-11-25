import * as React from 'react';
import { cx } from '../cx.js';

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
    <span className={cx('pn-spinner', 'pn-spinner--' + size, className)} role="status" aria-label={label}>
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} style={{ transform: 'rotate(' + i * 30 + 'deg)', animationDelay: ((i - 12) / 12).toFixed(3) + 's' }} />
      ))}
    </span>
  );
}
