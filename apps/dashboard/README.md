# dashboard

The 0dayjobs web app, in React and Vite. It is one package with two bundles that are built separately and share no output:

| Bundle | Opens at | Source | Built into |
| --- | --- | --- | --- |
| landing | `/`, and `/log-in` with log in open | `src/landing` | `dist/landing` |
| dashboard | `/dashboard` | `src/dashboard` | `dist/dashboard` |

The landing page is public. People log in on it, with LinkedIn or Google. The first log in creates the account. There is no email log in. The dashboard uses the [pane-ui](../../packages/design-system) kit and currently renders the three-pane JobBoard mock with static data. The landing page has its own look.

## Layout

```
src/landing/             the landing bundle: index.html, main.tsx, prerender.tsx, the page
src/landing/people/      the people, one SVG each
src/landing/pictures/    the zero being built
src/log-in/              shared log in dialog, hook, auth helpers and provider marks
src/dashboard/           the dashboard bundle: index.html, main.tsx, the shell
src/shared/              code, logos and app icons both bundles may use
vite/                    how the bundles are built, prerendered and routed
test/                    test setup
```

A bundle imports from its own folder, `src/log-in`, and `src/shared`, never from the other bundle.

## Run it

```sh
pnpm install                                              # at the repo root
pnpm --filter pane-ui build                               # once; the app uses the kit's dist/
pnpm --filter dashboard dev                               # http://localhost:5174/ and /dashboard
```

| Script | What it does |
| --- | --- |
| `build` | Typechecks, then builds the landing page, then the dashboard. `pnpm build` at the repo root builds pane-ui first. |
| `build:landing`, `build:dashboard` | Builds one bundle and leaves the other as it is. |
| `preview` | Serves both built bundles on http://localhost:5175/. |
| `test`, `typecheck`, `clean` | As named. Lint from the repo root. |

To deploy, serve `dist/` as it is, answer `/` and `/log-in` with `dist/landing/index.html`, and `/dashboard` with `dist/dashboard/index.html`.

## The landing page

- **Page & trades.** Copy and sections live in `src/landing/landing.tsx`. People and the stems/hints that bring each one forward live in `src/landing/trades.ts`.
- **Prerendering.** `prerender.tsx` draws the page for a visit nothing is known about, and `vite/prerender.ts` puts that into its HTML, in the dev server and in a build. The browser takes it over, so the first render must not depend on the visit. Its styles are linked from `index.html` (`styles.css`), never imported by its code: otherwise the HTML shows unstyled until the code has run.
- **People.** A figure is an SVG 264 units high with its feet at 240. Its body is `currentColor`, its cut lines `var(--paper)`, its tools `var(--green)`, `var(--blue)` or `var(--ochre)`. Clothes have the class `cloth`, so they turn red with the person.
- **Work.** "Find a job" goes to `/dashboard?q=<work>`, after log in if needed.

## What the backend does

- **Start.** The buttons open `/auth/linkedin?to=<path>` and `/auth/google?to=<path>` on the same site, where `to` is the page to return to. Provider URLs and session fetching live in `src/log-in/auth.ts`.
- **Success.** Set the session and redirect to `to`. Check that it is a path on this site first; the browser's check is not enough.
- **Anything else.** Redirect to `/log-in?state=<state>&provider=<linkedin|google>&to=<path>`:

| `state` | When |
| --- | --- |
| `cancelled` | The person declined at the provider. |
| `failed` | The provider or the backend could not finish. |
| `unverified` | The provider gave no verified email. No account is created or opened. |
| `ended` | The session ran out. `provider` is not needed. |

- **Session.** `GET /auth/session`, with cookies, answers 2xx with `{"name": "<the person's name>"}` while the person is logged in, and anything else when not. The landing page shows the name, or "Dashboard" when there is none. While it answers 2xx, `/log-in` sends the person on to `to`.
- **Dashboard.** Without a session, `/dashboard` redirects to `/log-in?to=<path>`.
- **Accounts.** The same verified email is the same account, whichever provider confirms it.

## Last provider

Log in shows which provider last logged someone in on this device. A dashboard page that has a session should call `confirmLastProvider()` (`src/shared/last-provider.ts`) once; until then an attempt does not count.

## Logo and app icons

`Logo` (`src/shared/logo.tsx`) draws the SVGs in `src/shared/assets`: `logo.svg` on the landing page and in log in, `logo-short.svg` in the sidebar. It takes the label color, and only the fold takes the accent.

`src/shared/app-icons` holds the favicons, the touch icon and the web app manifest with its icons. `webManifest` (`vite/web-manifest.ts`) links the manifest from both pages and publishes it into each bundle. Its `id` is the same in both, so they install as one app, which opens on the dashboard.

## Fonts

The landing page is set in Commissioner, under the SIL Open Font License (`src/landing/assets/fonts/OFL.txt`).

## Provider marks

The provider buttons in `src/log-in/log-in-dialog.tsx` are the one exception to Pane's rules on icons, colors and type. The marks in `src/log-in/assets` come from Google's sign-in assets and LinkedIn's [in] logo download, and must not be redrawn or recolored. The G is cropped out of Google's icon-only button; the [in] logos are unchanged. Google Sans is under the SIL Open Font License (`src/log-in/assets/fonts/OFL.txt`).
