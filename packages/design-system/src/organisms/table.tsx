import * as React from 'react';
import { cx } from '../cx.js';
import { Icon } from '../atoms/icon.js';

type Row = Record<string, unknown>;

export interface TableColumn {
  /** Field of the row this column shows, and its sort key. */
  key: string;
  header: string;
  /** CSS width, e.g. 120 or '30%'. Unset columns share what is left. */
  width?: number | string;
  /** start (default) · end, for numbers and dates · center. */
  align?: 'start' | 'end' | 'center';
  /** Draw the cell in `label-secondary`. */
  secondary?: boolean;
  /** Clicking the header sorts by this column. */
  sortable?: boolean;
  /** Custom cell content (Avatar + text, a Badge…). Defaults to the field's text. */
  render?: (row: Row) => React.ReactNode;
  /** The value sorted on, when it differs from row[key]. */
  sortValue?: (row: Row) => string | number;
}

export interface TableSort {
  key: string;
  direction: 'asc' | 'desc';
}

export interface TableProps {
  columns: TableColumn[];
  rows: Row[];
  /** Field holding each row's unique id (default "id"). */
  rowKey?: string;
  selectedKey?: string;
  defaultSelectedKey?: string;
  onSelect?: (key: string, row: Row) => void;
  /** Double-click or Return on a row: open it. */
  onActivate?: (key: string, row: Row) => void;
  sort?: TableSort;
  defaultSort?: TableSort;
  onSortChange?: (sort: TableSort) => void;
  /** Alternate row shading (default true). */
  striped?: boolean;
  /** regular 28px rows (default) · compact 24px. */
  density?: 'regular' | 'compact';
  /** The table's pane does not have focus: show the selection in grey. */
  inactive?: boolean;
  /** Shown in place of rows when there are none. */
  emptyMessage?: React.ReactNode;
  'aria-label'?: string;
  className?: string;
  style?: React.CSSProperties;
}

function compare(a: unknown, b: unknown) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true, sensitivity: 'base' });
}

/** Organism. A sortable, selectable table with sticky headers and alternating rows. */
export function Table({
  columns,
  rows,
  rowKey = 'id',
  selectedKey,
  defaultSelectedKey,
  onSelect,
  onActivate,
  sort,
  defaultSort,
  onSortChange,
  striped = true,
  density = 'regular',
  inactive,
  emptyMessage = 'Nothing here yet',
  className,
  style,
  'aria-label': ariaLabel,
}: TableProps) {
  const base = 'pn' + React.useId().replace(/:/g, '');
  const [ownSel, setOwnSel] = React.useState(defaultSelectedKey);
  const [ownSort, setOwnSort] = React.useState(defaultSort);
  const sel = selectedKey ?? ownSel;
  const order = sort ?? ownSort;

  const sorted = React.useMemo(() => {
    if (!order) return rows;
    const col = columns.find((c) => c.key === order.key);
    const get = col?.sortValue ?? ((r: Row) => r[order.key]);
    const out = rows.toSorted((a, b) => compare(get(a), get(b)));
    return order.direction === 'desc' ? out.toReversed() : out;
  }, [rows, columns, order]);

  const keyOf = (r: Row) => String(r[rowKey]);
  const selIndex = sorted.findIndex((r) => keyOf(r) === sel);

  const select = (r: Row) => {
    const k = keyOf(r);
    if (selectedKey === undefined) setOwnSel(k);
    onSelect?.(k, r);
  };
  const toggleSort = (key: string) => {
    const next: TableSort = order?.key === key && order.direction === 'asc' ? { key, direction: 'desc' } : { key, direction: 'asc' };
    if (sort === undefined) setOwnSort(next);
    onSortChange?.(next);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLTableElement>) => {
    if (e.target !== e.currentTarget || !sorted.length) return;
    let i = -1;
    if (e.key === 'ArrowDown') i = Math.min(sorted.length - 1, selIndex + 1);
    else if (e.key === 'ArrowUp') i = Math.max(0, selIndex < 0 ? 0 : selIndex - 1);
    else if (e.key === 'Home') i = 0;
    else if (e.key === 'End') i = sorted.length - 1;
    else if (e.key === 'Enter' && selIndex >= 0) {
      e.preventDefault();
      onActivate?.(keyOf(sorted[selIndex]), sorted[selIndex]);
      return;
    }
    if (i < 0) return;
    e.preventDefault();
    select(sorted[i]);
    document.getElementById(base + '-r' + i)?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <div className={cx('pn-table-wrap', className)} style={style}>
      <table
        role="grid"
        aria-label={ariaLabel}
        aria-rowcount={sorted.length + 1}
        tabIndex={0}
        aria-activedescendant={selIndex >= 0 ? base + '-r' + selIndex : undefined}
        onKeyDown={onKeyDown}
        className={cx('pn-table', striped && 'pn-table--striped', density === 'compact' && 'pn-table--compact', inactive && 'is-inactive')}
      >
        <colgroup>
          {columns.map((c) => (
            <col key={c.key} style={{ width: c.width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((c) => {
              const activeDirection = order?.key === c.key ? order.direction : undefined;
              const on = activeDirection !== undefined;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={activeDirection === 'asc' ? 'ascending' : activeDirection === 'desc' ? 'descending' : c.sortable ? 'none' : undefined}
                  className={cx('is-' + (c.align ?? 'start'))}
                >
                  {c.sortable ? (
                    <button type="button" className="pn-table__sort" onClick={() => toggleSort(c.key)}>
                      <span>{c.header}</span>
                      <Icon name="chevron-down" size={12} className={cx('pn-table__arrow', on && 'is-on', activeDirection === 'asc' && 'is-asc')} />
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="pn-table__empty">
                {emptyMessage}
              </td>
            </tr>
          )}
          {sorted.map((r, i) => {
            const on = i === selIndex;
            return (
              <tr
                key={keyOf(r)}
                id={base + '-r' + i}
                aria-selected={on}
                className={cx(on && 'is-selected')}
                onClick={() => select(r)}
                onDoubleClick={() => onActivate?.(keyOf(r), r)}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cx('is-' + (c.align ?? 'start'), c.secondary && 'is-secondary')}>
                    {c.render ? c.render(r) : (r[c.key] as React.ReactNode)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
