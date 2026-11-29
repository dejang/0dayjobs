# pane-ui

A React UI kit: a calm, macOS-inspired design system. Behaviour — focus, keyboard, positioning,
accessibility — comes from [Base UI](https://base-ui.com); Pane supplies the visuals, the props and
the component set.

ESM only, no CJS build. Requires a bundler.

## Install

```jsonc
// package.json
"dependencies": {
  "pane-ui": "workspace:*"
}
```

`dist/` is generated, not committed. Run `pnpm build` before consuming the package.

## Use

Import each component from its own subpath:

```tsx
import { Avatar } from 'pane-ui/atoms/avatar';
import { Button } from 'pane-ui/atoms/button';
import { Table } from 'pane-ui/organisms/table';
import { SplitView } from 'pane-ui/templates/split-view';
```

Load the stylesheet once, and wrap the app in `PaneProvider`. The stylesheet is a Tailwind 4
source sheet, so the app's bundler must run Tailwind over it and point `@source` at the app's own
markup:

```css
/* app styles.css */
@import "pane-ui/styles.css";

@source "./";
```

```tsx
// main.tsx
import './styles.css';
import { PaneProvider } from 'pane-ui/provider';

createRoot(document.getElementById('root')!).render(
  <PaneProvider theme="system">
    <App />
  </PaneProvider>,
);
```

## Components

| Layer | Components |
| --- | --- |
| Atoms | `Icon`, `Button`, `Tooltip`, `TextField`, `Checkbox`, `Switch`, `Badge`, `Avatar`, `Spinner`, `Kbd` |
| Molecules | `SearchField`, `SegmentedControl`, `Tabs`, `FormField`, `ListItem` |
| Organisms | `Sidebar`, `Toolbar`, `Table`, `Menu`, `MenuButton`, `ContextMenu`, `Popover`, `Dialog`, `Toaster` |
| Templates | `SplitView` |
| Setup | `PaneProvider`, `themeScript`, `applyTheme`, `applyPlatform`, `resolveTheme`, `detectPlatform` |

Design rules are in [GUIDELINES.md](./GUIDELINES.md).

## Exports

| Subpath | Contents |
| --- | --- |
| `pane-ui/atoms/*`, `molecules/*`, `organisms/*`, `templates/*` | Components. The path mirrors the file name. |
| `pane-ui/provider`, `pane-ui/platform` | Theme and font setup. |
| `pane-ui/styles.css` | The stylesheet. |
| `pane-ui/icons/<name>.svg` | The icon set as files. |
| `pane-ui/cx` | Class name composition. |

## Scripts

| Script | What it does |
| --- | --- |
| `build` | Builds `dist/`. |
| `playground` | Serves the component gallery on http://localhost:5173/playground/. |
| `playground:build`, `playground:preview` | Builds and serves the gallery as a static site. |
| `check` | Verifies the published package. |
| `lint`, `typecheck`, `clean` | As named. |
