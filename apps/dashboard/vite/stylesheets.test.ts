import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { describe, expect, test } from 'vitest';
import { BUNDLES, pageFile } from './bundles.js';

const prerendered = BUNDLES.filter(({ drawing }) => drawing !== null);

describe('a page that is drawn ahead of time', () => {
  test.each(prerendered.map((bundle) => [bundle.name, bundle] as const))('%s has its styles before its code runs', async (_name, bundle) => {
    const server = await createServer({ configFile: path.join(import.meta.dirname, '../vite.config.ts'), logLevel: 'silent', server: { middlewareMode: true, ws: false } });
    try {
      const source = await server.transformRequest(`/${bundle.name}/main.tsx`);
      const html = await server.transformIndexHtml(pageFile(bundle), '<head></head><body><div id="root"></div></body>');
      const page = fs.readFileSync(path.join(server.config.root, pageFile(bundle)), 'utf8');
      const sheet = /<link rel="stylesheet" href="([^"]+)"/.exec(page)?.[1] ?? '';
      expect(html).toContain('<h1');
      expect(source?.code).not.toMatch(/\.css/);
      expect((await server.transformRequest(sheet + '?direct'))?.code).toContain('.masthead__logo');
    } finally {
      await server.close();
    }
  });
});
