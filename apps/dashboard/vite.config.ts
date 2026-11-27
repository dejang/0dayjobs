// The dev server and preview: both bundles on one origin, as in production.
// The builds are vite.landing.config.ts and vite.dashboard.config.ts.
import path from 'node:path';
import { defineConfig } from 'vite';
import { bundleRoutes } from './vite/bundle-routes.js';
import { BUNDLES } from './vite/bundles.js';
import { pagePlugins } from './vite/page-plugins.js';

const src = path.join(import.meta.dirname, 'src');

export default defineConfig({
  root: src,
  publicDir: false,
  appType: 'mpa',
  plugins: [...pagePlugins(src, BUNDLES), bundleRoutes(BUNDLES)],
  // '@/' is a file under src/, as it is in types (tsconfig `paths`). Every config that loads app code
  // needs it: this one, a bundle build, the server that prerenders, and the tests.
  resolve: { alias: { '@': src }, dedupe: ['react', 'react-dom'] },
  server: {
    port: 5174,
    proxy: {
      '/auth': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '/me': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '/jobs': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '/searches': { target: 'http://127.0.0.1:3000', changeOrigin: false },
    },
  },
  preview: { port: 5175 },
  build: { outDir: path.join(import.meta.dirname, 'dist') },
});
