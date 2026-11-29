import * as React from 'react';
import { cx } from '../cx.js';

export interface SplitViewProps {
  /** Usually a Sidebar. Omit for a two-pane layout. */
  sidebar?: React.ReactNode;
  /** The middle column: a Toolbar and a list of ListItems. Omit for sidebar + detail. */
  list?: React.ReactNode;
  /** The detail of the selected item: a Toolbar and the content. */
  detail?: React.ReactNode;
  /** Sidebar width as a CSS length (default: the `sidebar-width` token). */
  sidebarWidth?: string;
  /** List column width as a CSS length (default `21.25rem`). */
  listWidth?: string;
  className?: string;
  style?: React.CSSProperties;
}

/** Template. The three-pane window: sidebar | list | detail, each pane scrolling on its own. */
export function SplitView({ sidebar, list, detail, sidebarWidth, listWidth = '21.25rem', className, style }: SplitViewProps) {
  const cols = [
    sidebar != null ? (sidebarWidth ?? 'var(--sidebar-width)') : null,
    list != null ? listWidth : null,
    'minmax(0, 1fr)',
  ].filter(Boolean);
  return (
    <div className={cx('grid h-full min-h-0 bg-surface-window', className)} style={{ gridTemplateColumns: cols.join(' '), ...style }}>
      {sidebar != null && <div className="min-w-0 min-h-0">{sidebar}</div>}
      {list != null && <section data-slot="split-list" className="min-w-0 min-h-0 overflow-auto bg-surface-content border-r border-separator">{list}</section>}
      <section className="min-w-0 min-h-0 overflow-auto bg-surface-content">{detail}</section>
    </div>
  );
}
