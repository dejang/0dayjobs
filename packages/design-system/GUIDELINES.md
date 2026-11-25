Pane is a calm, desktop-grade interface language in the spirit of macOS: quiet neutrals, one blue, translucent chrome, soft continuous corners and type that is a pleasure to read. Content leads; the interface recedes until it is needed.

## Principles

- **Atomic Design.** Every piece belongs to exactly one layer, and layers only build on the layers below them (see *Architecture*).
- **Content first, chrome second.** Neutrals do the work; color is spent on the one thing a person should notice: the selection, the primary action, a status.
- **One accent.** `accent` marks focus, selection and the primary action, and nothing else. Never introduce a second brand hue.
- **Depth through material, not decoration.** Sidebars, toolbars and menus are translucent `material-*` over a blur; content panes are solid. No gradients, no textures.
- **Native manners.** Default cursor on controls, default action at the right, Escape cancels, shortcuts are shown where the action lives.

## Architecture: atoms → molecules → organisms → templates → pages

| Layer | What it is | In Pane | May use |
| --- | --- | --- | --- |
| Tokens | Named values: color, type, space, radius, shadow, size | `tokens.json` | — |
| Atoms | One control or glyph that can't be split further | Icon, Button, Tooltip, TextField, Checkbox, Switch, Badge, Avatar, Spinner, Kbd | tokens |
| Molecules | A small group of atoms with one job | SearchField, SegmentedControl, Tabs, FormField, ListItem | atoms |
| Organisms | A distinct region of the interface | Sidebar, Toolbar, Table, Menu, MenuButton, ContextMenu, Popover, Dialog, Toast | molecules, atoms |
| Templates | Layout with slots and no content | SplitView | organisms (as slot content) |
| Pages | A template filled with real content | Job board | everything |

- Style atoms only with tokens: every color, size, radius and shadow is a `var(--token)`. A raw hex or pixel value in a component is a bug.
- Never import upward: an atom knows nothing of molecules; a template never fetches or holds data.
- New pieces start at the lowest layer that fits. Two molecules that always appear together are an organism; an organism that only ever appears once on one page is page code, not system.
- Sources live in one folder per layer (`atoms/`, `molecules/`, `organisms/`, `templates/`). They ship as the `pane-ui` React package, one entry point per component, and the import path mirrors the layer: `pane-ui/atoms/button`, `pane-ui/organisms/table`. There is no barrel — `import 'pane-ui'` does not resolve.
- Behaviour comes from Base UI (`@base-ui/react`): focus, keyboard, positioning and accessibility for Tooltip, TextField, Checkbox, Switch, Avatar, Tabs, FormField, Menu, ContextMenu, Popover, Dialog and Toast. Pane supplies the look, the props and the rules. Don't style Base UI directly in an app; extend the Pane component instead.

## Content

- Write like a good desktop app: short, calm, concrete. No exclamation marks, no emoji, no "Oops".
- Sentence case everywhere: buttons, menus, titles, section headers ("New today", "Save search").
- Buttons and menu items are verbs ("Apply", "Open listing", "Hide company"). Add an ellipsis when the action asks for more input first ("Rename…"). Never "OK" when a verb fits.
- Address the person as "you"; never speak as "we" or "I".
- Dialog titles ask the real question ("Remove the search “Rust · Remote”?"); the body states the consequence, not "Are you sure?".
- Errors say how to fix the value ("Enter a full address, like name@example.com.").
- Use the system's typography: curly quotes “ ”, ’, the ellipsis …, the middle dot · between metadata, the en dash for ranges (€70–90k), and ⌘ ⇧ ⌥ ⌃ glyphs for keys.
- Relative times in lists ("2h", "3d"); full phrases in detail views ("Posted 2 hours ago").

## Using tokens

**Color.** Four themes: `light` (primary) and `dark`, each re-tuning every value rather than inverting it, and `hc-light` and `hc-dark` for people who need more contrast: text at 7:1, every boundary a solid 3:1 ring, opaque materials. Offer the high-contrast themes when the system asks for more contrast (`prefers-contrast: more`) or as a setting; never mix themes on one screen.
- Lay the app on `surface-window`; content panes, cards, fields and dialogs on `surface-content`; wells and segmented tracks in `surface-sunken`; the face of push buttons is `surface-control`.
- Sidebars use `material-sidebar`, toolbars `material-toolbar`, menus `material-menu`, each always with `backdrop-filter: blur(var(--blur-material)) saturate(1.8)`.
- Text is `label`; secondary lines, metadata and placeholders `label-secondary`; disabled text only `label-tertiary`.
- Hover and press are washes laid over any surface: `fill-hover`, `fill-pressed`. A grey selection (sidebar, unfocused list) is `fill-selected`, outlined by `border-selected` (invisible except in the high-contrast themes). Table stripes are `fill-stripe`.
- `accent` is a fill with `on-accent` on top (primary button, focused list or table selection, checked controls, highlighted menu item, the current tab's underline). `on-accent` is white except in `hc-dark`, where the accent turns light and its text black: always use the token, never white. When the accent is text or an icon on a surface, use `accent-text` (links, sidebar icons); `link` is its alias. `accent-soft` is the tinted ground behind `accent-text`.
- Status: `success`, `warning`, `danger` as text or icons, each on its own `*-soft` ground in Badges. Status always comes with a word or an icon.
- `separator` draws decorative hairlines; `border-control` draws the boundary of fields, checkboxes and the off switch.
- `scrim` dims the window behind a Dialog, never behind a menu or popover. The switch knob is `knob`.

**Type.** SF, the system face, on Apple devices; Geist (bundled in `fonts/`) everywhere else, so Windows, Linux and Android look the same. The switch is `data-platform="apple"` on `<html>`, which PaneProvider sets: it points `--font-sans` at the `apple` family and `--font-mono` at `apple-mono`. Never put `-apple-system` or `system-ui` first in a stack by hand: Chrome and Edge treat both as the operating system's font on every platform. Code and search syntax use the `mono` family.
- Set running text in `body` (14/20). Use `headline` for row titles and emphasis, `callout` for secondary lines and dialog text, `footnote` for metadata, `caption` (11px semibold) only for sidebar headers, badges and keycaps.
- Titles step down from `large-title` (one per view, the selected item's name) through `title-1`, `title-2` (sections in a detail pane) and `title-3` (toolbars, dialogs).
- Tracking tightens as size grows, as the system face does; keep the letter-spacing each style specifies.
- Keep reading columns under ~680px. Never set text below 11px, never in all caps except keycaps.

**Space.** A 4px grid: `space-1` inside controls, `space-2`–`space-3` between related items and row padding, `space-4`–`space-6` pane padding, `space-8`+ between major blocks.

**Size.** Controls are `control-sm` (24), `control-md` (30, default) and `control-lg` (36). Sidebar rows are `row-sidebar`, toolbars `toolbar-height`, the sidebar `sidebar-width`. Icons are `icon-sm`, `icon-md`, `icon-lg`.

**Radius.** Corners grow with the object: `radius-xs` checkboxes, keycaps and menu items; `radius-sm` buttons, fields, rows; `radius-md` menus, cards, avatars; `radius-lg` dialogs and sheets; `radius-full` switches, badges and the search field. Nest radii: an inner corner is the outer radius minus the padding.

**Elevation.** `shadow-control` for push buttons and the switch knob, `shadow-card` for cards on the window, `shadow-popover` for menus, popovers and toasts, `shadow-window` for dialogs. In the high-contrast themes each becomes a solid 1px ring, so reach for the token, never a hand-made shadow. Panes inside a window never cast shadows; they are divided by `separator` hairlines.

**Motion.** Quick and quiet: 120ms for hover and press, 160–200ms for menus, dialogs and the switch, on `cubic-bezier(.2, 0, 0, 1)`. Things fade and rise a few pixels; nothing bounces or slides across the screen. Honor `prefers-reduced-motion`.

## Using components

Install the `pane-ui` package, import `pane-ui/styles.css` once and wrap the app in `PaneProvider` (`pane-ui/provider`: theme, platform font, tooltip delay, toasts). Import each component from its own subpath — `import { Button } from 'pane-ui/atoms/button'`.

- A screen starts from the SplitView template: a Sidebar, a list pane (Toolbar + ListItems) and a detail pane (Toolbar + content).
- One `primary` Button per view, in the trailing edge of the Toolbar or the end of a Dialog's actions.
- Selection has two looks: `accent` in the pane that has focus, `fill-selected` grey elsewhere (the Sidebar's selection is always grey). Pass `inactive` to ListItem when its pane loses focus.
- Wrap every TextField in a FormField so it has a visible label and room for help and errors.
- Use Switch for settings that apply immediately, Checkbox for options submitted later, SegmentedControl for two to five views of the same content, Tabs for sections of one object.
- Lists of things to browse are ListItems; rows to compare across columns are a Table.
- Escalate by weight: a Popover for a few controls that apply as you go, a Menu for a list of actions, a Dialog only for a decision that must be made now.
- PaneProvider mounts the Toaster; call `toast()` for outcomes and background events. Errors in what someone typed go beside the field, not in a toast.
- Icon-only Buttons get a Tooltip from their name automatically; add `Tooltip` yourself only for other elements that need one (a truncated date, a status glyph).
- Rows people act on get a ContextMenu with the same actions as their ellipsis MenuButton.
- Destructive actions are never primary: `variant="destructive"` in dialogs, `destructive` items last in menus.

## Iconography

- Use only Pane's Icon set: 26 original line glyphs on a 16px grid, 1.5px stroke, round caps and joins, drawn in `currentColor`. They are also stored as SVGs under Icons.
- Icons sit beside labels at `icon-md`, take the label's color, and are never the only way to say something, except in toolbars where an icon-only Button carries a name and tooltip.
- Sidebar icons are `accent-text`; field and toolbar icons `label-secondary`; status icons take their status color.
- No emoji, no filled duotone icons, no icons from other sets. A missing glyph is drawn on the same grid.

## Accessibility

- Every text color is at least 4.5:1 on the grounds its usage note names in Light and Dark, and at least 7:1 in the high-contrast themes; `label-tertiary` is reserved for disabled text.
- Fields, checkboxes and the off switch carry a `border-control` boundary of at least 3:1 on every surface. In the high-contrast themes buttons, segments, cards, popovers, toasts, dialogs, separators and grey selections are outlined at 3:1 too, so nothing is told apart by shade alone.
- Keyboard focus is `focus-ring`: a 2px gap, then a solid ring (2px; 3px in the high-contrast themes) in the theme's accent, at least 3:1 everywhere. Never remove it without replacing it.
- Selection, status and errors never rely on color alone: selected rows change fill and text color, statuses carry words and icons, errors carry an icon and a sentence.
- Every control is reachable by keyboard: SegmentedControl, Tabs, Menu and Table move with the arrow keys (Home and End too), Escape closes menus, popovers and dialogs, Dialog traps focus and returns it on close, a Popover returns focus to its trigger, F6 jumps to the toasts.
- Toasts are announced politely, `danger` toasts at once; their timers pause while hovered or focused.
- Icon-only Buttons always have a name, which is also their tooltip. Avatars are labeled with the full name.
- Translucent materials keep their contrast because each is at least 82% opaque (fully opaque in the high-contrast themes); don't lower their alpha.
