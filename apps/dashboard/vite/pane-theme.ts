import { themeScript } from 'pane-ui/platform';
import type { Plugin } from 'vite';
import { pageFile, type Bundle } from './bundles.js';

/** Sets theme and platform on <html> before first paint, so neither flashes. */
export function paneTheme(bundles: readonly Bundle[]): Plugin {
  return {
    name: 'pane-theme',
    transformIndexHtml: (_html, { path }) => {
      const theme = bundles.find((bundle) => pageFile(bundle) === path)?.theme;
      return [{ tag: 'script', children: themeScript(theme), injectTo: 'head-prepend' }];
    },
  };
}
