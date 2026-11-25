# Sidebar

The translucent source list on the left of the window: titled sections of icon, label and count.

**Layer:** organism. Composes Icon, and takes a SearchField or Buttons in its `header` and `footer`.

**You provide:** `sections` (`{title?, items: [{id, label, icon?, count?}]}`), `selectedId`/`onSelect` (or `defaultSelectedId`), and optionally `header`, `footer`, `aria-label`.

- Put it in SplitView's `sidebar` slot; it fills the column and draws its own right hairline.
- The first section has no title and holds the main lists; later sections are sentence-case nouns ("Searches", "Companies").
- Icons are `accent-text`; the selected item is `fill-selected` grey, not accent: the accent selection belongs to the list beside it.
- Counts are plain `label-secondary` numbers. Omit zero.
