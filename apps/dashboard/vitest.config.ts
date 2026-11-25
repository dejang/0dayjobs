import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'app', environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['test/browser-setup.ts'] } },
      { test: { name: 'build', environment: 'node', include: ['vite/**/*.test.ts'] } },
    ],
  },
});
