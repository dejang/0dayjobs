# SplitView

The three-pane window layout: sidebar, list and detail side by side, each scrolling on its own.

**Layer:** template. Places organisms in slots; holds no content of its own.

**You provide:** `detail`, and optionally `sidebar` (a Sidebar), `list` (a Toolbar and ListItems), `sidebarWidth`, `listWidth`. Give it a parent with a height (the viewport, usually).

- Omit `list` for sidebar + detail (settings), or `sidebar` for list + detail.
- Each pane begins with its own Toolbar; panes are divided by `separator` hairlines, never shadows.
- The list column is 340px by default; the detail column takes the rest and keeps its text column under ~680px for reading.
