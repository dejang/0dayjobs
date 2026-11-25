import { describe, expect, test } from 'vitest';
import { createServer } from 'vite';
import { BUNDLES } from './bundles.js';
import { paneTheme } from './pane-theme.js';

async function scriptOf(page: string) {
  const server = await createServer({ configFile: false, logLevel: 'silent', appType: 'mpa', server: { middlewareMode: true, ws: false }, plugins: [paneTheme(BUNDLES)] });
  try {
    return await server.transformIndexHtml(page, '<html><head></head><body></body></html>');
  } finally {
    await server.close();
  }
}

describe('paneTheme', () => {
  test('the landing page starts light', async () => {
    expect(await scriptOf('/landing/index.html')).toContain('t="light"');
  });

  test('the dashboard follows the system', async () => {
    expect(await scriptOf('/dashboard/index.html')).toContain('t="system"');
  });
});
