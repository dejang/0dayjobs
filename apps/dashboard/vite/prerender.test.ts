import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, createServer, type InlineConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { bundleConfig } from './bundle-config.js';
import { prerender } from './prerender.js';

describe('prerender', () => {
  let dir = '';

  function write(file: string, text: string) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }

  function config(): InlineConfig {
    const bundle = { name: 'front', paths: ['/'], theme: 'light' as const, drawing: null };
    const plugin = prerender({ page: '/front/index.html', module: '/front/drawing.ts', slot: '<div id="root"></div>', plugins: [] });
    return { ...bundleConfig({ bundle, src: path.join(dir, 'src'), outDir: path.join(dir, 'dist'), plugins: [plugin] }), configFile: false, logLevel: 'silent' };
  }

  async function built() {
    await build(config());
    return fs.readFileSync(path.join(dir, 'dist/front/index.html'), 'utf8');
  }

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'prerender-')));
    write('src/front/index.html', '<!doctype html><html><body><div id="root"></div><script type="module" src="/front/main.ts"></script></body></html>');
    write('src/front/main.ts', 'document.title = "$& ready";');
    write('src/front/drawing.ts', "import { words } from './words.js'; export default () => '<h1>' + words + '</h1>';");
    write('src/front/words.ts', "export const words = 'Costs $& 0';");
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('a built page has its first render in it', async () => {
    expect(await built()).toContain('<div id="root"><h1>Costs $& 0</h1></div>');
  });

  test.each([
    ['the page', '/front/index.html', '<div id="root"><h1>Costs $& 0</h1></div>'],
    ['only that page', '/back/index.html', '<div id="root"></div>'],
  ])('the dev server fills %s', async (_name, page, want) => {
    const server = await createServer({ ...config(), appType: 'mpa', server: { middlewareMode: true, ws: false } });
    try {
      expect(await server.transformIndexHtml(page, '<html><body><div id="root"></div></body></html>')).toContain(want);
    } finally {
      await server.close();
    }
  });

  test('a page without the slot fails the build', async () => {
    write('src/front/index.html', '<!doctype html><html><body><main id="root"></main></body></html>');
    await expect(built()).rejects.toThrow(/must have/);
  });
});
