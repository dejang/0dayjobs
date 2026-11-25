import type { PaneThemePreference } from 'pane-ui/platform';

/** One independently built part of the app: its folder under src/ and dist/, and where it opens. */
export interface Bundle {
  name: string;
  /** Every address that opens its page. */
  paths: readonly string[];
  /** The theme its page starts in. */
  theme: PaneThemePreference;
  /** The module that draws its page ahead of time, if one does. */
  drawing: string | null;
}

/** The app's bundles, in build order. */
export const BUNDLES: readonly Bundle[] = [
  { name: 'landing', paths: ['/', '/log-in'], theme: 'light', drawing: '/landing/prerender.tsx' },
  { name: 'dashboard', paths: ['/dashboard'], theme: 'system', drawing: null },
];

/** The file that answers an address, or null when the address is not a bundle's page. */
export function pageFor(url: string, bundles: readonly Bundle[] = BUNDLES): string | null {
  const [pathname = '', ...query] = url.split('?');
  const normalized = pathname.replace(/\/+$/, '');
  const bundle = bundles.find(({ paths }) => paths.some((path) => path.replace(/\/+$/, '') === normalized));
  return bundle ? [pageFile(bundle), ...query].join('?') : null;
}

/** A bundle's page, as an address under src/ and dist/. */
export function pageFile(bundle: Bundle): string {
  return '/' + bundle.name + '/index.html';
}
