import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'src');

// The playground imports the kit exactly as an app does — `pane-ui/atoms/button` — and each public
// subpath is aliased to its file in src/, so editing a component hot-reloads the page instead of
// needing a rebuild. The names match because src/ is kebab-case and the exports map is a wildcard.
const alias = [
  { find: /^pane-ui\/(atoms|molecules|organisms|templates)\/([a-z-]+)$/, replacement: src + '/$1/$2.tsx' },
  { find: /^pane-ui\/provider$/, replacement: path.join(src, 'provider/PaneProvider.tsx') },
  { find: /^pane-ui\/platform$/, replacement: path.join(src, 'provider/platform.ts') },
];

export default defineConfig({
  // The package root, so /fonts/ and /icons/ sit next to /src/ and the @font-face URLs in
  // src/styles/index.css (../../fonts/…) resolve in dev and get bundled at build time.
  root: here,
  base: './',
  publicDir: false,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias,
    // One copy of React for the kit and the playground, whichever way they resolve it.
    dedupe: ['react', 'react-dom'],
  },
  server: {
    port: 5173,
    open: '/playground/',
  },
  build: {
    outDir: 'playground/dist',
    emptyOutDir: true,
    rollupOptions: { input: path.join(here, 'playground/index.html') },
  },
});
