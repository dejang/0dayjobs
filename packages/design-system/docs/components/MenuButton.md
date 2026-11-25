# MenuButton

A Pane Button that opens a Menu beneath it.

**Layer:** organism. Composes Button and Menu.

**You provide:** `items` (as for Menu), the button's label as children, any Button prop (`variant`, `icon`, `iconOnly`, `size`), and optionally `align` (`start`, `center`, `end`), `open`/`onOpenChange` or `defaultOpen`.

- Without `iconOnly` it gets a chevron to say it opens a menu. Icon-only (`ellipsis`, `sliders`) needs its name as the string child, which is also its tooltip.
- Use `align="end"` near the right edge of a pane; the menu also flips on its own when there is no room.
