import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { describe, expect, test } from 'vitest';
import { BUNDLES, pageFile } from './bundles.js';

function unescapeSelector(name: string) {
  return name.replace(/\\(?:([0-9a-fA-F]{1,6})\s?|(.))/g, (_m, hex: string | undefined, ch: string) => (hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : ch));
}

function emittedClasses(css: string) {
  const found = new Set<string>();
  for (const chunk of css.split('{')) {
    const selector = chunk.slice(chunk.lastIndexOf('}') + 1);
    if (/@\w+/.test(selector)) continue;
    for (const m of selector.matchAll(/\.((?:\\.|[-\w])+)/g)) found.add(unescapeSelector(m[1] ?? ''));
  }
  return found;
}

function classConstants(text: string) {
  const found = new Set<string>();
  for (const m of text.matchAll(/^const [A-Z][A-Z0-9_]*(?:\s*:[^=]+)?=\s*\n?\s*'([^']*)'/gm)) {
    for (const cls of (m[1] ?? '').split(/\s+/)) if (cls) found.add(cls);
  }
  return found;
}

function writtenClasses(dirs: string[]) {
  const found = new Set<string>();
  for (const dir of dirs) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
      if (!entry.isFile() || !/\.(tsx|html)$/.test(entry.name) || entry.name.includes('.test.')) continue;
      const text = fs.readFileSync(path.join(entry.parentPath ?? dir, entry.name), 'utf8');
      for (const m of text.matchAll(/class(?:Name)?="([^"]+)"/g)) {
        for (const cls of (m[1] ?? '').split(/\s+/)) if (cls && !/[{}]/.test(cls)) found.add(cls);
      }
      for (const cls of classConstants(text)) found.add(cls);
    }
  }
  return [...found];
}

const UNITS = new Set(['px', 'rem', 'em', '%', 'vw', 'vh', 'vmin', 'vmax', 'cqw', 'cqh', 'cqi', 'cqb', 'ch', 'ex', 'pt', 's', 'ms', 'deg', 'grad', 'rad', 'turn', 'fr']);

function badDimensions(cls: string) {
  const bare = cls.replace(/\\(.)/g, '$1');
  const bad: string[] = [];
  for (const bracket of bare.matchAll(/\[([^\]]*)\]/g)) {
    for (const token of (bracket[1] ?? '').split(/[\s,()*/+-]+/)) {
      const m = /^(\d[\d.]*)([a-zA-Z]+)$/.exec(token);
      if (m && m[2] && !UNITS.has(m[2])) bad.push(token);
    }
  }
  return bad;
}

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
      const built = (await server.transformRequest(sheet + '?direct'))?.code ?? '';
      expect(built).toContain('@layer theme');
      expect(built).toMatch(/height:\s*var\(--control-md\)/);
      expect(built).toMatch(/--tw-shadow:\s*var\(--elevation-control\)/);
      expect(built).toMatch(/container-type:\s*inline-size/);
      expect(built).toMatch(/animation:\s*var\(--animate-spoke\)/);
    } finally {
      await server.close();
    }
  });
});

const RUNTIME = new Set(['--transform-origin', '--toast-swipe-movement-x', '--toast-swipe-movement-y', '--active-tab-left', '--active-tab-width', '--available-height']);
const isInternal = (name: string) => name.startsWith('--tw-') || name.startsWith('--default-') || RUNTIME.has(name);

describe('a bundle sheet', () => {
  test.each(BUNDLES.map((bundle) => [bundle.name, bundle] as const))('%s emits a rule for every class its markup writes', async (_name, bundle) => {
    const server = await createServer({ configFile: path.join(import.meta.dirname, '../vite.config.ts'), logLevel: 'silent', server: { middlewareMode: true, ws: false } });
    try {
      const built = (await server.transformRequest(`/${bundle.name}/styles.css?direct`))?.code ?? '';
      const emitted = emittedClasses(built);
      const dirs = [bundle.name, 'log-in', 'shared'].map((d) => path.join(server.config.root, d));
      const missing = writtenClasses(dirs).filter((c) => !emitted.has(c));
      expect(missing, `classes with no rule in ${bundle.name}: ${missing.join(', ')}`).toEqual([]);
    } finally {
      await server.close();
    }
  });

  test('every arbitrary value in the markup is a CSS dimension a browser understands', () => {
    const dirs = ['landing', 'dashboard', 'log-in', 'shared'].map((d) => path.join(import.meta.dirname, '../src', d));
    const bad = writtenClasses(dirs).flatMap((cls) => badDimensions(cls).map((token) => `${cls} -> ${token}`));
    expect([...new Set(bad)], `unknown units: ${[...new Set(bad)].join(', ')}`).toEqual([]);
  });

  test.each(BUNDLES.map((bundle) => [bundle.name, bundle] as const))('%s references only tokens it declares', async (_name, bundle) => {
    const server = await createServer({ configFile: path.join(import.meta.dirname, '../vite.config.ts'), logLevel: 'silent', server: { middlewareMode: true, ws: false } });
    try {
      const built = (await server.transformRequest(`/${bundle.name}/styles.css?direct`))?.code ?? '';
      const declared = new Set([...built.matchAll(/--[\w-]+(?=\s*:)/g)].map((m) => m[0]));
      const dangling = [...built.matchAll(/var\((--[\w-]+)/g)]
        .map((m) => m[1] ?? '')
        .filter((n) => n && !isInternal(n) && !declared.has(n));
      expect([...new Set(dangling)], `${bundle.name} references undeclared custom properties`).toEqual([]);
    } finally {
      await server.close();
    }
  });
});

const sheets: ReadonlyArray<{ name: string; own: string[] }> = [
  { name: 'landing', own: ['6.2vw', 'clamp(2.75rem', '--measure'] },
  { name: 'dashboard', own: ['68ch', 'calc(100%-var(--toolbar-height))'] },
];

describe('a bundle sheet', () => {
  test.each(sheets)('%s carries its own page and not the other one', async ({ name, own }) => {
    expect(BUNDLES.some((bundle) => bundle.name === name)).toBe(true);
    const server = await createServer({ configFile: path.join(import.meta.dirname, '../vite.config.ts'), logLevel: 'silent', server: { middlewareMode: true, ws: false } });
    try {
      const flat = ((await server.transformRequest(`/${name}/styles.css?direct`))?.code ?? '').replace(/\s+/g, '');
      for (const shared of ['--elevation-window', 'wash-hover', 'animate-spoke']) expect(flat).toContain(shared);
      for (const cls of own) expect(flat).toContain(cls);
      for (const other of sheets) {
        if (other.name === name) continue;
        for (const cls of other.own) expect(flat).not.toContain(cls);
      }
    } finally {
      await server.close();
    }
  });
});

const UNIT_ROOTS = ['../../../packages/design-system/src', '../../../packages/design-system/playground', '../src'];
const PX = /(?<![0-9.])\d+(?:\.\d+)?px/g;

function pixelLengths() {
  const found: string[] = [];
  for (const root of UNIT_ROOTS) {
    const dir = path.resolve(import.meta.dirname, root);
    if (!fs.existsSync(dir)) throw new Error(`the unit guard is pointed at ${root}, which does not exist`);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
      if (!entry.isFile() || !/\.(tsx|jsx|css|json|html)$/.test(entry.name) || entry.name.includes('.test.')) continue;
      const file = path.join(entry.parentPath ?? dir, entry.name);
      if (file.includes(`${path.sep}dist${path.sep}`)) continue;
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        const trimmed = line.trimStart();
        if (trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
        for (const m of line.matchAll(PX)) {
          found.push(`${path.relative(process.cwd(), file)}:${index + 1} ${trimmed.slice(Math.max(0, m.index - 40), m.index + 14)}`);
        }
      });
    }
  }
  return found;
}

describe('stylesheet units', () => {
  test('no fixed pixel length is written into the kit or the app', () => {
    expect(pixelLengths()).toEqual([]);
  });
});
