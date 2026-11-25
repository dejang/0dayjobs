# FormField

A label, a control and one line of help or error, wired together for assistive tech.

**Layer:** molecule. Built on Base UI Field. Composes TextField and Icon, or wraps the control you pass as its child.

**You provide:** `label`, and optionally `help`, `error`, `layout`, `disabled`; with no child, any TextField prop (it renders one); or one control as the child (a SearchField, a SegmentedControl…).

- `stacked` (default) for forms in a narrow column or a dialog; `inline` for settings-style forms, where labels sit in a right-aligned column.
- Labels are nouns in sentence case without a colon ("Email for alerts").
- `help` explains the format before anyone gets it wrong. `error` replaces it and says how to fix the value ("Enter a full address, like name@example.com."), in `danger` with the warning icon, and marks the control invalid.
- Validate on blur or submit, never on every keystroke.
