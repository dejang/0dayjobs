import fs from 'node:fs';
import path from 'node:path';
import type { PluginOption, UserConfig } from 'vite';
import type { Bundle } from './bundles.js';

export interface BundleConfigOptions {
  bundle: Bundle;
  /** The folder that holds every bundle's source. */
  src: string;
  /** The folder that receives every bundle. */
  outDir: string;
  plugins: PluginOption[];
}

/** Builds one bundle into its own folder, without touching the others. */
export function bundleConfig({ bundle, src, outDir, plugins }: BundleConfigOptions): UserConfig {
  return {
    root: src,
    publicDir: false,
    plugins: [...plugins, replaceFolder(path.join(outDir, bundle.name))],
    resolve: { alias: { '@': src }, dedupe: ['react', 'react-dom'] },
    build: {
      outDir,
      emptyOutDir: false,
      assetsDir: bundle.name + '/assets',
      rollupOptions: { input: path.join(src, bundle.name, 'index.html') },
    },
  };
}

// Vite can only empty all of outDir. This runs just before writing, so a failed build keeps the old one.
function replaceFolder(folder: string): PluginOption {
  return {
    name: 'replace-folder',
    generateBundle: () => fs.rmSync(folder, { recursive: true, force: true }),
  };
}
