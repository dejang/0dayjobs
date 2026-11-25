# Popover

A translucent panel with an arrow, anchored to its trigger, for a few related controls that don't need a dialog: filters, a quick setting, a short explanation.

**Layer:** organism. Built on Base UI Popover: it flips and shifts to stay on screen and the arrow follows the trigger. Holds whatever you pass it, usually molecules and atoms.

**You provide:** `trigger` (a Pane Button), the content as children, and optionally `title`, `open`/`onOpenChange` or `defaultOpen`, `placement` (`bottom`, `top`, `left`, `right`), `align` (`start`, `center`, `end`), `width`, `aria-label` (when there is no title).

- Changes inside a popover apply as they are made, or with one button at its foot ("Show 41 jobs"); there is no Cancel. If the choice is consequential, use a Dialog.
- Opening it moves focus to its first control; Escape closes it and returns focus to the trigger, and so does a click outside.
- Keep it under ~320px wide and a few controls tall. Long content belongs in a pane.
