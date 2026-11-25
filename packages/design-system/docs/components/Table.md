# Table

A sortable, selectable table with a sticky header, alternating `fill-stripe` rows and rounded, inset selection.

**Layer:** organism. Composes Icon; cells can hold atoms (Avatar, Badge) through a column's `render`.

**You provide:** `columns` (`{key, header, width?, align?, secondary?, sortable?, render?, sortValue?}`), `rows` (objects with a unique `id`, or name the field in `rowKey`), an `aria-label`; optionally `selectedKey`/`onSelect`, `onActivate`, `sort`/`onSortChange` (or `defaultSort`), `striped`, `density`, `inactive`, `emptyMessage`. Give it a parent with a height for the header to stick.

- Use a Table when people compare rows across the same columns (salary, posted, status). For browsing one item at a time, ListItems read better.
- The first column is the thing (the role); put the most-compared value next, numbers and dates right-aligned (`align: 'end'`), context columns `secondary`.
- Clicking a sortable header sorts ascending, again for descending; the chevron shows which. Sort on the raw value with `sortValue` when the cell shows formatted text.
- Arrow keys, Home and End move the selection while the table has focus; Return or a double-click calls `onActivate`.
- Pass `inactive` when another pane has focus, and the selection turns grey, as ListItem's does.
