# Checkbox

A 16px rounded box that fills with `accent` when checked.

**Layer:** atom. Built on Base UI Checkbox (a focusable box with a hidden native input, so forms submit it). Composes Icon.

**You provide:** `label`, `checked`/`onCheckedChange(checked)` (or `defaultChecked`), and optionally `indeterminate`, `disabled`, `name`, `value`, `required`.

- Use for independent options and for opting in to something that happens later ("Hide applied"). For a setting that applies at once, use Switch.
- `indeterminate` is for a parent whose children are partly checked; it reads as a dash.
- The label is clickable and states the checked meaning in the positive ("Remote only", not "Don't show on-site").
