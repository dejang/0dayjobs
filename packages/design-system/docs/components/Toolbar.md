# Toolbar

The translucent bar across the top of a pane: a title and subtitle, and groups of controls that content scrolls beneath.

**Layer:** organism. Arranges the atoms and molecules you pass in its slots.

**You provide:** optionally `title`, `subtitle`, `leading` (e.g. a sidebar toggle), `children` (controls after the title) and `trailing` (search, filters, the primary action).

- One per pane, 52px tall, sticky. It blurs what scrolls under it with the material blur.
- Controls inside are mostly `plain` icon Buttons (drawn `label-secondary`), a small SegmentedControl and a SearchField. At most one `primary` Button, at the trailing edge.
- Title is the list or object being shown ("New today"); subtitle is one line of status ("24 jobs · updated 3 min ago").
