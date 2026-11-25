import * as React from 'react';
import { cx } from '../cx.js';
import { ICONS, type IconName } from '../internal/icons.js';

export type { IconName };
export const iconNames = Object.keys(ICONS) as IconName[];

export interface IconProps {
  /** Which glyph to draw. */
  name: IconName;
  /** sm 14px, md 16px (default), lg 20px, or a number of pixels. */
  size?: 'sm' | 'md' | 'lg' | number;
  /** Accessible name. Omit for decorative icons beside a text label. */
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}

const PX = { sm: 14, md: 16, lg: 20 } as const;

/** Atom. A 16px line glyph drawn in the current text color. */
export function Icon({ name, size = 'md', title, className, style }: IconProps) {
  const px = typeof size === 'number' ? size : PX[size];
  return (
    <svg
      className={cx('pn-icon', className)}
      viewBox="0 0 16 16"
      width={px}
      height={px}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={style}
      dangerouslySetInnerHTML={{ __html: ICONS[name] ?? '' }}
    />
  );
}
