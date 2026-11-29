import * as React from 'react';
import { cx } from '../cx.js';
import { ICONS, type IconName } from '../internal/icons.js';

export type { IconName };
export const iconNames = Object.keys(ICONS) as IconName[];

export interface IconProps {
  /** Which glyph to draw. */
  name: IconName;
  /** `icon-sm`, `icon-md` (default) or `icon-lg`, or a number of pixels. */
  size?: 'sm' | 'md' | 'lg' | number;
  /** Accessible name. Omit for decorative icons beside a text label. */
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}

const SIZES = { sm: 'size-(--icon-sm)', md: 'size-(--icon-md)', lg: 'size-(--icon-lg)' } as const;

/** Atom. A 16px line glyph drawn in the current text color. */
export function Icon({ name, size = 'md', title, className, style }: IconProps) {
  const px = typeof size === 'number' ? size : undefined;
  return (
    <svg
      className={cx('inline-block flex-none align-middle', typeof size === 'string' && SIZES[size], className)}
      viewBox="0 0 16 16"
      width={px ?? 16}
      height={px ?? 16}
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
