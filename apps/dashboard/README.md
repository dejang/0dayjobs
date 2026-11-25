# dashboard

The 0dayjobs web app, in React and Vite, built with [pane-ui](../../packages/design-system). It is one package with two bundles that are built separately and share no output:

| Bundle | Opens at | Source | Built into |
| --- | --- | --- | --- |
| log in | `/log-in` | `src/log-in` | `dist/log-in` |
| dashboard | `/` | `src/dashboard` | `dist/dashboard` |

People log in with LinkedIn or Google. The first log in creates the account. There is no email log in. The dashboard is a scaffold: a sidebar and an empty Jobs pane.

## Layout

```
src/log-in/       the log in bundle: index.html, main.tsx, the screen, its assets
src/dashboard/    the dashboard bundle: index.html, main.tsx, the shell
src/shared/       code, logos and app icons both bundles may use
vite/             how the bundles are built and routed
test/             test setup
```

A bundle imports from its own folder and from `src/shared`, never from the other bundle. Each starts at its `main.tsx`, which passes the page to `start`.

## Run it

```sh
pnpm install                                              # at the repo root
pnpm --filter pane-ui build                               # once; the app uses the kit's dist/
pnpm --filter dashboard dev                               # http://localhost:5174/ and /log-in
```

| Script | What it does |
| --- | --- |
| `build` | Typechecks, then builds log in, then the dashboard. `pnpm build` at the repo root builds pane-ui first. |
| `build:log-in`, `build:dashboard` | Builds one bundle and leaves the other as it is. |
| `preview` | Serves both built bundles on http://localhost:5175/. |
| `test`, `typecheck`, `clean` | As named. Lint from the repo root. |

To deploy, serve `dist/` as it is and answer `/log-in` with `dist/log-in/index.html` and `/` with `dist/dashboard/index.html`.

## What the backend does

- **Start.** The buttons open `/auth/linkedin?to=<path>` and `/auth/google?to=<path>` on the same site, where `to` is the page to return to. Their paths are the defaults in `ProvidersBuilder`, and the session's in `SessionBuilder`, both in `src/log-in`.
- **Success.** Set the session and redirect to `to`. Check that it is a path on this site first; the browser's check is not enough.
- **Anything else.** Redirect to `/log-in?state=<state>&provider=<linkedin|google>&to=<path>`:

| `state` | When |
| --- | --- |
| `cancelled` | The person declined at the provider. |
| `failed` | The provider or the backend could not finish. |
| `unverified` | The provider gave no verified email. No account is created or opened. |
| `ended` | The session ran out. `provider` is not needed. |

- **Session.** `GET /auth/session`, with cookies, answers 2xx while the person is logged in and anything else when not. While it answers 2xx, `/log-in` sends the person on to `to`.
- **Accounts.** The same verified email is the same account, whichever provider confirms it.

## Last provider

The page shows which provider last logged someone in on this device. A dashboard page that has a session should call `new LastProviderBuilder().build().confirm()` (`src/shared/last-provider.ts`) once; until then an attempt does not count.

## Logo and app icons

`Logo` (`src/shared/logo.tsx`) draws the SVGs in `src/shared/assets`: `logo.svg` on the log in page, `logo-short.svg` in the sidebar. It takes the label color, and only the fold takes the accent.

`src/shared/app-icons` holds the favicons, the touch icon and the web app manifest with its icons. `WebManifestBuilder` (`vite/web-manifest.ts`) links the manifest from both pages and publishes it into each bundle. Its `id` is the same in both, so they install as one app.

## Provider marks

`ProviderButton` is the one exception to Pane's rules on icons, colors and type. The marks in `src/log-in/assets` come from Google's sign-in assets and LinkedIn's [in] logo download, and must not be redrawn or recolored. The G is cropped out of Google's icon-only button; the [in] logos are unchanged. Google Sans is under the SIL Open Font License (`src/log-in/assets/fonts/OFL.txt`).
