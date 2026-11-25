import { themeScript } from 'pane-ui/platform';
import type { Plugin } from 'vite';

/** Sets theme and platform on <html> before first paint, so neither flashes. */
export function paneTheme(): Plugin {
  return {
    name: 'pane-theme',
    transformIndexHtml: () => [{ tag: 'script', children: themeScript('system'), injectTo: 'head-prepend' }],
  };
}
