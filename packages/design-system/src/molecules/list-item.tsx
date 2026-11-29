import * as React from 'react';
import { cx } from '../cx.js';

export interface ListItemProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  /** The row's name: one line, truncated. */
  title: React.ReactNode;
  /** One line of secondary text under the title. */
  subtitle?: React.ReactNode;
  /** Short metadata at the trailing edge: a relative time ("2h") or a count. */
  meta?: React.ReactNode;
  /** An Avatar or Icon before the text. */
  leading?: React.ReactNode;
  /** Badges on their own line under the subtitle. */
  trailing?: React.ReactNode;
  /** The row is the current selection. */
  selected?: boolean;
  /** Keep the selection grey instead of accent: an unfocused pane, or a Sidebar, which never takes the accent. */
  inactive?: boolean;
  /** regular (default) is a title with a subtitle and badges; compact is one line at `row-sidebar` height. */
  density?: 'regular' | 'compact';
  /** Renders the row as a link. */
  href?: string;
}

/** Molecule. A list row: leading Avatar or Icon, title, subtitle, meta, trailing Badges. */
export function ListItem({
  title,
  subtitle,
  meta,
  leading,
  trailing,
  selected,
  inactive,
  density = 'regular',
  href,
  onClick,
  className,
  ...rest
}: ListItemProps) {
  const interactive = Boolean(href || onClick);
  const active = selected && !inactive;
  const compact = density === 'compact';
  const cls = cx(
    'flex w-full appearance-none rounded-sm text-left no-underline cursor-default',
    compact ? 'items-center gap-2 min-h-(--row-sidebar) px-2' : 'items-start gap-3 py-2 px-3',
    !selected && 'bg-transparent text-label',
    interactive && !selected && 'hover:bg-fill-hover hover:no-underline',
    interactive && 'focus-visible:outline-none focus-visible:shadow-(--elevation-focus)',
    active && 'bg-accent text-on-accent',
    active && '[&_[data-slot=badge]]:bg-transparent [&_[data-slot=badge]]:text-on-accent [&_[data-slot=badge]]:shadow-[inset_0_0_0_0.0625rem_var(--color-on-accent)]',
    active && '[&_[data-slot=avatar]]:shadow-[inset_0_0_0_0.03125rem_var(--color-on-accent)]',
    selected && inactive && 'bg-fill-selected',
    className,
  );
  const onAccent = active ? 'text-on-accent' : 'text-label-secondary';
  const content = (
    <>
      {leading != null && <span className={cx('flex-none inline-flex', !compact && 'pt-0.5')}>{leading}</span>}
      <span className="flex-1 min-w-0 grid gap-0.25">
        <span className="flex items-baseline gap-2 min-w-0">
          <span className={cx('flex-1 min-w-0 truncate', compact ? 'type-callout' : 'type-headline', compact && selected && 'font-medium')}>{title}</span>
          {meta != null && (
            <span className={cx('flex-none text-(length:--type-footnote) leading-(--type-footnote--line-height) font-normal tabular-nums', onAccent)}>{meta}</span>
          )}
        </span>
        {subtitle != null && (
          <span className={cx('truncate text-(length:--type-callout) leading-(--type-callout--line-height)', onAccent)}>{subtitle}</span>
        )}
        {trailing != null && <span className="flex flex-wrap gap-1 mt-1.25">{trailing}</span>}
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
