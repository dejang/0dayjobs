# Tooltip

A small label that appears on hover or keyboard focus, after a short delay, below the element it describes.

**Layer:** atom. Built on Base UI Tooltip.

**You provide:** `content` and one child element that forwards its ref and props (Pane's Button does), and optionally `side` (`bottom` by default, as on the desktop), `delay` (600 ms), `disabled`, `open`/`onOpenChange` or `defaultOpen`.

- Icon-only Buttons already get one from their name; add Tooltip yourself only for other elements that need explaining: a truncated value, a relative date ("2h ago" → the full date), a status glyph.
- Say what it is or what it does in a few words, plus its shortcut when it has one ("Filters ⌥⌘F"). Never put anything essential only in a tooltip: touch screens can't hover.
- One shared delay comes from PaneProvider: once a tooltip has shown, its neighbours show instantly.
