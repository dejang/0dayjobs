# SegmentedControl

Two to five mutually exclusive views or filters in one sunken track, the selected one raised.

**Layer:** molecule. Composes Icon.

**You provide:** `options` (`{value, label?, icon?, aria-label?}`), `value`/`onChange` (or `defaultValue`), `aria-label` for the group, and optionally `size` and `fill`.

- It switches what the pane shows, immediately. For choosing a value inside a form, it is fine in a FormField; for more than five choices, use a MenuButton.
- Labels are one word each, in the same grammatical form ("All · Remote · Hybrid").
- Icon-only segments need an `aria-label` on every option.
- Arrow keys move the selection; the group is one tab stop.
