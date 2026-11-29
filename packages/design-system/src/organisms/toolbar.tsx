import * as React from 'react';
import { cx } from '../cx.js';

const GROUP = 'flex items-center gap-1 flex-none';

export interface ToolbarProps {
  /** The pane's title. */
  title?: React.ReactNode;
  /** One line under the title: a count, a status. */
  subtitle?: React.ReactNode;
  /** Controls before the title, e.g. a sidebar toggle. */
  leading?: React.ReactNode;
  /** Controls after the title, before the trailing group: a SegmentedControl, filters. */
  children?: React.ReactNode;
  /** Controls at the trailing edge: plain icon Buttons, a SearchField, the primary action. */
  trailing?: React.ReactNode;
  className?: string;
}

/** Organism. The translucent bar at the top of a pane: title, subtitle and groups of controls. */
export function Toolbar({ title, subtitle, leading, children, trailing, className }: ToolbarProps) {
  return (
    <header
      className={cx(
        'sticky top-0 z-10 flex items-center gap-2 h-(--toolbar-height) px-3 border-b border-separator bg-material-toolbar material-blur [&_[data-variant=plain]]:text-label-secondary [&_[data-variant=plain]]:hover:text-label [&_[data-slot=search-field]]:w-50',
        className,
      )}
    >
      {leading != null && <div className={GROUP}>{leading}</div>}
      {(title != null || subtitle != null) && (
        <div className="min-w-0 px-1">
          {title != null && (
            <div className="truncate text-label text-[0.9375rem] leading-(--type-body--line-height) font-semibold tracking-(--type-title-3--letter-spacing)">{title}</div>
          )}
          {subtitle != null && (
            <div className="truncate text-(length:--type-footnote) leading-(--type-footnote--line-height) text-label-secondary">{subtitle}</div>
          )}
        </div>
      )}
      {children != null && <div className={GROUP}>{children}</div>}
      <div className="flex-1" />
      {trailing != null && <div className={GROUP}>{trailing}</div>}
    </header>
  );
}
