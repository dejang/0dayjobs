import path from 'node:path';
import type { UserConfig } from 'vite';
import { bundleConfig } from './bundle-config.js';
import { BUNDLES } from './bundles.js';
import { pagePlugins } from './page-plugins.js';

/** The build of one of the app's bundles. `root` is the package folder. */
export function oneBundle(root: string, name: string): UserConfig {
  const bundle = BUNDLES.find((candidate) => candidate.name === name);
  if (bundle === undefined) throw new Error('There is no bundle named ' + name + '.');
  const src = path.join(root, 'src');
  return bundleConfig({ bundle, src, outDir: path.join(root, 'dist'), plugins: pagePlugins(src, BUNDLES) });
}
