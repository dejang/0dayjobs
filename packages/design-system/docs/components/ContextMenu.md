# ContextMenu

The same menu as MenuButton's, opened by right-click (or long-press on touch) on the element it wraps.

**Layer:** organism. Built on Base UI ContextMenu; shares Menu's items and look.

**You provide:** `items` (as for Menu) and one child element to listen on, usually a ListItem or a table row; optionally `onOpenChange`.

- Give rows people act on a context menu with the same actions as their ellipsis MenuButton, in the same order. It is a shortcut, never the only way to an action.
- It opens at the pointer and stays on screen.
