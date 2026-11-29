import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { PluginOption } from 'vite';
import { pageFile, type Bundle } from './bundles.js';
import { paneTheme } from './pane-theme.js';
import { prerender } from './prerender.js';
import { webManifest } from './web-manifest.js';

/** What every page needs, in the dev server and in a build. `src` is the folder that holds the bundles, `slot` the element a drawing goes into. */
export function pagePlugins(src: string, bundles: readonly Bundle[], slot = '<div id="root"></div>'): PluginOption[] {
  return [
    react(),
    tailwindcss(),
    paneTheme(bundles),
    webManifest(path.join(src, 'shared/app-icons/app.webmanifest')),
    ...bundles.flatMap((bundle) => (bundle.drawing === null ? [] : [prerender({ page: pageFile(bundle), module: bundle.drawing, slot, plugins: [react()] })])),
  ];
}
