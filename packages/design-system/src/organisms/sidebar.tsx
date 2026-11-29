import * as React from 'react';
import { cx } from '../cx.js';
import { Icon, type IconName } from '../atoms/icon.js';
import { ListItem } from '../molecules/list-item.js';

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
    <nav className={cx('flex flex-col h-full w-full min-w-0 border-r border-separator bg-material-sidebar material-blur', className)} aria-label={ariaLabel ?? 'Sidebar'}>
      {header != null && <div className="pt-3 px-3 pb-1 [&_[data-slot=text-field],_[data-slot=search-field]]:w-full">{header}</div>}
      <div className="flex-1 min-h-0 overflow-auto pt-2 px-2 pb-3">
        {sections.map((s) => (
          <div className="[&+div]:mt-3" key={s.title ?? s.items.map((it) => it.id).join(',')}>
            {s.title && <div className="py-1 px-2 type-caption text-label-secondary">{s.title}</div>}
            <ul className="grid gap-0.25">
              {s.items.map((it) => {
                const on = it.id === current;
                return (
                  <li className="min-w-0" key={it.id}>
                    <ListItem
                      density="compact"
                      title={it.label}
                      meta={it.count}
                      leading={it.icon ? <Icon name={it.icon} className="text-accent-text" /> : undefined}
                      selected={on}
                      inactive
                      aria-current={on ? 'page' : undefined}
                      onClick={() => {
                        if (selectedId === undefined) setOwn(it.id);
                        onSelect?.(it.id);
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {footer != null && <div className="pt-2 px-3 pb-3 border-t border-separator">{footer}</div>}
    </nav>
  );
}
