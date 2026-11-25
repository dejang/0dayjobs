# ListItem

A list row: a leading Avatar or Icon, a bold one-line title, a secondary line, short metadata at the top-right and optional Badges beneath.

**Layer:** molecule. Holds atoms you pass in (Avatar, Icon, Badge).

**You provide:** `title`, and optionally `subtitle`, `meta`, `leading`, `trailing` (badges), `selected`, `inactive`, and `onClick` or `href` (which make it a button or a link).

- A selected row in the focused pane is `accent` with `on-accent` text; pass `inactive` when that pane loses focus and it turns `fill-selected` grey.
- Stack rows with a 2px gap inside 6px of pane padding; the rounded selection should never touch the pane's edge.
- Title is the thing (the job title); subtitle is its context (company · location); meta is one short relative time or count ("2h").
- Keep trailing to two or three Badges; everything else belongs in the detail pane.
