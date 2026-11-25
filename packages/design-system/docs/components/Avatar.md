# Avatar

A rounded-square tile for a company logo or, without one, a two-letter monogram.

**Layer:** atom. Built on Base UI Avatar: the initials show while the image loads and if it fails.

**You provide:** `name` (the accessible label and the source of the initials), optionally `src` and `size` (`sm` 24 · `md` 32 · `lg` 44).

- Use the company's real logo as `src` when you have it; the monogram is the fallback, not a design.
- `md` in list rows, `lg` in a detail header, `sm` in dense tables and menus.
- Corners are rounded squares, never circles: circles are for people, and Pane's lists are about organisations.
