import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { bundleConfig } from './bundle-config.js';
import { BundlesBuilder } from './bundles.js';

describe('bundleConfig', () => {
  let dir = '';

  function write(file: string, text: string) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }

  function built(name: string) {
    return fs.readdirSync(path.join(dir, 'dist', name), { recursive: true }).map(String);
  }

  async function buildBundle(name: string) {
    const bundle = new BundlesBuilder().build().find((candidate) => candidate.name === name);
    if (bundle === undefined) throw new Error('No bundle ' + name);
    await build({ ...bundleConfig({ bundle, src: path.join(dir, 'src'), outDir: path.join(dir, 'dist'), plugins: [] }), configFile: false, logLevel: 'silent' });
  }

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bundles-')));
    for (const name of ['log-in', 'dashboard']) {
      write(`src/${name}/index.html`, `<!doctype html><script type="module" src="/${name}/main.ts"></script>`);
      write(`src/${name}/main.ts`, `document.title = 'code of ${name}';`);
    }
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('a bundle is one folder with its page and its code, and nothing of the other bundle', async () => {
    await buildBundle('log-in');
    expect(fs.readdirSync(path.join(dir, 'dist'))).toEqual(['log-in']);
    const script = built('log-in').find((file) => file.endsWith('.js')) ?? '';
    const page = fs.readFileSync(path.join(dir, 'dist/log-in/index.html'), 'utf8');
    expect(page).toContain('"/log-in/' + script + '"');
    const code = fs.readFileSync(path.join(dir, 'dist/log-in', script), 'utf8');
    expect(code).toContain('code of log-in');
    expect(code).not.toContain('code of dashboard');
  });

  test('building again replaces its own files and leaves the other bundle alone', async () => {
    await buildBundle('log-in');
    write('dist/log-in/assets/stale.js', '');
    write('dist/dashboard/assets/kept.js', '');
    await buildBundle('log-in');
    expect(built('log-in')).not.toContain(path.join('assets', 'stale.js'));
    expect(built('dashboard')).toContain(path.join('assets', 'kept.js'));
  });
});
