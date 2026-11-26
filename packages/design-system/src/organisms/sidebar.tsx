import * as React from 'react';
import { cx } from '../cx.js';
import { Icon, type IconName } from '../atoms/icon.js';

export interface SidebarItem {
  id: string;
  label: string;
  icon?: IconName;
  /** A count shown at the trailing edge (unread, results). */
  count?: number | string;
}

export interface SidebarSection {
  /** Sentence-case heading; omit for the first, unlabeled section. */
  title?: string;
  items: SidebarItem[];
}

export interface SidebarProps {
  sections: SidebarSection[];
  selectedId?: string;
  defaultSelectedId?: string;
  onSelect?: (id: string) => void;
  /** Content above the sections, e.g. a SearchField. */
  header?: React.ReactNode;
  /** Content pinned to the bottom, e.g. an account row or a Button. */
  footer?: React.ReactNode;
  'aria-label'?: string;
  className?: string;
}

/** Organism. The translucent source list: titled sections of icon + label + count items. */
export function Sidebar({ sections, selectedId, defaultSelectedId, onSelect, header, footer, className, 'aria-label': ariaLabel }: SidebarProps) {
  const [own, setOwn] = React.useState(defaultSelectedId);
  const current = selectedId ?? own;
  return (
    <nav className={cx('pn-sidebar', className)} aria-label={ariaLabel ?? 'Sidebar'}>
      {header != null && <div className="pn-sidebar__header">{header}</div>}
      <div className="pn-sidebar__scroll">
        {sections.map((s) => (
          <div className="pn-sidebar__section" key={s.title ?? s.items.map((it) => it.id).join(',')}>
            {s.title && <div className="pn-sidebar__heading">{s.title}</div>}
            <ul>
              {s.items.map((it) => {
                const on = it.id === current;
                return (
                  <li key={it.id}>
                    <button
                      type="button"
                      className={cx('pn-sidebar__item', on && 'is-selected')}
                      aria-current={on ? 'page' : undefined}
                      onClick={() => {
                        if (selectedId === undefined) setOwn(it.id);
                        onSelect?.(it.id);
                      }}
                    >
                      {it.icon && <Icon name={it.icon} />}
                      <span className="pn-sidebar__label">{it.label}</span>
                      {it.count != null && <span className="pn-sidebar__count">{it.count}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {footer != null && <div className="pn-sidebar__footer">{footer}</div>}
    </nav>
  );
}
