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
export function Badge({ tone = 'neutral', icon, children, className }: BadgeProps) {
  return (
    <span className={cx('pn-badge', 'pn-badge--' + tone, className)}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}
