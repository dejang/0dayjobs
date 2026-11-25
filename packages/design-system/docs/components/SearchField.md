# SearchField

A rounded TextField with a search icon, a clear button once there is text, and an optional shortcut hint while empty.

**Layer:** molecule. Composes TextField, Icon, Button (plain, icon-only) and Kbd.

**You provide:** `value`/`onValueChange` (or `defaultValue`), and optionally `placeholder`, `shortcut`, `size`. Other input props pass through.

- Escape clears the text; the clear button returns focus to the field.
- `shortcut` only draws the hint. Bind the key yourself (usually ⌘K to focus the field).
- Placeholder names the scope: "Search jobs", "Filter companies".
- One per pane: in the Toolbar's trailing group, or the Sidebar's header for a global search.
