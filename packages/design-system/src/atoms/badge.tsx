import * as React from 'react';
import { cx } from '../cx.js';
import { Icon, type IconName } from './icon.js';

export interface BadgeProps {
  /** neutral (default) · accent · success · warning · danger. Tone carries meaning, never decoration. */
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  /** Optional leading icon (12px). */
  icon?: IconName;
  children?: React.ReactNode;
  className?: string;
}

/** Atom. One or two words of status or category in a soft pill. */
const TONES = {
  neutral: 'bg-surface-sunken text-label-secondary',
  accent: 'bg-accent-soft text-accent-text',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

export function Badge({ tone = 'neutral', icon, children, className }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cx('inline-flex items-center gap-0.75 h-5 px-2 rounded-full type-caption whitespace-nowrap', TONES[tone], className)}
    >
      {icon && <Icon name={icon} size={12} className="-ml-0.5 stroke-[1.75]" />}
      {children}
    </span>
  );
}
