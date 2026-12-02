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
      // The frontend calls /api/*, the backend serves the same routes at the
      // root. Strip the /api prefix, like the Worker does in production.
      // The '/api' prefix deliberately leaves the /jobs page itself alone.
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: false,
        rewrite: (requestPath) => requestPath.replace(/^\/api/, ''),
      },
    },
  },
  preview: { port: 5175 },
  build: { outDir: path.join(import.meta.dirname, 'dist') },
});
