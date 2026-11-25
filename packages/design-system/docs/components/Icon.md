# Icon

A 16px line glyph that draws in the current text color, so it always matches the label beside it.

**Layer:** atom. Uses no other component.

**You provide:** `name` (one of the 26 in `Pane.iconNames`), optionally `size` (`sm` 14 · `md` 16 · `lg` 20 · or a number) and `title`.

- Decorative by default (`aria-hidden`). Give it a `title` only when the icon stands alone and means something.
- Color it with CSS `color`, never with a fill: `accent-text` in the sidebar, `label-secondary` inside fields and toolbars, the status color inside a Badge.
- Use `md` in controls and lists, `sm` in small controls and badges, `lg` in the toolbar and empty states.
- Don't mix in other icon sets: every glyph shares the 1.5px stroke, round caps and 16px grid. Missing a glyph? Draw it on the same grid and add it to `src/atoms/icons.ts`.
