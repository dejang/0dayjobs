// The dev server and preview: both bundles on one origin, as in production.
// The builds are vite.log-in.config.ts and vite.dashboard.config.ts.
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { bundleRoutes } from './vite/bundle-routes.js';
import { BundlesBuilder } from './vite/bundles.js';
import { paneTheme } from './vite/pane-theme.js';
import { WebManifestBuilder } from './vite/web-manifest.js';

export default defineConfig({
  root: path.join(import.meta.dirname, 'src'),
  publicDir: false,
  appType: 'mpa',
  plugins: [
    react(),
    paneTheme(),
    new WebManifestBuilder(path.join(import.meta.dirname, 'src/shared/app-icons/app.webmanifest')).build(),
    bundleRoutes(new BundlesBuilder().build()),
  ],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { port: 5174 },
  preview: { port: 5175 },
  build: { outDir: path.join(import.meta.dirname, 'dist') },
});
