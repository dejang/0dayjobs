# Button

The push button: a raised `default` face, one accent `primary`, a borderless `plain` and a `destructive` label.

**Layer:** atom. Composes Icon, and Tooltip for icon-only buttons.

**You provide:** the label as children, `onClick`, and optionally `variant`, `size` (`sm` 24 · `md` 30 · `lg` 36), `icon`, `trailingIcon`, `iconOnly`, `tooltip`, `disabled`. Other button attributes pass through; the ref reaches the `<button>`, so a Button can be the trigger of a Menu, Popover, Dialog or Tooltip.

- **One `primary` per view**, for the thing the view is for ("Apply", "Save search"). Everything else is `default`.
- Labels are verbs in sentence case: "Save", "Open listing", "Remove search". Add an ellipsis when the button opens something that asks for more input: "Rename…".
- `plain` is for toolbars, rows and tertiary actions; in a Toolbar it is drawn in `label-secondary` until hovered.
- `destructive` keeps the default face and paints the label `danger`. It is never the primary, and it never takes initial focus.
- `iconOnly` needs a name: pass it as the string child. It becomes the accessible name and the tooltip. Set `tooltip` to say more ("Filters ⌥⌘F") or to `false` for none.
- In a row of buttons the default action goes last (rightmost); Cancel sits before it.
