import * as React from 'react';
import { cx } from '../cx.js';

const KBD = 'inline-grid place-items-center min-w-4.5 h-4.5 px-1 rounded-xs font-sans bg-surface-sunken text-label-secondary text-(length:--type-caption) leading-(--type-caption--line-height) font-medium';

export interface KbdProps {
  /** Keys in order, as glyphs: ['⌘', 'K'], ['⇧', '⌘', 'F']. */
  keys?: string[];
  /** A single key, when `keys` is not given. */
  children?: React.ReactNode;
  className?: string;
}

/** Atom. Keycaps for a keyboard shortcut. */
export function Kbd({ keys, children, className }: KbdProps) {
  if (!keys) {
    return (
      <span className={cx('inline-flex gap-0.5 align-middle', className)}>
        <kbd className={KBD}>{children}</kbd>
      </span>
    );
  }
  const seen = new Map<string, number>();
  return (
    <span className={cx('inline-flex gap-0.5 align-middle', className)}>
      {keys.map((k) => {
        const count = (seen.get(k) ?? 0) + 1;
        seen.set(k, count);
        return (
          <kbd key={`${k}-${count}`} className={KBD}>
            {k}
          </kbd>
        );
      })}
    </span>
  );
}
