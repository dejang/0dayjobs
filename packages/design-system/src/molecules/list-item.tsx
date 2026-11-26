import * as React from 'react';
import { cx } from '../cx.js';

export interface ListItemProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  /** The row's name: one line, truncated. */
  title: React.ReactNode;
  /** One line of secondary text under the title. */
  subtitle?: React.ReactNode;
  /** Short metadata at the top-right, e.g. "2h". */
  meta?: React.ReactNode;
  /** An Avatar or Icon before the text. */
  leading?: React.ReactNode;
  /** Badges on their own line under the subtitle. */
  trailing?: React.ReactNode;
  /** The row is the current selection. */
  selected?: boolean;
  /** The selection's pane does not have focus: show it in grey, not accent. */
  inactive?: boolean;
  /** Renders the row as a link. */
  href?: string;
}

/** Molecule. A list row: leading Avatar or Icon, title, subtitle, meta, trailing Badges. */
export function ListItem({ title, subtitle, meta, leading, trailing, selected, inactive, href, onClick, className, ...rest }: ListItemProps) {
  const interactive = Boolean(href || onClick);
  const cls = cx('pn-row', interactive && 'is-interactive', selected && (inactive ? 'is-selected-inactive' : 'is-selected'), className);
  const content = (
    <>
      {leading != null && <span className="pn-row__leading">{leading}</span>}
      <span className="pn-row__body">
        <span className="pn-row__top">
          <span className="pn-row__title">{title}</span>
          {meta != null && <span className="pn-row__meta">{meta}</span>}
        </span>
        {subtitle != null && <span className="pn-row__subtitle">{subtitle}</span>}
        {trailing != null && <span className="pn-row__trailing">{trailing}</span>}
      </span>
    </>
  );

  if (href) {
    return (
      <a href={href} onClick={onClick} aria-current={selected ? 'true' : undefined} className={cls} {...rest}>
        {content}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-current={selected ? 'true' : undefined} className={cls} {...rest}>
        {content}
      </button>
    );
  }
  return (
    <div aria-current={selected ? 'true' : undefined} className={cls} {...rest}>
      {content}
    </div>
  );
}
