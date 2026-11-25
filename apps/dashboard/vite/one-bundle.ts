import path from 'node:path';
import react from '@vitejs/plugin-react';
import type { UserConfig } from 'vite';
import { bundleConfig } from './bundle-config.js';
import { BundlesBuilder } from './bundles.js';
import { paneTheme } from './pane-theme.js';
import { WebManifestBuilder } from './web-manifest.js';

/** The build of one of the app's bundles. `root` is the package folder. */
export function oneBundle(root: string, name: string): UserConfig {
  const bundle = new BundlesBuilder().build().find((candidate) => candidate.name === name);
  if (bundle === undefined) throw new Error('There is no bundle named ' + name + '.');
  return bundleConfig({
    bundle,
    src: path.join(root, 'src'),
    outDir: path.join(root, 'dist'),
    plugins: [react(), paneTheme(), new WebManifestBuilder(path.join(root, 'src/shared/app-icons/app.webmanifest')).build()],
  });
}
