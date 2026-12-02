# dashboard

The 0dayjobs web app, in React and Vite. One bundle, built into `dist/`, serving every page:

| Address | Page |
| --- | --- |
| `/` | the landing page |
| `/dashboard` | the jobs app, and `/dashboard/saved`, `/applications`, `/extension` |

The landing page is public and carries log in. The jobs app uses the
[pane-ui](../../packages/design-system) kit.

## Layout

```
src/app.tsx      the routes
src/landing/     the landing page
src/dashboard/   the jobs app
src/log-in/      the log in dialog and its provider buttons
src/state/       the bonsai stores both pages share
src/shared/      the shell, the header, code, logos and app icons
vite/            the build's plugins
```

A page imports from its own folder, `src/log-in`, `src/state` and `src/shared`, never from the other page.

## Run it

```sh
pnpm install                                 # at the repo root
pnpm --filter pane-ui build                  # once; the app uses the kit's dist/
pnpm --filter dashboard dev                  # http://localhost:5174/ and /dashboard
```

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Serves the app on http://localhost:5174/, with the API proxied from :3000. |
| `build` | Typechecks, then builds the bundle into `dist/`. |
| `preview` | Serves the built bundle on http://localhost:5175/. |
| `lint`, `typecheck`, `clean` | As named. |

## Deploy

Serve `dist/` as it is: answer every page address with `dist/index.html`, and let `/auth`, `/me`, `/jobs`
and `/searches` reach the API. `worker/` does both, and `wrangler.jsonc` runs it first for those addresses.
