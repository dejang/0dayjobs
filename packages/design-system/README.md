# pane-ui

Pane as a React package: a calm, macOS-inspired UI kit organised by atomic design. Behaviour (focus, keyboard, positioning, accessibility) comes from [Base UI](https://base-ui.com); Pane supplies the look, the props and the rules. The design rules are in [GUIDELINES.md](./GUIDELINES.md).

Requires a bundler. ESM only, no CJS build.

## Use it in an app in this repo

Add it as a dependency of the app's `package.json`:

```jsonc
"dependencies": { "pane-ui": "workspace:*" }
```

The repo root declares `packages: ['packages/*', 'apps/*']` in `pnpm-workspace.yaml`, so `pnpm install`
at the root links the package and there is one copy of React for everything. Add
`resolve: { dedupe: ['react', 'react-dom'] }` to the app's `vite.config` to keep it that way.

`dist/` is built, not committed: run `pnpm build` once, or alias the app to `src/` (see the playground)
to work on the kit without rebuilding.

Import each component from its own subpath; the path mirrors `src/`, kebab-cased. `pane-ui` itself
exports nothing.

```tsx
import { Button } from 'pane-ui/atoms/button';
import { ListItem } from 'pane-ui/molecules/list-item';
import { Table } from 'pane-ui/organisms/table';
import { SplitView } from 'pane-ui/templates/split-view';
```

```tsx
// main.tsx
import 'pane-ui/styles.css'; // tokens, fonts and component styles, once
import { PaneProvider } from 'pane-ui/provider';

createRoot(document.getElementById('root')!).render(
  <PaneProvider theme="system">
    <App />
  </PaneProvider>,
);
```

```tsx
import { Avatar } from 'pane-ui/atoms/avatar';
import { Badge } from 'pane-ui/atoms/badge';
import { Button } from 'pane-ui/atoms/button';
import { ListItem } from 'pane-ui/molecules/list-item';
import { MenuButton } from 'pane-ui/organisms/menu';
import { toast } from 'pane-ui/organisms/toast';
import { Sidebar } from 'pane-ui/organisms/sidebar';
import { Toolbar } from 'pane-ui/organisms/toolbar';
import { SplitView } from 'pane-ui/templates/split-view';

<SplitView
  sidebar={<Sidebar sections={[{ items: [{ id: 'new', label: 'New today', icon: 'inbox', count: 24 }] }]} defaultSelectedId="new" />}
  list={
    <>
      <Toolbar title="New today" subtitle="24 jobs" />
      <ListItem title="Senior Rust Engineer" subtitle="Northwind Labs · Berlin" meta="2h" selected
        leading={<Avatar name="Northwind Labs" />} trailing={<Badge tone="accent">New</Badge>} onClick={() => {}} />
    </>
  }
  detail={<Toolbar trailing={<Button variant="primary" onClick={() => toast({ title: 'Application sent', tone: 'success' })}>Apply</Button>} />}
/>;
```

## What PaneProvider does

- **Theme.** Sets `data-theme` on `<html>`: `light`, `dark`, `hc-light`, `hc-dark`, or `system` (default), which follows the OS appearance and its *Increase contrast* setting live. The theme lives on `<html>` so menus, popovers and dialogs, which render at the end of `<body>`, pick it up.
- **Font.** Sets `data-platform`: SF (the system font) on macOS, iOS and iPadOS, Geist everywhere else.
- **Tooltips and toasts.** Shares one tooltip delay across the app and mounts the Toaster, so `toast()` works from anywhere, even outside React.

To avoid a flash of the wrong theme or font before React starts, put the output of `themeScript()` in an inline `<script>` in `<head>`; it sets both attributes before first paint. Without PaneProvider, call `applyTheme()` and `applyPlatform()` yourself.

## Components

| Layer | Components |
| --- | --- |
| Atoms | `Icon`, `Button`, `Tooltip`, `TextField`, `Checkbox`, `Switch`, `Badge`, `Avatar`, `Spinner`, `Kbd` |
| Molecules | `SearchField`, `SegmentedControl`, `Tabs`, `FormField`, `ListItem` |
| Organisms | `Sidebar`, `Toolbar`, `Table`, `Menu`, `MenuButton`, `ContextMenu`, `Popover`, `Dialog` + `DialogClose`, `Toaster` + `toast()` |
| Templates | `SplitView` |
| Setup | `PaneProvider`, `themeScript`, `applyTheme`, `applyPlatform`, `resolveTheme`, `detectPlatform` |

Every component and prop is typed; your editor shows the notes on hover. `pane-ui/provider` and
`pane-ui/platform` hold the setup helpers. When and how to use each component is in
`docs/components/<Name>.md`. Built on Base UI: `Tooltip`, `TextField` (Input), `Checkbox`, `Switch`,
`Avatar`, `Tabs`, `FormField` (Field), `Menu`, `MenuButton`, `ContextMenu`, `Popover`, `Dialog`,
`Toaster`. The rest are plain React.

A few conventions:

- Checkbox and Switch report changes with `onCheckedChange(checked)`; TextField also has `onValueChange(text)`.
- Triggers (`Menu`, `Popover`, `Dialog`, `Tooltip`) take an element that forwards its ref and props: Pane's `Button` does.
- `toast({ title, message, tone, action, duration, id })` returns an id; `toast.dismiss(id)` removes it, and `toast.dismiss()` removes all.

## Also in the package

- `pane-ui/styles.css`: tokens, `@font-face` rules and component styles, in one file.
- `pane-ui/tokens.css`: only the tokens, as CSS custom properties, if you style your own pieces.
- `pane-ui/tokens.json`: the source of every value: 30 colors in 4 themes, type, space, radius, shadow and size.
- `pane-ui/icons/<name>.svg`: the 26 icons as files (the `Icon` component draws the same glyphs).

## Working on the kit

```sh
cd design-system
pnpm install
pnpm build          # tokens → CSS, tsc → dist/ (esm + types + maps), styles.css, fonts
pnpm clean          # remove dist/, playground/dist/, node_modules/.cache/
pnpm lint           # oxlint --deny-warnings
pnpm typecheck      # tsc over src/
pnpm check:entries  # verify the published surface in dist/
pnpm playground     # Vite on http://localhost:5173/playground/
```

The repo root has `build`, `clean` and `lint`, each a `pnpm -r --if-present` fan-out over the workspace.
`typescript` and `oxlint` come from the workspace `catalog` in `pnpm-workspace.yaml`.

### Entry points

`tsc` compiles `src/` to `dist/` one file at a time and `exports` has one wildcard per layer, so the
public import path is the file path:

```
src/atoms/button.tsx  →  dist/atoms/button.{js,d.ts,js.map}  →  import { Button } from 'pane-ui/atoms/button'
```

- Relative imports in `src/` carry their extension: `from '../cx.js'`.
- File names are kebab-case; the emitted file name is the public name.
- Everything outside the four layer folders is private — `src/cx.ts` and `src/internal/` have no export
  pattern, so `pane-ui/cx` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- Each entry has one `default` condition and a sibling `types`.

`scripts/check-entries.mjs` verifies the result: types and maps beside every file, no stale output in
`dist/`, every subpath resolving to a file that exists, internals unreachable, and every entry
importable by `tsc`.

### The playground

`pnpm playground` runs Vite on the package root and opens `http://localhost:5173/playground/`. The
gallery imports the kit the way an app does — one deep import per component — and `vite.config.ts`
aliases each subpath to its file in `src/`, so editing a component hot-reloads the page.
`playground/gallery.jsx` is where you check a component against its `docs/components/<Name>.md`; the
Job board card is the reference screen from that doc.

- `pnpm playground:build` / `playground:preview` build and serve it as a static site (`playground/dist/`).
- The dev server root is the package root, so `/fonts/`, `/icons/` and `/docs/` are reachable from the page.

### Source and tokens

- Change a value in `tokens/tokens.json`, never in CSS: the build regenerates `src/styles/tokens.css`.
- Component styles are in `src/styles/components.css`; every value there is a `var(--token)`.
- New components go in the lowest layer that fits, as one file exporting the component and its `Props`
  type. The layer's export wildcard picks up the file; there is no index to update.
- Fonts: Geist and Geist Mono (SIL Open Font License, `fonts/OFL.txt`). Icons are Pane's own.
