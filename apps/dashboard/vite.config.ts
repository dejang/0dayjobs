import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { webManifest } from './vite/web-manifest.js';

const src = path.join(import.meta.dirname, 'src');

export default defineConfig({
  root: src,
  publicDir: false,
  plugins: [react(), tailwindcss(), webManifest(path.join(src, 'shared/app-icons/app.webmanifest'))],
  // '@/' is a file under src/, as it is in types (tsconfig `paths`).
  resolve: { alias: { '@': src }, dedupe: ['react', 'react-dom'] },
  server: {
    port: 5174,
    proxy: {
      '/api/auth': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '/api/me': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      // Only the exact API routes should proxy. '/jobs' as a bare prefix would
      // also match the source page at /jobs/index.tsx, which Vite must serve itself.
      '/api/jobs(\\?.*)?$': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '/api/jobs/stats(\\?.*)?$': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '/api/searches': { target: 'http://127.0.0.1:3000', changeOrigin: false },
    },
  },
  preview: { port: 5175 },
  build: { outDir: path.join(import.meta.dirname, 'dist') },
});
