import * as React from 'react';
import { Avatar as BaseAvatar } from '@base-ui/react/avatar';
import { cx } from '../cx.js';

export interface AvatarProps {
  /** The person's or company's name: the accessible label and the source of the initials. */
  name: string;
  /** Image URL (a logo or photo). Initials show while it loads and if it fails. */
  src?: string;
  /** sm 24px · md 32px (default) · lg 44px. */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[1][0] : '')).toUpperCase();
}

/** Atom. A rounded-square tile for a company logo or a monogram, built on Base UI Avatar. */
export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  return (
    <BaseAvatar.Root className={cx('pn-avatar', 'pn-avatar--' + size, className)} role="img" aria-label={name}>
      {src && <BaseAvatar.Image src={src} alt="" className="pn-avatar__image" />}
      <BaseAvatar.Fallback aria-hidden="true">{initials(name)}</BaseAvatar.Fallback>
    </BaseAvatar.Root>
  );
}
