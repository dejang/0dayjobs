import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, createServer } from 'vite';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { bundleConfig } from './bundle-config.js';
import { webManifest } from './web-manifest.js';

describe('webManifest', () => {
  let dir = '';

  function write(file: string, text: string) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }

  function plugin() {
    return webManifest(path.join(dir, 'src/icons/app.webmanifest'));
  }

  /** Builds the bundle and follows the page's link to the manifest, and the manifest's to its icon. */
  async function published() {
    const bundle = { name: 'landing', paths: ['/'], theme: 'light' as const, drawing: null };
    await build({ ...bundleConfig({ bundle, src: path.join(dir, 'src'), outDir: path.join(dir, 'dist'), plugins: [plugin()] }), configFile: false, logLevel: 'silent' });
    const page = fs.readFileSync(path.join(dir, 'dist/landing/index.html'), 'utf8');
    const href = /<link rel="manifest" href="([^"]+)">/.exec(page)?.[1] ?? '';
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'dist', href), 'utf8'));
    const icon = path.posix.join(path.posix.dirname(href), manifest.icons[0].src);
    return { href, manifest, icon, iconText: fs.readFileSync(path.join(dir, 'dist', icon), 'utf8') };
  }

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-')));
    write('src/landing/index.html', '<!doctype html><html><head></head><body></body></html>');
    write('src/icons/app.webmanifest', JSON.stringify({ name: 'Northwind', icons: [{ src: 'icon.png', sizes: '192x192' }] }));
    write('src/icons/icon.png', 'first');
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('a built page links a manifest inside its own bundle, with every icon beside it', async () => {
    const { href, manifest, iconText } = await published();
    expect(href).toMatch(/^\/landing\/assets\//);
    expect(manifest).toMatchObject({ name: 'Northwind', icons: [{ sizes: '192x192' }] });
    expect(iconText).toBe('first');
    expect(fs.readdirSync(path.join(dir, 'dist'))).toEqual(['landing']);
  });

  test('a changed icon gets a new address, and so does the manifest that names it', async () => {
    const before = await published();
    write('src/icons/icon.png', 'second');
    const after = await published();
    expect(after.iconText).toBe('second');
    expect(after.icon).not.toBe(before.icon);
    expect(after.href).not.toBe(before.href);
  });

  test('the dev server links the source manifest', async () => {
    const server = await createServer({ root: path.join(dir, 'src'), configFile: false, logLevel: 'silent', appType: 'mpa', server: { middlewareMode: true, ws: false }, plugins: [plugin()] });
    try {
      const page = await server.transformIndexHtml('/landing/index.html', '<html><head></head><body></body></html>');
      expect(page).toContain('<link rel="manifest" href="/icons/app.webmanifest">');
    } finally {
      await server.close();
    }
  });
});
