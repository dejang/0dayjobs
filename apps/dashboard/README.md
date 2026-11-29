# dashboard

The 0dayjobs web app, in React and Vite. One package, two bundles that are built separately and
share no output:

| Bundle | Opens at | Source | Built into |
| --- | --- | --- | --- |
| landing | `/`, and `/log-in` with log in open | `src/landing` | `dist/landing` |
| dashboard | `/dashboard` | `src/dashboard` | `dist/dashboard` |

The landing page is public and carries log in. The dashboard is behind a session and uses the
[pane-ui](../../packages/design-system) kit.

## Layout

```
src/landing/     the landing bundle
src/dashboard/   the dashboard bundle
src/log-in/      shared log in dialog and auth helpers
src/shared/      code, logos and app icons both bundles may use
vite/            bundle build, prerendering and routing
test/            test setup
```

A bundle imports from its own folder, `src/log-in` and `src/shared`, never from the other bundle.

## Run it

```sh
pnpm install                                 # at the repo root
pnpm --filter pane-ui build                  # once; the app uses the kit's dist/
pnpm --filter dashboard dev                  # http://localhost:5174/ and /dashboard
```

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Serves both bundles on http://localhost:5174/. |
| `build` | Typechecks, then builds the landing page, then the dashboard. |
| `build:landing`, `build:dashboard` | Builds one bundle. |
| `preview` | Serves both built bundles on http://localhost:5175/. |
| `test`, `typecheck`, `clean` | As named. Lint from the repo root. |

## Deploy

Serve `dist/` as it is: answer `/` and `/log-in` with `dist/landing/index.html`, and `/dashboard`
with `dist/dashboard/index.html`.
