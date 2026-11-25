import * as React from 'react';
import { cx } from '../cx.js';

export interface SplitViewProps {
  /** Usually a Sidebar. Omit for a two-pane layout. */
  sidebar?: React.ReactNode;
  /** The middle column: a Toolbar and a list of ListItems. Omit for sidebar + detail. */
  list?: React.ReactNode;
  /** The detail of the selected item: a Toolbar and the content. */
  detail?: React.ReactNode;
  /** Sidebar width in px (default: the `sidebar-width` token, 232). */
  sidebarWidth?: number;
  /** List column width in px (default 340). */
  listWidth?: number;
  className?: string;
  style?: React.CSSProperties;
}

/** Template. The three-pane window: sidebar | list | detail, each pane scrolling on its own. */
export function SplitView({ sidebar, list, detail, sidebarWidth, listWidth = 340, className, style }: SplitViewProps) {
  const cols = [
    sidebar != null ? (sidebarWidth ? sidebarWidth + 'px' : 'var(--sidebar-width)') : null,
    list != null ? listWidth + 'px' : null,
    'minmax(0, 1fr)',
  ].filter(Boolean);
  return (
    <div className={cx('pn-split', className)} style={{ gridTemplateColumns: cols.join(' '), ...style }}>
      {sidebar != null && <div className="pn-split__sidebar">{sidebar}</div>}
      {list != null && <section className="pn-split__list">{list}</section>}
      <section className="pn-split__detail">{detail}</section>
    </div>
  );
}
