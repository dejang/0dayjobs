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
  const list = keys ?? [children];
  return (
    <span className={cx('pn-kbd-group', className)}>
      {list.map((k, i) => (
        <kbd key={i} className="pn-kbd">{k}</kbd>
      ))}
    </span>
  );
}
