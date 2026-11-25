# Kbd

Keycaps for a keyboard shortcut, in the system's own glyphs.

**Layer:** atom.

**You provide:** `keys` in order (`['⇧', '⌘', 'F']`), or one key as children.

- Write modifiers as glyphs in the order ⌃ ⌥ ⇧ ⌘, then the key: `⌘K`, `⇧⌘F`. Named keys are lowercase words: `esc`, `return`, `tab`.
- Use it in help text, empty states and SearchField hints. Menus show shortcuts as plain text instead.
