# Menu

A translucent menu opened from a trigger: actions with icons and shortcuts, checkmark choices, headings and separators.

**Layer:** organism. Built on Base UI Menu: keyboard navigation, type-ahead, focus return and positioning that stays on screen. Composes Icon.

**You provide:** `trigger` (an element that forwards its ref and props, usually a Pane Button), `items` (actions `{label, icon?, shortcut?, onSelect?, checked?, destructive?, disabled?}`, `{type: 'separator'}`, `{type: 'heading', label}`), and optionally `side`, `align`, `open`/`onOpenChange` or `defaultOpen`.

- MenuButton is the common case (a Button with a chevron); ContextMenu shows the same items on right-click.
- The highlighted item is `accent` with `on-accent` text, as the arrow keys or the pointer move; Enter chooses and closes, Escape closes and returns focus to the trigger.
- Group related actions between separators; a heading starts a group. The destructive action goes last, alone, in `danger`.
- Shortcuts are plain glyphs (`⌘S`), right-aligned, never keycaps. They are display only: bind the keys yourself.
- Labels are verbs or the choice itself; add an ellipsis if choosing opens a dialog ("Rename…"). Keep disabled items visible rather than hiding them, so the menu doesn't shift.
