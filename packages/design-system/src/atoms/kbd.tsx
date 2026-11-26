import * as React from 'react';
import { cx } from '../cx.js';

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
      <span className={cx('pn-kbd-group', className)}>
        <kbd className="pn-kbd">{children}</kbd>
      </span>
    );
  }
  const seen = new Map<string, number>();
  return (
    <span className={cx('pn-kbd-group', className)}>
      {keys.map((k) => {
        const count = (seen.get(k) ?? 0) + 1;
        seen.set(k, count);
        return (
          <kbd key={`${k}-${count}`} className="pn-kbd">
            {k}
          </kbd>
        );
      })}
    </span>
  );
}
