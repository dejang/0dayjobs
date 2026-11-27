import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Both projects inherit this, so `@/…` is a file under src/ in a test exactly as it is in the app.
  resolve: { alias: { '@': path.join(import.meta.dirname, 'src') } },
  test: {
    projects: [
      { test: { name: 'app', environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['test/browser-setup.ts'] } },
      { test: { name: 'build', environment: 'node', include: ['vite/**/*.test.ts', 'worker/**/*.test.ts'] } },
    ],
  },
});
