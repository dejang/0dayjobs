import * as React from 'react';
import { cx } from '../cx.js';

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
    <header className={cx('pn-toolbar', className)}>
      {leading != null && <div className="pn-toolbar__group">{leading}</div>}
      {(title != null || subtitle != null) && (
        <div className="pn-toolbar__titles">
          {title != null && <div className="pn-toolbar__title">{title}</div>}
          {subtitle != null && <div className="pn-toolbar__subtitle">{subtitle}</div>}
        </div>
      )}
      {children != null && <div className="pn-toolbar__group">{children}</div>}
      <div className="pn-toolbar__spacer" />
      {trailing != null && <div className="pn-toolbar__group">{trailing}</div>}
    </header>
  );
}
