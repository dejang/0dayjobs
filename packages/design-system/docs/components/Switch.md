# Switch

An on/off switch for a setting that takes effect the moment it is flipped.

**Layer:** atom. Built on Base UI Switch.

**You provide:** `label`, `checked`/`onCheckedChange(checked)` (or `defaultChecked`), and optionally `size` (`sm`, `md`), `labelPosition`, `disabled`, `name`.

- `labelPosition="start"` puts the label first and the switch at the row's trailing edge: use it in grouped settings lists.
- If the change needs a Save button, it is a Checkbox, not a Switch.
- The off track keeps a 3:1 `border-control` ring so it reads as a control on every surface; the knob is `knob`, white in every theme.
