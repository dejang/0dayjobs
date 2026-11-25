# TextField

A single-line input in a 1px `border-control` frame that turns `accent` with the focus ring.

**Layer:** atom. Built on Base UI Input, so inside a FormField it is labelled, described and marked invalid automatically. Composes Icon.

**You provide:** the usual input props (`value`/`onChange` or `onValueChange`, `placeholder`, `type`, `name`…), and optionally `size`, `icon`, `trailing`, `invalid`, `disabled`. `className` lands on the frame; the ref reaches the `<input>`.

- Always give it a visible label: wrap it in FormField. A bare TextField needs `aria-label`.
- Placeholders show an example ("e.g. Rust engineer"), never the label.
- `invalid` only paints the frame. Say how to fix it next to the field (FormField's `error`).
- The frame width is yours to set; inside FormField it fills the column.
